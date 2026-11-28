import { getCharacterConfig } from './characters.ts';
import {
  findPath,
  gridToWorld,
  hasLineOfSight,
  resolveCircleWallCollision,
} from './collision.ts';
import type {
  GameEventMessage,
  LevelConfig,
  MonsterState,
  PlayerState,
  SecretPassageItem,
} from './types.ts';

export const MONSTER_RADIUS = 0.55;
export const MONSTER_ATTACK_RANGE = 2.2;
export const MONSTER_WINDUP_DURATION = 0.30;
export const MONSTER_COOLDOWN_DURATION = 0.95;

export function createInitialMonster(level: LevelConfig): MonsterState {
  return {
    x: level.monsterSpawn.x,
    z: level.monsterSpawn.z,
    yaw: 0,
    aiState: 'PATROL',
    speed: level.monsterPatrolSpeed,
    targetPlayerId: null,
    lastKnownX: level.monsterSpawn.x,
    lastKnownZ: level.monsterSpawn.z,
    waypointIndex: 0,
    path: [],
    pathRecalcTimer: 0,
    searchTimer: 0,
    windupTimer: 0,
    cooldownTimer: 0,
    stunTimer: 0,
    alertLevel: 0,
    sawTargetHide: false,
  };
}

interface DetectionResult {
  player: PlayerState;
  dist: number;
  bySight: boolean;
}

function detectBestPlayer(
  monster: MonsterState,
  players: PlayerState[],
  level: LevelConfig,
  secretPassages: SecretPassageItem[],
  exitUnlocked: boolean
): DetectionResult | null {
  let best: DetectionResult | null = null;

  for (const p of players) {
    if (!p.alive || p.escaped) continue;
    // Hiding in locker conceals the player unless monster directly witnessed them enter from very close
    if (p.hidingLockerId && !(monster.targetPlayerId === p.id && monster.sawTargetHide)) {
      continue;
    }

    const dx = p.x - monster.x;
    const dz = p.z - monster.z;
    const dist = Math.hypot(dx, dz);

    const char = getCharacterConfig(p.characterId);
    const stealthVeil = p.powerActiveTimer > 0 && char.powerKind === 'silent_veil';
    const scoutStealth = p.powerActiveTimer > 0 && char.powerKind === 'scout_pulse';

    // Effective vision distance increases strongly when player's flashlight is on or character has high visibility weakness,
    // decreases when crouching or veiled
    const visionRange =
      level.monsterVisionRange *
      char.visionMult *
      (p.flashlightOn ? 1.28 : 0.88) *
      (p.crouching ? 0.72 : 1.0) *
      (stealthVeil ? 0.48 : 1.0);
    // Effective hearing distance scales with character noiseMult (e.g. Heavy Frame / Clanking Toolbelt),
    // drops when crouching, silenced during silent_veil
    const hearingRange = stealthVeil
      ? 0
      : level.monsterHearingRange *
        char.noiseMult *
        (scoutStealth ? 0.82 : 1.0) *
        (p.sprinting ? 1.45 : p.crouching ? 0.45 : 0.92);

    let detected = false;
    let bySight = false;

    if (dist <= visionRange) {
      const los = hasLineOfSight(
        monster.x,
        monster.z,
        p.x,
        p.z,
        level,
        secretPassages,
        exitUnlocked
      );
      if (los) {
        // Wide predatory FOV (~260 deg) OR close 360 awareness
        const toPlayerAngle = Math.atan2(dx, dz);
        let angleDiff = Math.abs(toPlayerAngle - monster.yaw);
        if (angleDiff > Math.PI) angleDiff = Math.PI * 2 - angleDiff;
        if (angleDiff <= Math.PI * 0.72 || (!stealthVeil && dist <= 6.5)) {
          detected = true;
          bySight = true;
        }
      }
    }

    // Proximity / Footstep hearing (detects sprinting across hearingRange or walking up close)
    if (
      !detected &&
      !stealthVeil &&
      dist <= hearingRange &&
      (p.sprinting || (!p.crouching && dist <= 5.5) || dist <= 4.0)
    ) {
      detected = true;
      bySight = false;
    }

    if (detected && (!best || dist < best.dist)) {
      best = { player: p, dist, bySight };
    }
  }

  return best;
}

function moveAlongPath(
  monster: MonsterState,
  goalX: number,
  goalZ: number,
  speed: number,
  dt: number,
  level: LevelConfig,
  secretPassages: SecretPassageItem[],
  exitUnlocked: boolean
): boolean {
  monster.pathRecalcTimer -= dt;
  const directSight = hasLineOfSight(
    monster.x,
    monster.z,
    goalX,
    goalZ,
    level,
    secretPassages,
    exitUnlocked
  );

  let nextX = goalX;
  let nextZ = goalZ;

  if (!directSight) {
    if (monster.path.length === 0 || monster.pathRecalcTimer <= 0) {
      monster.path = findPath(
        monster.x,
        monster.z,
        goalX,
        goalZ,
        level,
        secretPassages,
        exitUnlocked
      );
      monster.pathRecalcTimer = 0.45;
    }
    if (monster.path.length > 0) {
      const wp = gridToWorld(monster.path[0].gx, monster.path[0].gz, level.tileSize);
      const distWp = Math.hypot(wp.x - monster.x, wp.z - monster.z);
      if (distWp < 0.55) {
        monster.path.shift();
      }
      if (monster.path.length > 0) {
        const curWp = gridToWorld(monster.path[0].gx, monster.path[0].gz, level.tileSize);
        nextX = curWp.x;
        nextZ = curWp.z;
      }
    }
  } else {
    monster.path = [];
  }

  const dx = nextX - monster.x;
  const dz = nextZ - monster.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.25) {
    return true;
  }

  const step = Math.min(dist, speed * dt);
  const targetX = monster.x + (dx / dist) * step;
  const targetZ = monster.z + (dz / dist) * step;
  const resolved = resolveCircleWallCollision(
    targetX,
    targetZ,
    MONSTER_RADIUS,
    level,
    secretPassages,
    exitUnlocked
  );
  monster.x = resolved.x;
  monster.z = resolved.z;

  // Smoothly turn yaw toward movement vector
  const desiredYaw = Math.atan2(dx, dz);
  let deltaYaw = desiredYaw - monster.yaw;
  while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
  while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
  monster.yaw += deltaYaw * Math.min(1, dt * 8);

  return Math.hypot(goalX - monster.x, goalZ - monster.z) < 0.65;
}

export function stepMonsterAI(
  monster: MonsterState,
  players: PlayerState[],
  level: LevelConfig,
  secretPassages: SecretPassageItem[],
  exitUnlocked: boolean,
  dt: number,
  nowMs: number
): GameEventMessage[] {
  const events: GameEventMessage[] = [];

  // Tick player invulnerability, weapon fire cooldown, character power timers & weakness debuffs
  for (const p of players) {
    const pChar = getCharacterConfig(p.characterId);
    if (p.invulnTimer > 0) {
      p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    }
    if (p.fireCooldownTimer > 0) {
      p.fireCooldownTimer = Math.max(0, p.fireCooldownTimer - dt);
    }
    if (p.powerAnimTimer > 0) {
      p.powerAnimTimer = Math.max(0, p.powerAnimTimer - dt);
    }
    if (p.weaknessDebuffTimer > 0) {
      p.weaknessDebuffTimer = Math.max(0, p.weaknessDebuffTimer - dt);
    }
    if (p.powerActiveTimer > 0) {
      const prevActive = p.powerActiveTimer;
      p.powerActiveTimer = Math.max(0, p.powerActiveTimer - dt);
      if (p.powerActiveTimer > 0 && pChar.forcesDarknessOnPower) {
        p.flashlightOn = false;
      }
      // Transition cleanly into post-power exhaustion weakness when surge expires
      if (prevActive > 0 && p.powerActiveTimer === 0 && pChar.postPowerDebuffSec > 0 && p.alive && !p.escaped) {
        p.weaknessDebuffTimer = pChar.postPowerDebuffSec;
        events.push({
          type: 'weakness_triggered',
          actorId: p.id,
          actorName: p.name,
          targetId: pChar.id,
          x: p.x,
          z: p.z,
          message: `${p.name} hit ${pChar.weaknessName} (${pChar.postPowerDebuffSec.toFixed(1)}s exhaustion)!`,
          timestamp: nowMs,
        });
      }
    }
    if (p.powerCooldownTimer > 0) {
      p.powerCooldownTimer = Math.max(0, p.powerCooldownTimer - dt);
    }
  }

  // Handle gun-shot stun recoil state
  if (monster.aiState === 'STUNNED') {
    monster.stunTimer -= dt;
    monster.speed = 0;
    monster.yaw += Math.sin(nowMs * 0.014) * dt * 2.5;
    if (monster.stunTimer <= 0) {
      monster.stunTimer = 0;
      monster.aiState = 'INVESTIGATE';
      monster.searchTimer = 5.5;
      monster.pathRecalcTimer = 0;
    }
    return events;
  }

  // Handle attack cooldown
  if (monster.aiState === 'ATTACK_COOLDOWN') {
    monster.cooldownTimer -= dt;
    monster.speed = level.monsterPatrolSpeed * 0.4;
    if (monster.cooldownTimer <= 0) {
      monster.aiState = 'INVESTIGATE';
      monster.searchTimer = 4.0;
    }
    return events;
  }

  // Handle telegraphed lunge windup -> hit check
  if (monster.aiState === 'ATTACK_WINDUP') {
    monster.windupTimer -= dt;
    monster.speed = level.monsterChaseSpeed * 0.45;
    const target = players.find((p) => p.id === monster.targetPlayerId);
    if (target && target.alive && !target.escaped) {
      const dx = target.x - monster.x;
      const dz = target.z - monster.z;
      monster.yaw = Math.atan2(dx, dz);
    }

    if (monster.windupTimer <= 0) {
      if (
        target &&
        target.alive &&
        !target.escaped &&
        !target.hidingLockerId &&
        target.invulnTimer <= 0
      ) {
        const dist = Math.hypot(target.x - monster.x, target.z - monster.z);
        const los = hasLineOfSight(
          monster.x,
          monster.z,
          target.x,
          target.z,
          level,
          secretPassages,
          exitUnlocked
        );
        if (dist <= MONSTER_ATTACK_RANGE + 0.6 && los) {
          const targetChar = getCharacterConfig(target.characterId);
          const ironSkinActive =
            target.powerActiveTimer > 0 && targetChar.powerKind === 'iron_skin';
          const baseDamage = level.monsterAttackDamage * targetChar.incomingDamageMult;
          const appliedDamage = ironSkinActive
            ? Math.round(baseDamage * 0.55)
            : Math.round(baseDamage);
          target.health = Math.max(0, target.health - appliedDamage);
          target.invulnTimer = 1.15;
          if (target.health <= 0) {
            target.alive = false;
            target.animState = 'dead';
            target.hidingLockerId = null;
            events.push({
              type: 'player_eliminated',
              targetId: target.id,
              actorName: target.name,
              x: target.x,
              z: target.z,
              message: `${target.name} was caught by The Warden!`,
              timestamp: nowMs,
            });
          } else {
            events.push({
              type: 'player_hit',
              targetId: target.id,
              actorName: target.name,
              x: target.x,
              z: target.z,
              message: ironSkinActive
                ? `${target.name} braced the slash (-${appliedDamage} HP, ${target.health} HP left)`
                : `${target.name} was slashed! (${target.health} HP left)`,
              timestamp: nowMs,
            });
          }
        }
      }
      monster.aiState = 'ATTACK_COOLDOWN';
      monster.cooldownTimer = level.monsterCooldownSec || MONSTER_COOLDOWN_DURATION;
    }
    return events;
  }

  // Sensory detection
  const detection = detectBestPlayer(monster, players, level, secretPassages, exitUnlocked);

  if (detection) {
    const wasChasing = monster.aiState === 'CHASE';
    monster.targetPlayerId = detection.player.id;
    monster.lastKnownX = detection.player.x;
    monster.lastKnownZ = detection.player.z;
    monster.sawTargetHide = false;
    monster.aiState = 'CHASE';
    monster.speed = level.monsterChaseSpeed;
    monster.alertLevel = Math.min(1, monster.alertLevel + dt * 2.5);

    if (!wasChasing && detection.bySight) {
      events.push({
        type: 'monster_spotted',
        targetId: detection.player.id,
        actorName: detection.player.name,
        x: monster.x,
        z: monster.z,
        message: `The Warden spotted ${detection.player.name}!`,
        timestamp: nowMs,
      });
    }

    // Enter windup telegraph if within lunge strike range with clear LOS
    if (
      detection.dist <= MONSTER_ATTACK_RANGE &&
      !detection.player.hidingLockerId &&
      hasLineOfSight(
        monster.x,
        monster.z,
        detection.player.x,
        detection.player.z,
        level,
        secretPassages,
        exitUnlocked
      )
    ) {
      monster.aiState = 'ATTACK_WINDUP';
      monster.windupTimer = level.monsterWindupSec || MONSTER_WINDUP_DURATION;
      return events;
    }

    moveAlongPath(
      monster,
      detection.player.x,
      detection.player.z,
      level.monsterChaseSpeed,
      dt,
      level,
      secretPassages,
      exitUnlocked
    );
    return events;
  }

  // Lost direct sight / player hid in locker -> transition CHASE -> INVESTIGATE (aggressive nearby search)
  if (monster.aiState === 'CHASE') {
    monster.aiState = 'INVESTIGATE';
    monster.searchTimer = 8.5;
    monster.pathRecalcTimer = 0;
  }

  if (monster.aiState === 'INVESTIGATE') {
    monster.speed = level.monsterPatrolSpeed * 1.28;
    monster.alertLevel = Math.max(0.35, monster.alertLevel - dt * 0.2);
    monster.searchTimer -= dt;
    const arrived = moveAlongPath(
      monster,
      monster.lastKnownX,
      monster.lastKnownZ,
      monster.speed,
      dt,
      level,
      secretPassages,
      exitUnlocked
    );

    if (arrived) {
      // Sweep-look nearby while searching for hidden players
      monster.yaw += Math.sin(monster.searchTimer * 2.4) * dt * 2.1;
    }

    if (monster.searchTimer <= 0) {
      monster.aiState = 'PATROL';
      monster.targetPlayerId = null;
      monster.sawTargetHide = false;
      monster.path = [];
    }
    return events;
  }

  // PATROL state: walk between school waypoints
  monster.aiState = 'PATROL';
  monster.speed = level.monsterPatrolSpeed;
  monster.alertLevel = Math.max(0, monster.alertLevel - dt * 0.4);

  if (level.patrolWaypoints.length > 0) {
    const wp = level.patrolWaypoints[monster.waypointIndex % level.patrolWaypoints.length];
    const reached = moveAlongPath(
      monster,
      wp.x,
      wp.z,
      level.monsterPatrolSpeed,
      dt,
      level,
      secretPassages,
      exitUnlocked
    );
    if (reached) {
      monster.waypointIndex = (monster.waypointIndex + 1) % level.patrolWaypoints.length;
      monster.path = [];
    }
  }

  return events;
}
