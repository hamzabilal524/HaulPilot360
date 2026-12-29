type VerificationDatabase = {
  exec(sql: string): void;
  prepare(sql: string): {
    get(...params: unknown[]): unknown;
    run(...params: unknown[]): { changes: number | bigint };
  };
};

export function consumeEmailVerificationToken(
  db: VerificationDatabase,
  tokenDigest: string,
  userId: string,
  nowIso: string
): boolean {
  db.exec('BEGIN IMMEDIATE');

  try {
    const row = db.prepare(
      "SELECT expires_at, used_at, attempts FROM email_tokens WHERE token = ? AND user_id = ? AND purpose = 'VERIFY_EMAIL'"
    ).get(tokenDigest, userId) as
      | { expires_at: string; used_at: string | null; attempts: number }
      | undefined;

    if (!row) {
      db.prepare(
        "UPDATE email_tokens SET attempts = attempts + 1 WHERE token = (SELECT token FROM email_tokens WHERE user_id = ? AND purpose = 'VERIFY_EMAIL' AND used_at IS NULL AND expires_at > ? AND attempts < 5 ORDER BY expires_at DESC LIMIT 1)"
      ).run(userId, nowIso);

      db.exec('COMMIT');
      return false;
    }

    const expiry = Date.parse(row.expires_at);

    if (
      row.used_at ||
      Number(row.attempts) >= 5 ||
      !Number.isFinite(expiry) ||
      expiry <= Date.parse(nowIso)
    ) {
      db.exec('ROLLBACK');
      return false;
    }

    const consumed = db.prepare(
      "UPDATE email_tokens SET used_at = ? WHERE token = ? AND user_id = ? AND purpose = 'VERIFY_EMAIL' AND used_at IS NULL AND expires_at > ? AND attempts < 5"
    ).run(nowIso, tokenDigest, userId, nowIso);

    if (Number(consumed.changes) !== 1) {
      db.exec('ROLLBACK');
      return false;
    }

    const updated = db.prepare(
      'UPDATE users SET email_verified = 1 WHERE id = ?'
    ).run(userId);

    if (Number(updated.changes) !== 1) {
      throw new Error('Email verification user update failed.');
    }

    db.exec('COMMIT');
    return true;
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Transaction may already be closed.
    }
    throw error;
  }
}