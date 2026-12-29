import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import Stripe from 'stripe';
import { db } from './db.ts';
import { recordAuditLog } from './auth.ts';
import type { AuthenticatedRequest } from './auth.ts';

function isValidStripeSecret(value: string | undefined): value is string {
  const v = value?.trim() || '';
  return /^(sk|rk)_(test|live)_[A-Za-z0-9]+/.test(v);
}

function isValidWebhookSecret(value: string | undefined): value is string {
  const v = value?.trim() || '';
  return /^whsec_[A-Za-z0-9]+/.test(v);
}

function isValidPublishableKey(value: string | undefined): value is string {
  const v = value?.trim() || '';
  return /^pk_(test|live)_[A-Za-z0-9]+/.test(v);
}

function getStripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!isValidStripeSecret(key)) return null;
  return new Stripe(key.trim());
}

export function getBillingConfigStatus() {
  const secretRaw = process.env.STRIPE_SECRET_KEY?.trim() || '';
  const stripeConfigured = isValidStripeSecret(secretRaw);
  const webhookSecretConfigured = isValidWebhookSecret(process.env.STRIPE_WEBHOOK_SECRET);
  const publishableKeyConfigured = isValidPublishableKey(process.env.STRIPE_PUBLISHABLE_KEY);
  const stripeMode: 'live' | 'test' | 'unconfigured' = stripeConfigured
    ? secretRaw.includes('_live_')
      ? 'live'
      : 'test'
    : 'unconfigured';

  const missingKeys: string[] = [];
  if (!stripeConfigured) missingKeys.push('STRIPE_SECRET_KEY');
  if (!webhookSecretConfigured) missingKeys.push('STRIPE_WEBHOOK_SECRET');
  if (!publishableKeyConfigured) missingKeys.push('STRIPE_PUBLISHABLE_KEY');
  return {
    stripeConfigured,
    webhookSecretConfigured,
    publishableKeyConfigured,
    stripeMode,
    missingKeys,
  };
}


// Keep Stripe quantity aligned with active trucks. Changes apply at the next renewal.
export async function syncPerTruckSubscriptionQuantity(
  carrierId: string
): Promise<{ synced: boolean; skipped?: string }> {
  const carrier = db.prepare(
    'SELECT plan_id, subscription_id FROM carriers WHERE id = ?'
  ).get(carrierId) as { plan_id: string; subscription_id: string | null } | undefined;

  if (!carrier?.subscription_id) return { synced: false, skipped: 'No Stripe subscription is linked.' };
  if (carrier.plan_id !== 'PER_TRUCK') return { synced: false, skipped: 'Legacy subscription left unchanged.' };

  const stripe = getStripeClient();
  if (!stripe) throw new Error('Stripe is not configured.');

  const activeTruckCount = Number((db.prepare(
    "SELECT COUNT(*) AS count FROM trucks WHERE carrier_id = ? AND UPPER(status) = 'ACTIVE'"
  ).get(carrierId) as { count: number }).count || 0);

  if (activeTruckCount < 1) {
    throw new Error('A subscribed carrier must keep at least one active truck. Cancel the subscription before removing the final active truck.');
  }

  const subscription = await stripe.subscriptions.retrieve(carrier.subscription_id);
  if (['canceled', 'incomplete_expired'].includes(subscription.status)) {
    return { synced: false, skipped: `Stripe subscription is ${subscription.status}.` };
  }

  const item = subscription.items.data[0];
  if (!item) throw new Error('Stripe subscription has no billable item to update.');
  if (item.quantity === activeTruckCount) return { synced: true };

  await stripe.subscriptions.update(carrier.subscription_id, {
    items: [{ id: item.id, quantity: activeTruckCount }],
    proration_behavior: 'none',
    metadata: { ...subscription.metadata, activeTruckCount: String(activeTruckCount) },
  });

  return { synced: true };
}

export function validateCouponCode(codeInput: string) {
  const code = codeInput.trim().toUpperCase();
  if (!code) return null;
  const row = db
    .prepare('SELECT id, code, percent_off, max_uses, used_count, active, expires_at FROM discount_codes WHERE code = ?')
    .get(code) as
    | {
        id: string;
        code: string;
        percent_off: number;
        max_uses: number;
        used_count: number;
        active: number;
        expires_at: string | null;
      }
    | undefined;

  if (!row || !row.active) return null;
  if (row.used_count >= row.max_uses) return null;
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) return null;

  return {
    id: row.id,
    code: row.code,
    percentOff: row.percent_off,
  };
}


export async function createCheckoutSessionHandler(req: AuthenticatedRequest, res: Response): Promise<void> {
  const stripe = getStripeClient();
  const status = getBillingConfigStatus();

  if (!stripe) {
    res.status(503).json({
      configured: false,
      missingKeys: status.missingKeys,
      error: 'Stripe payments are not configured on this server yet.',
    });
    return;
  }

  const carrierId = req.authUser?.carrierId;
  if (!carrierId) {
    res.status(400).json({ error: 'No carrier workspace attached to this account.' });
    return;
  }

  const { planId, billingCycle, discountCode } = req.body as {
    planId?: string;
    billingCycle?: 'MONTHLY' | 'ANNUAL';
    discountCode?: string;
  };

  if (planId && planId !== 'PER_TRUCK') {
    res.status(400).json({ error: 'Only the Per Truck subscription is available.' });
    return;
  }

  if (billingCycle === 'ANNUAL') {
    res.status(400).json({ error: 'Only monthly billing is available.' });
    return;
  }

  const truckRow = db.prepare(
    "SELECT COUNT(*) AS count FROM trucks WHERE carrier_id = ? AND UPPER(status) = 'ACTIVE'"
  ).get(carrierId) as { count: number };

  const activeTruckCount = Number(truckRow?.count || 0);

  if (activeTruckCount < 1) {
    res.status(400).json({ error: 'Add at least one active truck before starting a subscription.' });
    return;
  }

  const plan = db.prepare(
    'SELECT id, name, monthly_price, is_active FROM subscription_plans WHERE id = ?'
  ).get('PER_TRUCK') as
    | { id: string; name: string; monthly_price: number; is_active: number }
    | undefined;

  if (!plan || !plan.is_active || Number(plan.monthly_price) !== 10) {
    res.status(503).json({ error: 'The Per Truck subscription is not configured correctly.' });
    return;
  }

  const carrier = db.prepare(
    'SELECT id, name, email, stripe_customer_id, subscription_id, subscription_status FROM carriers WHERE id = ?'
  ).get(carrierId) as
    | {
        id: string;
        name: string;
        email: string;
        stripe_customer_id: string | null;
        subscription_id: string | null;
        subscription_status: string;
      }
    | undefined;

  if (!carrier) {
    res.status(404).json({ error: 'Carrier workspace not found.' });
    return;
  }

  if (
    carrier.subscription_id &&
    ['ACTIVE', 'PAST_DUE', 'GRACE_PERIOD'].includes(
      String(carrier.subscription_status).toUpperCase()
    )
  ) {
    res.status(409).json({
      error: 'An existing subscription is already attached to this carrier. Manage the current subscription instead of creating a duplicate.',
    });
    return;
  }

  let unitPrice = 10;
  let appliedDiscountCode = '';

  if (discountCode) {
    const coupon = validateCouponCode(discountCode);

    if (!coupon) {
      res.status(400).json({ error: 'Discount code is invalid or expired.' });
      return;
    }

    unitPrice = Math.max(
      0,
      Number((unitPrice * (1 - coupon.percentOff / 100)).toFixed(2))
    );
    appliedDiscountCode = coupon.code;
  }

  if (unitPrice <= 0) {
    res.status(400).json({ error: 'The discounted subscription amount must be greater than zero.' });
    return;
  }

  const monthlyTotal = Number((unitPrice * activeTruckCount).toFixed(2));
  const appUrl = process.env.APP_URL?.trim() || `${req.protocol}://${req.get('host')}`;

  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [
    {
      price_data: {
        currency: 'usd',
        recurring: { interval: 'month' },
        product_data: {
          name: 'HaulPilot 360 - Per Truck',
          description: `$${unitPrice.toFixed(2)} per active truck per month`,
        },
        unit_amount: Math.round(unitPrice * 100),
      },
      quantity: activeTruckCount,
    },
  ];

  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: carrier.stripe_customer_id || undefined,
      customer_email: carrier.stripe_customer_id ? undefined : carrier.email,
      line_items: lineItems,
      success_url: `${appUrl}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/?checkout=cancelled`,
      metadata: {
        carrierId: carrier.id,
        planId: 'PER_TRUCK',
        billingCycle: 'MONTHLY',
        discountCode: appliedDiscountCode,
        amountUsd: String(monthlyTotal),
        activeTruckCount: String(activeTruckCount),
        unitPriceUsd: String(unitPrice),
      },
      subscription_data: {
        metadata: {
          carrierId: carrier.id,
          planId: 'PER_TRUCK',
          billingCycle: 'MONTHLY',
          activeTruckCount: String(activeTruckCount),
          unitPriceUsd: String(unitPrice),
        },
      },
    });

    recordAuditLog({
      carrierId: carrier.id,
      userId: req.authUser?.id,
      userEmail: req.authUser?.email,
      action: 'STRIPE_CHECKOUT_INITIATED',
      resourceType: 'SUBSCRIPTION',
      resourceId: session.id,
      details: `Per Truck checkout: ${activeTruckCount} active trucks at $${unitPrice.toFixed(2)} each; monthly total $${monthlyTotal.toFixed(2)}.`,
    });

    res.json({
      checkoutUrl: session.url,
      sessionId: session.id,
      activeTruckCount,
      unitPriceUsd: unitPrice,
      monthlyTotalUsd: monthlyTotal,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to create Stripe Checkout session.';
    res.status(502).json({ error: message });
  }
}

export async function createBillingPortalHandler(req: AuthenticatedRequest, res: Response): Promise<void> {
  const stripe = getStripeClient();
  const status = getBillingConfigStatus();
  if (!stripe) {
    res.status(503).json({
      configured: false,
      missingKeys: status.missingKeys,
      error: 'Stripe is not configured on this server. Add STRIPE_SECRET_KEY to manage billing portals.',
    });
    return;
  }

  const carrierId = req.authUser?.carrierId;
  if (!carrierId) {
    res.status(400).json({ error: 'No carrier workspace attached.' });
    return;
  }

  const carrier = db.prepare('SELECT stripe_customer_id FROM carriers WHERE id = ?').get(carrierId) as
    | { stripe_customer_id: string | null }
    | undefined;

  if (!carrier?.stripe_customer_id) {
    res.status(400).json({
      error: 'No Stripe customer record exists for this workspace yet. Complete a Stripe subscription checkout first.',
    });
    return;
  }

  const appUrl = process.env.APP_URL?.trim() || `${req.protocol}://${req.get('host')}`;
  try {
    const portal = await stripe.billingPortal.sessions.create({
      customer: carrier.stripe_customer_id,
      return_url: `${appUrl}/`,
    });
    res.json({ portalUrl: portal.url });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to open Stripe Billing Portal.';
    res.status(502).json({ error: message });
  }
}

export function handleStripeWebhook(req: Request, res: Response): void {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!isValidWebhookSecret(webhookSecret) || !isValidStripeSecret(stripeKey)) {
    res.status(503).json({ error: 'Stripe webhook secret or API key is not configured.' });
    return;
  }

  const signature = req.headers['stripe-signature'];
  if (!signature || typeof signature !== 'string') {
    res.status(400).json({ error: 'Missing stripe-signature header.' });
    return;
  }

  const rawBody = req.body as Buffer;
  if (!Buffer.isBuffer(rawBody)) {
    res.status(400).json({ error: 'Webhook endpoint requires raw request payload.' });
    return;
  }

  const stripe = new Stripe(stripeKey);
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid Stripe webhook signature.';
    db.prepare(`
      INSERT INTO webhook_events (id, event_id, event_type, provider, signature_verified, hmac_signature, status, carrier_id, payload_json, received_at)
      VALUES (?, ?, 'signature.verification_failed', 'STRIPE', 0, ?, 'FAILED', '', ?, ?)
    `).run(
      'whk-' + crypto.randomUUID(),
      'invalid-' + crypto.randomUUID(),
      signature.slice(0, 64),
      JSON.stringify({ error: message }),
      new Date().toISOString()
    );
    res.status(400).json({ error: `Webhook signature verification failed: ${message}` });
    return;
  }

  // Strict idempotency check
  const existing = db.prepare('SELECT id FROM webhook_events WHERE event_id = ?').get(event.id) as
    | { id: string }
    | undefined;
  if (existing) {
    res.json({ received: true, duplicate: true });
    return;
  }

  let carrierId = '';
  let processingStatus: 'PROCESSED' | 'FAILED' = 'PROCESSED';

  try {
    db.exec('BEGIN IMMEDIATE');
    const obj = event.data.object as unknown as Record<string, any>;
    const meta = (obj?.metadata as Record<string, string>) || {};
    carrierId = meta.carrierId || '';

    if (event.type === 'checkout.session.completed') {
      const planId = meta.planId;
      const billingCycle = meta.billingCycle;
      if (planId !== 'PER_TRUCK' || billingCycle !== 'MONTHLY') {
        throw new Error('Stripe Checkout metadata must specify PER_TRUCK and MONTHLY.');
      }
      const stripeCustomerId = typeof obj.customer === 'string' ? obj.customer : null;
      const subscriptionId = typeof obj.subscription === 'string' ? obj.subscription : null;
      const discountCode = meta.discountCode || '';

      if (carrierId) {
        const now = new Date();
        const periodEnd = new Date(now);
        periodEnd.setMonth(periodEnd.getMonth() + 1);

        db.prepare(`
          UPDATE carriers
          SET plan_id = ?, subscription_status = 'ACTIVE', billing_cycle = ?, trial_days_remaining = 0,
              subscription_id = COALESCE(?, subscription_id),
              stripe_customer_id = COALESCE(?, stripe_customer_id),
              current_period_start = ?, current_period_end = ?, cancel_at_period_end = 0
          WHERE id = ?
        `).run(
          planId,
          billingCycle,
          subscriptionId,
          stripeCustomerId,
          now.toISOString(),
          periodEnd.toISOString(),
          carrierId
        );

        if (discountCode) {
          db.prepare('UPDATE discount_codes SET used_count = used_count + 1 WHERE code = ?').run(discountCode);
        }
      }
    } else if (event.type === 'invoice.payment_succeeded') {
      const subId = typeof obj.subscription === 'string' ? obj.subscription : null;
      const customerId = typeof obj.customer === 'string' ? obj.customer : null;
      const carrier = findCarrierByStripe(carrierId, subId, customerId);
      if (carrier) {
        carrierId = carrier.id;
        const amountPaid = typeof obj.amount_paid === 'number' ? obj.amount_paid / 100 : 0;
        const now = new Date();
        const periodEnd = new Date(now);
        if (carrier.billing_cycle === 'ANNUAL') periodEnd.setFullYear(periodEnd.getFullYear() + 1);
        else periodEnd.setMonth(periodEnd.getMonth() + 1);

        db.prepare(`
          UPDATE carriers SET subscription_status = 'ACTIVE', current_period_start = ?, current_period_end = ?, cancel_at_period_end = 0
          WHERE id = ?
        `).run(now.toISOString(), periodEnd.toISOString(), carrier.id);

        if (amountPaid > 0) {
          const txnNumber = nextSequenceIdInternal(carrier.id, 'HP-PAY');
          db.prepare(`
            INSERT INTO payment_transactions (
              id, carrier_id, transaction_id, stripe_session_id, amount, currency,
              billing_cycle, plan_id, status, payment_method, description, created_at
            ) VALUES (?, ?, ?, ?, ?, 'USD', ?, ?, 'SUCCEEDED', 'Stripe Subscription Renewal', ?, ?)
          `).run(
            'txn-' + crypto.randomUUID(),
            carrier.id,
            txnNumber,
            String(obj.id || ''),
            amountPaid,
            carrier.billing_cycle,
            carrier.plan_id,
            `HaulPilot 360 Subscription Renewal (${carrier.plan_id})`,
            now.toISOString()
          );
        }
      }
    } else if (event.type === 'invoice.payment_failed') {
      const subId = typeof obj.subscription === 'string' ? obj.subscription : null;
      const customerId = typeof obj.customer === 'string' ? obj.customer : null;
      const carrier = findCarrierByStripe(carrierId, subId, customerId);
      if (carrier) {
        carrierId = carrier.id;
        db.prepare("UPDATE carriers SET subscription_status = 'PAST_DUE' WHERE id = ?").run(carrier.id);
        const amountAttempted = typeof obj.amount_due === 'number' ? obj.amount_due / 100 : 0;
        const txnNumber = nextSequenceIdInternal(carrier.id, 'HP-PAY');
        db.prepare(`
          INSERT INTO payment_transactions (
            id, carrier_id, transaction_id, stripe_session_id, amount, currency,
            billing_cycle, plan_id, status, payment_method, description, created_at
          ) VALUES (?, ?, ?, ?, ?, 'USD', ?, ?, 'FAILED', 'Stripe Subscription Charge', ?, ?)
        `).run(
          'txn-' + crypto.randomUUID(),
          carrier.id,
          txnNumber,
          String(obj.id || ''),
          amountAttempted,
          carrier.billing_cycle,
          carrier.plan_id,
          `Payment failed for ${carrier.plan_id} (${carrier.billing_cycle})`,
          new Date().toISOString()
        );
      }
    } else if (event.type === 'charge.refunded') {
      const customerId = typeof obj.customer === 'string' ? obj.customer : null;
      const carrier = findCarrierByStripe(carrierId, null, customerId);
      if (carrier) {
        carrierId = carrier.id;
        const refundedAmount = typeof obj.amount_refunded === 'number' ? obj.amount_refunded / 100 : 0;
        const txnNumber = nextSequenceIdInternal(carrier.id, 'HP-PAY');
        db.prepare(`
          INSERT INTO payment_transactions (
            id, carrier_id, transaction_id, stripe_session_id, amount, currency,
            billing_cycle, plan_id, status, payment_method, description, created_at
          ) VALUES (?, ?, ?, ?, ?, 'USD', ?, ?, 'REFUNDED', 'Stripe Charge Refund', ?, ?)
        `).run(
          'txn-' + crypto.randomUUID(),
          carrier.id,
          txnNumber,
          String(obj.id || ''),
          refundedAmount,
          carrier.billing_cycle,
          carrier.plan_id,
          `Refund processed for ${carrier.plan_id} ($${refundedAmount.toFixed(2)})`,
          new Date().toISOString()
        );
      }
    } else if (event.type === 'customer.subscription.deleted') {
      const subId = typeof obj.id === 'string' ? obj.id : null;
      const customerId = typeof obj.customer === 'string' ? obj.customer : null;
      const carrier = findCarrierByStripe(carrierId, subId, customerId);
      if (carrier) {
        carrierId = carrier.id;
        db.prepare("UPDATE carriers SET subscription_status = 'CANCELLED', cancel_at_period_end = 1 WHERE id = ?").run(
          carrier.id
        );
      }
    } else if (event.type === 'customer.subscription.updated') {
      const subId = typeof obj.id === 'string' ? obj.id : null;
      const customerId = typeof obj.customer === 'string' ? obj.customer : null;
      const carrier = findCarrierByStripe(carrierId, subId, customerId);
      if (carrier) {
        carrierId = carrier.id;
        const cancelAtEnd = obj.cancel_at_period_end ? 1 : 0;
        const statusStr = String(obj.status || '').toUpperCase();
        const mappedStatus =
          statusStr === 'ACTIVE'
            ? 'ACTIVE'
            : statusStr === 'TRIALING'
            ? 'TRIALING'
            : statusStr === 'PAST_DUE'
            ? 'PAST_DUE'
            : statusStr === 'CANCELED'
            ? 'CANCELLED'
            : carrier.subscription_status;
        db.prepare('UPDATE carriers SET subscription_status = ?, cancel_at_period_end = ? WHERE id = ?').run(
          mappedStatus,
          cancelAtEnd,
          carrier.id
        );
      }
    }

    db.prepare(`
      INSERT INTO webhook_events (id, event_id, event_type, provider, signature_verified, hmac_signature, status, carrier_id, payload_json, received_at)
      VALUES (?, ?, ?, 'STRIPE', 1, ?, 'PROCESSED', ?, ?, ?)
    `).run(
      'whk-' + crypto.randomUUID(),
      event.id,
      event.type,
      signature.slice(0, 64),
      carrierId,
      JSON.stringify(event),
      new Date().toISOString()
    );

    db.exec('COMMIT');
  } catch (err) {
    processingStatus = 'FAILED';
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Webhook processing failed' });
    return;
  }

  recordAuditLog({
    carrierId: carrierId || null,
    action: `STRIPE_WEBHOOK_${event.type.toUpperCase()}`,
    resourceType: 'WEBHOOK',
    resourceId: event.id,
    details: `Processed verified Stripe webhook (${processingStatus})`,
  });

  res.json({ received: true, eventId: event.id, status: processingStatus });
}

function findCarrierByStripe(
  carrierId: string,
  subscriptionId: string | null,
  customerId: string | null
): { id: string; plan_id: string; billing_cycle: string; subscription_status: string } | undefined {
  if (carrierId) {
    const byId = db
      .prepare('SELECT id, plan_id, billing_cycle, subscription_status FROM carriers WHERE id = ?')
      .get(carrierId) as { id: string; plan_id: string; billing_cycle: string; subscription_status: string } | undefined;
    if (byId) return byId;
  }
  if (subscriptionId) {
    const bySub = db
      .prepare('SELECT id, plan_id, billing_cycle, subscription_status FROM carriers WHERE subscription_id = ?')
      .get(subscriptionId) as
      | { id: string; plan_id: string; billing_cycle: string; subscription_status: string }
      | undefined;
    if (bySub) return bySub;
  }
  if (customerId) {
    const byCust = db
      .prepare('SELECT id, plan_id, billing_cycle, subscription_status FROM carriers WHERE stripe_customer_id = ?')
      .get(customerId) as
      | { id: string; plan_id: string; billing_cycle: string; subscription_status: string }
      | undefined;
    if (byCust) return byCust;
  }
  return undefined;
}

// Re-uses existing immediate SQL transaction inside webhook without nesting transactions
function nextSequenceIdInternal(carrierId: string, prefix: 'HP-PAY'): string {
  const row = db
    .prepare('SELECT last_value FROM carrier_sequences WHERE carrier_id = ? AND seq_key = ?')
    .get(carrierId, prefix) as { last_value: number } | undefined;
  let nextVal = 1;
  if (row) {
    nextVal = row.last_value + 1;
    db.prepare('UPDATE carrier_sequences SET last_value = ? WHERE carrier_id = ? AND seq_key = ?').run(
      nextVal,
      carrierId,
      prefix
    );
  } else {
    db.prepare('INSERT INTO carrier_sequences (carrier_id, seq_key, last_value) VALUES (?, ?, ?)').run(
      carrierId,
      prefix,
      nextVal
    );
  }
  return `${prefix}-${String(nextVal).padStart(4, '0')}`;
}

export async function cancelCarrierSubscription(req: AuthenticatedRequest, res: Response): Promise<void> {
  const carrierId = req.authUser?.carrierId;
  if (!carrierId) {
    res.status(400).json({ error: 'No carrier workspace attached.' });
    return;
  }

  const carrier = db.prepare('SELECT subscription_id FROM carriers WHERE id = ?').get(carrierId) as
    | { subscription_id: string | null }
    | undefined;
  const stripe = getStripeClient();
  if (stripe && carrier?.subscription_id) {
    try {
      await stripe.subscriptions.update(carrier.subscription_id, { cancel_at_period_end: true });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Stripe cancellation failed.' });
      return;
    }
  }

  db.prepare('UPDATE carriers SET cancel_at_period_end = 1 WHERE id = ?').run(carrierId);
  recordAuditLog({
    carrierId,
    userId: req.authUser?.id,
    userEmail: req.authUser?.email,
    action: 'SUBSCRIPTION_CANCEL_SCHEDULED',
    resourceType: 'SUBSCRIPTION',
    resourceId: carrierId,
  });
  res.json({ ok: true, cancelAtPeriodEnd: true });
}

export async function reactivateCarrierSubscription(req: AuthenticatedRequest, res: Response): Promise<void> {
  const carrierId = req.authUser?.carrierId;
  if (!carrierId) {
    res.status(400).json({ error: 'No carrier workspace attached.' });
    return;
  }

  const carrier = db.prepare('SELECT subscription_id FROM carriers WHERE id = ?').get(carrierId) as
    | { subscription_id: string | null }
    | undefined;
  const stripe = getStripeClient();
  if (stripe && carrier?.subscription_id) {
    try {
      await stripe.subscriptions.update(carrier.subscription_id, { cancel_at_period_end: false });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Stripe reactivation failed.' });
      return;
    }
  }

  db.prepare("UPDATE carriers SET cancel_at_period_end = 0 WHERE id = ?").run(carrierId);
  recordAuditLog({
    carrierId,
    userId: req.authUser?.id,
    userEmail: req.authUser?.email,
    action: 'SUBSCRIPTION_REACTIVATED',
    resourceType: 'SUBSCRIPTION',
    resourceId: carrierId,
  });
  res.json({ ok: true, cancelAtPeriodEnd: false });
}
