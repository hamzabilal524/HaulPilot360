import test from 'node:test';
import assert from 'node:assert/strict';
import { canViewInvitationTokens } from '../server/invitations.ts';

test('OWNER can view invitation tokens', () => assert.equal(canViewInvitationTokens('OWNER'), true));
test('SUPER_ADMIN can view invitation tokens', () => assert.equal(canViewInvitationTokens('SUPER_ADMIN'), true));
for (const role of ['DISPATCHER', 'DRIVER', 'STAFF', 'ADMIN', 'owner', '', null, undefined]) {
  test('denies invitation tokens to ' + String(role), () => assert.equal(canViewInvitationTokens(role), false));
}
