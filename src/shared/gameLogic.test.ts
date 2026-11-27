import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS, getCharacterConfig } from './characters';
import { LEVELS, STAGES, getLevelConfig } from './levels';
import {
  findPath,
  hasLineOfSight,
  isCellSolid,
  resolveCircleWallCollision,
  worldToGrid,
} from './collision';
import {
  createPlayerState,
  createRoomState,
  handleActivatePower,
  handleFireGun,
  handlePlayerInteraction,
  PLAYER_SPRINT_SPEED,
  REQUIRED_GENERATORS,
  REQUIRED_KEYS,
  resetRoomForMatch,
  stepRoomSimulation,
} from './gameRules';
import { createInitialMonster, stepMonsterAI } from './monsterAI';
import { GUNS, GUN_BULLET_CAPACITY, GUNS_PER_STAGE } from './weapons';

test('all 10 stages (50 levels) have valid geometry, >=5 keys, 3 generators, >=5 medkits, 5 stage guns, and BFS-reachable objectives', () => {
  assert.equal(STAGES.length, 10);
  assert.equal(LEVELS.length, 50);

  for (const level of LEVELS) {
    assert.ok(level.keyCandidateSpots.length >= REQUIRED_KEYS, `Level ${level.id} needs >= 5 key spots`);
    assert.ok(level.generatorSpots.length >= REQUIRED_GENERATORS, `Level ${level.id} needs >= 3 generator spots`);
    assert.ok(level.medkitCandidateSpots.length >= 5, `Level ${level.id} needs >= 5 medkit candidate spots`);
    assert.equal(level.gunSpots.length, GUNS_PER_STAGE, `Level ${level.id} must have exactly 5 gun spots`);
    assert.ok(level.lockers.length >= 4, `Level ${level.id} needs >= 4 lockers`);
    assert.ok(level.secretPassages.length >= 1, `Level ${level.id} needs >= 1 secret passage`);
    assert.ok(
      level.monsterChaseSpeed > PLAYER_SPRINT_SPEED,
      `Level ${level.id} monster chase speed (${level.monsterChaseSpeed}) must exceed player sprint (${PLAYER_SPRINT_SPEED})`
    );

    // Verify difficulty ramps monotonically across all 50 levels
    if (level.id > 1) {
      const prev = getLevelConfig(level.id - 1);
      assert.ok(level.monsterChaseSpeed >= prev.monsterChaseSpeed, `Level ${level.id} chase speed should ramp`);
      assert.ok(level.timeLimitSec <= prev.timeLimitSec, `Level ${level.id} timer should tighten`);
    }

    const openSecrets = level.secretPassages.map((s, idx) => ({
      id: `s-${idx}`,
      gx: s.gx,
      gz: s.gz,
      x: (s.gx + 0.5) * level.tileSize,
      z: (s.gz + 0.5) * level.tileSize,
      opened: true,
      label: s.label,
    }));

    const spawn = level.playerSpawns[0];
    const startGrid = worldToGrid(spawn.x, spawn.z, level.tileSize);
    assert.equal(
      isCellSolid(level, startGrid.gx, startGrid.gz, openSecrets, true),
      false,
      `Level ${level.id} spawn must be walkable`
    );

    for (const k of level.keyCandidateSpots) {
      const path = findPath(spawn.x, spawn.z, k.x, k.z, level, openSecrets, true);
      assert.ok(path.length > 0, `Level ${level.id} key at (${k.x},${k.z}) must be reachable`);
    }

    for (const g of level.generatorSpots) {
      const path = findPath(spawn.x, spawn.z, g.x, g.z, level, openSecrets, true);
      assert.ok(path.length > 0, `Level ${level.id} generator at (${g.x},${g.z}) must be reachable`);
    }

    for (const h of level.medkitCandidateSpots) {
      const path = findPath(spawn.x, spawn.z, h.x, h.z, level, openSecrets, true);
      assert.ok(path.length > 0, `Level ${level.id} medkit at (${h.x},${h.z}) must be reachable`);
    }

    for (const gun of level.gunSpots) {
      const path = findPath(spawn.x, spawn.z, gun.x, gun.z, level, openSecrets, true);
      assert.ok(path.length > 0, `Level ${level.id} gun at (${gun.x},${gun.z}) must be reachable`);
    }

    const exitPath = findPath(
      spawn.x,
      spawn.z,
      level.exitGate.x,
      level.exitGate.z,
      level,
      openSecrets,
      true
    );
    assert.ok(exitPath.length > 0, `Level ${level.id} exit gate must be reachable`);
  }
});

test('10 unique survivor characters with custom health, stamina, and active powers work authoritatively', () => {
  assert.equal(CHARACTERS.length, 10);
  const ids = new Set(CHARACTERS.map((c) => c.id));
  assert.equal(ids.size, 10);

  // Elena (stamina_surge): restores stamina to full and starts power timer
  const elena = createPlayerState('p1', null, 'Elena', 0, 1, true, 'elena');
  const room = createRoomState('CHAR01', elena, 1, 5);
  resetRoomForMatch(room, 1);
  elena.stamina = 20;
  const surgeEvents = handleActivatePower(room, elena.id, 1000);
  assert.equal(surgeEvents.length, 1);
  assert.equal(surgeEvents[0].type, 'power_activated');
  assert.equal(elena.stamina, 20 + Math.round(getCharacterConfig('elena').maxStamina * 0.65));
  assert.ok(elena.powerActiveTimer > 0);
  assert.ok(elena.powerCooldownTimer > 0);

  // Cannot reactivate during cooldown
  const cdEvents = handleActivatePower(room, elena.id, 1200);
  assert.equal(cdEvents.length, 0);

  // Dr. Marcus Cole (self_patch): heals self immediately
  const marcus = createPlayerState('p2', null, 'Marcus', 1, 1, false, 'marcus');
  room.players.push(marcus);
  marcus.health = 50;
  const healEvents = handleActivatePower(room, marcus.id, 1300);
  assert.equal(healEvents.length, 1);
  assert.equal(marcus.health, 78);
});

test('5 guns per full stage, 7 bullets each, pickup reload, LOS stun, and wall blocking', () => {
  assert.equal(GUNS.length, GUNS_PER_STAGE);
  for (const g of GUNS) {
    assert.equal(g.maxAmmo, GUN_BULLET_CAPACITY);
    assert.equal(g.maxAmmo, 7);
  }

  const level = getLevelConfig(1);
  const host = createPlayerState('p1', null, 'Viktor', 0, 1, true, 'viktor');
  const room = createRoomState('GUN001', host, 1, 5);
  resetRoomForMatch(room, 1);

  // Room spawns all 5 distinct stage guns, each with 7 bullets
  assert.equal(room.guns.length, 5);
  const stageGunTypes = new Set(room.guns.map((g) => g.gunType));
  assert.equal(stageGunTypes.size, 5);
  for (const g of room.guns) {
    assert.equal(g.ammo, 7);
    assert.equal(g.collected, false);
  }

  // Player starts armed with M9 pistol and 7/7 bullets
  assert.equal(host.gunType, 'pistol');
  assert.equal(host.ammo, 7);
  assert.equal(host.maxAmmo, 7);

  // Place player and monster in clear open corridor (row 2) facing each other
  host.x = 4.5 * level.tileSize;
  host.z = 2.5 * level.tileSize;
  room.monster = createInitialMonster(level);
  room.monster.x = 7.5 * level.tileSize;
  room.monster.z = 2.5 * level.tileSize;

  // Forward vector in Three.js is (-sin(yaw), -cos(yaw)); +X direction is yaw = -Math.PI / 2
  const hitEvents = handleFireGun(room, host.id, -Math.PI / 2, 0, 2000);
  assert.equal(host.ammo, 6, 'Firing should consume 1 bullet (7 -> 6)');
  assert.ok(hitEvents.some((e) => e.type === 'gun_fired'));
  assert.ok(hitEvents.some((e) => e.type === 'monster_stunned'), 'Clear LOS shot should stun monster');
  assert.equal(room.monster.aiState, 'STUNNED');
  assert.ok(room.monster.stunTimer > 1.5);

  // Wall blocking test: place monster behind solid row-3 wall -> shot misses monster
  host.fireCooldownTimer = 0;
  room.monster.aiState = 'PATROL';
  room.monster.stunTimer = 0;
  room.monster.x = 4.5 * level.tileSize;
  room.monster.z = 4.5 * level.tileSize;
  // +Z direction is yaw = Math.PI
  const blockedEvents = handleFireGun(room, host.id, Math.PI, 0, 2600);
  assert.equal(host.ammo, 5);
  assert.ok(!blockedEvents.some((e) => e.type === 'monster_stunned'), 'Wall must block gunfire');
  assert.notEqual(room.monster.aiState, 'STUNNED');

  // Deplete remaining bullets to 0 -> further shots are rejected
  for (let i = 0; i < 5; i++) {
    host.fireCooldownTimer = 0;
    handleFireGun(room, host.id, 0, 0, 3000 + i * 500);
  }
  assert.equal(host.ammo, 0);
  host.fireCooldownTimer = 0;
  const emptyEvents = handleFireGun(room, host.id, 0, 0, 6000);
  assert.equal(emptyEvents.length, 0);

  // Pick up one of the 5 stage guns (e.g. shotgun) -> equips it with a fresh 7/7 bullets!
  const shotgunPickup = room.guns.find((g) => g.gunType === 'shotgun')!;
  host.x = shotgunPickup.x;
  host.z = shotgunPickup.z;
  const pickupEvents = handlePlayerInteraction(room, host.id, 'gun', shotgunPickup.id, 0.1, 6200);
  assert.equal(pickupEvents.length, 1);
  assert.equal(pickupEvents[0].type, 'gun_collected');
  assert.equal(shotgunPickup.collected, true);
  assert.equal(host.gunType, 'shotgun');
  assert.equal(host.ammo, 7);
  assert.equal(host.maxAmmo, 7);
});

test('collision prevents walking through solid walls and slides smoothly', () => {
  const level = getLevelConfig(1);
  const wallX = 1.5 * level.tileSize;
  const pushed = resolveCircleWallCollision(wallX, 0.8 * level.tileSize, 0.45, level, [], false);
  assert.ok(pushed.z >= level.tileSize + 0.44, `Expected pushed.z >= wall bottom + radius, got ${pushed.z}`);
});

test('line of sight is blocked by solid walls and A* path never steps on solid wall cells', () => {
  const level = getLevelConfig(1);
  const p1 = { x: 4.5 * level.tileSize, z: 2.5 * level.tileSize };
  const p2 = { x: 4.5 * level.tileSize, z: 4.5 * level.tileSize };
  assert.equal(hasLineOfSight(p1.x, p1.z, p2.x, p2.z, level, [], false), false);

  const path = findPath(p1.x, p1.z, p2.x, p2.z, level, [], false);
  assert.ok(path.length > 0, 'A* should find detour around classroom wall');
  for (const step of path) {
    assert.equal(isCellSolid(level, step.gx, step.gz, [], false), false, 'A* path must never enter a wall cell');
  }
});

test('monster detects player in line of sight, chases, and switches to INVESTIGATE when player hides in locker', () => {
  const level = getLevelConfig(1);
  const host = createPlayerState('p1', null, 'Alice', 0, 1, true);
  const room = createRoomState('TEST01', host, 1, 4);
  resetRoomForMatch(room, 1);

  const m = createInitialMonster(level);
  m.x = 4.5 * level.tileSize;
  m.z = 2.5 * level.tileSize;
  m.yaw = Math.PI / 2;
  room.monster = m;

  host.x = 7.5 * level.tileSize;
  host.z = 2.5 * level.tileSize;
  host.invulnTimer = 0;

  stepMonsterAI(room.monster, room.players, level, room.secretPassages, false, 0.1, 1000);
  assert.equal(room.monster.aiState, 'CHASE');

  room.monster.x = 12.5 * level.tileSize;
  host.x = room.lockers[0].x;
  host.z = room.lockers[0].z;
  handlePlayerInteraction(room, host.id, 'locker', room.lockers[0].id, 0.1, 1200);
  assert.equal(host.hidingLockerId, room.lockers[0].id);

  stepMonsterAI(room.monster, room.players, level, room.secretPassages, false, 0.1, 1300);
  assert.equal(room.monster.aiState, 'INVESTIGATE');
});

test('collecting 5 keys + activating 3 generators unlocks main exit and allows escape victory', () => {
  const host = createPlayerState('p1', null, 'Elena', 0, 1, true);
  const room = createRoomState('WIN001', host, 1, 5);
  resetRoomForMatch(room, 1);

  for (const key of room.keys) {
    host.x = key.x;
    host.z = key.z;
    handlePlayerInteraction(room, host.id, 'key', key.id, 0.1, 2000);
  }
  assert.equal(room.keysCollected, 5);
  assert.equal(room.exitUnlocked, false);

  for (const gen of room.generators) {
    host.x = gen.x;
    host.z = gen.z;
    for (let i = 0; i < 12; i++) {
      handlePlayerInteraction(room, host.id, 'generator', gen.id, 0.5, 2500 + i * 50);
    }
  }
  assert.equal(room.generatorsActivated, 3);
  assert.equal(room.exitUnlocked, true);

  const level = getLevelConfig(1);
  host.x = level.exitGate.x;
  host.z = level.exitGate.z;
  handlePlayerInteraction(room, host.id, 'exit', 'exit', 0.1, 4000);
  assert.equal(room.phase, 'victory');
  assert.equal(room.outcome, 'escaped');
});

test('medkits heal injured survivors without wasting charges at full health', () => {
  const host = createPlayerState('p1', null, 'Noah', 0, 1, true);
  const room = createRoomState('MED001', host, 1, 3);
  resetRoomForMatch(room, 1);

  assert.ok(room.medkits.length >= 5, 'Room should spawn 5-6 medkits');
  const med = room.medkits[0];
  host.x = med.x;
  host.z = med.z;

  const fullHpEvents = handlePlayerInteraction(room, host.id, 'medkit', med.id, 0.1, 1000);
  assert.equal(fullHpEvents.length, 0);
  assert.equal(med.collected, false);

  host.health = 40;
  const healEvents = handlePlayerInteraction(room, host.id, 'medkit', med.id, 0.1, 1200);
  assert.equal(healEvents.length, 1);
  assert.equal(healEvents[0].type, 'medkit_used');
  assert.equal(med.collected, true);
  assert.equal(host.health, 85);

  const reuseEvents = handlePlayerInteraction(room, host.id, 'medkit', med.id, 0.1, 1400);
  assert.equal(reuseEvents.length, 0);
  assert.equal(host.health, 85);
});

test('timeout ends match in gameover when no one escaped', () => {
  const host = createPlayerState('p1', null, 'Marcus', 0, 1, true);
  const room = createRoomState('LOSE01', host, 1, 2);
  resetRoomForMatch(room, 1);
  room.timeRemaining = 0.02;
  stepRoomSimulation(room, 0.05, 5000);
  assert.equal(room.phase, 'gameover');
  assert.equal(room.outcome, 'timeout');
});
