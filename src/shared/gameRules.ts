import { CHARACTERS, getCharacterConfig } from './characters.ts';
import { hasLineOfSight, resolveCircleWallCollision } from './collision.ts';
import { getLevelConfig } from './levels.ts';
import { createInitialMonster, MONSTER_RADIUS, stepMonsterAI } from './monsterAI.ts';
import { GUN_BULLET_CAPACITY, getGunConfig } from './weapons.ts';
import type {
  GameEventMessage,
  GeneratorItem,
  GunItem,
  KeyItem,
  LockerItem,
  MatchOutcome,
  MedkitItem,
  PlayerState,
  RoomSnapshot,
  SecretPassageItem,
} from './types.ts';

export const PLAYER_RADIUS = 0.42;
export const PLAYER_WALK_SPEED = 3.85;
export const PLAYER_SPRINT_SPEED = 6.1;
export const PLAYER_CROUCH_SPEED = 2.15;
export const EXHAUSTION_SPEED_MULT = 0.78;
export const REQUIRED_KEYS = 5;
export const REQUIRED_GENERATORS = 3;
export const MAX_ROOM_PLAYERS = 8;
export const MEDKIT_HEAL_AMOUNT = 45;

/**
 * Computes the maximum legal horizontal movement speed (m/s) for a survivor
 * factoring in character walk/sprint modifiers, active Adrenaline Surge,
 * and active Weakness Exhaustion penalties. Used by both client physics
 * and authoritative server anti-cheat clamping.
 */
export function getMaxLegalPlayerSpeed(player: PlayerState): number {
  const char = getCharacterConfig(player.characterId);
  const surgeActive = player.powerActiveTimer > 0 && char.powerKind === 'stamina_surge';
  const exhausted = player.weaknessDebuffTimer > 0;
  const exhaustionMult = exhausted ? EXHAUSTION_SPEED_MULT : 1.0;
  if (player.crouching) {
    return PLAYER_CROUCH_SPEED * char.walkSpeedMult * exhaustionMult;
  }
  const baseSprint = (PLAYER_SPRINT_SPEED + char.sprintSpeedBonus) * (surgeActive ? 1.18 : 1.0);
  return Math.max(PLAYER_WALK_SPEED * char.walkSpeedMult, baseSprint) * exhaustionMult;
}

const SURVIVOR_COLORS = [
  '#e0a96d',
  '#7cc6fe',
  '#8fe388',
  '#f28482',
  '#d4a5ff',
  '#f4a261',
  '#2ec4b6',
  '#ffcad4',
];

export function sanitizePlayerName(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9 _\-]/g, '').trim().slice(0, 24);
  return cleaned.length >= 2 ? cleaned : 'Survivor';
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

/**
 * Picks 5 random distinct key locations from the level's candidate spots.
 */
export function selectRandomKeys(levelId: number, rng: () => number = Math.random): KeyItem[] {
  const level = getLevelConfig(levelId);
  const pool = [...level.keyCandidateSpots];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const chosen = pool.slice(0, Math.min(REQUIRED_KEYS, pool.length));
  return chosen.map((spot, idx) => ({
    id: `key-${idx + 1}`,
    x: spot.x,
    z: spot.z,
    collected: false,
    zone: spot.zone,
  }));
}

/**
 * Picks randomized medkits for the level (5–6 medkits per match across 7–9 candidate rooms).
 */
export function selectRandomMedkits(levelId: number, rng: () => number = Math.random): MedkitItem[] {
  const level = getLevelConfig(levelId);
  const pool = [...level.medkitCandidateSpots];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const count = Math.max(4, level.medkitSpawnCount || 5);
  const chosen = pool.slice(0, Math.min(count, pool.length));
  return chosen.map((spot, idx) => ({
    id: `medkit-${idx + 1}`,
    x: spot.x,
    z: spot.z,
    collected: false,
    healAmount: MEDKIT_HEAL_AMOUNT,
    zone: spot.zone,
  }));
}

/**
 * Spawns all 5 distinct firearms across the full stage, each loaded with 7 bullets.
 */
export function createStageGuns(levelId: number): GunItem[] {
  const level = getLevelConfig(levelId);
  return level.gunSpots.map((spot, idx) => {
    const cfg = getGunConfig(spot.gunType);
    return {
      id: `gun-${idx + 1}`,
      gunType: spot.gunType,
      name: cfg.name,
      x: spot.x,
      z: spot.z,
      ammo: GUN_BULLET_CAPACITY, // Always 7 bullets
      collected: false,
      zone: spot.zone,
    };
  });
}

export function applyPlayerCharacter(player: PlayerState, characterId?: string | null): void {
  const char = getCharacterConfig(characterId);
  player.characterId = char.id;
  player.color = char.color;
  player.maxHealth = char.maxHealth;
  player.health = char.maxHealth;
  player.maxStamina = char.maxStamina;
  player.stamina = char.maxStamina;
  player.powerActiveTimer = 0;
  player.powerCooldownTimer = 0;
  player.powerAnimTimer = 0;
  player.weaknessDebuffTimer = 0;
  player.lastPowerActivatedAtMs = 0;
}

function resolveSpawnPosition(
  levelId: number,
  slotIndex: number
): { x: number; z: number; yaw: number } {
  const level = getLevelConfig(levelId);
  const base = level.playerSpawns[slotIndex % level.playerSpawns.length];
  if (slotIndex < level.playerSpawns.length) {
    return base;
  }
  // Spread slots 6..8 slightly around spawn and resolve safely against walls
  const extraIdx = slotIndex - level.playerSpawns.length;
  const angle = (extraIdx * Math.PI * 2) / 4 + 0.65;
  const resolved = resolveCircleWallCollision(
    base.x + Math.cos(angle) * 0.95,
    base.z + Math.sin(angle) * 0.95,
    PLAYER_RADIUS,
    level,
    [],
    false
  );
  return { x: resolved.x, z: resolved.z, yaw: base.yaw };
}

export function createPlayerState(
  id: string,
  uid: string | null,
  name: string,
  slotIndex: number,
  levelId: number,
  isHost: boolean,
  characterId?: string,
  cosmetics?: {
    skinId?: string;
    flashlightId?: string;
    emoteId?: string;
    powerVfxId?: string;
  }
): PlayerState {
  const spawn = resolveSpawnPosition(levelId, slotIndex);
  const fallbackChar = CHARACTERS[slotIndex % CHARACTERS.length];
  const char = characterId ? getCharacterConfig(characterId) : fallbackChar;
  return {
    id,
    uid,
    name: sanitizePlayerName(name),
    characterId: char.id,
    skinId: cosmetics?.skinId || 'skin_classic',
    flashlightId: cosmetics?.flashlightId || 'flash_halogen',
    emoteId: cosmetics?.emoteId || 'emote_wave',
    powerVfxId: cosmetics?.powerVfxId || 'vfx_standard',
    activeEmote: null,
    emoteTimer: 0,
    color: char.color || SURVIVOR_COLORS[slotIndex % SURVIVOR_COLORS.length],
    x: spawn.x,
    y: 0,
    z: spawn.z,
    yaw: spawn.yaw,
    pitch: 0,
    health: char.maxHealth,
    maxHealth: char.maxHealth,
    stamina: char.maxStamina,
    maxStamina: char.maxStamina,
    battery: 100,
    powerActiveTimer: 0,
    powerCooldownTimer: 0,
    powerAnimTimer: 0,
    weaknessDebuffTimer: 0,
    lastPowerActivatedAtMs: 0,
    gunType: 'pistol',
    ammo: GUN_BULLET_CAPACITY,
    maxAmmo: GUN_BULLET_CAPACITY,
    fireCooldownTimer: 0,
    flashlightOn: true,
    crouching: false,
    sprinting: false,
    jumping: false,
    alive: true,
    escaped: false,
    hidingLockerId: null,
    animState: 'idle',
    ready: isHost,
    isHost,
    connected: true,
    invulnTimer: 0,
    keysCollectedBySelf: 0,
    generatorsHelped: 0,
  };
}

export function createRoomState(
  roomCode: string,
  hostPlayer: PlayerState,
  levelId: number,
  maxPlayers: number,
  rng: () => number = Math.random,
  meta?: { roomName?: string; isPrivate?: boolean; hasPassword?: boolean; createdAtMs?: number }
): RoomSnapshot {
  const clampedMax = Math.max(2, Math.min(MAX_ROOM_PLAYERS, Math.floor(maxPlayers)));
  const level = getLevelConfig(levelId);
  const keys = selectRandomKeys(level.id, rng);
  const medkits = selectRandomMedkits(level.id, rng);
  const guns = createStageGuns(level.id);
  const generators: GeneratorItem[] = level.generatorSpots.slice(0, REQUIRED_GENERATORS).map((g, idx) => ({
    id: `gen-${idx + 1}`,
    x: g.x,
    z: g.z,
    progress: 0,
    activated: false,
    zone: g.zone,
  }));
  const lockers: LockerItem[] = level.lockers.map((l, idx) => ({
    id: `locker-${idx + 1}`,
    x: l.x,
    z: l.z,
    facingYaw: l.facingYaw,
    occupiedBy: null,
  }));
  const secretPassages: SecretPassageItem[] = level.secretPassages.map((s, idx) => ({
    id: `secret-${idx + 1}`,
    gx: s.gx,
    gz: s.gz,
    x: (s.gx + 0.5) * level.tileSize,
    z: (s.gz + 0.5) * level.tileSize,
    opened: false,
    label: s.label,
  }));

  return {
    roomCode,
    roomName: meta?.roomName || `${hostPlayer.name}'s Room`,
    isPrivate: Boolean(meta?.isPrivate),
    hasPassword: Boolean(meta?.hasPassword),
    createdAtMs: meta?.createdAtMs ?? Date.now(),
    hostId: hostPlayer.id,
    levelId: level.id,
    maxPlayers: clampedMax,
    phase: 'lobby',
    outcome: null,
    timeRemaining: level.timeLimitSec,
    elapsedTime: 0,
    exitUnlocked: false,
    keysCollected: 0,
    totalKeys: keys.length,
    generatorsActivated: 0,
    totalGenerators: generators.length,
    players: [hostPlayer],
    monster: createInitialMonster(level),
    keys,
    generators,
    medkits,
    guns,
    lockers,
    secretPassages,
  };
}

export function resetRoomForMatch(
  room: RoomSnapshot,
  levelId: number,
  rng: () => number = Math.random
): void {
  const level = getLevelConfig(levelId);
  room.levelId = level.id;
  room.phase = 'playing';
  room.outcome = null;
  room.timeRemaining = level.timeLimitSec;
  room.elapsedTime = 0;
  room.exitUnlocked = false;
  room.keys = selectRandomKeys(level.id, rng);
  room.keysCollected = 0;
  room.totalKeys = room.keys.length;
  room.medkits = selectRandomMedkits(level.id, rng);
  room.guns = createStageGuns(level.id);
  room.generators = level.generatorSpots.slice(0, REQUIRED_GENERATORS).map((g, idx) => ({
    id: `gen-${idx + 1}`,
    x: g.x,
    z: g.z,
    progress: 0,
    activated: false,
    zone: g.zone,
  }));
  room.generatorsActivated = 0;
  room.totalGenerators = room.generators.length;
  room.lockers = level.lockers.map((l, idx) => ({
    id: `locker-${idx + 1}`,
    x: l.x,
    z: l.z,
    facingYaw: l.facingYaw,
    occupiedBy: null,
  }));
  room.secretPassages = level.secretPassages.map((s, idx) => ({
    id: `secret-${idx + 1}`,
    gx: s.gx,
    gz: s.gz,
    x: (s.gx + 0.5) * level.tileSize,
    z: (s.gz + 0.5) * level.tileSize,
    opened: false,
    label: s.label,
  }));
  room.monster = createInitialMonster(level);

  room.players.forEach((p, idx) => {
    const sp = resolveSpawnPosition(level.id, idx);
    const char = getCharacterConfig(p.characterId);
    p.characterId = char.id;
    p.color = char.color;
    p.x = sp.x;
    p.y = 0;
    p.z = sp.z;
    p.yaw = sp.yaw;
    p.pitch = 0;
    p.health = char.maxHealth;
    p.maxHealth = char.maxHealth;
    p.stamina = char.maxStamina;
    p.maxStamina = char.maxStamina;
    p.battery = 100;
    p.powerActiveTimer = 0;
    p.powerCooldownTimer = 0;
    p.powerAnimTimer = 0;
    p.weaknessDebuffTimer = 0;
    p.lastPowerActivatedAtMs = 0;
    p.gunType = 'pistol';
    p.ammo = GUN_BULLET_CAPACITY;
    p.maxAmmo = GUN_BULLET_CAPACITY;
    p.fireCooldownTimer = 0;
    p.flashlightOn = true;
    p.crouching = false;
    p.sprinting = false;
    p.jumping = false;
    p.alive = true;
    p.escaped = false;
    p.hidingLockerId = null;
    p.animState = 'idle';
    p.invulnTimer = 2.0; // Safe opening grace period
    p.activeEmote = null;
    p.emoteTimer = 0;
    p.keysCollectedBySelf = 0;
    p.generatorsHelped = 0;
  });
}

export function handleActivatePower(
  room: RoomSnapshot,
  playerId: string,
  nowMs: number = Date.now()
): GameEventMessage[] {
  const events: GameEventMessage[] = [];
  if (room.phase !== 'playing') return events;
  const player = room.players.find((p) => p.id === playerId);
  if (!player || !player.alive || player.escaped || player.hidingLockerId) return events;
  // Server-authoritative anti-cheat & duplicate-activation prevention:
  // block reactivation while active, on cooldown, exhausted, or faster than wall-clock cooldown
  if (
    player.powerActiveTimer > 0 ||
    player.powerCooldownTimer > 0 ||
    player.weaknessDebuffTimer > 0
  ) {
    return events;
  }

  const char = getCharacterConfig(player.characterId);
  if (
    player.lastPowerActivatedAtMs > 0 &&
    nowMs > player.lastPowerActivatedAtMs &&
    nowMs - player.lastPowerActivatedAtMs < (char.powerCooldownSec - 0.25) * 1000
  ) {
    return events;
  }

  player.powerActiveTimer = char.powerDurationSec;
  player.powerCooldownTimer = char.powerCooldownSec;
  player.powerAnimTimer = 1.1;
  player.lastPowerActivatedAtMs = nowMs;

  let detail = '';
  switch (char.powerKind) {
    case 'stamina_surge': {
      const gain =
        char.id === 'chloe' ? char.maxStamina : Math.round(char.maxStamina * 0.55);
      player.stamina = Math.min(player.maxStamina, player.stamina + gain);
      detail = `+18% Speed Burst (${char.powerDurationSec}s, then ${char.postPowerDebuffSec}s crash)`;
      break;
    }
    case 'self_patch': {
      const before = player.health;
      player.health = Math.min(player.maxHealth, player.health + 26);
      player.stamina = Math.min(player.maxStamina, player.stamina + 25);
      const healed = Math.round(player.health - before);
      let squadHealed = 0;
      for (const ally of room.players) {
        if (ally.id === player.id || !ally.alive || ally.escaped) continue;
        if (Math.hypot(ally.x - player.x, ally.z - player.z) <= 7.5 && ally.health < ally.maxHealth) {
          ally.health = Math.min(ally.maxHealth, ally.health + 24);
          squadHealed++;
        }
      }
      detail =
        squadHealed > 0
          ? `+${healed} HP & healed ${squadHealed} ally${squadHealed > 1 ? 's' : ''}`
          : healed > 0
            ? `+${healed} HP & +25 Stamina`
            : '+25 Stamina';
      break;
    }
    case 'overclock': {
      const stamGain = char.id === 'devon' ? 35 : 30;
      player.stamina = Math.min(player.maxStamina, player.stamina + stamGain);
      detail = char.id === 'devon' ? '1.9x Silent Repair' : '2.0x Silent Repair';
      break;
    }
    case 'silent_veil': {
      player.stamina = Math.min(player.maxStamina, player.stamina + 25);
      if (char.forcesDarknessOnPower) {
        player.flashlightOn = false;
      }
      detail = 'Stealth Cloaked (Light OFF)';
      break;
    }
    case 'scout_pulse': {
      player.stamina = Math.min(player.maxStamina, player.stamina + 25);
      detail = `Objectives Revealed (${char.powerDurationSec}s)`;
      // Weakness: Recon sonar ping draws The Warden if within alert radius
      if (char.powerAlertRadius > 0) {
        const distToMonster = Math.hypot(room.monster.x - player.x, room.monster.z - player.z);
        if (
          distToMonster <= char.powerAlertRadius &&
          (room.monster.aiState === 'PATROL' || room.monster.aiState === 'INVESTIGATE')
        ) {
          room.monster.aiState = 'INVESTIGATE';
          room.monster.lastKnownX = player.x;
          room.monster.lastKnownZ = player.z;
          room.monster.searchTimer = 6.5;
          room.monster.pathRecalcTimer = 0;
          room.monster.alertLevel = Math.max(room.monster.alertLevel, 0.62);
          detail = `Objectives Revealed · Sonar Pinged Warden!`;
        }
      }
      break;
    }
    case 'flash_flare': {
      player.battery = Math.min(100, player.battery + 40);
      player.stamina = Math.min(player.maxStamina, player.stamina + 35);
      detail = '+40% Battery & Beam Boost';
      break;
    }
    case 'iron_skin': {
      const stamGain = char.id === 'sora' ? 40 : 35;
      player.stamina = Math.min(player.maxStamina, player.stamina + stamGain);
      detail = '45% Damage Shield';
      break;
    }
  }

  events.push({
    type: 'power_activated',
    actorId: player.id,
    actorName: player.name,
    targetId: char.id,
    powerKind: char.powerKind,
    powerVfxId: player.powerVfxId,
    x: player.x,
    z: player.z,
    message: `${player.name} triggered ${char.powerName} (${detail})!`,
    timestamp: nowMs,
  });

  return events;
}

export function handleTriggerEmote(
  room: RoomSnapshot,
  playerId: string,
  emoteId?: string,
  nowMs: number = Date.now()
): GameEventMessage[] {
  const events: GameEventMessage[] = [];
  if (room.phase !== 'playing') return events;
  const player = room.players.find((p) => p.id === playerId);
  if (!player || !player.alive || player.escaped || player.hidingLockerId) return events;
  if (player.emoteTimer > 1.0) return events;

  const chosen = emoteId || player.emoteId || 'emote_wave';
  player.activeEmote = chosen;
  player.emoteTimer = 3.2;

  events.push({
    type: 'emote_used',
    actorId: player.id,
    actorName: player.name,
    emoteId: chosen,
    x: player.x,
    z: player.z,
    message: `${player.name} performed an emote!`,
    timestamp: nowMs,
  });
  return events;
}

export function checkUnlockExit(room: RoomSnapshot, nowMs: number): GameEventMessage | null {
  if (
    !room.exitUnlocked &&
    room.keysCollected >= room.totalKeys &&
    room.generatorsActivated >= room.totalGenerators
  ) {
    room.exitUnlocked = true;
    const level = getLevelConfig(room.levelId);
    return {
      type: 'exit_unlocked',
      x: level.exitGate.x,
      z: level.exitGate.z,
      message: 'All 5 keys found and 3 generators powered! MAIN EXIT UNLOCKED!',
      timestamp: nowMs,
    };
  }
  return null;
}

export function handleFireGun(
  room: RoomSnapshot,
  playerId: string,
  aimYaw: number,
  aimPitch: number,
  nowMs: number = Date.now()
): GameEventMessage[] {
  const events: GameEventMessage[] = [];
  if (room.phase !== 'playing') return events;
  const player = room.players.find((p) => p.id === playerId);
  if (!player || !player.alive || player.escaped || player.hidingLockerId) return events;
  if (player.ammo <= 0 || player.fireCooldownTimer > 0) return events;

  const gun = getGunConfig(player.gunType);
  const char = getCharacterConfig(player.characterId);
  const level = getLevelConfig(room.levelId);

  player.ammo = Math.max(0, player.ammo - 1);
  player.fireCooldownTimer = gun.fireCooldownSec * char.fireCooldownMult;

  // Player forward unit vector in world XZ: (-sin(yaw), -cos(yaw))
  const fwdX = -Math.sin(aimYaw);
  const fwdZ = -Math.cos(aimYaw);
  const toMX = room.monster.x - player.x;
  const toMZ = room.monster.z - player.z;
  const distToMonster = Math.hypot(toMX, toMZ);

  let hitMonster = false;
  if (distToMonster <= gun.range && distToMonster > 0.05) {
    const dot = (toMX * fwdX + toMZ * fwdZ) / distToMonster;
    const clampedDot = Math.max(-1, Math.min(1, dot));
    const angleDiff = Math.acos(clampedDot);
    const pitchOk = Math.abs(aimPitch) < 0.62;
    // Also allow point-blank center hit within 2.4m in front
    const withinCone = angleDiff <= gun.coneAngleRad || (distToMonster <= 2.6 && dot > 0.45);
    if (
      withinCone &&
      pitchOk &&
      hasLineOfSight(
        player.x,
        player.z,
        room.monster.x,
        room.monster.z,
        level,
        room.secretPassages,
        room.exitUnlocked
      )
    ) {
      hitMonster = true;
    }
  }

  events.push({
    type: 'gun_fired',
    actorId: player.id,
    actorName: player.name,
    gunType: gun.type,
    hitMonster,
    x: hitMonster ? room.monster.x : player.x + fwdX * 4,
    z: hitMonster ? room.monster.z : player.z + fwdZ * 4,
    message: hitMonster
      ? `${player.name} stunned The Warden with ${gun.shortName}! (${player.ammo}/${GUN_BULLET_CAPACITY} bullets)`
      : `${player.name} fired ${gun.shortName}! (${player.ammo}/${GUN_BULLET_CAPACITY} bullets)`,
    timestamp: nowMs,
  });

  if (hitMonster) {
    room.monster.aiState = 'STUNNED';
    room.monster.stunTimer = gun.stunDurationSec;
    room.monster.windupTimer = 0;
    room.monster.path = [];
    // Push The Warden back safely against walls
    const dirX = toMX / Math.max(0.01, distToMonster);
    const dirZ = toMZ / Math.max(0.01, distToMonster);
    const pushed = resolveCircleWallCollision(
      room.monster.x + dirX * gun.knockbackDist,
      room.monster.z + dirZ * gun.knockbackDist,
      MONSTER_RADIUS,
      level,
      room.secretPassages,
      room.exitUnlocked
    );
    room.monster.x = pushed.x;
    room.monster.z = pushed.z;

    events.push({
      type: 'monster_stunned',
      actorId: player.id,
      actorName: player.name,
      gunType: gun.type,
      x: room.monster.x,
      z: room.monster.z,
      message: `The Warden staggered back for ${gun.stunDurationSec.toFixed(1)}s!`,
      timestamp: nowMs,
    });
  } else if (room.monster.aiState === 'PATROL' || room.monster.aiState === 'INVESTIGATE') {
    // Loud gunfire alerts The Warden to investigate the shooter's last known position
    room.monster.aiState = 'INVESTIGATE';
    room.monster.lastKnownX = player.x;
    room.monster.lastKnownZ = player.z;
    room.monster.searchTimer = 8.0;
    room.monster.pathRecalcTimer = 0;
    room.monster.alertLevel = Math.max(room.monster.alertLevel, 0.72);
  }

  return events;
}

export function handlePlayerInteraction(
  room: RoomSnapshot,
  playerId: string,
  action: 'key' | 'generator' | 'medkit' | 'gun' | 'locker' | 'secret' | 'exit',
  targetId: string,
  holdDt = 0.25,
  nowMs: number = Date.now()
): GameEventMessage[] {
  const events: GameEventMessage[] = [];
  if (room.phase !== 'playing') return events;
  const player = room.players.find((p) => p.id === playerId);
  if (!player || !player.alive || player.escaped) return events;
  const level = getLevelConfig(room.levelId);

  if (action === 'key') {
    const key = room.keys.find((k) => k.id === targetId && !k.collected);
    if (key && Math.hypot(player.x - key.x, player.z - key.z) <= 3.0) {
      key.collected = true;
      key.collectedBy = player.id;
      room.keysCollected = room.keys.filter((k) => k.collected).length;
      player.keysCollectedBySelf += 1;
      events.push({
        type: 'key_collected',
        actorId: player.id,
        actorName: player.name,
        targetId: key.id,
        x: key.x,
        z: key.z,
        message: `${player.name} found a hidden key (${room.keysCollected}/${room.totalKeys})`,
        timestamp: nowMs,
      });
      const unlocked = checkUnlockExit(room, nowMs);
      if (unlocked) events.push(unlocked);
    }
    return events;
  }

  if (action === 'medkit') {
    const medkit = room.medkits.find((m) => m.id === targetId && !m.collected);
    if (medkit && Math.hypot(player.x - medkit.x, player.z - medkit.z) <= 3.0) {
      // Do not consume medkit if already at full health so teammates can use it
      if (player.health >= player.maxHealth) {
        return events;
      }
      const char = getCharacterConfig(player.characterId);
      medkit.collected = true;
      medkit.collectedBy = player.id;
      const before = player.health;
      const healTotal = Math.max(15, medkit.healAmount + char.medkitBonusHp);
      player.health = Math.min(player.maxHealth, player.health + healTotal);
      const gained = Math.round(player.health - before);
      events.push({
        type: 'medkit_used',
        actorId: player.id,
        actorName: player.name,
        targetId: medkit.id,
        x: medkit.x,
        z: medkit.z,
        message: `${player.name} used a Medkit (+${gained} HP)!`,
        timestamp: nowMs,
      });
    }
    return events;
  }

  if (action === 'gun') {
    const gun = (room.guns ?? []).find((g) => g.id === targetId && !g.collected);
    if (gun && Math.hypot(player.x - gun.x, player.z - gun.z) <= 3.1) {
      gun.collected = true;
      gun.collectedBy = player.id;
      player.gunType = gun.gunType;
      player.ammo = GUN_BULLET_CAPACITY; // Every gun gives 7 bullets
      player.maxAmmo = GUN_BULLET_CAPACITY;
      player.fireCooldownTimer = 0;
      const cfg = getGunConfig(gun.gunType);
      events.push({
        type: 'gun_collected',
        actorId: player.id,
        actorName: player.name,
        targetId: gun.id,
        gunType: gun.gunType,
        x: gun.x,
        z: gun.z,
        message: `${player.name} equipped ${cfg.name} (${GUN_BULLET_CAPACITY}/${GUN_BULLET_CAPACITY} bullets)!`,
        timestamp: nowMs,
      });
    }
    return events;
  }

  if (action === 'generator') {
    const gen = room.generators.find((g) => g.id === targetId && !g.activated);
    if (gen && Math.hypot(player.x - gen.x, player.z - gen.z) <= 3.4) {
      const clampedDt = Math.max(0.05, Math.min(0.6, holdDt));
      const char = getCharacterConfig(player.characterId);
      const overclockActive = player.powerActiveTimer > 0 && char.powerKind === 'overclock';
      const overclockMult = overclockActive ? (char.id === 'devon' ? 1.9 : 2.0) : 1.0;
      const repairMult = char.repairSpeedMult * overclockMult;
      // Harder base repair scaled by survivor engineering skill & Overclock power
      gen.progress = Math.min(100, gen.progress + clampedDt * 20 * repairMult);

      // Loud generator cranking alerts The Warden unless Overclock muffled repair is active
      if (!overclockActive) {
        const distToMonster = Math.hypot(room.monster.x - gen.x, room.monster.z - gen.z);
        if (
          room.monster.aiState === 'PATROL' &&
          distToMonster <= level.monsterHearingRange * 1.4
        ) {
          room.monster.aiState = 'INVESTIGATE';
          room.monster.lastKnownX = gen.x;
          room.monster.lastKnownZ = gen.z;
          room.monster.searchTimer = 7.5;
          room.monster.pathRecalcTimer = 0;
          room.monster.alertLevel = Math.max(room.monster.alertLevel, 0.55);
        }
      }

      if (gen.progress >= 100 && !gen.activated) {
        gen.activated = true;
        room.generatorsActivated = room.generators.filter((g) => g.activated).length;
        player.generatorsHelped += 1;
        // Loud startup roar draws The Warden to investigate!
        if (room.monster.aiState !== 'CHASE' && room.monster.aiState !== 'ATTACK_WINDUP') {
          room.monster.aiState = 'INVESTIGATE';
          room.monster.lastKnownX = gen.x;
          room.monster.lastKnownZ = gen.z;
          room.monster.searchTimer = 8.5;
          room.monster.pathRecalcTimer = 0;
          room.monster.alertLevel = Math.max(room.monster.alertLevel, 0.75);
        }
        events.push({
          type: 'generator_activated',
          actorId: player.id,
          actorName: player.name,
          targetId: gen.id,
          x: gen.x,
          z: gen.z,
          message: `${player.name} powered Generator ${room.generatorsActivated}/${room.totalGenerators}!`,
          timestamp: nowMs,
        });
        const unlocked = checkUnlockExit(room, nowMs);
        if (unlocked) events.push(unlocked);
      }
    }
    return events;
  }

  if (action === 'locker') {
    // Exit current locker
    if (player.hidingLockerId) {
      const curLocker = room.lockers.find((l) => l.id === player.hidingLockerId);
      if (curLocker) {
        curLocker.occupiedBy = null;
        // Step slightly in front of locker
        const outX = curLocker.x + Math.sin(curLocker.facingYaw) * 0.9;
        const outZ = curLocker.z + Math.cos(curLocker.facingYaw) * 0.9;
        const resolved = resolveCircleWallCollision(
          outX,
          outZ,
          PLAYER_RADIUS,
          level,
          room.secretPassages,
          room.exitUnlocked
        );
        player.x = resolved.x;
        player.z = resolved.z;
      }
      player.hidingLockerId = null;
      player.animState = 'idle';
      events.push({
        type: 'locker_toggle',
        actorId: player.id,
        actorName: player.name,
        targetId,
        x: player.x,
        z: player.z,
        message: `${player.name} stepped out of a locker.`,
        timestamp: nowMs,
      });
      return events;
    }

    // Enter empty locker
    const locker = room.lockers.find((l) => l.id === targetId && !l.occupiedBy);
    if (locker && Math.hypot(player.x - locker.x, player.z - locker.z) <= 2.9) {
      locker.occupiedBy = player.id;
      player.hidingLockerId = locker.id;
      player.x = locker.x;
      player.z = locker.z;
      player.yaw = locker.facingYaw;
      player.flashlightOn = false;
      player.animState = 'hiding';

      // If monster was actively chasing within 6.5m, it saw them hide!
      if (
        room.monster.aiState === 'CHASE' &&
        room.monster.targetPlayerId === player.id &&
        Math.hypot(room.monster.x - player.x, room.monster.z - player.z) < 6.5
      ) {
        room.monster.sawTargetHide = true;
      }

      events.push({
        type: 'locker_toggle',
        actorId: player.id,
        actorName: player.name,
        targetId: locker.id,
        x: locker.x,
        z: locker.z,
        message: `${player.name} hid inside a locker.`,
        timestamp: nowMs,
      });
    }
    return events;
  }

  if (action === 'secret') {
    const sp = room.secretPassages.find((s) => s.id === targetId && !s.opened);
    if (sp && Math.hypot(player.x - sp.x, player.z - sp.z) <= 3.3) {
      sp.opened = true;
      events.push({
        type: 'secret_opened',
        actorId: player.id,
        actorName: player.name,
        targetId: sp.id,
        x: sp.x,
        z: sp.z,
        message: `${player.name} opened secret passage: ${sp.label}!`,
        timestamp: nowMs,
      });
    }
    return events;
  }

  if (action === 'exit') {
    if (
      room.exitUnlocked &&
      Math.hypot(player.x - level.exitGate.x, player.z - level.exitGate.z) <= 3.6
    ) {
      player.escaped = true;
      player.hidingLockerId = null;
      events.push({
        type: 'player_escaped',
        actorId: player.id,
        actorName: player.name,
        x: level.exitGate.x,
        z: level.exitGate.z,
        message: `${player.name} escaped through the main exit!`,
        timestamp: nowMs,
      });
      evaluateMatchOutcome(room, events, nowMs);
    }
    return events;
  }

  return events;
}

export function evaluateMatchOutcome(
  room: RoomSnapshot,
  events: GameEventMessage[],
  nowMs: number
): MatchOutcome | null {
  if (room.phase !== 'playing') return room.outcome;

  const escapedCount = room.players.filter((p) => p.escaped).length;
  const activeSurvivors = room.players.filter((p) => p.alive && !p.escaped).length;

  // If all remaining living players have escaped (and at least 1 escaped) -> Victory!
  if (escapedCount > 0 && activeSurvivors === 0) {
    room.phase = 'victory';
    room.outcome = 'escaped';
    events.push({
      type: 'match_ended',
      message: `ESCAPED! ${escapedCount} survivor${escapedCount > 1 ? 's' : ''} made it out alive!`,
      timestamp: nowMs,
    });
    return 'escaped';
  }

  // If zero players escaped and zero are alive -> Defeat (Caught)
  if (escapedCount === 0 && activeSurvivors === 0 && room.players.length > 0) {
    room.phase = 'gameover';
    room.outcome = 'caught';
    events.push({
      type: 'match_ended',
      message: 'ALL SURVIVORS CAUGHT! The Warden claimed the night.',
      timestamp: nowMs,
    });
    return 'caught';
  }

  // Timer ran out
  if (room.timeRemaining <= 0) {
    if (escapedCount > 0) {
      room.phase = 'victory';
      room.outcome = 'escaped';
      events.push({
        type: 'match_ended',
        message: `TIME EXPIRED — ${escapedCount} survivor${escapedCount > 1 ? 's' : ''} escaped!`,
        timestamp: nowMs,
      });
      return 'escaped';
    } else {
      room.phase = 'gameover';
      room.outcome = 'timeout';
      events.push({
        type: 'match_ended',
        message: 'TIME EXPIRED! The school doors sealed shut.',
        timestamp: nowMs,
      });
      return 'timeout';
    }
  }

  return null;
}

export function stepRoomSimulation(
  room: RoomSnapshot,
  dt: number,
  nowMs: number = Date.now()
): GameEventMessage[] {
  if (room.phase !== 'playing') return [];
  const clampedDt = Math.min(dt, 0.1);
  const level = getLevelConfig(room.levelId);

  room.elapsedTime += clampedDt;
  room.timeRemaining = Math.max(0, room.timeRemaining - clampedDt);

  for (const p of room.players) {
    if (p.emoteTimer > 0) {
      p.emoteTimer = Math.max(0, p.emoteTimer - clampedDt);
      if (p.emoteTimer === 0) {
        p.activeEmote = null;
      }
    }
  }

  const events = stepMonsterAI(
    room.monster,
    room.players,
    level,
    room.secretPassages,
    room.exitUnlocked,
    clampedDt,
    nowMs
  );

  // Auto-trigger escape if a living player steps directly onto the unlocked exit tile
  if (room.exitUnlocked) {
    for (const p of room.players) {
      if (p.alive && !p.escaped) {
        if (Math.hypot(p.x - level.exitGate.x, p.z - level.exitGate.z) <= 2.1) {
          const escEvents = handlePlayerInteraction(room, p.id, 'exit', 'exit', 0.1, nowMs);
          events.push(...escEvents);
        }
      }
    }
  }

  evaluateMatchOutcome(room, events, nowMs);
  return events;
}
