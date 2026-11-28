import type { CharacterPowerKind } from './characters.ts';
import type { GunType } from './weapons.ts';

export type ZoneType =
  | 'corridor'
  | 'classroom'
  | 'library'
  | 'basement'
  | 'playground'
  | 'secret';

export type CellType =
  | 'wall'
  | 'floor'
  | 'secret_door'
  | 'exit_gate'
  | 'window_wall';

export type MonsterAIState =
  | 'PATROL'
  | 'INVESTIGATE'
  | 'CHASE'
  | 'ATTACK_WINDUP'
  | 'ATTACK_COOLDOWN'
  | 'STUNNED';

export type PlayerAnimState =
  | 'idle'
  | 'walk'
  | 'sprint'
  | 'crouch'
  | 'jump'
  | 'hiding'
  | 'dead';

export type MatchPhase = 'lobby' | 'playing' | 'victory' | 'gameover';

export type MatchOutcome = 'escaped' | 'caught' | 'timeout';

export interface Vec2 {
  x: number;
  z: number;
}

export interface GridCoord {
  gx: number;
  gz: number;
}

export interface KeyItem {
  id: string;
  x: number;
  z: number;
  collected: boolean;
  collectedBy?: string;
  zone: ZoneType;
}

export interface GeneratorItem {
  id: string;
  x: number;
  z: number;
  progress: number; // 0 to 100
  activated: boolean;
  zone: ZoneType;
}

export interface MedkitItem {
  id: string;
  x: number;
  z: number;
  collected: boolean;
  collectedBy?: string;
  healAmount: number;
  zone: ZoneType;
}

export interface GunItem {
  id: string;
  gunType: GunType;
  name: string;
  x: number;
  z: number;
  ammo: number; // Always 7 bullets
  collected: boolean;
  collectedBy?: string;
  zone: ZoneType;
}

export interface LockerItem {
  id: string;
  x: number;
  z: number;
  facingYaw: number;
  occupiedBy: string | null;
}

export interface SecretPassageItem {
  id: string;
  gx: number;
  gz: number;
  x: number;
  z: number;
  opened: boolean;
  label: string;
}

export interface PropPlacement {
  type: 'desk' | 'chalkboard' | 'bookshelf' | 'boiler' | 'swing' | 'tree' | 'bench' | 'crate';
  x: number;
  z: number;
  yaw: number;
}

export interface StageInfo {
  stageId: number; // 1 to 10
  name: string;
  subtitle: string;
  startLevel: number;
  endLevel: number;
  accentHex: string;
}

export interface LevelConfig {
  id: number; // 1 to 50
  stageId: number; // 1 to 10
  stageName: string;
  levelInStage: number; // 1 to 5
  name: string;
  subtitle: string;
  description: string;
  tileSize: number;
  width: number;
  height: number;
  timeLimitSec: number;
  medkitSpawnCount: number;
  monsterPatrolSpeed: number;
  monsterChaseSpeed: number;
  monsterVisionRange: number;
  monsterHearingRange: number;
  monsterAttackDamage: number;
  monsterWindupSec: number;
  monsterCooldownSec: number;
  fogColor: number;
  fogDensity: number;
  skyColor: number;
  ambientHex: number;
  moonColor: number;
  moonIntensity: number;
  grid: CellType[][]; // [gz][gx]
  zones: ZoneType[][]; // [gz][gx]
  playerSpawns: Array<{ x: number; z: number; yaw: number }>;
  monsterSpawn: { x: number; z: number };
  patrolWaypoints: Vec2[];
  keyCandidateSpots: Array<{ x: number; z: number; zone: ZoneType }>;
  generatorSpots: Array<{ x: number; z: number; zone: ZoneType }>;
  medkitCandidateSpots: Array<{ x: number; z: number; zone: ZoneType }>;
  gunSpots: Array<{ gunType: GunType; x: number; z: number; zone: ZoneType }>;
  lockers: Array<{ x: number; z: number; facingYaw: number }>;
  secretPassages: Array<{ gx: number; gz: number; label: string }>;
  exitGate: { gx: number; gz: number; x: number; z: number; facingYaw: number };
  props: PropPlacement[];
  flickerLights: Array<{ x: number; z: number; color: number; intensity: number }>;
}

export interface PlayerState {
  id: string;
  uid: string | null;
  name: string;
  characterId: string;
  skinId: string;
  flashlightId: string;
  emoteId: string;
  powerVfxId: string;
  activeEmote: string | null;
  emoteTimer: number;
  color: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  powerActiveTimer: number;
  powerCooldownTimer: number;
  powerAnimTimer: number;
  weaknessDebuffTimer: number;
  lastPowerActivatedAtMs: number;
  gunType: GunType;
  ammo: number;
  maxAmmo: number;
  fireCooldownTimer: number;
  battery: number;
  flashlightOn: boolean;
  crouching: boolean;
  sprinting: boolean;
  jumping: boolean;
  alive: boolean;
  escaped: boolean;
  hidingLockerId: string | null;
  animState: PlayerAnimState;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
  invulnTimer: number;
  keysCollectedBySelf: number;
  generatorsHelped: number;
}

export interface MonsterState {
  x: number;
  z: number;
  yaw: number;
  aiState: MonsterAIState;
  speed: number;
  targetPlayerId: string | null;
  lastKnownX: number;
  lastKnownZ: number;
  waypointIndex: number;
  path: GridCoord[];
  pathRecalcTimer: number;
  searchTimer: number;
  windupTimer: number;
  cooldownTimer: number;
  stunTimer: number;
  alertLevel: number; // 0 to 1 for UI/audio cues
  sawTargetHide: boolean;
}

export interface RoomSummary {
  roomCode: string;
  roomName: string;
  hostName: string;
  levelId: number;
  levelName: string;
  playerCount: number;
  maxPlayers: number;
  phase: MatchPhase;
  isPrivate: boolean;
  hasPassword: boolean;
  createdAtMs: number;
}

export interface RoomSnapshot {
  roomCode: string;
  roomName: string;
  isPrivate: boolean;
  hasPassword: boolean;
  createdAtMs: number;
  hostId: string;
  levelId: number;
  maxPlayers: number;
  phase: MatchPhase;
  outcome: MatchOutcome | null;
  timeRemaining: number;
  elapsedTime: number;
  exitUnlocked: boolean;
  keysCollected: number;
  totalKeys: number;
  generatorsActivated: number;
  totalGenerators: number;
  players: PlayerState[];
  monster: MonsterState;
  keys: KeyItem[];
  generators: GeneratorItem[];
  medkits: MedkitItem[];
  guns: GunItem[];
  lockers: LockerItem[];
  secretPassages: SecretPassageItem[];
}

export interface GameEventMessage {
  type:
    | 'key_collected'
    | 'generator_activated'
    | 'medkit_used'
    | 'gun_collected'
    | 'gun_fired'
    | 'monster_stunned'
    | 'power_activated'
    | 'weakness_triggered'
    | 'emote_used'
    | 'exit_unlocked'
    | 'secret_opened'
    | 'player_hit'
    | 'player_eliminated'
    | 'player_escaped'
    | 'player_disconnected'
    | 'player_reconnected'
    | 'player_kicked'
    | 'locker_toggle'
    | 'monster_spotted'
    | 'match_ended';
  actorId?: string;
  actorName?: string;
  targetId?: string;
  gunType?: GunType;
  powerKind?: CharacterPowerKind;
  powerVfxId?: string;
  emoteId?: string;
  hitMonster?: boolean;
  x?: number;
  z?: number;
  message: string;
  timestamp: number;
}

export type ClientWSMessage =
  | { type: 'authenticate'; idToken: string }
  | { type: 'ping'; ts: number }
  | { type: 'list_rooms' }
  | {
      type: 'create_room';
      playerName: string;
      characterId?: string;
      skinId?: string;
      flashlightId?: string;
      emoteId?: string;
      powerVfxId?: string;
      uid: string | null;
      levelId: number;
      maxPlayers: number;
      roomName?: string;
      isPrivate?: boolean;
      roomPassword?: string;
      soloQuickStart?: boolean;
    }
  | {
      type: 'join_room';
      roomCode: string;
      playerName: string;
      characterId?: string;
      skinId?: string;
      flashlightId?: string;
      emoteId?: string;
      powerVfxId?: string;
      uid: string | null;
      roomPassword?: string;
    }
  | {
      type: 'quick_match';
      playerName: string;
      characterId?: string;
      skinId?: string;
      flashlightId?: string;
      emoteId?: string;
      powerVfxId?: string;
      levelId?: number;
    }
  | {
      type: 'reconnect_room';
      roomCode: string;
      reconnectToken: string;
      idToken?: string;
    }
  | { type: 'leave_room' }
  | { type: 'toggle_ready' }
  | { type: 'select_character'; characterId: string }
  | {
      type: 'update_cosmetics';
      skinId?: string;
      flashlightId?: string;
      emoteId?: string;
      powerVfxId?: string;
    }
  | { type: 'set_level'; levelId: number }
  | { type: 'update_room_settings'; isPrivate?: boolean; roomName?: string }
  | { type: 'kick_player'; targetPlayerId: string }
  | { type: 'start_match' }
  | { type: 'restart_match'; levelId?: number }
  | { type: 'activate_power'; adminPreview?: boolean }
  | { type: 'trigger_emote'; emoteId?: string }
  | {
      type: 'admin_set_flags';
      shopEnabled: boolean;
      characterPowersEnabled: boolean;
      publicLaunched: boolean;
      disabledItemIds: string[];
      announcement: string;
    }
  | { type: 'fire_gun'; yaw: number; pitch: number }
  | {
      type: 'player_update';
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      stamina: number;
      battery: number;
      flashlightOn: boolean;
      crouching: boolean;
      sprinting: boolean;
      jumping: boolean;
      animState: PlayerAnimState;
    }
  | {
      type: 'interact';
      action: 'key' | 'generator' | 'medkit' | 'gun' | 'locker' | 'secret' | 'exit';
      targetId: string;
      holdDt?: number;
    };

export type ServerWSMessage =
  | { type: 'welcome'; playerId: string }
  | { type: 'auth_ok'; uid: string; email: string | null; emailVerified: boolean }
  | { type: 'auth_error'; message: string }
  | { type: 'pong'; ts: number }
  | {
      type: 'feature_flags';
      flags: {
        shopEnabled: boolean;
        characterPowersEnabled: boolean;
        publicLaunched: boolean;
        disabledItemIds: string[];
        announcement: string;
        updatedAtMs: number;
      };
    }
  | { type: 'rooms_list'; rooms: RoomSummary[] }
  | { type: 'room_joined'; room: RoomSnapshot; playerId: string; reconnectToken?: string }
  | { type: 'room_state'; room: RoomSnapshot }
  | { type: 'game_event'; event: GameEventMessage }
  | { type: 'kicked'; reason: string }
  | { type: 'error'; message: string };
