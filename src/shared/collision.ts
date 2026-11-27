import type { GridCoord, LevelConfig, SecretPassageItem, Vec2 } from './types';

export function worldToGrid(x: number, z: number, tileSize: number): GridCoord {
  return {
    gx: Math.floor(x / tileSize),
    gz: Math.floor(z / tileSize),
  };
}

export function gridToWorld(gx: number, gz: number, tileSize: number): Vec2 {
  return {
    x: (gx + 0.5) * tileSize,
    z: (gz + 0.5) * tileSize,
  };
}

export function isCellSolid(
  level: LevelConfig,
  gx: number,
  gz: number,
  secretPassages: SecretPassageItem[],
  exitUnlocked: boolean
): boolean {
  if (gz < 0 || gz >= level.height || gx < 0 || gx >= level.width) {
    return true;
  }
  const cell = level.grid[gz][gx];
  if (cell === 'wall' || cell === 'window_wall') return true;
  if (cell === 'secret_door') {
    const sp = secretPassages.find((p) => p.gx === gx && p.gz === gz);
    return !sp || !sp.opened;
  }
  if (cell === 'exit_gate') {
    return !exitUnlocked;
  }
  return false;
}

/**
 * Resolves circle-vs-grid-AABB collision with smooth wall sliding.
 * Prevents tunneling and ensures neither players nor monster clip through walls.
 */
export function resolveCircleWallCollision(
  x: number,
  z: number,
  radius: number,
  level: LevelConfig,
  secretPassages: SecretPassageItem[],
  exitUnlocked: boolean
): Vec2 {
  const ts = level.tileSize;
  let rx = x;
  let rz = z;

  const minGx = Math.floor((rx - radius) / ts) - 1;
  const maxGx = Math.floor((rx + radius) / ts) + 1;
  const minGz = Math.floor((rz - radius) / ts) - 1;
  const maxGz = Math.floor((rz + radius) / ts) + 1;

  for (let pass = 0; pass < 2; pass++) {
    for (let gz = minGz; gz <= maxGz; gz++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        if (!isCellSolid(level, gx, gz, secretPassages, exitUnlocked)) continue;

        const minX = gx * ts;
        const maxX = (gx + 1) * ts;
        const minZ = gz * ts;
        const maxZ = (gz + 1) * ts;

        const closestX = Math.max(minX, Math.min(rx, maxX));
        const closestZ = Math.max(minZ, Math.min(rz, maxZ));

        const dx = rx - closestX;
        const dz = rz - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const overlap = radius - dist;
            rx += (dx / dist) * overlap;
            rz += (dz / dist) * overlap;
          } else {
            // Inside cell fallback: push out along shallowest axis
            const dLeft = Math.abs(rx - minX);
            const dRight = Math.abs(maxX - rx);
            const dTop = Math.abs(rz - minZ);
            const dBottom = Math.abs(maxZ - rz);
            const minPen = Math.min(dLeft, dRight, dTop, dBottom);
            if (minPen === dLeft) rx = minX - radius;
            else if (minPen === dRight) rx = maxX + radius;
            else if (minPen === dTop) rz = minZ - radius;
            else rz = maxZ + radius;
          }
        }
      }
    }
  }

  return { x: rx, z: rz };
}

/**
 * Raymarch line-of-sight check between two world positions against solid level walls.
 * Returns true ONLY if no solid wall or closed secret door blocks the view.
 */
export function hasLineOfSight(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  level: LevelConfig,
  secretPassages: SecretPassageItem[],
  exitUnlocked: boolean
): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05) return true;

  const stepSize = 0.35;
  const steps = Math.ceil(dist / stepSize);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x1 + dx * t;
    const pz = z1 + dz * t;
    const { gx, gz } = worldToGrid(px, pz, level.tileSize);
    if (isCellSolid(level, gx, gz, secretPassages, exitUnlocked)) {
      return false;
    }
  }
  return true;
}

/**
 * Grid A* pathfinding ensuring the monster navigates around walls and corridors,
 * never moving through walls.
 */
export function findPath(
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number,
  level: LevelConfig,
  secretPassages: SecretPassageItem[],
  exitUnlocked: boolean
): GridCoord[] {
  const start = worldToGrid(startX, startZ, level.tileSize);
  const goal = worldToGrid(goalX, goalZ, level.tileSize);

  if (start.gx === goal.gx && start.gz === goal.gz) {
    return [goal];
  }

  // If goal tile is somehow solid, pick nearest walkable neighbor
  let targetGx = goal.gx;
  let targetGz = goal.gz;
  if (isCellSolid(level, targetGx, targetGz, secretPassages, exitUnlocked)) {
    const neighbors = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [ox, oz] of neighbors) {
      if (!isCellSolid(level, targetGx + ox, targetGz + oz, secretPassages, exitUnlocked)) {
        targetGx += ox;
        targetGz += oz;
        break;
      }
    }
  }

  const keyOf = (gx: number, gz: number) => `${gx},${gz}`;
  const openSet: Array<{ gx: number; gz: number; f: number; g: number }> = [
    {
      gx: start.gx,
      gz: start.gz,
      g: 0,
      f: Math.abs(targetGx - start.gx) + Math.abs(targetGz - start.gz),
    },
  ];
  const gScore = new Map<string, number>([[keyOf(start.gx, start.gz), 0]]);
  const cameFrom = new Map<string, GridCoord>();
  const closed = new Set<string>();

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  let iterations = 0;
  while (openSet.length > 0 && iterations < 500) {
    iterations++;
    let bestIdx = 0;
    for (let i = 1; i < openSet.length; i++) {
      if (openSet[i].f < openSet[bestIdx].f) bestIdx = i;
    }
    const current = openSet.splice(bestIdx, 1)[0];
    const currKey = keyOf(current.gx, current.gz);

    if (current.gx === targetGx && current.gz === targetGz) {
      const path: GridCoord[] = [];
      let cur: GridCoord | undefined = { gx: current.gx, gz: current.gz };
      while (cur && !(cur.gx === start.gx && cur.gz === start.gz)) {
        path.push(cur);
        cur = cameFrom.get(keyOf(cur.gx, cur.gz));
      }
      path.reverse();
      return path;
    }

    closed.add(currKey);

    for (const [dx, dz] of dirs) {
      const nx = current.gx + dx;
      const nz = current.gz + dz;
      const nKey = keyOf(nx, nz);
      if (closed.has(nKey)) continue;
      if (isCellSolid(level, nx, nz, secretPassages, exitUnlocked)) continue;

      const tentativeG = current.g + 1;
      const prevG = gScore.get(nKey);
      if (prevG === undefined || tentativeG < prevG) {
        cameFrom.set(nKey, { gx: current.gx, gz: current.gz });
        gScore.set(nKey, tentativeG);
        const h = Math.abs(targetGx - nx) + Math.abs(targetGz - nz);
        const existingIdx = openSet.findIndex((n) => n.gx === nx && n.gz === nz);
        if (existingIdx >= 0) {
          openSet[existingIdx].g = tentativeG;
          openSet[existingIdx].f = tentativeG + h;
        } else {
          openSet.push({ gx: nx, gz: nz, g: tentativeG, f: tentativeG + h });
        }
      }
    }
  }

  return [];
}
