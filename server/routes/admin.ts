import crypto from 'node:crypto';
import express from 'express';
import type { Response } from 'express';
import { createDatabaseBackup, db, resetOperationalDataClean } from '../db.ts';
import { recordAuditLog, requireAuth, requireRoles } from '../auth.ts';
import type { AuthenticatedRequest } from '../auth.ts';
import { getBillingConfigStatus } from '../billing.ts';
import { mapCarrierRow } from './auth.ts';
import { sendTransactionalEmail } from '../email.ts';
import { getDocumentStorage } from './operations.ts';
import { processPendingDocumentStorageCleanup } from '../document-cleanup.ts';

export const adminRouter = express.Router();

adminRouter.use(requireAuth, requireRoles('SUPER_ADMIN'));

function safeParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

adminRouter.get('/overview', (_req: AuthenticatedRequest, res: Response) => {
  const activeTruckRows = db
    .prepare("SELECT carrier_id, COUNT(*) AS c FROM trucks WHERE UPPER(status) = 'ACTIVE' GROUP BY carrier_id")
    .all() as { carrier_id: string; c: number }[];
  const activeTruckCounts = new Map(activeTruckRows.map((row) => [row.carrier_id, Number(row.c)]));
  const carriers = db
    .prepare('SELECT * FROM carriers ORDER BY created_at DESC')
    .all()
    .map((row: any) => ({
      ...mapCarrierRow(row),
      activeTruckCount: activeTruckCounts.get(row.id) ?? 0,
    }));
  const plans = db.prepare('SELECT * FROM subscription_plans').all().map((p: any) => ({
    id: p.id,
    name: p.name,
    monthlyPrice: Number(p.monthly_price),
    annualPrice: Number(p.annual_price),
    maxDrivers: Number(p.max_drivers),
    maxTrucks: Number(p.max_trucks),
    trailerLimit: Number(p.trailer_limit),
    employeeLimit: Number(p.employee_limit),
    storageLimitGb: Number(p.storage_limit_gb),
    gpsAccess: Boolean(p.gps_access),
    trialPeriodDays: Number(p.trial_period_days),
    customPricing: Boolean(p.custom_pricing),
    stripeMonthlyPriceId: p.stripe_monthly_price_id || '',
    stripeAnnualPriceId: p.stripe_annual_price_id || '',
    includedFeatures: safeParse<string[]>(p.included_features_json, []),
    description: p.description,
    isPopular: Boolean(p.is_popular),
    isActive: Boolean(p.is_active ?? 1),
  }));

  const discounts = db
    .prepare('SELECT * FROM discount_codes ORDER BY created_at DESC')
    .all()
    .map((d: any) => ({
      id: d.id,
      code: d.code,
      percentOff: Number(d.percent_off),
      maxUses: Number(d.max_uses),
      usedCount: Number(d.used_count),
      active: Boolean(d.active),
      expiresAt: d.expires_at || undefined,
      createdAt: d.created_at,
    }));

  const transactions = db
    .prepare('SELECT * FROM payment_transactions ORDER BY created_at DESC LIMIT 100')
    .all()
    .map((t: any) => ({
      id: t.id,
      carrierId: t.carrier_id,
      transactionId: t.transaction_id,
      stripeSessionId: t.stripe_session_id || undefined,
      amount: Number(t.amount),
      currency: t.currency,
      billingCycle: t.billing_cycle,
      planId: t.plan_id,
      status: t.status,
      paymentMethod: t.payment_method,
      description: t.description,
      createdAt: t.created_at,
    }));

  const webhooks = db
    .prepare('SELECT * FROM webhook_events ORDER BY received_at DESC LIMIT 100')
    .all()
    .map((w: any) => ({
      id: w.id,
      eventId: w.event_id,
      eventType: w.event_type,
      provider: w.provider,
      signatureVerified: Boolean(w.signature_verified),
      hmacSignature: w.hmac_signature,
      status: w.status,
      carrierId: w.carrier_id,
      payload: safeParse(w.payload_json, {}),
      receivedAt: w.received_at,
    }));

  const auditLogs = db
    .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 150')
    .all()
    .map((a: any) => ({
      id: a.id,
      carrierId: a.carrier_id,
      userId: a.user_id,
      userEmail: a.user_email,
      action: a.action,
      resourceType: a.resource_type,
      resourceId: a.resource_id || undefined,
      details: a.details || undefined,
      createdAt: a.created_at,
    }));

  const cmsRow = db.prepare('SELECT value_json FROM cms_config WHERE key = ?').get('platform') as
    | { value_json: string }
    | undefined;
  const cmsConfig = cmsRow ? safeParse(cmsRow.value_json, {}) : {};

  const totalUsers = (db.prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number }).c;
  const totalDrivers = (db.prepare('SELECT COUNT(*) AS c FROM drivers').get() as { c: number }).c;
  const totalTrucks = (db.prepare('SELECT COUNT(*) AS c FROM trucks').get() as { c: number }).c;
  const totalLoads = (db.prepare('SELECT COUNT(*) AS c FROM loads').get() as { c: number }).c;

  const billingStatus = getBillingConfigStatus();
  const smtpRaw = process.env.SMTP_URL?.trim() || '';
  const smtpValid = /^smtps?:\/\//i.test(smtpRaw);
  const mapsCandidate = (process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() || (cmsConfig as any)?.googleMapsApiKey || '').trim();
  const mapsValid = /^AIza[A-Za-z0-9_-]{20,}$/.test(mapsCandidate);
  const qbId = process.env.QUICKBOOKS_CLIENT_ID?.trim() || '';
  const qbSecret = process.env.QUICKBOOKS_CLIENT_SECRET?.trim() || '';
  const qbValid = qbId.length >= 10 && qbSecret.length >= 10 && !/^\d+$/.test(qbId);

  const activeCompanies = carriers.filter((c) =>
    ['ACTIVE', 'TRIALING', 'TRIAL', 'GRACE_PERIOD'].includes(c.subscriptionStatus)
  ).length;
  const suspendedCompanies = carriers.filter((c) => c.subscriptionStatus === 'SUSPENDED').length;
  const expiredSubscriptions = carriers.filter((c) =>
    ['EXPIRED', 'CANCELLED', 'LOCKED'].includes(c.subscriptionStatus)
  ).length;
  const successfulPayments = transactions.filter((t) => t.status === 'SUCCEEDED').length;
  const failedPayments = transactions.filter((t) => t.status === 'FAILED').length;
  const refundedTxns = transactions.filter((t) => t.status === 'REFUNDED');

  const users = db
    .prepare(`
      SELECT u.id, u.carrier_id, u.name, u.email, u.role, u.portal_role, u.email_verified, u.is_active, u.created_at, u.last_login,
             c.name AS carrier_name
      FROM users u
      LEFT JOIN carriers c ON u.carrier_id = c.id
      ORDER BY u.created_at DESC
    `)
    .all()
    .map((u: any) => ({
      id: u.id,
      carrierId: u.carrier_id || null,
      carrierName: u.carrier_name || (u.role === 'SUPER_ADMIN' ? 'Platform Governance' : 'Unassigned'),
      name: u.name,
      email: u.email,
      role: u.role,
      portalRole: u.portal_role,
      emailVerified: Boolean(u.email_verified),
      isActive: Boolean(u.is_active),
      createdAt: u.created_at,
      lastLogin: u.last_login || undefined,
    }));

  res.json({
    carriers,
    plans,
    users,
    discounts,
    transactions,
    webhooks,
    auditLogs,
    cmsConfig,
    totals: {
      carriers: carriers.length,
      activeCompanies,
      suspendedCompanies,
      activeSubscriptions: carriers.filter((c) => c.subscriptionStatus === 'ACTIVE').length,
      trialing: carriers.filter((c) => c.subscriptionStatus === 'TRIALING' || c.subscriptionStatus === 'TRIAL').length,
      expiredSubscriptions,
      users: totalUsers,
      drivers: totalDrivers,
      trucks: totalTrucks,
      loads: totalLoads,
      successfulPayments,
      failedPayments,
      refunds: refundedTxns.length,
      totalRefunded: refundedTxns.reduce((sum, t) => sum + t.amount, 0),
      totalRevenueCollected: transactions
        .filter((t) => t.status === 'SUCCEEDED')
        .reduce((sum, t) => sum + t.amount, 0),
    },
    integrationsStatus: {
      sqliteDatabase: true,
      stripeBilling: billingStatus.stripeConfigured,
      stripeWebhooks: billingStatus.webhookSecretConfigured,
      smtpEmail: smtpValid,
      googleMaps: mapsValid,
      quickBooks: qbValid,
    },
  });
});


// Super Admin: manually provision a carrier and invite its owner.
adminRouter.post('/carriers', async (req: AuthenticatedRequest, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const companyName = String(body.companyName ?? body.name ?? '').trim();
  const ownerName = String(body.ownerName ?? '').trim();
  const ownerEmail = String(body.ownerEmail ?? body.email ?? '').trim().toLowerCase();

  if (!companyName || companyName.length > 120) {
    res.status(400).json({ error: 'Company name is required and must be 120 characters or fewer.' });
    return;
  }
  if (!ownerName || ownerName.length > 120) {
    res.status(400).json({ error: 'Owner name is required and must be 120 characters or fewer.' });
    return;
  }
  if (ownerEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
    res.status(400).json({ error: 'Enter a valid owner email address.' });
    return;
  }

  const existingUser = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(ownerEmail);
  if (existingUser) {
    res.status(409).json({ error: 'This email already belongs to an existing user.' });
    return;
  }

  const existingInvite = db.prepare(
    "SELECT id FROM invitations WHERE LOWER(email) = ? AND status = 'PENDING' AND expires_at > ?"
  ).get(ownerEmail, new Date().toISOString());

  if (existingInvite) {
    res.status(409).json({ error: 'This email already has a pending invitation.' });
    return;
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const carrierId = 'car-' + crypto.randomUUID();
  const invitationId = 'inv-' + crypto.randomUUID();
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(now.getTime() + 7 * 86400_000).toISOString();

  const optionalText = (value: unknown, max = 160) =>
    typeof value === 'string' ? value.trim().slice(0, max) : '';

  const dotNumber = optionalText(body.dotNumber, 40);
  const mcNumber = optionalText(body.mcNumber, 40);
  const address = optionalText(body.address, 200);
  const city = optionalText(body.city, 100);
  const state = optionalText(body.state, 50).toUpperCase();
  const zip = optionalText(body.zip, 20);
  const phone = optionalText(body.phone, 40);
  const fleetSize = optionalText(body.fleetSize, 80) || '1 Power Unit';
  const businessType = optionalText(body.businessType, 80) || 'OWNER_OPERATOR_FLEET';

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`
      INSERT INTO carriers (
        id, name, dot_number, mc_number, address, city, state, zip, phone, email,
        fleet_size, business_type, plan_id, subscription_status, billing_cycle,
        trial_days_remaining, owner_name, current_period_start, current_period_end,
        equipment_types_json, box_lengths_json, trucking_operation_type, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PER_TRUCK', 'PENDING', 'MONTHLY',
        0, ?, NULL, NULL, '[]', '[]', '', ?)
    `).run(
      carrierId, companyName, dotNumber, mcNumber, address, city, state, zip,
      phone, ownerEmail, fleetSize, businessType, ownerName, nowIso
    );

    db.prepare(`
      INSERT INTO invitations (
        id, carrier_id, email, name, role, portal_role, token,
        invited_by_user_id, status, expires_at, created_at
      ) VALUES (?, ?, ?, ?, 'OWNER', 'OWNER_DASHBOARD', ?, ?, 'PENDING', ?, ?)
    `).run(
      invitationId, carrierId, ownerEmail, ownerName, token,
      req.authUser!.id, expiresAt, nowIso
    );

    recordAuditLog({
      carrierId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'ADMIN_CARRIER_CREATED',
      resourceType: 'CARRIER',
      resourceId: carrierId,
      details: 'Manually provisioned carrier with PENDING PER_TRUCK subscription.',
    });

    recordAuditLog({
      carrierId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'ADMIN_OWNER_INVITATION_CREATED',
      resourceType: 'INVITATION',
      resourceId: invitationId,
      details: 'Created owner dashboard invitation.',
    });

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  const configuredAppUrl = process.env.PUBLIC_APP_URL || process.env.APP_URL;
  const appBaseUrl = (configuredAppUrl || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  const inviteUrl = `${appBaseUrl}/?invite=${encodeURIComponent(token)}`;
  const escapeHtml = (value: string) =>
    value.replace(/[&<>"']/g, (char) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[char] || char);

  const emailResult = await sendTransactionalEmail({
    to: ownerEmail,
    subject: `Your ${companyName} account invitation - HaulPilot 360`,
    text: `Hello ${ownerName},

Your company workspace has been created on HaulPilot 360.

Accept your invitation and set your password using this link:
${inviteUrl}

This invitation expires in 7 days.

HaulPilot 360 Team`,
    html: `<p>Hello ${escapeHtml(ownerName)},</p><p>Your company workspace has been created on HaulPilot 360.</p><p><a href="${escapeHtml(inviteUrl)}">Accept invitation and set your password</a></p><p>This invitation expires in 7 days.</p><p>HaulPilot 360 Team</p>`,
  });

  const carrierRow = db.prepare('SELECT * FROM carriers WHERE id = ?').get(carrierId) as Record<string, any>;

  res.status(201).json({
    carrier: mapCarrierRow(carrierRow),
    invitation: { id: invitationId, email: ownerEmail, expiresAt },
    inviteUrl,
    emailDelivery: {
      smtpConfigured: emailResult.smtpConfigured,
      sent: emailResult.sent,
    },
  });
});
// Super Admin: update carrier-specific branding.
adminRouter.patch('/carriers/:carrierId/branding', (req: AuthenticatedRequest, res: Response) => {
  const { carrierId } = req.params;
  const body = req.body as Record<string, unknown>;

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    res.status(400).json({ error: 'Invalid branding data.' });
    return;
  }

  const updates: string[] = [];
  const values: string[] = [];

  if (Object.prototype.hasOwnProperty.call(body, 'brandName')) {
    if (typeof body.brandName !== 'string' || !body.brandName.trim() || body.brandName.trim().length > 80) {
      res.status(400).json({ error: 'Brand name must contain 1 to 80 characters.' });
      return;
    }
    updates.push('brand_name = ?');
    values.push(body.brandName.trim());
  }

  if (Object.prototype.hasOwnProperty.call(body, 'logoUrl')) {
    if (typeof body.logoUrl !== 'string' || body.logoUrl.length > 2048) {
      res.status(400).json({ error: 'Invalid logo URL.' });
      return;
    }
    const logoUrl = body.logoUrl.trim();
    if (logoUrl && !(/^https:\/\/[^\s]+$/i.test(logoUrl) || (/^\/(?!\/)[^\s]*$/.test(logoUrl)))) {
      res.status(400).json({ error: 'Logo must use HTTPS or a safe relative path.' });
      return;
    }
    updates.push('logo_url = ?');
    values.push(logoUrl);
  }

  for (const field of ['primaryColor', 'accentColor'] as const) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      const color = body[field];
      if (typeof color !== 'string' || !/^#[0-9A-Fa-f]{6}$/.test(color)) {
        res.status(400).json({ error: 'Colors must be valid six-digit hex values.' });
        return;
      }
      updates.push(`${field === 'primaryColor' ? 'primary_color' : 'accent_color'} = ?`);
      values.push(color);
    }
  }

  if (updates.length === 0) {
    res.status(400).json({ error: 'No valid branding fields were provided.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM carriers WHERE id = ?').get(carrierId);
  if (!existing) {
    res.status(404).json({ error: 'Carrier not found.' });
    return;
  }

  db.prepare(`UPDATE carriers SET ${updates.join(', ')} WHERE id = ?`).run(...values, carrierId);

  recordAuditLog({
    carrierId,
    userId: req.authUser?.id,
    userEmail: req.authUser?.email,
    action: 'ADMIN_CARRIER_BRANDING_UPDATED',
    resourceType: 'CARRIER',
    resourceId: carrierId,
    details: `Updated branding fields: ${updates.map((field) => field.split(' = ')[0]).join(', ')}`,
  });

  const updated = db.prepare('SELECT * FROM carriers WHERE id = ?').get(carrierId) as Record<string, any>;
  res.json({ carrier: mapCarrierRow(updated) });
});
adminRouter.patch('/carriers/:carrierId/status', (req: AuthenticatedRequest, res: Response) => {
  const { carrierId } = req.params;
  const { subscriptionStatus, planId } = req.body as { subscriptionStatus?: string; planId?: string };
  const allowedStatuses = ['PENDING', 'ACTIVE', 'PAST_DUE', 'GRACE_PERIOD', 'SUSPENDED', 'EXPIRED', 'CANCELLED', 'LOCKED'];
  const normalizedStatus = subscriptionStatus === undefined ? undefined : String(subscriptionStatus).toUpperCase();

  if (normalizedStatus !== undefined && !allowedStatuses.includes(normalizedStatus)) {
    res.status(400).json({ error: 'Invalid subscription status.' });
    return;
  }
  if (planId !== undefined && planId !== 'PER_TRUCK') {
    res.status(400).json({ error: 'Only the PER_TRUCK billing plan is supported.' });
    return;
  }

  const row = db.prepare('SELECT id FROM carriers WHERE id = ?').get(carrierId);
  if (!row) {
    res.status(404).json({ error: 'Carrier not found.' });
    return;
  }

  if (normalizedStatus !== undefined) {
    db.prepare('UPDATE carriers SET subscription_status = ? WHERE id = ?').run(normalizedStatus, carrierId);
  }
  if (planId) {
    db.prepare('UPDATE carriers SET plan_id = ? WHERE id = ?').run(planId, carrierId);
  }

  recordAuditLog({
    carrierId,
    userId: req.authUser?.id,
    userEmail: req.authUser?.email,
    action: 'ADMIN_CARRIER_UPDATED',
    resourceType: 'CARRIER',
    resourceId: carrierId,
    details: `Updated status=${subscriptionStatus || 'unchanged'} plan=${planId || 'unchanged'}`,
  });

  const updated = db.prepare('SELECT * FROM carriers WHERE id = ?').get(carrierId) as Record<string, any>;
  res.json({ carrier: mapCarrierRow(updated) });
});

adminRouter.put('/plans/:planId', (req: AuthenticatedRequest, res: Response) => {
  const { planId } = req.params;
  const {
    name,
    maxDrivers,
    maxTrucks,
    trailerLimit,
    employeeLimit,
    storageLimitGb,
    stripeMonthlyPriceId,
    description,
    includedFeatures,
  } = req.body as Record<string, any>;

  const existing = db.prepare('SELECT * FROM subscription_plans WHERE id = ?').get(planId) as Record<string, any> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Subscription plan not found.' });
    return;
  }
  if (planId !== 'PER_TRUCK') {
    res.status(400).json({ error: 'Only the PER_TRUCK plan can be managed.' });
    return;
  }

  db.prepare(`
    UPDATE subscription_plans
    SET name = ?, monthly_price = ?, annual_price = ?, max_drivers = ?, max_trucks = ?,
        trailer_limit = ?, employee_limit = ?, storage_limit_gb = ?, trial_period_days = ?,
        custom_pricing = ?, stripe_monthly_price_id = ?, stripe_annual_price_id = ?,
        description = ?, included_features_json = ?
    WHERE id = ?
  `).run(
    name ?? existing.name,
    10,
    0,
    Number(maxDrivers ?? existing.max_drivers),
    Number(maxTrucks ?? existing.max_trucks),
    Number(trailerLimit ?? existing.trailer_limit),
    Number(employeeLimit ?? existing.employee_limit),
    Number(storageLimitGb ?? existing.storage_limit_gb),
    0,
    0,
    stripeMonthlyPriceId !== undefined ? stripeMonthlyPriceId : existing.stripe_monthly_price_id,
    null,
    description ?? existing.description,
    includedFeatures ? JSON.stringify(includedFeatures) : existing.included_features_json,
    planId
  );

  recordAuditLog({
    userId: req.authUser?.id,
    userEmail: req.authUser?.email,
    action: 'ADMIN_PLAN_UPDATED',
    resourceType: 'SUBSCRIPTION_PLAN',
    resourceId: planId,
  });

  res.json({ ok: true });
});

adminRouter.post('/plans', (req: AuthenticatedRequest, res: Response) => {
  res.status(400).json({ error: 'Additional plans are disabled. HaulPilot 360 uses $10 per active truck per month.' });
  return;
  const b = req.body as Record<string, any>;
  const cleanId = String(b.id || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, '_');
  const cleanName = String(b.name || '').trim();
  if (!cleanId || !cleanName) {
    res.status(400).json({ error: 'Plan ID (alphanumeric/underscore) and Name are required.' });
    return;
  }

  const exists = db.prepare('SELECT id FROM subscription_plans WHERE id = ?').get(cleanId);
  if (exists) {
    res.status(409).json({ error: `Subscription plan ${cleanId} already exists.` });
    return;
  }

  db.prepare(`
    INSERT INTO subscription_plans (
      id, name, monthly_price, annual_price, max_drivers, max_trucks,
      trailer_limit, employee_limit, storage_limit_gb, gps_access,
      trial_period_days, custom_pricing, stripe_monthly_price_id, stripe_annual_price_id,
      included_features_json, description, is_popular, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `).run(
    cleanId,
    cleanName,
    Number(b.monthlyPrice || 0),
    Number(b.annualPrice || 0),
    Number(b.maxDrivers || 5),
    Number(b.maxTrucks || 5),
    Number(b.trailerLimit || 10),
    Number(b.employeeLimit || 10),
    Number(b.storageLimitGb || 25),
    b.gpsAccess === false ? 0 : 1,
    Number(b.trialPeriodDays ?? 0),
    b.customPricing ? 1 : 0,
    b.stripeMonthlyPriceId || null,
    b.stripeAnnualPriceId || null,
    JSON.stringify(Array.isArray(b.includedFeatures) ? b.includedFeatures : ['Core Dispatch', 'IFTA & Compliance']),
    String(b.description || `${cleanName} carrier fleet tier`),
    b.isPopular ? 1 : 0
  );

  recordAuditLog({
    userId: req.authUser?.id,
    userEmail: req.authUser?.email,
    action: 'ADMIN_PLAN_CREATED',
    resourceType: 'SUBSCRIPTION_PLAN',
    resourceId: cleanId,
    details: `Created custom tier ${cleanName} ($${Number(b.monthlyPrice || 0)}/mo)`,
  });

  res.status(201).json({ id: cleanId });
});

adminRouter.patch('/plans/:planId/status', (req: AuthenticatedRequest, res: Response) => {
  const { planId } = req.params;
  const { isActive } = req.body as { isActive?: boolean };
  if (typeof isActive !== 'boolean') {
    res.status(400).json({ error: 'isActive must be true or false.' });
    return;
  }
  if (planId !== 'PER_TRUCK' && isActive === true) {
    res.status(400).json({ error: 'Only the PER_TRUCK plan can be activated.' });
    return;
  }
  if (planId === 'PER_TRUCK' && isActive === false) {
    res.status(400).json({ error: 'The PER_TRUCK plan cannot be deactivated.' });
    return;
  }
  const result = db.prepare('UPDATE subscription_plans SET is_active = ? WHERE id = ?').run(isActive ? 1 : 0, planId);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Subscription plan not found.' });
    return;
  }
  recordAuditLog({
    userId: req.authUser?.id,
    userEmail: req.authUser?.email,
    action: isActive ? 'ADMIN_PLAN_ACTIVATED' : 'ADMIN_PLAN_DEACTIVATED',
    resourceType: 'SUBSCRIPTION_PLAN',
    resourceId: planId,
  });
  res.json({ ok: true, isActive: Boolean(isActive) });
});

adminRouter.get('/users', (_req: AuthenticatedRequest, res: Response) => {
  const users = db
    .prepare(`
      SELECT u.id, u.carrier_id, u.name, u.email, u.role, u.portal_role, u.email_verified, u.is_active, u.created_at, u.last_login,
             c.name AS carrier_name
      FROM users u
      LEFT JOIN carriers c ON u.carrier_id = c.id
      ORDER BY u.created_at DESC
    `)
    .all()
    .map((u: any) => ({
      id: u.id,
      carrierId: u.carrier_id || null,
      carrierName: u.carrier_name || (u.role === 'SUPER_ADMIN' ? 'Platform Governance' : 'Unassigned'),
      name: u.name,
      email: u.email,
      role: u.role,
      portalRole: u.portal_role,
      emailVerified: Boolean(u.email_verified),
      isActive: Boolean(u.is_active),
      createdAt: u.created_at,
      lastLogin: u.last_login || undefined,
    }));
  res.json({ users });
});

adminRouter.patch('/users/:userId', (req: AuthenticatedRequest, res: Response) => {
  const { userId } = req.params;
  const { isActive, role } = req.body as { isActive?: boolean; role?: string };
  if (isActive !== undefined && typeof isActive !== 'boolean') {
    res.status(400).json({ error: 'isActive must be true or false.' });
    return;
  }
  const target = db.prepare('SELECT id, role, is_active, carrier_id FROM users WHERE id = ?').get(userId) as
    | { id: string; role: string; is_active: number; carrier_id: string | null }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'User account not found.' });
    return;
  }

  const allowedRoles = ['SUPER_ADMIN', 'OWNER', 'DISPATCHER', 'DRIVER', 'STAFF'];
  const normalizedRole = role === undefined ? undefined : String(role).toUpperCase();
  if (normalizedRole !== undefined && !allowedRoles.includes(normalizedRole)) {
    res.status(400).json({ error: 'Invalid user role.' });
    return;
  }

  if (userId === req.authUser?.id && (isActive === false || (normalizedRole !== undefined && normalizedRole !== 'SUPER_ADMIN'))) {
    res.status(400).json({ error: 'You cannot deactivate or demote your own Super Admin account.' });
    return;
  }

  if (target.role === 'SUPER_ADMIN' && (isActive === false || (normalizedRole !== undefined && normalizedRole !== 'SUPER_ADMIN'))) {
    const activeAdmins = (
      db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'SUPER_ADMIN' AND is_active = 1").get() as { c: number }
    ).c;
    if (activeAdmins <= 1) {
      res.status(400).json({ error: 'Cannot deactivate or demote the sole active Super Admin account.' });
      return;
    }
  }

  const nextActive = isActive !== undefined ? (isActive ? 1 : 0) : target.is_active;
  const nextRole = normalizedRole ?? target.role;
  const shouldRevokeSessions = nextActive === 0 || nextRole !== target.role;

  db.prepare(
    'UPDATE users SET is_active = ?, role = ?, token_version = COALESCE(token_version, 1) + ? WHERE id = ?'
  ).run(nextActive, nextRole, shouldRevokeSessions ? 1 : 0, userId);

  recordAuditLog({
    carrierId: target.carrier_id,
    userId: req.authUser?.id,
    userEmail: req.authUser?.email,
    action: 'ADMIN_USER_UPDATED',
    resourceType: 'USER',
    resourceId: userId,
    details: `role=${nextRole}, isActive=${Boolean(nextActive)}`,
  });

  res.json({ ok: true });
});

adminRouter.post('/discounts', (req: AuthenticatedRequest, res: Response) => {
  const { code, percentOff, maxUses, expiresAt } = req.body as {
    code?: string;
    percentOff?: number;
    maxUses?: number;
    expiresAt?: string;
  };
  const cleanCode = String(code || '').trim().toUpperCase();
  const pct = Number(percentOff || 0);
  if (!cleanCode || pct <= 0 || pct > 100) {
    res.status(400).json({ error: 'Valid promo code and percentOff (1-100) are required.' });
    return;
  }

  const id = 'dsc-' + crypto.randomUUID();
  const nowIso = new Date().toISOString();
  try {
    db.prepare(`
      INSERT INTO discount_codes (id, code, percent_off, max_uses, used_count, active, expires_at, created_at)
      VALUES (?, ?, ?, ?, 0, 1, ?, ?)
    `).run(id, cleanCode, pct, Number(maxUses || 100), expiresAt || null, nowIso);
  } catch {
    res.status(409).json({ error: 'Discount code already exists.' });
    return;
  }

  recordAuditLog({
    userId: req.authUser?.id,
    userEmail: req.authUser?.email,
    action: 'DISCOUNT_CODE_CREATED',
    resourceType: 'DISCOUNT',
    resourceId: cleanCode,
  });

  res.status(201).json({
    discount: {
      id,
      code: cleanCode,
      percentOff: pct,
      maxUses: Number(maxUses || 100),
      usedCount: 0,
      active: true,
      expiresAt: expiresAt || undefined,
      createdAt: nowIso,
    },
  });
});

adminRouter.patch('/discounts/:id', (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { active } = req.body as { active?: boolean };
  if (typeof active !== 'boolean') {
    res.status(400).json({ error: 'active must be true or false.' });
    return;
  }
  const result = db.prepare('UPDATE discount_codes SET active = ? WHERE id = ?').run(active ? 1 : 0, id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Discount code not found.' });
    return;
  }
  res.json({ ok: true });
});

adminRouter.put('/cms', (req: AuthenticatedRequest, res: Response) => {
  const existingRow = db.prepare('SELECT value_json FROM cms_config WHERE key = ?').get('platform') as
    | { value_json: string }
    | undefined;
  const existing = existingRow ? safeParse<Record<string, any>>(existingRow.value_json, {}) : {};
  const merged = { ...existing, ...req.body };
  db.prepare('INSERT OR REPLACE INTO cms_config (key, value_json) VALUES (?, ?)').run(
    'platform',
    JSON.stringify(merged)
  );
  recordAuditLog({
    userId: req.authUser?.id,
    userEmail: req.authUser?.email,
    action: 'ADMIN_CMS_UPDATED',
    resourceType: 'CMS_CONFIG',
    resourceId: 'platform',
  });
  res.json({ cmsConfig: merged });
});

adminRouter.get('/backup', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const info = await createDatabaseBackup();
    recordAuditLog({
      userId: req.authUser?.id,
      userEmail: req.authUser?.email,
      action: 'DATABASE_BACKUP_DOWNLOADED',
      resourceType: 'DATABASE',
      resourceId: info.fileName,
      details: `SQLite backup created (${info.sizeBytes} bytes)`,
    });
    res.download(info.filePath, info.fileName);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Database backup failed.' });
  }
});



adminRouter.get('/document-storage-cleanup', (req: AuthenticatedRequest, res: Response) => {
  const requestedStatus = typeof req.query.status === 'string'
    ? req.query.status.trim().toUpperCase()
    : '';

  const allowedStatuses = new Set(['PENDING', 'PROCESSING', 'FAILED']);
  if (requestedStatus && !allowedStatuses.has(requestedStatus)) {
    res.status(400).json({ error: 'Invalid cleanup status filter.' });
    return;
  }

  const summaryRows = db.prepare(`
    SELECT status, COUNT(*) AS count
    FROM document_storage_cleanup
    GROUP BY status
  `).all() as Array<{ status: string; count: number }>;

  const summary = {
    PENDING: 0,
    PROCESSING: 0,
    FAILED: 0,
  };

  for (const row of summaryRows) {
    if (row.status in summary) {
      summary[row.status as keyof typeof summary] = Number(row.count);
    }
  }

  const items = requestedStatus
    ? db.prepare(`
        SELECT q.id, q.carrier_id, c.name AS carrier_name,
          q.storage_key, q.status, q.attempts, q.next_attempt_at,
          q.lease_until, q.last_error, q.created_at, q.updated_at
        FROM document_storage_cleanup q
        LEFT JOIN carriers c ON c.id = q.carrier_id
        WHERE q.status = ?
        ORDER BY q.created_at ASC
        LIMIT 100
      `).all(requestedStatus)
    : db.prepare(`
        SELECT q.id, q.carrier_id, c.name AS carrier_name,
          q.storage_key, q.status, q.attempts, q.next_attempt_at,
          q.lease_until, q.last_error, q.created_at, q.updated_at
        FROM document_storage_cleanup q
        LEFT JOIN carriers c ON c.id = q.carrier_id
        ORDER BY q.created_at ASC
        LIMIT 100
      `).all();

  res.json({ summary, items });
});

adminRouter.post('/document-storage-cleanup/:id/retry', async (
  req: AuthenticatedRequest,
  res: Response
) => {
  const cleanupId = String(req.params.id || '').trim();

  if (!cleanupId || cleanupId.length > 200) {
    res.status(400).json({ error: 'Invalid cleanup record ID.' });
    return;
  }

  const existing = db.prepare(`
    SELECT id, carrier_id, status
    FROM document_storage_cleanup
    WHERE id = ?
  `).get(cleanupId) as
    | { id: string; carrier_id: string; status: string }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Cleanup record not found.' });
    return;
  }

  if (existing.status !== 'FAILED') {
    res.status(409).json({ error: 'Only failed cleanup records can be retried.' });
    return;
  }

  const nowIso = new Date().toISOString();

  const updated = db.prepare(`
    UPDATE document_storage_cleanup
    SET status = 'PENDING',
        attempts = 0,
        next_attempt_at = ?,
        lease_until = NULL,
        last_error = '',
        updated_at = ?
    WHERE id = ? AND status = 'FAILED'
  `).run(nowIso, nowIso, cleanupId);

  if (Number(updated.changes) !== 1) {
    res.status(409).json({ error: 'Cleanup record changed. Refresh and try again.' });
    return;
  }

  recordAuditLog({
    carrierId: existing.carrier_id,
    userId: req.authUser?.id,
    userEmail: req.authUser?.email,
    action: 'DOCUMENT_STORAGE_CLEANUP_RETRIED',
    resourceType: 'DOCUMENT_STORAGE_CLEANUP',
    resourceId: cleanupId,
    details: 'Super Admin manually reset a failed document storage cleanup for retry.',
  });

  const result = await processPendingDocumentStorageCleanup(
    () => {
      const storage = getDocumentStorage();
      return storage ? { delete: (key: string) => storage.delete(key) } : null;
    },
    { limit: 1, carrierId: existing.carrier_id }
  );

  res.json({ ok: true, result });
});

adminRouter.post('/reset-clean', (req: AuthenticatedRequest, res: Response) => {
  resetOperationalDataClean();
  recordAuditLog({
    userId: req.authUser?.id,
    userEmail: req.authUser?.email,
    action: 'ADMIN_CLEAN_RESET_EXECUTED',
    resourceType: 'DATABASE',
    details: 'Cleared all operational records and non-admin workspaces; sequences reset to 0001.',
  });
  res.json({ ok: true });
});
