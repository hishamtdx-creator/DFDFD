import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createPlayerState,
  createRoomState,
  MAX_ROOM_PLAYERS,
} from '../shared/gameRules';
import {
  hashRoomPassword,
  verifyRoomPassword,
  generateReconnectToken,
  sanitizeRoomName,
  isRoomExpired,
} from './roomSecurity';
import {
  parseJwtParts,
  validateFirebaseClaims,
} from './firebaseTokenVerifier';

test('8-player room supports MAX_ROOM_PLAYERS=8 with valid non-overlapping spawns', () => {
  assert.equal(MAX_ROOM_PLAYERS, 8);
  const host = createPlayerState('p1', 'uid-1', 'HostOne', 0, 1, true);
  const room = createRoomState('ROOM88', host, 1, 8, Math.random, {
    roomName: 'Nightmare Hallway',
    isPrivate: true,
    hasPassword: true,
  });

  assert.equal(room.maxPlayers, 8);
  assert.equal(room.isPrivate, true);
  assert.equal(room.hasPassword, true);
  assert.equal(room.roomName, 'Nightmare Hallway');

  for (let i = 1; i < 8; i++) {
    const p = createPlayerState(`p${i + 1}`, `uid-${i + 1}`, `Survivor${i + 1}`, i, 1, false);
    room.players.push(p);
  }

  assert.equal(room.players.length, 8);
  const coordSet = new Set(room.players.map((p) => `${p.x.toFixed(2)},${p.z.toFixed(2)}`));
  assert.equal(coordSet.size, 8, 'All 8 players should spawn at distinct positions');
  for (const p of room.players) {
    assert.equal(p.connected, true);
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z));
  }
});

test('scrypt room passcode hashing verifies valid password, rejects wrong password, and salts uniquely', () => {
  const hash1 = hashRoomPassword('ShadowPass!9');
  const hash2 = hashRoomPassword('ShadowPass!9');
  assert.notEqual(hash1, hash2, 'Each password hash must use a unique random salt');
  assert.equal(verifyRoomPassword('ShadowPass!9', hash1), true);
  assert.equal(verifyRoomPassword('ShadowPass!9', hash2), true);
  assert.equal(verifyRoomPassword('WrongPass', hash1), false);
  assert.equal(verifyRoomPassword('', hash1), false);
  assert.equal(verifyRoomPassword('ShadowPass!9', 'malformed-hash'), false);
});

test('reconnect tokens are cryptographically random and room name sanitizer enforces limits', () => {
  const t1 = generateReconnectToken();
  const t2 = generateReconnectToken();
  assert.notEqual(t1, t2);
  assert.ok(t1.length >= 32);

  assert.equal(sanitizeRoomName('   ', 'Alex'), "Alex's Room");
  assert.equal(sanitizeRoomName('  Squad <Alpha> Run  ', 'Alex'), 'Squad Alpha Run');
  assert.ok(sanitizeRoomName('A'.repeat(100), 'Alex').length <= 32);
});

test('expired room detection expires idle lobbies and finished matches but preserves active games', () => {
  const now = 1_700_000_000_000;
  // Idle lobby > 15 min -> expired
  assert.equal(
    isRoomExpired({
      phase: 'lobby',
      lastActivityMs: now - 16 * 60_000,
      nowMs: now,
      connectedCount: 1,
      totalPlayers: 1,
    }),
    true
  );
  // Fresh lobby -> active
  assert.equal(
    isRoomExpired({
      phase: 'lobby',
      lastActivityMs: now - 2 * 60_000,
      nowMs: now,
      connectedCount: 1,
      totalPlayers: 1,
    }),
    false
  );
  // Empty room (0 total players) -> expired
  assert.equal(
    isRoomExpired({
      phase: 'lobby',
      lastActivityMs: now - 1_000,
      nowMs: now,
      connectedCount: 0,
      totalPlayers: 0,
    }),
    true
  );
  // Finished match > 5 min -> expired
  assert.equal(
    isRoomExpired({
      phase: 'victory',
      lastActivityMs: now - 6 * 60_000,
      nowMs: now,
      connectedCount: 2,
      totalPlayers: 2,
    }),
    true
  );
  // Active playing match with connected players -> NOT expired
  assert.equal(
    isRoomExpired({
      phase: 'playing',
      lastActivityMs: now - 30 * 60_000,
      nowMs: now,
      connectedCount: 3,
      totalPlayers: 3,
    }),
    false
  );
  // Active playing match with 0 connected players past grace period -> expired
  assert.equal(
    isRoomExpired({
      phase: 'playing',
      lastActivityMs: now - 60_000,
      nowMs: now,
      connectedCount: 0,
      totalPlayers: 2,
    }),
    true
  );
});

test('Firebase JWT parser and claims validator reject malformed, expired, and cross-project tokens', () => {
  assert.equal(parseJwtParts('not-a-jwt'), null);
  assert.equal(parseJwtParts('a.b'), null);

  const b64 = (obj: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
  const nowSec = Math.floor(Date.now() / 1000);

  const sampleJwt = `${b64({ alg: 'RS256', kid: 'key-123' })}.${b64({
    aud: 'test-project',
    iss: 'https://securetoken.google.com/test-project',
    sub: 'uid-42',
    exp: nowSec + 3600,
    iat: nowSec - 10,
    email: 'survivor@example.com',
    email_verified: true,
  })}.sig`;

  const parsed = parseJwtParts(sampleJwt);
  assert.ok(parsed);
  assert.equal(parsed.header.alg, 'RS256');
  assert.equal(parsed.header.kid, 'key-123');

  const valid = validateFirebaseClaims(parsed.payload, 'test-project', nowSec);
  assert.equal(valid.ok, true);

  const wrongProj = validateFirebaseClaims(parsed.payload, 'other-project', nowSec);
  assert.equal(wrongProj.ok, false);

  const expired = validateFirebaseClaims(
    { ...parsed.payload, exp: nowSec - 5 },
    'test-project',
    nowSec
  );
  assert.equal(expired.ok, false);

  const emptySub = validateFirebaseClaims(
    { ...parsed.payload, sub: '' },
    'test-project',
    nowSec
  );
  assert.equal(emptySub.ok, false);
});
