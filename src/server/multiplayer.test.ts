import assert from 'node:assert/strict';
import test from 'node:test';
import { CORE_CHARACTER_IDS, getCharacterConfig } from '../shared/characters';
import {
  createPlayerState,
  createRoomState,
  handleActivatePower,
  MAX_ROOM_PLAYERS,
  resetRoomForMatch,
  stepRoomSimulation,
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

test('6-player online room synchronizes all 6 core character powers, weaknesses, and monotonic anti-cheat cooldowns', () => {
  const players = CORE_CHARACTER_IDS.map((charId, idx) =>
    createPlayerState(`mp-${charId}`, `uid-${charId}`, `Player-${charId}`, idx, 1, idx === 0, charId)
  );
  const room = createRoomState('SYNC06', players[0], 1, 6);
  for (let i = 1; i < players.length; i++) {
    room.players.push(players[i]);
  }
  resetRoomForMatch(room, 1);

  const t0 = 100_000;
  // Every one of the 6 core characters activates their unique power cleanly in the same online room
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    const cfg = getCharacterConfig(p.characterId);
    const evs = handleActivatePower(room, p.id, t0 + i * 50);
    assert.equal(evs.length, 1, `${p.characterId} power should activate cleanly`);
    assert.equal(evs[0].type, 'power_activated');
    assert.equal(evs[0].powerKind, cfg.powerKind);
    assert.equal(p.powerActiveTimer, cfg.powerDurationSec);
    assert.equal(p.powerCooldownTimer, cfg.powerCooldownSec);
    assert.ok(p.powerAnimTimer > 0.5);

    // Anti-cheat: immediate duplicate activation attempt is rejected even if client tampers cooldown timer
    const dupEvs = handleActivatePower(room, p.id, t0 + i * 50 + 100);
    assert.equal(dupEvs.length, 0, `${p.characterId} duplicate activation must be blocked`);

    // Anti-cheat: wall-clock cooldown check blocks premature reactivation even if timers were zeroed
    const prevCd = p.powerCooldownTimer;
    const prevActive = p.powerActiveTimer;
    p.powerCooldownTimer = 0;
    p.powerActiveTimer = 0;
    const spoofEvs = handleActivatePower(room, p.id, t0 + i * 50 + 5_000);
    assert.equal(spoofEvs.length, 0, `${p.characterId} wall-clock anti-cheat must reject premature power`);
    p.powerCooldownTimer = prevCd;
    p.powerActiveTimer = prevActive;
  }

  // Advance simulation 6.5s so Elena enters exhaustion and Nadia cloak expires cleanly
  for (let s = 0; s < 65; s++) {
    stepRoomSimulation(room, 0.1, t0 + 1000 + s * 100);
  }
  const elena = room.players.find((p) => p.characterId === 'elena')!;
  assert.ok(elena.weaknessDebuffTimer > 0, 'Elena should be exhausted after surge expires');
  assert.equal(elena.powerActiveTimer, 0);
});
