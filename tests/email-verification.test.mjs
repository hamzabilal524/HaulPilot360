
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { consumeEmailVerificationToken } from '../server/email-verification.ts';

function setup({
  user = true,
  expiresAt = '2030-01-01T00:00:00.000Z',
  purpose = 'VERIFY_EMAIL',
} = {}) {
  const db = new DatabaseSync(':memory:');

  db.exec(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      email_verified INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE email_tokens (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      purpose TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      attempts INTEGER NOT NULL DEFAULT 0
    );
  `);

  if (user) {
    db.prepare('INSERT INTO users (id) VALUES (?)').run('user-1');
  }

  db.prepare(
    'INSERT INTO email_tokens (token, user_id, purpose, expires_at) VALUES (?, ?, ?, ?)'
  ).run('verify-token', 'user-1', purpose, expiresAt);

  return db;
}

const NOW = '2026-12-21T18:00:00.000Z';

test('valid token verifies email and consumes token', () => {
  const db = setup();

  assert.equal(
    consumeEmailVerificationToken(db, 'verify-token', 'user-1', NOW),
    true
  );

  assert.equal(
    db.prepare('SELECT email_verified FROM users WHERE id = ?').get('user-1').email_verified,
    1
  );

  assert.equal(
    db.prepare('SELECT used_at FROM email_tokens WHERE token = ?').get('verify-token').used_at,
    NOW
  );

  db.close();
});

test('a consumed verification token cannot be reused', () => {
  const db = setup();

  assert.equal(consumeEmailVerificationToken(db, 'verify-token', 'user-1', NOW), true);
  assert.equal(consumeEmailVerificationToken(db, 'verify-token', 'user-1', NOW), false);

  db.close();
});

test('expired token is rejected without being consumed', () => {
  const db = setup({ expiresAt: '2026-12-20T00:00:00.000Z' });

  assert.equal(consumeEmailVerificationToken(db, 'verify-token', 'user-1', NOW), false);
  assert.equal(
    db.prepare('SELECT used_at FROM email_tokens WHERE token = ?').get('verify-token').used_at,
    null
  );

  db.close();
});

test('token belonging to another user is rejected', () => {
  const db = setup();

  assert.equal(consumeEmailVerificationToken(db, 'verify-token', 'user-2', NOW), false);
  assert.equal(
    db.prepare('SELECT email_verified FROM users WHERE id = ?').get('user-1').email_verified,
    0
  );

  db.close();
});

test('token with a different purpose is rejected', () => {
  const db = setup({ purpose: 'RESET_PASSWORD' });

  assert.equal(consumeEmailVerificationToken(db, 'verify-token', 'user-1', NOW), false);

  db.close();
});

test('missing user causes rollback and leaves token unused', () => {
  const db = setup({ user: false });

  assert.throws(() => consumeEmailVerificationToken(db, 'verify-token', 'user-1', NOW));

  assert.equal(
    db.prepare('SELECT used_at FROM email_tokens WHERE token = ?').get('verify-token').used_at,
    null
  );

  db.close();
});

test('malformed expiry is rejected', () => {
  const db = setup({ expiresAt: 'not-a-date' });

  assert.equal(consumeEmailVerificationToken(db, 'verify-token', 'user-1', NOW), false);

  db.close();
});

test('five wrong codes lock the active verification token', () => {
  const db = setup();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    assert.equal(
      consumeEmailVerificationToken(db, `wrong-token-${attempt}`, 'user-1', NOW),
      false
    );
  }

  assert.equal(
    db.prepare('SELECT attempts FROM email_tokens WHERE token = ?').get('verify-token').attempts,
    5
  );

  assert.equal(consumeEmailVerificationToken(db, 'verify-token', 'user-1', NOW), false);

  db.close();
});

test('wrong code increments only the latest active verification token', () => {
  const db = setup();

  db.prepare(
    'INSERT INTO email_tokens (token, user_id, purpose, expires_at) VALUES (?, ?, ?, ?)'
  ).run('older-verify-token', 'user-1', 'VERIFY_EMAIL', '2029-01-01T00:00:00.000Z');

  assert.equal(consumeEmailVerificationToken(db, 'wrong-token', 'user-1', NOW), false);

  assert.equal(
    db.prepare('SELECT attempts FROM email_tokens WHERE token = ?').get('verify-token').attempts,
    1
  );

  assert.equal(
    db.prepare('SELECT attempts FROM email_tokens WHERE token = ?').get('older-verify-token').attempts,
    0
  );

  db.close();
});
