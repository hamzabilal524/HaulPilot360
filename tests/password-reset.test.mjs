import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { consumePasswordResetToken } from '../server/password-reset.ts';

function setup({ user = true, expiresAt = '2030-01-01T00:00:00.000Z', purpose = 'RESET_PASSWORD' } = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      password_hash TEXT NOT NULL,
      token_version INTEGER NOT NULL DEFAULT 1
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
  if (user) db.prepare('INSERT INTO users (id, password_hash) VALUES (?, ?)').run('user-1', 'old-hash');
  db.prepare('INSERT INTO email_tokens (token, user_id, purpose, expires_at) VALUES (?, ?, ?, ?)')
    .run('reset-token', 'user-1', purpose, expiresAt);
  return db;
}

const NOW = '2026-12-21T18:00:00.000Z';

test('valid token changes password and increments token version', () => {
  const db = setup();
  assert.equal(consumePasswordResetToken(db, 'reset-token', 'user-1', 'new-hash', NOW), true);
  assert.deepEqual(
    { ...db.prepare('SELECT password_hash, token_version FROM users WHERE id = ?').get('user-1') },
    { password_hash: 'new-hash', token_version: 2 }
  );
  assert.equal(db.prepare('SELECT used_at FROM email_tokens WHERE token = ?').get('reset-token').used_at, NOW);
  db.close();
});

test('a consumed token cannot be reused', () => {
  const db = setup();
  assert.equal(consumePasswordResetToken(db, 'reset-token', 'user-1', 'new-hash', NOW), true);
  assert.equal(consumePasswordResetToken(db, 'reset-token', 'user-1', 'another-hash', NOW), false);
  assert.equal(db.prepare('SELECT password_hash FROM users WHERE id = ?').get('user-1').password_hash, 'new-hash');
  db.close();
});

test('expired token is rejected without being consumed', () => {
  const db = setup({ expiresAt: '2026-12-20T00:00:00.000Z' });
  assert.equal(consumePasswordResetToken(db, 'reset-token', 'user-1', 'new-hash', NOW), false);
  assert.equal(db.prepare('SELECT used_at FROM email_tokens WHERE token = ?').get('reset-token').used_at, null);
  db.close();
});

test('token belonging to another user is rejected', () => {
  const db = setup();
  assert.equal(consumePasswordResetToken(db, 'reset-token', 'user-2', 'new-hash', NOW), false);
  assert.equal(db.prepare('SELECT password_hash FROM users WHERE id = ?').get('user-1').password_hash, 'old-hash');
  db.close();
});

test('token with a different purpose is rejected', () => {
  const db = setup({ purpose: 'VERIFY_EMAIL' });
  assert.equal(consumePasswordResetToken(db, 'reset-token', 'user-1', 'new-hash', NOW), false);
  db.close();
});

test('missing user causes rollback and leaves token unused', () => {
  const db = setup({ user: false });
  assert.throws(() => consumePasswordResetToken(db, 'reset-token', 'user-1', 'new-hash', NOW));
  assert.equal(db.prepare('SELECT used_at FROM email_tokens WHERE token = ?').get('reset-token').used_at, null);
  db.close();
});

test('malformed expiry is rejected', () => {
  const db = setup({ expiresAt: 'not-a-date' });
  assert.equal(consumePasswordResetToken(db, 'reset-token', 'user-1', 'new-hash', NOW), false);
  db.close();
});

test('five wrong codes lock the active reset token', () => {
  const db = setup();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    assert.equal(consumePasswordResetToken(db, `wrong-token-${attempt}`, 'user-1', 'new-hash', NOW), false);
  }
  assert.equal(db.prepare('SELECT attempts FROM email_tokens WHERE token = ?').get('reset-token').attempts, 5);
  assert.equal(consumePasswordResetToken(db, 'reset-token', 'user-1', 'new-hash', NOW), false);
  assert.equal(db.prepare('SELECT password_hash FROM users WHERE id = ?').get('user-1').password_hash, 'old-hash');
  db.close();
});

test('wrong code increments only the latest active reset token', () => {
  const db = setup();
  db.prepare('INSERT INTO email_tokens (token, user_id, purpose, expires_at) VALUES (?, ?, ?, ?)')
    .run('older-reset-token', 'user-1', 'RESET_PASSWORD', '2029-01-01T00:00:00.000Z');
  assert.equal(consumePasswordResetToken(db, 'wrong-token', 'user-1', 'new-hash', NOW), false);
  assert.equal(db.prepare('SELECT attempts FROM email_tokens WHERE token = ?').get('reset-token').attempts, 1);
  assert.equal(db.prepare('SELECT attempts FROM email_tokens WHERE token = ?').get('older-reset-token').attempts, 0);
  db.close();
});
