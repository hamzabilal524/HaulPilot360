import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';

export const SESSION_COOKIE_NAME = 'hp_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

let cachedPersistedSecret: string | null = null;
let warnedMissingSecret = false;

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16 && !/^MY_[A-Z0-9_]+$/i.test(configured)) {
    return configured;
  }

  if (cachedPersistedSecret) {
    return cachedPersistedSecret;
  }

  try {
    const existing = db
      .prepare('SELECT value FROM system_secrets WHERE key = ?')
      .get('session_secret') as { value: string } | undefined;

    if (existing?.value && existing.value.length >= 32) {
      cachedPersistedSecret = existing.value;
    } else {
      const generated = crypto.randomBytes(32).toString('hex');
      db.prepare(
        'INSERT OR IGNORE INTO system_secrets (key, value, created_at) VALUES (?, ?, ?)'
      ).run('session_secret', generated, new Date().toISOString());
      const stored = db
        .prepare('SELECT value FROM system_secrets WHERE key = ?')
        .get('session_secret') as { value: string } | undefined;
      cachedPersistedSecret = stored?.value || generated;
    }
  } catch {
    cachedPersistedSecret = crypto.randomBytes(32).toString('hex');
  }

  if (!warnedMissingSecret) {
    warnedMissingSecret = true;
    console.warn(
      '[HaulPilot Auth] SESSION_SECRET env var not set; using persisted database signing key. Set SESSION_SECRET (32+ chars) for multi-instance deployments.'
    );
  }
  return cachedPersistedSecret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export interface SessionPayload {
  uid: string;
  role: string;
  cid: string | null;
  tv?: number;
  exp: number;
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const full: SessionPayload = {
    ...payload,
    tv: payload.tv ?? 1,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.uid || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  const origin = String(req.headers.origin || '').toLowerCase();
  const referer = String(req.headers.referer || '').toLowerCase();
  return req.secure || proto.includes('https') || origin.startsWith('https://') || referer.startsWith('https://');
}

export function setSessionCookie(req: Request, res: Response, payload: Omit<SessionPayload, 'exp'>): string {
  const token = signSessionToken(payload);
  const secure = isHttpsRequest(req);
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: secure ? 'none' : 'lax',
    secure,
    ...(secure ? { partitioned: true } : {}),
    maxAge: SESSION_TTL_MS,
    path: '/',
  });
  return token;
}

export function clearSessionCookie(req: Request, res: Response): void {
  const secure = isHttpsRequest(req);
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: secure ? 'none' : 'lax',
    secure,
    ...(secure ? { partitioned: true } : {}),
    path: '/',
  });
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: secure ? 'none' : 'lax',
    secure,
    path: '/',
  });
}

function extractSessionTokenFromRequest(req: Request): string | undefined {
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return cookies[SESSION_COOKIE_NAME];
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  return undefined;
}

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: 'SUPER_ADMIN' | 'OWNER' | 'DISPATCHER' | 'DRIVER' | 'STAFF';
  portalRole: string;
  carrierId: string | null;
  emailVerified: boolean;
  isActive: boolean;
  createdAt: string;
  lastLogin?: string;
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthenticatedUser;
}

export function getAuthUserFromRequest(req: Request): AuthenticatedUser | null {
  const token = extractSessionTokenFromRequest(req);
  const payload = verifySessionToken(token);
  if (!payload) return null;

  const row = db
    .prepare(
      'SELECT id, carrier_id, name, email, role, portal_role, email_verified, is_active, token_version, created_at, last_login FROM users WHERE id = ?'
    )
    .get(payload.uid) as
    | {
        id: string;
        carrier_id: string | null;
        name: string;
        email: string;
        role: AuthenticatedUser['role'];
        portal_role: string;
        email_verified: number;
        is_active: number;
        token_version: number;
        created_at: string;
        last_login: string | null;
      }
    | undefined;

  if (!row || !row.is_active) return null;

  const dbTokenVersion = Number(row.token_version ?? 1);
  if (payload.tv !== undefined && payload.tv !== dbTokenVersion) {
    return null;
  }

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    portalRole: row.portal_role,
    carrierId: row.carrier_id,
    emailVerified: Boolean(row.email_verified),
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    lastLogin: row.last_login ?? undefined,
  };
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const user = getAuthUserFromRequest(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.authUser = user;
  next();
}

export function requireRoles(...allowedRoles: AuthenticatedUser['role'][]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this action.' });
      return;
    }
    next();
  };
}

export function getEffectiveCarrierId(req: AuthenticatedRequest): string | null {
  const user = req.authUser;
  if (!user) return null;
  if (user.role === 'SUPER_ADMIN') {
    const requested = (req.headers['x-carrier-id'] as string) || (req.query.carrierId as string) || user.carrierId;
    return requested || null;
  }
  return user.carrierId;
}

export function rateLimitAuth(windowMs = 60_000, maxHits = 30) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `auth:${req.path}:${ip}`;
    const now = Date.now();
    const row = db.prepare('SELECT hits, reset_at FROM rate_limits WHERE key = ?').get(key) as
      | { hits: number; reset_at: number }
      | undefined;

    if (!row || row.reset_at <= now) {
      db.prepare('INSERT OR REPLACE INTO rate_limits (key, hits, reset_at) VALUES (?, ?, ?)').run(
        key,
        1,
        now + windowMs
      );
      next();
      return;
    }

    if (row.hits >= maxHits) {
      const retrySec = Math.max(1, Math.ceil((row.reset_at - now) / 1000));
      res.setHeader('Retry-After', String(retrySec));
      res.status(429).json({ error: `Too many requests. Try again in ${retrySec}s.` });
      return;
    }

    db.prepare('UPDATE rate_limits SET hits = hits + 1 WHERE key = ?').run(key);
    next();
  };
}

export function recordAuditLog(params: {
  carrierId?: string | null;
  userId?: string | null;
  userEmail?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string;
  details?: string;
}): void {
  db.prepare(`
    INSERT INTO audit_logs (id, carrier_id, user_id, user_email, action, resource_type, resource_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'aud-' + crypto.randomUUID(),
    params.carrierId ?? null,
    params.userId ?? null,
    params.userEmail ?? null,
    params.action,
    params.resourceType,
    params.resourceId ?? null,
    params.details ?? null,
    new Date().toISOString()
  );
}
