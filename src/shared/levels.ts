import type { CellType, LevelConfig, PropPlacement, StageInfo, Vec2, ZoneType } from './types.ts';
import { STAGE_GUN_TYPES, type GunType } from './weapons.ts';

export const TILE_SIZE = 3.0;
export const TOTAL_STAGES = 10;
export const LEVELS_PER_STAGE = 5;
export const TOTAL_LEVELS = TOTAL_STAGES * LEVELS_PER_STAGE; // 50 playable levels

interface StageBlueprint {
  stageId: number;
  stageName: string;
  subtitle: string;
  description: string;
  accentHex: string;
  fogColor: number;
  baseFogDensity: number;
  skyColor: number;
  ambientHex: number;
  moonColor: number;
  moonIntensity: number;
  flickerColor: number;
  secretLabel: string;
  defaultZone: ZoneType;
  zoneLegend: Record<string, ZoneType>;
  ascii: string[];
}

interface ParsedMapSpec {
  id: number;
  stageId: number;
  stageName: string;
  levelInStage: number;
  name: string;
  subtitle: string;
  description: string;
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
  ascii: string[];
  zoneLegend: Record<string, ZoneType>;
  defaultZone: ZoneType;
  flickerColor: number;
  secretLabel: string;
}

const DEFAULT_ZONE_LEGEND: Record<string, ZoneType> = {
  '.': 'corridor',
  C: 'classroom',
  B: 'library',
  U: 'basement',
  O: 'playground',
  R: 'secret',
  P: 'corridor',
  M: 'corridor',
  K: 'classroom',
  G: 'basement',
  H: 'corridor',
  L: 'corridor',
  W: 'corridor',
};

const TIER_TITLES = [
  'Nightfall',
  'Blackout',
  'Lockdown',
  'Blood Moon',
  'Final Toll',
];

function mirrorAsciiHorizontally(rows: string[]): string[] {
  return rows.map((row) => row.split('').reverse().join(''));
}

function parseLevel(spec: ParsedMapSpec): LevelConfig {
  const height = spec.ascii.length;
  const width = spec.ascii[0].length;
  const grid: CellType[][] = [];
  const zones: ZoneType[][] = [];

  const playerSpawns: Array<{ x: number; z: number; yaw: number }> = [];
  let monsterSpawn = { x: 4.5, z: 4.5 };
  const patrolWaypoints: Vec2[] = [];
  const keyCandidateSpots: Array<{ x: number; z: number; zone: ZoneType }> = [];
  const generatorSpots: Array<{ x: number; z: number; zone: ZoneType }> = [];
  const medkitCandidateSpots: Array<{ x: number; z: number; zone: ZoneType }> = [];
  const lockerCoords: Array<{ gx: number; gz: number }> = [];
  const secretPassages: Array<{ gx: number; gz: number; label: string }> = [];
  let exitGate = { gx: width - 2, gz: 1, x: (width - 1.5) * TILE_SIZE, z: 1.5 * TILE_SIZE, facingYaw: 0 };

  for (let gz = 0; gz < height; gz++) {
    const row = spec.ascii[gz];
    const gRow: CellType[] = [];
    const zRow: ZoneType[] = [];
    for (let gx = 0; gx < width; gx++) {
      const ch = row[gx] ?? '#';
      const worldX = (gx + 0.5) * TILE_SIZE;
      const worldZ = (gz + 0.5) * TILE_SIZE;

      if (ch === '#') {
        gRow.push('wall');
        zRow.push(spec.defaultZone);
      } else if (ch === 'S') {
        gRow.push('secret_door');
        zRow.push('secret');
        secretPassages.push({ gx, gz, label: spec.secretLabel });
      } else if (ch === 'E') {
        gRow.push('exit_gate');
        zRow.push(spec.defaultZone);
        exitGate = { gx, gz, x: worldX, z: worldZ, facingYaw: 0 };
      } else {
        gRow.push('floor');
        const zone = spec.zoneLegend[ch] ?? spec.defaultZone;
        zRow.push(zone);

        if (ch === 'P') {
          playerSpawns.push({ x: worldX, z: worldZ, yaw: 0 });
        } else if (ch === 'M') {
          monsterSpawn = { x: worldX, z: worldZ };
          patrolWaypoints.push({ x: worldX, z: worldZ });
        } else if (ch === 'K') {
          keyCandidateSpots.push({ x: worldX, z: worldZ, zone });
        } else if (ch === 'G') {
          generatorSpots.push({ x: worldX, z: worldZ, zone });
        } else if (ch === 'H') {
          medkitCandidateSpots.push({ x: worldX, z: worldZ, zone });
        } else if (ch === 'L') {
          lockerCoords.push({ gx, gz });
        } else if (ch === 'W') {
          patrolWaypoints.push({ x: worldX, z: worldZ });
        }
      }
    }
    grid.push(gRow);
    zones.push(zRow);
  }

  // Orient spawns toward the clearest open direction so player NEVER spawns facing a wall
  const dirs = [
    { dx: 0, dz: -1, yaw: 0 },
    { dx: 1, dz: 0, yaw: -Math.PI / 2 },
    { dx: 0, dz: 1, yaw: Math.PI },
    { dx: -1, dz: 0, yaw: Math.PI / 2 },
  ];

  for (const sp of playerSpawns) {
    const gx = Math.floor(sp.x / TILE_SIZE);
    const gz = Math.floor(sp.z / TILE_SIZE);
    let bestYaw = 0;
    let bestClear = -1;
    for (const d of dirs) {
      let clear = 0;
      for (let step = 1; step <= 6; step++) {
        const nx = gx + d.dx * step;
        const nz = gz + d.dz * step;
        if (nz < 0 || nz >= height || nx < 0 || nx >= width || grid[nz][nx] === 'wall') {
          break;
        }
        clear++;
      }
      if (clear > bestClear) {
        bestClear = clear;
        bestYaw = d.yaw;
      }
    }
    sp.yaw = bestYaw;
  }

  while (playerSpawns.length < 5 && playerSpawns.length > 0) {
    const base = playerSpawns[0];
    const idx = playerSpawns.length;
    const offset = idx % 2 === 0 ? 0.8 : -0.8;
    playerSpawns.push({
      x: base.x + (idx < 3 ? offset : 0),
      z: base.z + (idx >= 3 ? offset : 0),
      yaw: base.yaw,
    });
  }

  // Compute locker wall-flush orientation
  const lockers = lockerCoords.map(({ gx, gz }) => {
    const worldX = (gx + 0.5) * TILE_SIZE;
    const worldZ = (gz + 0.5) * TILE_SIZE;
    let facingYaw = 0;
    let offsetX = 0;
    let offsetZ = 0;
    if (gz > 0 && grid[gz - 1][gx] === 'wall') {
      facingYaw = 0;
      offsetZ = -TILE_SIZE * 0.32;
    } else if (gz < height - 1 && grid[gz + 1][gx] === 'wall') {
      facingYaw = Math.PI;
      offsetZ = TILE_SIZE * 0.32;
    } else if (gx > 0 && grid[gz][gx - 1] === 'wall') {
      facingYaw = Math.PI / 2;
      offsetX = -TILE_SIZE * 0.32;
    } else if (gx < width - 1 && grid[gz][gx + 1] === 'wall') {
      facingYaw = -Math.PI / 2;
      offsetX = TILE_SIZE * 0.32;
    }
    return { x: worldX + offsetX, z: worldZ + offsetZ, facingYaw };
  });

  // Orient exit gate facing into walkable corridor
  {
    const { gx, gz } = exitGate;
    if (gz + 1 < height && grid[gz + 1][gx] === 'floor') exitGate.facingYaw = 0;
    else if (gz - 1 >= 0 && grid[gz - 1][gx] === 'floor') exitGate.facingYaw = Math.PI;
    else if (gx + 1 < width && grid[gz][gx + 1] === 'floor') exitGate.facingYaw = Math.PI / 2;
    else exitGate.facingYaw = -Math.PI / 2;
  }

  // Deterministic architectural props based on zone tiles (keep keys, gens, medkits, guns, lockers & spawns clear)
  const props: PropPlacement[] = [];
  const occupiedKeys = new Set<string>();
  for (const k of keyCandidateSpots) occupiedKeys.add(`${Math.floor(k.x / TILE_SIZE)},${Math.floor(k.z / TILE_SIZE)}`);
  for (const g of generatorSpots) occupiedKeys.add(`${Math.floor(g.x / TILE_SIZE)},${Math.floor(g.z / TILE_SIZE)}`);
  for (const h of medkitCandidateSpots) occupiedKeys.add(`${Math.floor(h.x / TILE_SIZE)},${Math.floor(h.z / TILE_SIZE)}`);
  for (const l of lockerCoords) occupiedKeys.add(`${l.gx},${l.gz}`);
  for (const sp of playerSpawns) occupiedKeys.add(`${Math.floor(sp.x / TILE_SIZE)},${Math.floor(sp.z / TILE_SIZE)}`);
  occupiedKeys.add(`${Math.floor(monsterSpawn.x / TILE_SIZE)},${Math.floor(monsterSpawn.z / TILE_SIZE)}`);

  // Compute 5 guaranteed BFS-reachable Gun spots spread across the full stage (NW, NE, Center, SW, SE)
  const gunSpots: Array<{ gunType: GunType; x: number; z: number; zone: ZoneType }> = [];
  const startSpawn = playerSpawns[0] ?? { x: 4.5, z: 4.5 };
  const sGx = Math.floor(startSpawn.x / TILE_SIZE);
  const sGz = Math.floor(startSpawn.z / TILE_SIZE);
  const visited = new Set<string>([`${sGx},${sGz}`]);
  const bfsQueue: Array<{ gx: number; gz: number }> = [{ gx: sGx, gz: sGz }];
  const reachableFree: Array<{ gx: number; gz: number }> = [];
  while (bfsQueue.length > 0) {
    const cur = bfsQueue.shift()!;
    const key = `${cur.gx},${cur.gz}`;
    if (!occupiedKeys.has(key) && grid[cur.gz][cur.gx] === 'floor') {
      reachableFree.push(cur);
    }
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = cur.gx + dx;
      const nz = cur.gz + dz;
      if (nx <= 0 || nx >= width - 1 || nz <= 0 || nz >= height - 1) continue;
      const nk = `${nx},${nz}`;
      if (visited.has(nk)) continue;
      if (grid[nz][nx] === 'wall') continue;
      visited.add(nk);
      bfsQueue.push({ gx: nx, gz: nz });
    }
  }

  // 5 anchor targets across the entire stage so all 5 guns span the full map (1 near start corridor + 4 wings)
  const sectorAnchors: Array<[number, number]> = [
    [Math.max(2, sGx - 2), Math.max(2, sGz - 1)], // Near opening wing (Pistol)
    [Math.floor(width * 0.2), Math.floor(height * 0.25)], // NW wing (Shotgun)
    [Math.floor(width * 0.8), Math.floor(height * 0.25)], // NE wing (SMG)
    [Math.floor(width * 0.5), Math.floor(height * 0.5)], // Central school core (Rifle)
    [Math.floor(width * 0.78), Math.floor(height * 0.78)], // SE wing (Magnum)
  ];

  const chosenGunTiles = new Set<string>();
  for (let i = 0; i < STAGE_GUN_TYPES.length; i++) {
    const [ax, az] = sectorAnchors[i];
    let bestTile: { gx: number; gz: number } | null = null;
    let bestScore = Infinity;
    for (const tile of reachableFree) {
      const tk = `${tile.gx},${tile.gz}`;
      if (chosenGunTiles.has(tk)) continue;
      const score = Math.hypot(tile.gx - ax, tile.gz - az);
      if (score < bestScore) {
        bestScore = score;
        bestTile = tile;
      }
    }
    if (bestTile) {
      const tk = `${bestTile.gx},${bestTile.gz}`;
      chosenGunTiles.add(tk);
      occupiedKeys.add(tk);
      gunSpots.push({
        gunType: STAGE_GUN_TYPES[i],
        x: (bestTile.gx + 0.5) * TILE_SIZE,
        z: (bestTile.gz + 0.5) * TILE_SIZE,
        zone: zones[bestTile.gz][bestTile.gx],
      });
    }
  }

  for (let gz = 1; gz < height - 1; gz++) {
    for (let gx = 1; gx < width - 1; gx++) {
      if (grid[gz][gx] !== 'floor') continue;
      if (occupiedKeys.has(`${gx},${gz}`)) continue;
      const zone = zones[gz][gx];
      const wx = (gx + 0.5) * TILE_SIZE;
      const wz = (gz + 0.5) * TILE_SIZE;
      const wallN = grid[gz - 1][gx] === 'wall';
      const wallS = grid[gz + 1][gx] === 'wall';
      const wallW = grid[gz][gx - 1] === 'wall';
      const wallE = grid[gz][gx + 1] === 'wall';
      const hash = (gx * 31 + gz * 17 + spec.id * 13) % 11;

      if (zone === 'classroom') {
        if (wallN && hash % 3 === 0) {
          props.push({ type: 'chalkboard', x: wx, z: wz - TILE_SIZE * 0.44, yaw: 0 });
        } else if (!wallN && !wallS && !wallW && !wallE && hash % 4 === 0) {
          props.push({ type: 'desk', x: wx, z: wz, yaw: 0 });
        }
      } else if (zone === 'library') {
        if (wallW && hash % 2 === 0) {
          props.push({ type: 'bookshelf', x: wx - TILE_SIZE * 0.36, z: wz, yaw: Math.PI / 2 });
        } else if (wallE && hash % 2 === 1) {
          props.push({ type: 'bookshelf', x: wx + TILE_SIZE * 0.36, z: wz, yaw: -Math.PI / 2 });
        } else if (wallN && hash % 3 === 0) {
          props.push({ type: 'bookshelf', x: wx, z: wz - TILE_SIZE * 0.36, yaw: 0 });
        }
      } else if (zone === 'basement') {
        if (wallN && hash % 3 === 0) {
          props.push({ type: 'boiler', x: wx, z: wz - TILE_SIZE * 0.28, yaw: 0 });
        } else if ((wallW || wallE) && hash % 4 === 1) {
          props.push({ type: 'crate', x: wx + (wallW ? -0.9 : 0.9), z: wz, yaw: 0.2 });
        }
      } else if (zone === 'playground') {
        if (!wallN && !wallS && !wallW && !wallE && hash === 2) {
          props.push({ type: 'swing', x: wx, z: wz, yaw: 0.3 });
        } else if ((wallN || wallS) && hash === 5) {
          props.push({ type: 'bench', x: wx, z: wz + (wallN ? -0.9 : 0.9), yaw: wallN ? 0 : Math.PI });
        }
      } else if (zone === 'secret') {
        if (wallN && hash % 2 === 0) {
          props.push({ type: 'crate', x: wx, z: wz - 0.9, yaw: 0.4 });
        }
      }
    }
  }

  const flickerLights: Array<{ x: number; z: number; color: number; intensity: number }> = [];
  const stepWp = Math.max(1, Math.floor(patrolWaypoints.length / 4));
  for (let i = 0; i < patrolWaypoints.length && flickerLights.length < 4; i += stepWp) {
    flickerLights.push({
      x: patrolWaypoints[i].x,
      z: patrolWaypoints[i].z,
      color: spec.flickerColor,
      intensity: 5.5,
    });
  }

  return {
    id: spec.id,
    stageId: spec.stageId,
    stageName: spec.stageName,
    levelInStage: spec.levelInStage,
    name: spec.name,
    subtitle: spec.subtitle,
    description: spec.description,
    tileSize: TILE_SIZE,
    width,
    height,
    timeLimitSec: spec.timeLimitSec,
    medkitSpawnCount: spec.medkitSpawnCount,
    monsterPatrolSpeed: spec.monsterPatrolSpeed,
    monsterChaseSpeed: spec.monsterChaseSpeed,
    monsterVisionRange: spec.monsterVisionRange,
    monsterHearingRange: spec.monsterHearingRange,
    monsterAttackDamage: spec.monsterAttackDamage,
    monsterWindupSec: spec.monsterWindupSec,
    monsterCooldownSec: spec.monsterCooldownSec,
    fogColor: spec.fogColor,
    fogDensity: spec.fogDensity,
    skyColor: spec.skyColor,
    ambientHex: spec.ambientHex,
    moonColor: spec.moonColor,
    moonIntensity: spec.moonIntensity,
    grid,
    zones,
    playerSpawns,
    monsterSpawn,
    patrolWaypoints,
    keyCandidateSpots,
    generatorSpots,
    medkitCandidateSpots,
    gunSpots,
    lockers,
    secretPassages,
    exitGate,
    props,
    flickerLights,
  };
}

/**
 * 10 Distinct Stages (each expanding into 5 escalating levels = 50 total playable levels).
 * Every stage has 7-9 reachable medkit spots ('H'), 7-10 key spots ('K'), 3 generators ('G'),
 * 4-6 hiding lockers ('L'), and 1-2 secret passages ('S').
 */
const STAGE_BLUEPRINTS: StageBlueprint[] = [
  // STAGE 1 (Levels 1-5): SCHOOL CORRIDORS
  {
    stageId: 1,
    stageName: 'Stage 1: School Corridors',
    subtitle: 'Main Night Wing',
    description: 'Moonlit hallways, central library, classrooms, and courtyard wing. Scavenge medkits, find 5 keys, and power 3 generators.',
    accentHex: '#d4a559',
    fogColor: 0x090d14,
    baseFogDensity: 0.046,
    skyColor: 0x080c14,
    ambientHex: 0x182336,
    moonColor: 0x8ea9d4,
    moonIntensity: 0.68,
    flickerColor: 0xd9c28b,
    secretLabel: 'Janitor False Wall',
    defaultZone: 'corridor',
    zoneLegend: DEFAULT_ZONE_LEGEND,
    ascii: [
      '#########E##########',
      '#L..W....M.....W..L#',
      '#..H..........H....#',
      '#..###..####..###..#',
      '#..#CK..#BB#..KC#..#',
      '#..#CH..BBBB..HC#..#',
      '#W.CCC..BGBB..CCC.W#',
      '#..###..#BB#..###..#',
      '#..L....W..W....L..#',
      '#..H.............H.#',
      '###..####SS####..###',
      '#G#..#RRRRRRRR#..#K#',
      '#UU..#RKHRRRKR#..OO#',
      '#UU..####..####..OO#',
      '#UK..W...H....W..OO#',
      '#....L..P..P..L..OG#',
      '#.......P..P.....OK#',
      '#..W.......K....W..#',
      '####################',
    ],
  },

  // STAGE 2 (Levels 6-10): ABANDONED CLASSROOMS
  {
    stageId: 2,
    stageName: 'Stage 2: Abandoned Classrooms',
    subtitle: 'East Academic Wing',
    description: 'Chalk-dusted lecture halls and narrow study corridors. The Warden stalks doorways with relentless precision.',
    accentHex: '#6ee7b7',
    fogColor: 0x0b0e12,
    baseFogDensity: 0.05,
    skyColor: 0x090c10,
    ambientHex: 0x1c2625,
    moonColor: 0x9bb3a8,
    moonIntensity: 0.62,
    flickerColor: 0xc9b47a,
    secretLabel: 'Chalkboard Slide Door',
    defaultZone: 'classroom',
    zoneLegend: { ...DEFAULT_ZONE_LEGEND, '.': 'corridor' },
    ascii: [
      '##########E#########',
      '#L.CCK..W.MW..KCC.L#',
      '#..CCC...H....CCC..#',
      '#..###..####..###..#',
      '#W.H....#BB#....H.W#',
      '#..###..BBBB..###..#',
      '#..#GC..BKBB..CG#..#',
      '#..#CC..####..CC#..#',
      '#..L....W..W....L..#',
      '#..H...S....S...H..#',
      '####..##RRRR##..####',
      '#KC#..#RKHKKR#..#CK#',
      '#CC#..###..###..#CC#',
      '#CC..W........W..CC#',
      '#..H.L..P..P..L.H..#',
      '#..###..P..P..###..#',
      '#..#G......K...L#..#',
      '#..W............W..#',
      '####################',
    ],
  },

  // STAGE 3 (Levels 11-15): DARK BASEMENT
  {
    stageId: 3,
    stageName: 'Stage 3: Dark Basement',
    subtitle: 'Boiler & Utility Vaults',
    description: 'Flooded concrete passages beneath the academy. Steam pipes hiss in thick amber gloom while footsteps echo everywhere.',
    accentHex: '#f59e0b',
    fogColor: 0x0a0807,
    baseFogDensity: 0.056,
    skyColor: 0x070606,
    ambientHex: 0x241a15,
    moonColor: 0xc48f62,
    moonIntensity: 0.52,
    flickerColor: 0xe68a45,
    secretLabel: 'Coal Chute Hatch',
    defaultZone: 'basement',
    zoneLegend: { ...DEFAULT_ZONE_LEGEND, '.': 'basement' },
    ascii: [
      '#########E##########',
      '#L.UUW...M....WUU.L#',
      '#..UUH..####..HUU..#',
      '#..###..#KG#..###..#',
      '#W.UUU..UUUU..UUU.W#',
      '#..UUK..####..KUU..#',
      '#..###...H....###..#',
      '#..L....W..W....L..#',
      '###..###SSSS###..###',
      '#GU..#RRRRRRRR#..UG#',
      '#UU..#RKHRRRKR#..UU#',
      '#UH..####..####..HU#',
      '#W...W........W...W#',
      '#..###..P..P..###..#',
      '#..#KU..P..P..UK#..#',
      '#..L....H..W....L..#',
      '#..H.............H.#',
      '####################',
    ],
  },

  // STAGE 4 (Levels 16-20): UNDERGROUND MAZE
  {
    stageId: 4,
    stageName: 'Stage 4: Underground Maze',
    subtitle: 'Subterranean Foundations',
    description: 'A claustrophobic maintenance labyrinth built below the boilers. Open masonry shortcuts and time your sprints carefully.',
    accentHex: '#c084fc',
    fogColor: 0x08070d,
    baseFogDensity: 0.06,
    skyColor: 0x06050a,
    ambientHex: 0x1d1729,
    moonColor: 0x8f88c2,
    moonIntensity: 0.48,
    flickerColor: 0xb075d9,
    secretLabel: 'Masonry Pivot Wall',
    defaultZone: 'basement',
    zoneLegend: { ...DEFAULT_ZONE_LEGEND, '.': 'basement' },
    ascii: [
      '##########E#########',
      '#L..W....UM....W..L#',
      '#..####..UU..####..#',
      '#..#GK#..UH..#KG#..#',
      '#..UUU...WW...UUU..#',
      '#..UH..######..HU..#',
      '#W.UU..#RKRR#..UU.W#',
      '#..##..SRHRRS..##..#',
      '#..L....####....L..#',
      '#..UU..W....W..UU..#',
      '#..UH..##..##..HU..#',
      '#..KU..##..##..UK..#',
      '#..####..H...####..#',
      '#W......P..P......W#',
      '#..L....P..P....L..#',
      '#..###..H..K..###..#',
      '#..#G..........K#..#',
      '#..W............W..#',
      '####################',
    ],
  },

  // STAGE 5 (Levels 21-25): MIDNIGHT LIBRARY
  {
    stageId: 5,
    stageName: 'Stage 5: Midnight Library',
    subtitle: 'Grand Archives & Reading Stacks',
    description: 'Towering oak bookcases and narrow reading aisles. Sound carries across the vaulted hall—crouch or trigger stealth powers.',
    accentHex: '#fbbf24',
    fogColor: 0x0c0a08,
    baseFogDensity: 0.052,
    skyColor: 0x080706,
    ambientHex: 0x261f16,
    moonColor: 0xd4b68c,
    moonIntensity: 0.56,
    flickerColor: 0xf0c259,
    secretLabel: 'Rotating Bookcase',
    defaultZone: 'library',
    zoneLegend: { ...DEFAULT_ZONE_LEGEND, '.': 'library' },
    ascii: [
      '#########E##########',
      '#L..W....M.....W..L#',
      '#..BBH........HBB..#',
      '#..##..######..##..#',
      '#..BK..#BBBB#..KB..#',
      '#W.BB..BGBBBB..BB.W#',
      '#..##..#BHBK#..##..#',
      '#..L....W..W....L..#',
      '#..###..####..###..#',
      '#..#GB..#RR#..BG#..#',
      '#H.BBB..SRRS..BBB.H#',
      '#..###..#RK#..###..#',
      '#..W....#RR#....W..#',
      '#....####SS####....#',
      '#..L..H.P..P.H..L..#',
      '#..BK...P..P...KB..#',
      '#..BB..........BB..#',
      '#..W....K..H....W..#',
      '####################',
    ],
  },

  // STAGE 6 (Levels 26-30): SCIENCE LABORATORIES
  {
    stageId: 6,
    stageName: 'Stage 6: Science Laboratories',
    subtitle: 'Chemistry & Specimen Wing',
    description: 'Sterile tiled labs bathed in sickly fluorescent teal. Split wing corridors force rapid escapes and medkit triage.',
    accentHex: '#2dd4bf',
    fogColor: 0x071010,
    baseFogDensity: 0.055,
    skyColor: 0x050b0c,
    ambientHex: 0x152829,
    moonColor: 0x7dd3c8,
    moonIntensity: 0.58,
    flickerColor: 0x5eead4,
    secretLabel: 'Fume Hood Partition',
    defaultZone: 'classroom',
    zoneLegend: { ...DEFAULT_ZONE_LEGEND, '.': 'corridor' },
    ascii: [
      '##########E#########',
      '#L..W...M.....W...L#',
      '#..H..........H....#',
      '####..###..###..####',
      '#CK#..#CC..CC#..#KC#',
      '#CC....C....C....CC#',
      '#CG#..#CH..HC#..#GC#',
      '####..###..###..####',
      '#W..L...W..W...L..W#',
      '#......##SS##......#',
      '#..##..#RRRR#..##..#',
      '#..#K..#RKHR#..K#..#',
      '#..##..##..##..##..#',
      '#..H...W....W...H..#',
      '#....L..P..P..L....#',
      '#..#K...P..P...K#..#',
      '#..##....G.....##..#',
      '#..W.....H......W..#',
      '####################',
    ],
  },

  // STAGE 7 (Levels 31-35): DORMITORY WING
  {
    stageId: 7,
    stageName: 'Stage 7: Dormitory Wing',
    subtitle: 'North Boarding Quarters',
    description: 'Long darkened bunk corridors with tight room alcoves. Lockers are your lifeline when The Warden sweeps the hall.',
    accentHex: '#818cf8',
    fogColor: 0x080912,
    baseFogDensity: 0.056,
    skyColor: 0x060710,
    ambientHex: 0x1a1d30,
    moonColor: 0x9aa4e8,
    moonIntensity: 0.54,
    flickerColor: 0xa5b4fc,
    secretLabel: 'Wardrobe False Back',
    defaultZone: 'corridor',
    zoneLegend: DEFAULT_ZONE_LEGEND,
    ascii: [
      '#########E##########',
      '#L..W....M.....W..L#',
      '#..###..####..###..#',
      '#..#K#..H..H..#K#..#',
      '#..#C....CC....C#..#',
      '#W.###..#GG#..###.W#',
      '#..L....#..#....L..#',
      '#..###..####..###..#',
      '#..#CH..S..S..HC#..#',
      '#..#CK..RRRR..KC#..#',
      '#..###..RKHR..###..#',
      '#..W....####....W..#',
      '#....L........L....#',
      '#..###..P..P..###..#',
      '#..#H...P..P...H#..#',
      '#..#K..........K#..#',
      '#..###...G....###..#',
      '#..W.....H......W..#',
      '####################',
    ],
  },

  // STAGE 8 (Levels 36-40): FLOODED BOILER TUNNELS
  {
    stageId: 8,
    stageName: 'Stage 8: Flooded Boiler Tunnels',
    subtitle: 'Deep Sub-Level Drainage',
    description: 'Crushing crimson emergency lighting and brutal tunnel loops. The Warden runs far faster than standard sprint—use character powers!',
    accentHex: '#f97316',
    fogColor: 0x100706,
    baseFogDensity: 0.062,
    skyColor: 0x0b0505,
    ambientHex: 0x2b1714,
    moonColor: 0xe07a5f,
    moonIntensity: 0.48,
    flickerColor: 0xf97316,
    secretLabel: 'Floodgate Bulkhead',
    defaultZone: 'basement',
    zoneLegend: { ...DEFAULT_ZONE_LEGEND, '.': 'basement' },
    ascii: [
      '##########E#########',
      '#L.W.....M.....W..L#',
      '#..UUH..####..HUU..#',
      '#..##...#GU#...##..#',
      '#..#K..UUUUUU..K#..#',
      '#W.##..##..##..##.W#',
      '#..UU...W..W...UU..#',
      '#..###..####..###..#',
      '#..#GU..SRRS..UG#..#',
      '#..#UH..RKHR..HU#..#',
      '#..###..####..###..#',
      '#..L....W..W....L..#',
      '#..##..######..##..#',
      '#W.UK...P..P...KU.W#',
      '#..L.H..P..P..H.L..#',
      '#..###........###..#',
      '#..#K....H.....K#..#',
      '#..W............W..#',
      '####################',
    ],
  },

  // STAGE 9 (Levels 41-45): FORBIDDEN COURTYARD
  {
    stageId: 9,
    stageName: 'Stage 9: Forbidden Courtyard',
    subtitle: 'Mist-Choked Midnight Grounds',
    description: 'Open moonlit schoolyard encircled by ruined cloisters. Long sightlines let The Warden spot flashlights from afar.',
    accentHex: '#38bdf8',
    fogColor: 0x070c14,
    baseFogDensity: 0.052,
    skyColor: 0x060a14,
    ambientHex: 0x162436,
    moonColor: 0x93c5fd,
    moonIntensity: 0.72,
    flickerColor: 0x7dd3fc,
    secretLabel: 'Ivy Cloister Gate',
    defaultZone: 'playground',
    zoneLegend: { ...DEFAULT_ZONE_LEGEND, '.': 'playground' },
    ascii: [
      '#########E##########',
      '#OOOW....M....WOOO.#',
      '#OOH....OOOO....HOO#',
      '#OO..###....###..OO#',
      '#OK..#G#....#G#..KO#',
      '#OO..#.#.OO.#.#..OO#',
      '#W...W..OHOO..W...W#',
      '#..###..####..###..#',
      '#..#L...#RR#...L#..#',
      '#..OO...SRRS...OO..#',
      '#..#K...RKHR...K#..#',
      '#..###..####..###..#',
      '#..L....W..W....L..#',
      '#..OH...P..P...HO..#',
      '#..OO...P..P...OO..#',
      '#..#K....OO....K#..#',
      '#..##....G.....##..#',
      '#..W.....H......W..#',
      '####################',
    ],
  },

  // STAGE 10 (Levels 46-50): FINAL NIGHTMARE ESCAPE
  {
    stageId: 10,
    stageName: 'Stage 10: Final Nightmare Escape',
    subtitle: 'The Warden’s Domain',
    description: 'Maximum terror across the entire cursed compound—playground, library, classrooms, and vault. Only master coordination and stamina timing survive.',
    accentHex: '#ef4444',
    fogColor: 0x10060a,
    baseFogDensity: 0.054,
    skyColor: 0x0b0509,
    ambientHex: 0x2b151e,
    moonColor: 0xfca5a5,
    moonIntensity: 0.68,
    flickerColor: 0xef4444,
    secretLabel: 'Blood-Sealed Vault Door',
    defaultZone: 'corridor',
    zoneLegend: DEFAULT_ZONE_LEGEND,
    ascii: [
      '#########E##########',
      '#OOOW..OOMOOO..WOOO#',
      '#OOK...OOHHOO...KOO#',
      '#OO..###....###..OO#',
      '#OO..#G#....#G#..OO#',
      '###..#.#....#.#..###',
      '#L..W..........W..L#',
      '#..###..####..###..#',
      '#..#CK..#BB#..KC#..#',
      '#W.CCH..BGBB..HCC.W#',
      '#..###..#BS#..###..#',
      '#..L....#RR#....L..#',
      '#...H...#RK#...H...#',
      '###..####S#####..###',
      '#UU..W...H....W..UU#',
      '#UK..L..P..P..L..KU#',
      '#UU.....P..P.....UU#',
      '#..W....H..K....W..#',
      '####################',
    ],
  },
];

export const STAGES: StageInfo[] = STAGE_BLUEPRINTS.map((bp) => ({
  stageId: bp.stageId,
  name: bp.stageName,
  subtitle: bp.subtitle,
  startLevel: (bp.stageId - 1) * LEVELS_PER_STAGE + 1,
  endLevel: bp.stageId * LEVELS_PER_STAGE,
  accentHex: bp.accentHex,
}));

export const LEVELS: LevelConfig[] = [];

for (const bp of STAGE_BLUEPRINTS) {
  for (let levelInStage = 1; levelInStage <= LEVELS_PER_STAGE; levelInStage++) {
    const id = (bp.stageId - 1) * LEVELS_PER_STAGE + levelInStage; // 1..50
    const progress = (id - 1) / (TOTAL_LEVELS - 1); // 0.0 -> 1.0 across 50 levels
    const tierTitle = TIER_TITLES[levelInStage - 1];
    const ascii = levelInStage % 2 === 0 ? mirrorAsciiHorizontally(bp.ascii) : bp.ascii;

    // Monotonically escalating difficulty across all 50 levels:
    // Timer tightens from 275s (Lvl 1) down to 152s (Lvl 50)
    const timeLimitSec = Math.round(275 - progress * 123);
    // Patrol speed ramps 4.2 -> 6.65; Chase speed ramps 6.95 -> 9.40 (far faster than sprint 6.1)
    const monsterPatrolSpeed = Number((4.2 + progress * 2.45).toFixed(2));
    const monsterChaseSpeed = Number((6.95 + progress * 2.45).toFixed(2));
    // Vision ramps 20m -> 34m; Hearing ramps 14m -> 26m
    const monsterVisionRange = Number((20 + progress * 14).toFixed(1));
    const monsterHearingRange = Number((14 + progress * 12).toFixed(1));
    // Attack damage ramps 48 -> 88 (making medkits & Iron Skin vital!)
    const monsterAttackDamage = Math.round(48 + progress * 40);
    // Faster lunge & shorter cooldown at higher stages
    const monsterWindupSec = Number((0.30 - progress * 0.10).toFixed(3));
    const monsterCooldownSec = Number((0.95 - progress * 0.37).toFixed(3));
    // Generous medkits in the world (6 on early stages, 5 on mid/late stages)
    const medkitSpawnCount = bp.stageId <= 4 ? 6 : 5;
    // Slight fog intensification per level inside each stage
    const fogDensity = Number((bp.baseFogDensity + (levelInStage - 1) * 0.0018).toFixed(4));

    LEVELS.push(
      parseLevel({
        id,
        stageId: bp.stageId,
        stageName: bp.stageName,
        levelInStage,
        name: `Stage ${bp.stageId} · Lvl ${id}`,
        subtitle: `${bp.subtitle} — ${tierTitle}`,
        description: bp.description,
        timeLimitSec,
        medkitSpawnCount,
        monsterPatrolSpeed,
        monsterChaseSpeed,
        monsterVisionRange,
        monsterHearingRange,
        monsterAttackDamage,
        monsterWindupSec,
        monsterCooldownSec,
        fogColor: bp.fogColor,
        fogDensity,
        skyColor: bp.skyColor,
        ambientHex: bp.ambientHex,
        moonColor: bp.moonColor,
        moonIntensity: bp.moonIntensity,
        flickerColor: bp.flickerColor,
        secretLabel: bp.secretLabel,
        defaultZone: bp.defaultZone,
        zoneLegend: bp.zoneLegend,
        ascii,
      })
    );
  }
}

export function getLevelConfig(levelId: number): LevelConfig {
  const clamped = Math.max(1, Math.min(LEVELS.length, Math.floor(levelId || 1)));
  return LEVELS[clamped - 1];
}

export function getStageForLevel(levelId: number): StageInfo {
  const lvl = getLevelConfig(levelId);
  return STAGES[lvl.stageId - 1] ?? STAGES[0];
}
