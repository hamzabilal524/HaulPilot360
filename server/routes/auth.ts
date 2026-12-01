import crypto from 'node:crypto';
import express from 'express';
import type { Request, Response } from 'express';
import { db, nextSequenceId } from '../db.ts';
import {
  clearSessionCookie,
  getAuthUserFromRequest,
  getEffectiveCarrierId,
  hashPassword,
  rateLimitAuth,
  recordAuditLog,
  requireAuth,
  requireRoles,
  setSessionCookie,
  verifyPassword,
} from '../auth.ts';
import type { AuthenticatedRequest } from '../auth.ts';
import { sendTransactionalEmail } from '../email.ts';

export const authRouter = express.Router();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isPlaceholderEnvValue(raw: string | undefined): boolean {
  const v = raw?.trim() || '';
  return !v || /^MY_[A-Z0-9_]+$/i.test(v);
}

function getConfiguredSuperAdminEmail(): string | null {
  const raw = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase() || '';
  if (isPlaceholderEnvValue(raw) || !EMAIL_REGEX.test(raw)) {
    return null;
  }
  return raw;
}

function getConfiguredAdminSetupKey(): string | null {
  const raw = process.env.ADMIN_SETUP_KEY?.trim() || '';
  if (isPlaceholderEnvValue(raw)) {
    return null;
  }
  return raw;
}

const PRODUCTION_EPHEMERAL_SETUP_KEY =
  process.env.NODE_ENV === 'production' && !getConfiguredAdminSetupKey() && !getConfiguredSuperAdminEmail()
    ? crypto.randomBytes(16).toString('hex')
    : null;

if (PRODUCTION_EPHEMERAL_SETUP_KEY) {
  console.info(
    `[HaulPilot Security] Production Super Admin one-time setup key: ${PRODUCTION_EPHEMERAL_SETUP_KEY}`
  );
}

function getEffectiveAdminSetupKey(): string | null {
  return getConfiguredAdminSetupKey() || PRODUCTION_EPHEMERAL_SETUP_KEY;
}

function validateStrongPassword(password: string): string | null {
  if (!password || password.length < 8) {
    return 'Password must be at least 8 characters.';
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password)) {
    return 'Password must contain uppercase, lowercase, and at least one number or special character.';
  }
  return null;
}

export function mapCarrierRow(row: Record<string, any>) {
  return {
    id: row.id,
    name: row.name,
    dotNumber: row.dot_number || '',
    mcNumber: row.mc_number || '',
    address: row.address || '',
    city: row.city || '',
    state: row.state || '',
    zip: row.zip || '',
    phone: row.phone || '',
    email: row.email || '',
    fleetSize: row.fleet_size || '1 Power Unit',
    businessType: row.business_type || 'OWNER_OPERATOR_FLEET',
    planId: row.plan_id || 'FREE_TRIAL',
    subscriptionStatus: row.subscription_status || 'TRIALING',
    billingCycle: row.billing_cycle || 'MONTHLY',
    trialDaysRemaining: Number(row.trial_days_remaining ?? 14),
    ownerName: row.owner_name || '',
    createdAt: row.created_at,
    subscriptionId: row.subscription_id || undefined,
    stripeCustomerId: row.stripe_customer_id || undefined,
    currentPeriodStart: row.current_period_start || undefined,
    currentPeriodEnd: row.current_period_end || undefined,
    cancelAtPeriodEnd: Boolean(row.cancel_at_period_end),
    equipmentTypes: safeJsonParse(row.equipment_types_json, []),
    boxLengthsFeet: safeJsonParse(row.box_lengths_json, []),
    truckingOperationType: row.trucking_operation_type || '',
    paymentMethod: row.payment_method_json ? safeJsonParse(row.payment_method_json, null) : null,
  };
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function issueEmailToken(userId: string, purpose: 'VERIFY_EMAIL' | 'RESET_PASSWORD'): string {
  const code = String(crypto.randomInt(100000, 999999));
  const expiresAt = new Date(Date.now() + 1000 * 60 * 30).toISOString();
  db.prepare(`
    INSERT OR REPLACE INTO email_tokens (token, user_id, purpose, expires_at, used_at)
    VALUES (?, ?, ?, ?, NULL)
  `).run(`${purpose}:${userId}:${code}`, userId, purpose, expiresAt);
  return code;
}

function maskEmailAddress(rawEmail: string | undefined | null): string | null {
  const email = rawEmail?.trim().toLowerCase();
  if (!email || !email.includes('@')) return null;
  const [local, domain] = email.split('@');
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}${'*'.repeat(Math.max(2, local.length - prefix.length))}@${domain}`;
}

authRouter.get('/me', (req: Request, res: Response) => {
  const user = getAuthUserFromRequest(req);
  const adminCount = (db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'SUPER_ADMIN'").get() as { count: number })
    .count;
  const adminBootstrapRequiresKey = Boolean(getEffectiveAdminSetupKey());
  const configuredAdminEmail = getConfiguredSuperAdminEmail();
  const adminEmailLocked = Boolean(configuredAdminEmail);
  const adminEmailHint = maskEmailAddress(configuredAdminEmail);

  if (!user) {
    res.json({
      user: null,
      carrier: null,
      superAdminExists: adminCount > 0,
      adminBootstrapRequiresKey,
      adminEmailLocked,
      adminEmailHint,
    });
    return;
  }

  let carrier = null;
  if (user.carrierId) {
    const cRow = db.prepare('SELECT * FROM carriers WHERE id = ?').get(user.carrierId) as Record<string, any> | undefined;
    if (cRow) carrier = mapCarrierRow(cRow);
  }

  res.json({
    user,
    carrier,
    superAdminExists: adminCount > 0,
    adminBootstrapRequiresKey,
    adminEmailLocked,
    adminEmailHint,
  });
});

authRouter.post('/bootstrap-admin', rateLimitAuth(60_000, 10), (req: Request, res: Response) => {
  const adminCount = (db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'SUPER_ADMIN'").get() as { count: number })
    .count;
  if (adminCount > 0) {
    res.status(403).json({ error: 'A Super Admin account already exists.' });
    return;
  }

  const { name, email, password, setupKey } = req.body as {
    name?: string;
    email?: string;
    password?: string;
    setupKey?: string;
  };
  const cleanEmail = email?.trim().toLowerCase() || '';
  if (!name?.trim() || !EMAIL_REGEX.test(cleanEmail)) {
    res.status(400).json({ error: 'Administrator name and valid email are required.' });
    return;
  }
  const pwErr = validateStrongPassword(String(password || ''));
  if (pwErr) {
    res.status(400).json({ error: pwErr });
    return;
  }

  const requiredEmail = getConfiguredSuperAdminEmail();
  if (requiredEmail && cleanEmail !== requiredEmail) {
    const hint = maskEmailAddress(requiredEmail);
    res.status(403).json({
      error: `Admin email does not match the authorized SUPER_ADMIN_EMAIL configuration (${hint || 'configured address'}). Sign in with that address or update SUPER_ADMIN_EMAIL.`,
    });
    return;
  }

  const expectedKey = getEffectiveAdminSetupKey();
  if (expectedKey) {
    const provided = Buffer.from(String(setupKey || '').trim());
    const expected = Buffer.from(expectedKey);
    if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) {
      res.status(403).json({
        error: 'Valid Admin Setup Verification Key (ADMIN_SETUP_KEY) is required to initialize the Super Admin.',
      });
      return;
    }
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (existing) {
    res.status(409).json({ error: 'Email is already registered.' });
    return;
  }

  const userId = 'usr-' + crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO users (id, carrier_id, name, email, password_hash, role, portal_role, email_verified, is_active, created_at, last_login)
    VALUES (?, NULL, ?, ?, ?, 'SUPER_ADMIN', 'SUPER_ADMIN', 1, 1, ?, ?)
  `).run(userId, name.trim(), cleanEmail, hashPassword(String(password)), now, now);

  const sessionToken = setSessionCookie(req, res, { uid: userId, role: 'SUPER_ADMIN', cid: null, tv: 1 });
  recordAuditLog({
    userId,
    userEmail: cleanEmail,
    action: 'SUPER_ADMIN_BOOTSTRAPPED',
    resourceType: 'USER',
    resourceId: userId,
  });

  res.status(201).json({
    sessionToken,
    user: {
      id: userId,
      name: name.trim(),
      email: cleanEmail,
      role: 'SUPER_ADMIN',
      portalRole: 'SUPER_ADMIN',
      carrierId: null,
      emailVerified: true,
      isActive: true,
      createdAt: now,
    },
  });
});

authRouter.post('/register', rateLimitAuth(60_000, 15), async (req: Request, res: Response) => {
  const {
    accountType,
    ownerName,
    email,
    password,
    phone,
    companyName,
    dotNumber,
    mcNumber,
    address,
    city,
    state,
    zip,
    fleetSize,
    businessType,
    truckingOperationType,
    equipmentTypes,
    boxLengthsFeet,
    planId,
    billingCycle,
  } = req.body as Record<string, any>;

  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(ownerName || '').trim();
  const cleanCompany = String(companyName || (accountType === 'INDIVIDUAL_DRIVER' ? `${cleanName} Trucking` : '')).trim();
  const rawPassword = String(password || '');

  if (!cleanName || !cleanEmail.includes('@')) {
    res.status(400).json({ error: 'Full name and valid email address are required.' });
    return;
  }
  const pwErr = validateStrongPassword(rawPassword);
  if (pwErr) {
    res.status(400).json({ error: pwErr });
    return;
  }
  if (!cleanCompany) {
    res.status(400).json({ error: 'Company or workspace name is required.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const selectedPlanId = String(planId || 'FREE_TRIAL');
  const planRow = db.prepare('SELECT * FROM subscription_plans WHERE id = ?').get(selectedPlanId) as
    | Record<string, any>
    | undefined;
  const effectivePlanId = planRow ? planRow.id : 'FREE_TRIAL';
  const cycle = billingCycle === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY';
  const isFreeOrTrial = effectivePlanId === 'FREE_TRIAL' || Number(planRow?.monthly_price ?? 0) === 0;
  const trialDays = Number(planRow?.trial_period_days ?? 14);
  const initialStatus = isFreeOrTrial ? 'TRIALING' : 'PENDING';

  const carrierId = 'car-' + crypto.randomUUID();
  const userId = 'usr-' + crypto.randomUUID();
  const now = new Date();
  const nowIso = now.toISOString();
  const periodEnd = new Date(now.getTime() + trialDays * 86400_000).toISOString();
  const userRole = accountType === 'INDIVIDUAL_DRIVER' ? 'OWNER' : 'OWNER';
  const portalRole = accountType === 'INDIVIDUAL_DRIVER' ? 'OWNER_OPERATOR' : 'OWNER_DASHBOARD';

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`
      INSERT INTO carriers (
        id, name, dot_number, mc_number, address, city, state, zip, phone, email,
        fleet_size, business_type, plan_id, subscription_status, billing_cycle,
        trial_days_remaining, owner_name, current_period_start, current_period_end,
        equipment_types_json, box_lengths_json, trucking_operation_type, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      carrierId,
      cleanCompany,
      String(dotNumber || '').trim(),
      String(mcNumber || '').trim(),
      String(address || '').trim(),
      String(city || '').trim(),
      String(state || '').trim().toUpperCase(),
      String(zip || '').trim(),
      String(phone || '').trim(),
      cleanEmail,
      String(fleetSize || '1 Power Unit'),
      String(businessType || 'OWNER_OPERATOR_FLEET'),
      effectivePlanId,
      initialStatus,
      cycle,
      isFreeOrTrial ? trialDays : 0,
      cleanName,
      nowIso,
      periodEnd,
      JSON.stringify(Array.isArray(equipmentTypes) ? equipmentTypes : ['53_DRY_VAN']),
      JSON.stringify(Array.isArray(boxLengthsFeet) ? boxLengthsFeet : []),
      String(truckingOperationType || 'Interstate Freight Operations'),
      nowIso
    );

    db.prepare(`
      INSERT INTO users (
        id, carrier_id, name, email, password_hash, role, portal_role,
        email_verified, is_active, created_at, last_login
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)
    `).run(userId, carrierId, cleanName, cleanEmail, hashPassword(rawPassword), userRole, portalRole, nowIso, nowIso);

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Registration failed.' });
    return;
  }

  const verificationCode = issueEmailToken(userId, 'VERIFY_EMAIL');
  const delivery = await sendTransactionalEmail({
    to: cleanEmail,
    subject: 'Verify your HaulPilot 360 account',
    text: `Welcome to HaulPilot 360, ${cleanName}!\n\nYour email verification code is: ${verificationCode}\nThis code expires in 30 minutes.`,
    html: `<p>Welcome to <strong>HaulPilot 360</strong>, ${cleanName}!</p><p>Your email verification code is: <strong style="font-size:20px;letter-spacing:2px;">${verificationCode}</strong></p><p>This code expires in 30 minutes.</p>`,
  });
  const allowDevFallback = !delivery.sent && process.env.NODE_ENV !== 'production';

  const sessionToken = setSessionCookie(req, res, { uid: userId, role: userRole, cid: carrierId, tv: 1 });
  recordAuditLog({
    carrierId,
    userId,
    userEmail: cleanEmail,
    action: 'CARRIER_REGISTERED',
    resourceType: 'CARRIER',
    resourceId: carrierId,
    details: `Registered workspace "${cleanCompany}" on ${effectivePlanId} (${initialStatus})`,
  });

  const carrierRow = db.prepare('SELECT * FROM carriers WHERE id = ?').get(carrierId) as Record<string, any>;
  res.status(201).json({
    sessionToken,
    user: {
      id: userId,
      name: cleanName,
      email: cleanEmail,
      role: userRole,
      portalRole,
      carrierId,
      emailVerified: false,
      isActive: true,
      createdAt: nowIso,
    },
    carrier: mapCarrierRow(carrierRow),
    emailDelivery: {
      smtpConfigured: delivery.smtpConfigured,
      sent: delivery.sent,
      deliveryError: delivery.error,
      devVerificationCode: allowDevFallback ? verificationCode : undefined,
      message: delivery.sent
        ? `Verification code sent to ${cleanEmail}.`
        : delivery.smtpConfigured
        ? `SMTP delivery unavailable (${delivery.error || 'connection error'}).${allowDevFallback ? ' Use the fallback verification code shown below.' : ''}`
        : allowDevFallback
        ? 'SMTP not configured on this server. Use the verification code shown below to confirm your email.'
        : 'SMTP email service is not configured on the server. Your workspace session is active; configure SMTP_URL to send email verification codes.',
    },
  });
});

authRouter.post('/login', rateLimitAuth(60_000, 20), (req: Request, res: Response) => {
  const { email, password, portalType } = req.body as {
    email?: string;
    password?: string;
    portalType?: 'SUPER_ADMIN' | 'OWNER' | 'DISPATCHER' | 'DRIVER' | 'ANY';
  };
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawPassword = String(password || '');

  if (!cleanEmail || !rawPassword) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail) as Record<string, any> | undefined;
  if (!userRow || !verifyPassword(rawPassword, userRow.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (!userRow.is_active) {
    res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
    return;
  }

  const requestedPortal = portalType && portalType !== 'ANY' ? String(portalType).toUpperCase() : null;
  if (requestedPortal) {
    const role = String(userRow.role || '').toUpperCase();
    const allowedMap: Record<string, string[]> = {
      SUPER_ADMIN: ['SUPER_ADMIN'],
      OWNER: ['OWNER', 'STAFF'],
      DISPATCHER: ['DISPATCHER', 'OWNER', 'STAFF'],
      DRIVER: ['DRIVER', 'OWNER'],
    };
    const allowedRoles = allowedMap[requestedPortal];
    if (allowedRoles && !allowedRoles.includes(role)) {
      const friendlyRole =
        role === 'SUPER_ADMIN'
          ? 'Super Admin'
          : role === 'OWNER'
          ? 'Carrier Owner'
          : role === 'DISPATCHER'
          ? 'Dispatcher'
          : role === 'DRIVER'
          ? 'Driver'
          : 'Carrier Staff';
      res.status(403).json({
        error: `This account is registered as "${friendlyRole}" and cannot sign in under the ${requestedPortal.replace('_', ' ')} portal tab. Select the ${friendlyRole} tab instead.`,
      });
      return;
    }
  }

  const nowIso = new Date().toISOString();
  db.prepare('UPDATE users SET last_login = ? WHERE id = ?').run(nowIso, userRow.id);
  const sessionToken = setSessionCookie(req, res, {
    uid: userRow.id,
    role: userRow.role,
    cid: userRow.carrier_id || null,
    tv: Number(userRow.token_version ?? 1),
  });

  recordAuditLog({
    carrierId: userRow.carrier_id || null,
    userId: userRow.id,
    userEmail: userRow.email,
    action: 'USER_LOGIN',
    resourceType: 'USER',
    resourceId: userRow.id,
  });

  let carrier = null;
  if (userRow.carrier_id) {
    const cRow = db.prepare('SELECT * FROM carriers WHERE id = ?').get(userRow.carrier_id) as Record<string, any> | undefined;
    if (cRow) carrier = mapCarrierRow(cRow);
  }

  res.json({
    sessionToken,
    user: {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      role: userRow.role,
      portalRole: userRow.portal_role,
      carrierId: userRow.carrier_id || null,
      emailVerified: Boolean(userRow.email_verified),
      isActive: Boolean(userRow.is_active),
      createdAt: userRow.created_at,
      lastLogin: nowIso,
    },
    carrier,
  });
});

authRouter.post('/logout', (req: Request, res: Response) => {
  const user = getAuthUserFromRequest(req);
  clearSessionCookie(req, res);
  if (user) {
    recordAuditLog({
      carrierId: user.carrierId,
      userId: user.id,
      userEmail: user.email,
      action: 'USER_LOGOUT',
      resourceType: 'USER',
      resourceId: user.id,
    });
  }
  res.json({ ok: true });
});

authRouter.post('/verify-email', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { code } = req.body as { code?: string };
  const cleanCode = String(code || '').trim();
  const userId = req.authUser!.id;
  const tokenKey = `VERIFY_EMAIL:${userId}:${cleanCode}`;

  const row = db
    .prepare('SELECT token, expires_at, used_at FROM email_tokens WHERE token = ? AND user_id = ?')
    .get(tokenKey, userId) as { token: string; expires_at: string; used_at: string | null } | undefined;

  if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'Verification code is invalid or expired.' });
    return;
  }

  const nowIso = new Date().toISOString();
  db.prepare('UPDATE email_tokens SET used_at = ? WHERE token = ?').run(nowIso, tokenKey);
  db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(userId);
  recordAuditLog({
    carrierId: req.authUser?.carrierId,
    userId,
    userEmail: req.authUser?.email,
    action: 'EMAIL_VERIFIED',
    resourceType: 'USER',
    resourceId: userId,
  });

  res.json({ ok: true, emailVerified: true });
});

authRouter.post('/resend-verification', requireAuth, rateLimitAuth(60_000, 5), async (req: AuthenticatedRequest, res: Response) => {
  const code = issueEmailToken(req.authUser!.id, 'VERIFY_EMAIL');
  const delivery = await sendTransactionalEmail({
    to: req.authUser!.email,
    subject: 'Your HaulPilot 360 verification code',
    text: `Your email verification code is: ${code}\nThis code expires in 30 minutes.`,
    html: `<p>Your HaulPilot 360 verification code is: <strong style="font-size:20px;letter-spacing:2px;">${code}</strong></p><p>This code expires in 30 minutes.</p>`,
  });
  const allowDevFallback = !delivery.sent && process.env.NODE_ENV !== 'production';
  res.json({
    ok: true,
    smtpConfigured: delivery.smtpConfigured,
    sent: delivery.sent,
    deliveryError: delivery.error,
    devVerificationCode: allowDevFallback ? code : undefined,
    message: delivery.sent
      ? `Verification code sent to ${req.authUser!.email}.`
      : delivery.smtpConfigured
      ? `SMTP delivery unavailable (${delivery.error || 'connection error'}).${allowDevFallback ? ' Enter the fallback code shown below.' : ''}`
      : allowDevFallback
      ? 'SMTP not configured on server; enter the code shown below to complete verification.'
      : 'SMTP email service is not configured on the server; configure SMTP_URL to deliver verification codes.',
  });
});

authRouter.post('/request-reset', rateLimitAuth(60_000, 10), async (req: Request, res: Response) => {
  const cleanEmail = String((req.body as { email?: string }).email || '').trim().toLowerCase();
  const user = db.prepare('SELECT id, email FROM users WHERE email = ?').get(cleanEmail) as
    | { id: string; email: string }
    | undefined;

  const smtpConfigured = Boolean(process.env.SMTP_URL?.trim());
  if (!user) {
    res.json({
      ok: true,
      smtpConfigured,
      message: 'If an account matches that email, password reset instructions have been issued.',
    });
    return;
  }

  const code = issueEmailToken(user.id, 'RESET_PASSWORD');
  const delivery = await sendTransactionalEmail({
    to: user.email,
    subject: 'HaulPilot 360 Password Reset Code',
    text: `Your password reset code is: ${code}\nThis code expires in 30 minutes.`,
    html: `<p>Your HaulPilot 360 password reset code is: <strong style="font-size:20px;letter-spacing:2px;">${code}</strong></p><p>This code expires in 30 minutes.</p>`,
  });
  const allowDevFallback = !delivery.sent && process.env.NODE_ENV !== 'production';
  res.json({
    ok: true,
    smtpConfigured: delivery.smtpConfigured,
    sent: delivery.sent,
    deliveryError: delivery.error,
    devResetCode: allowDevFallback ? code : undefined,
    message: delivery.sent
      ? 'Password reset code sent to your email.'
      : delivery.smtpConfigured
      ? `SMTP delivery unavailable (${delivery.error || 'connection error'}).${allowDevFallback ? ' Use the fallback reset code below.' : ''}`
      : 'SMTP not configured on server. Use the generated reset code below to set a new password.',
  });
});

authRouter.post('/reset-password', rateLimitAuth(60_000, 10), (req: Request, res: Response) => {
  const { email, code, newPassword } = req.body as { email?: string; code?: string; newPassword?: string };
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanCode = String(code || '').trim();
  if (!cleanEmail || !cleanCode) {
    res.status(400).json({ error: 'Email and reset code are required.' });
    return;
  }
  const pwErr = validateStrongPassword(String(newPassword || ''));
  if (pwErr) {
    res.status(400).json({ error: pwErr });
    return;
  }

  const user = db.prepare('SELECT id, carrier_id FROM users WHERE email = ?').get(cleanEmail) as
    | { id: string; carrier_id: string | null }
    | undefined;
  if (!user) {
    res.status(400).json({ error: 'Invalid reset request.' });
    return;
  }

  const tokenKey = `RESET_PASSWORD:${user.id}:${cleanCode}`;
  const row = db.prepare('SELECT expires_at, used_at FROM email_tokens WHERE token = ?').get(tokenKey) as
    | { expires_at: string; used_at: string | null }
    | undefined;

  if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'Reset code is invalid or expired.' });
    return;
  }

  const nowIso = new Date().toISOString();
  db.prepare('UPDATE email_tokens SET used_at = ? WHERE token = ?').run(nowIso, tokenKey);
  db.prepare('UPDATE users SET password_hash = ?, token_version = COALESCE(token_version, 1) + 1 WHERE id = ?').run(
    hashPassword(String(newPassword)),
    user.id
  );

  recordAuditLog({
    carrierId: user.carrier_id,
    userId: user.id,
    userEmail: cleanEmail,
    action: 'PASSWORD_RESET_COMPLETED',
    resourceType: 'USER',
    resourceId: user.id,
  });

  res.json({ ok: true });
});

authRouter.post('/change-password', requireAuth, rateLimitAuth(60_000, 15), (req: AuthenticatedRequest, res: Response) => {
  const { currentPassword, newPassword } = req.body as { currentPassword?: string; newPassword?: string };
  if (!currentPassword || !newPassword) {
    res.status(400).json({ error: 'Current password and new password are required.' });
    return;
  }

  const userRow = db
    .prepare('SELECT id, carrier_id, email, role, password_hash, token_version FROM users WHERE id = ?')
    .get(req.authUser!.id) as
    | { id: string; carrier_id: string | null; email: string; role: string; password_hash: string; token_version?: number }
    | undefined;
  if (!userRow || !verifyPassword(String(currentPassword), userRow.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  const pwErr = validateStrongPassword(String(newPassword));
  if (pwErr) {
    res.status(400).json({ error: pwErr });
    return;
  }

  const nextTv = Number(userRow.token_version ?? 1) + 1;
  db.prepare('UPDATE users SET password_hash = ?, token_version = ? WHERE id = ?').run(
    hashPassword(String(newPassword)),
    nextTv,
    userRow.id
  );
  const sessionToken = setSessionCookie(req, res, {
    uid: userRow.id,
    role: userRow.role,
    cid: userRow.carrier_id || null,
    tv: nextTv,
  });
  recordAuditLog({
    carrierId: userRow.carrier_id,
    userId: userRow.id,
    userEmail: userRow.email,
    action: 'PASSWORD_CHANGED',
    resourceType: 'USER',
    resourceId: userRow.id,
  });

  res.json({ ok: true, sessionToken });
});

authRouter.patch('/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { name, portalRole } = req.body as { name?: string; portalRole?: string };
  if (name && name.trim()) {
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name.trim(), req.authUser!.id);
  }
  if (portalRole && portalRole.trim()) {
    db.prepare('UPDATE users SET portal_role = ? WHERE id = ?').run(portalRole.trim(), req.authUser!.id);
  }
  res.json({ ok: true });
});

// Team RBAC Management within Carrier Workspace
authRouter.get('/team', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) {
    res.json({ members: [], invitations: [] });
    return;
  }
  const members = db
    .prepare(
      'SELECT id, carrier_id, name, email, role, portal_role, email_verified, is_active, last_login FROM users WHERE carrier_id = ? ORDER BY created_at ASC'
    )
    .all(carrierId)
    .map((r: any) => ({
      id: r.id,
      carrierId: r.carrier_id,
      name: r.name,
      email: r.email,
      role: r.role,
      portalRole: r.portal_role,
      status: r.is_active ? 'ACTIVE' : 'SUSPENDED',
      emailVerified: Boolean(r.email_verified),
      lastLogin: r.last_login || undefined,
    }));

  const invitations = db
    .prepare("SELECT * FROM invitations WHERE carrier_id = ? AND status = 'PENDING' ORDER BY created_at DESC")
    .all(carrierId);

  res.json({ members, invitations });
});

authRouter.post('/invitations', requireAuth, requireRoles('OWNER', 'SUPER_ADMIN'), (req: AuthenticatedRequest, res: Response) => {
  const carrierId = getEffectiveCarrierId(req);
  if (!carrierId) {
    res.status(400).json({ error: 'Carrier workspace required.' });
    return;
  }

  const { name, email, role, portalRole } = req.body as {
    name?: string;
    email?: string;
    role?: string;
    portalRole?: string;
  };
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!name?.trim() || !cleanEmail.includes('@')) {
    res.status(400).json({ error: 'Invitee name and valid email are required.' });
    return;
  }

  const allowedRoles = ['DISPATCHER', 'DRIVER', 'STAFF', 'OWNER'];
  const effectiveRole = allowedRoles.includes(String(role)) ? String(role) : 'STAFF';
  const token = crypto.randomBytes(16).toString('hex');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 7 * 86400_000).toISOString();
  const id = 'inv-' + crypto.randomUUID();

  db.prepare(`
    INSERT INTO invitations (id, carrier_id, email, name, role, portal_role, token, invited_by_user_id, status, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)
  `).run(
    id,
    carrierId,
    cleanEmail,
    name.trim(),
    effectiveRole,
    portalRole || (effectiveRole === 'DRIVER' ? 'DRIVER' : effectiveRole === 'DISPATCHER' ? 'DISPATCHER' : 'ACCOUNTANT'),
    token,
    req.authUser!.id,
    expiresAt,
    now.toISOString()
  );

  recordAuditLog({
    carrierId,
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    action: 'TEAM_INVITATION_CREATED',
    resourceType: 'INVITATION',
    resourceId: id,
    details: `Invited ${cleanEmail} as ${effectiveRole}`,
  });

  res.status(201).json({
    invitation: {
      id,
      email: cleanEmail,
      name: name.trim(),
      role: effectiveRole,
      token,
      expiresAt,
    },
  });
});

authRouter.post('/accept-invite', rateLimitAuth(60_000, 15), (req: Request, res: Response) => {
  const { token, password } = req.body as { token?: string; password?: string };
  if (!token) {
    res.status(400).json({ error: 'Valid invite token is required.' });
    return;
  }
  const pwErr = validateStrongPassword(String(password || ''));
  if (pwErr) {
    res.status(400).json({ error: pwErr });
    return;
  }

  const inv = db.prepare("SELECT * FROM invitations WHERE token = ? AND status = 'PENDING'").get(token) as
    | Record<string, any>
    | undefined;
  if (!inv || new Date(inv.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'Invitation token is invalid or expired.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(inv.email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const userId = 'usr-' + crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const needsDriverRow =
    String(inv.role).toUpperCase() === 'DRIVER' &&
    !db.prepare('SELECT id FROM drivers WHERE carrier_id = ? AND LOWER(email) = LOWER(?)').get(inv.carrier_id, inv.email);
  const preallocatedDriverNumber = needsDriverRow ? nextSequenceId(inv.carrier_id, 'HP-DRV') : null;

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`
      INSERT INTO users (id, carrier_id, name, email, password_hash, role, portal_role, email_verified, is_active, created_at, last_login)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)
    `).run(userId, inv.carrier_id, inv.name, inv.email, hashPassword(String(password)), inv.role, inv.portal_role, nowIso, nowIso);
    if (needsDriverRow && preallocatedDriverNumber) {
      const drvId = 'drv-' + crypto.randomUUID();
      db.prepare(`
        INSERT INTO drivers (
          id, carrier_id, driver_number, name, email, phone, cdl_number, cdl_state, cdl_class,
          endorsements_json, restrictions_json, med_card_expiry, cdl_expiry, experience_years,
          assigned_truck_id, current_duty_status, status_since, home_terminal, preferred_region,
          role, emergency_contact_json, pay_type, pay_rate, created_at
        ) VALUES (?, ?, ?, ?, ?, '', 'PENDING', 'US', 'A', '[]', '[]', '', '', 0, NULL, 'OFF_DUTY', ?, '', 'National', 'COMPANY_DRIVER', '{"name":"","relationship":"","phone":""}', 'PER_MILE', 0, ?)
      `).run(drvId, inv.carrier_id, preallocatedDriverNumber, inv.name, inv.email, nowIso, nowIso);
    }
    db.prepare("UPDATE invitations SET status = 'ACCEPTED' WHERE id = ?").run(inv.id);
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: 'Could not accept invitation.' });
    return;
  }

  const sessionToken = setSessionCookie(req, res, { uid: userId, role: inv.role, cid: inv.carrier_id, tv: 1 });
  res.status(201).json({
    ok: true,
    sessionToken,
    user: {
      id: userId,
      name: inv.name,
      email: inv.email,
      role: inv.role,
      portalRole: inv.portal_role,
      carrierId: inv.carrier_id,
    },
  });
});

authRouter.patch(
  '/team/:memberId/status',
  requireAuth,
  requireRoles('OWNER', 'SUPER_ADMIN'),
  (req: AuthenticatedRequest, res: Response) => {
    const carrierId = getEffectiveCarrierId(req);
    const { memberId } = req.params;
    const { isActive } = req.body as { isActive?: boolean };
    if (!carrierId) {
      res.status(400).json({ error: 'Carrier workspace required.' });
      return;
    }
    if (memberId === req.authUser!.id) {
      res.status(400).json({ error: 'You cannot deactivate your own active session account.' });
      return;
    }

    const updated = db
      .prepare('UPDATE users SET is_active = ?, token_version = COALESCE(token_version, 1) + ? WHERE id = ? AND carrier_id = ?')
      .run(isActive ? 1 : 0, isActive ? 0 : 1, memberId, carrierId);
    if (updated.changes === 0) {
      res.status(404).json({ error: 'Team member not found in your carrier workspace.' });
      return;
    }

    recordAuditLog({
      carrierId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: isActive ? 'TEAM_MEMBER_ACTIVATED' : 'TEAM_MEMBER_DEACTIVATED',
      resourceType: 'USER',
      resourceId: memberId,
    });
    res.json({ ok: true });
  }
);
