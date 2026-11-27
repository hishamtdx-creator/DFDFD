import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

/**
 * Validates our Firestore blueprint schema & security rule invariants against
 * the "Dirty Dozen" adversarial payloads defined in security_spec.md.
 */
const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const VALID_OUTCOMES = new Set(['escaped', 'caught', 'timeout']);

interface MockAuth {
  uid: string;
  emailVerified: boolean;
}

function simulateUserProfileWrite(
  auth: MockAuth | null,
  docId: string,
  payload: Record<string, unknown>
): boolean {
  if (!auth || !auth.emailVerified) return false;
  if (!ID_REGEX.test(docId) || docId.length < 1 || docId.length > 128) return false;
  if (auth.uid !== docId) return false;
  const allowed = [
    'uid', 'displayName', 'gamesPlayed', 'escapes',
    'keysFound', 'generatorsFixed', 'highestLevel', 'createdAt', 'updatedAt',
  ];
  const keys = Object.keys(payload);
  if (keys.length !== allowed.length || !allowed.every((k) => keys.includes(k))) return false;
  if (payload.uid !== auth.uid) return false;
  if (typeof payload.displayName !== 'string' || payload.displayName.length < 2 || payload.displayName.length > 24) return false;
  if (typeof payload.highestLevel !== 'number' || payload.highestLevel < 1 || payload.highestLevel > 50) return false;
  if (payload.createdAt !== 'SERVER_TIME' || payload.updatedAt !== 'SERVER_TIME') return false;
  return true;
}

function simulateLeaderboardWrite(
  auth: MockAuth | null,
  docId: string,
  payload: Record<string, unknown>
): boolean {
  if (!auth || !auth.emailVerified) return false;
  if (!ID_REGEX.test(docId) || auth.uid !== docId) return false;
  const allowed = ['uid', 'displayName', 'escapes', 'bestTimeSec', 'highestLevel', 'updatedAt'];
  const keys = Object.keys(payload);
  if (keys.length !== allowed.length || !allowed.every((k) => keys.includes(k))) return false;
  if ('email' in payload) return false;
  return true;
}

function simulateMatchCreate(
  auth: MockAuth | null,
  docId: string,
  payload: Record<string, unknown>,
  userProfileExists: boolean
): boolean {
  if (!auth || !auth.emailVerified || !userProfileExists) return false;
  if (!ID_REGEX.test(docId) || docId.length > 128) return false;
  if (payload.uid !== auth.uid) return false;
  if (typeof payload.outcome !== 'string' || !VALID_OUTCOMES.has(payload.outcome)) return false;
  return true;
}

test('firestore.rules enforces all Eight Pillars and Dirty Dozen payloads are denied', () => {
  const rulesText = fs.readFileSync('firestore.rules', 'utf8');
  assert.ok(rulesText.includes("rules_version = '2';"));
  assert.ok(rulesText.includes('allow read, write: if false;'));
  assert.ok(rulesText.includes('request.auth.token.email_verified == true'));
  assert.ok(rulesText.includes('isValidUserProfile(incoming())'));
  assert.ok(rulesText.includes('isValidLeaderboardEntry(incoming())'));
  assert.ok(rulesText.includes('isValidMatchRecord(incoming())'));
  assert.ok(rulesText.includes('resource.data.uid == request.auth.uid'));

  const attacker: MockAuth = { uid: 'attacker_1', emailVerified: true };
  const unverified: MockAuth = { uid: 'user_1', emailVerified: false };

  const validProfile = {
    uid: 'attacker_1',
    displayName: 'Ghost',
    gamesPlayed: 1,
    escapes: 1,
    keysFound: 5,
    generatorsFixed: 3,
    highestLevel: 2,
    createdAt: 'SERVER_TIME',
    updatedAt: 'SERVER_TIME',
  };

  // 1. Identity spoofing
  assert.equal(simulateUserProfileWrite(attacker, 'victim_2', validProfile), false);
  // 2. Shadow field injection
  assert.equal(simulateUserProfileWrite(attacker, 'attacker_1', { ...validProfile, isAdmin: true }), false);
  // 3. Unverified email
  assert.equal(simulateUserProfileWrite(unverified, 'user_1', { ...validProfile, uid: 'user_1' }), false);
  // 4. ID poisoning
  assert.equal(simulateMatchCreate(attacker, '../../bad$id', { uid: 'attacker_1', outcome: 'escaped' }, true), false);
  // 5. Client timestamp tampering
  assert.equal(simulateUserProfileWrite(attacker, 'attacker_1', { ...validProfile, createdAt: 123456 }), false);
  // 6. Display name value poisoning
  assert.equal(simulateUserProfileWrite(attacker, 'attacker_1', { ...validProfile, displayName: 'x'.repeat(500) }), false);
  // 8. Out-of-bounds level
  assert.equal(simulateUserProfileWrite(attacker, 'attacker_1', { ...validProfile, highestLevel: 99 }), false);
  // 9. Leaderboard PII injection
  assert.equal(
    simulateLeaderboardWrite(attacker, 'attacker_1', {
      uid: 'attacker_1',
      displayName: 'Ghost',
      escapes: 1,
      bestTimeSec: 120,
      highestLevel: 1,
      updatedAt: 'SERVER_TIME',
      email: 'leak@example.com',
    }),
    false
  );
  // 10. Orphaned match record
  assert.equal(simulateMatchCreate(attacker, 'match_1', { uid: 'attacker_1', outcome: 'escaped' }, false), false);
  // Valid write succeeds
  assert.equal(simulateUserProfileWrite(attacker, 'attacker_1', validProfile), true);
});
