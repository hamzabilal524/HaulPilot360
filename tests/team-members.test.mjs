import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidTeamMemberStatusPayload } from '../server/team-members.ts';

test('accepts activation true', () => assert.equal(isValidTeamMemberStatusPayload({ isActive: true }), true));
test('accepts deactivation false', () => assert.equal(isValidTeamMemberStatusPayload({ isActive: false }), true));
for (const body of [{}, { isActive: 'false' }, { isActive: 0 }, { isActive: null }, null, undefined, [], 'false', 1]) {
  test('rejects invalid status payload: ' + String(body), () => assert.equal(isValidTeamMemberStatusPayload(body), false));
}
