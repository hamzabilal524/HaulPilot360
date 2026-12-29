import test from "node:test";
import assert from "node:assert/strict";
import { hashEmailToken } from "../server/email-tokens.ts";

const SECRET = "test-only-session-secret-0123456789abcdef";

test("same token inputs produce the same digest", () => {
  assert.equal(hashEmailToken("RESET_PASSWORD", "user-1", "123456", SECRET), hashEmailToken("RESET_PASSWORD", "user-1", "123456", SECRET));
});

test("digest changes when code, user, purpose, or secret changes", () => {
  const original = hashEmailToken("RESET_PASSWORD", "user-1", "123456", SECRET);
  assert.notEqual(hashEmailToken("RESET_PASSWORD", "user-1", "123457", SECRET), original);
  assert.notEqual(hashEmailToken("RESET_PASSWORD", "user-2", "123456", SECRET), original);
  assert.notEqual(hashEmailToken("VERIFY_EMAIL", "user-1", "123456", SECRET), original);
  assert.notEqual(hashEmailToken("RESET_PASSWORD", "user-1", "123456", SECRET + "x"), original);
});

test("digest is a 64-character hexadecimal HMAC", () => {
  const digest = hashEmailToken("VERIFY_EMAIL", "user-1", "123456", SECRET);
  assert.match(digest, /^[a-f0-9]{64}$/);
});

test("rejects missing, short, or placeholder secrets", () => {
  for (const secret of ["", "short", "MY_SESSION_SECRET"]) {
    assert.throws(() => hashEmailToken("RESET_PASSWORD", "user-1", "123456", secret));
  }
});

test("rejects invalid user IDs and non-six-digit codes", () => {
  assert.throws(() => hashEmailToken("RESET_PASSWORD", "", "123456", SECRET));
  for (const code of ["12345", "1234567", "abcdef", "12 456"]) {
    assert.throws(() => hashEmailToken("RESET_PASSWORD", "user-1", code, SECRET));
  }
});
