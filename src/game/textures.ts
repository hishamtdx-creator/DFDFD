import * as THREE from 'three';

export interface SchoolTextureSet {
  corridorFloor: { map: THREE.CanvasTexture; bump: THREE.CanvasTexture; roughness: THREE.CanvasTexture };
  corridorWall: { map: THREE.CanvasTexture; bump: THREE.CanvasTexture };
  classroomFloor: { map: THREE.CanvasTexture; bump: THREE.CanvasTexture };
  libraryFloor: { map: THREE.CanvasTexture; bump: THREE.CanvasTexture };
  basementFloor: { map: THREE.CanvasTexture; bump: THREE.CanvasTexture; roughness: THREE.CanvasTexture };
  basementWall: { map: THREE.CanvasTexture; bump: THREE.CanvasTexture };
  playgroundFloor: { map: THREE.CanvasTexture; bump: THREE.CanvasTexture };
  ceilingTile: { map: THREE.CanvasTexture };
  lockerDoor: { map: THREE.CanvasTexture; bump: THREE.CanvasTexture };
  chalkboard: { map: THREE.CanvasTexture };
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function addGrimeNoise(ctx: CanvasRenderingContext2D, size: number, seed: number, alpha = 0.08): void {
  const rng = seededRand(seed);
  // Fine horizontal/vertical micro-grain scuff lines (no polka-dot blobs!)
  for (let i = 0; i < 650; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 1 + rng() * 3;
    const h = 4 + rng() * 24;
    const dark = rng() > 0.35;
    ctx.fillStyle = dark
      ? `rgba(10,12,15,${alpha * (0.4 + rng() * 0.6)})`
      : `rgba(190,195,185,${alpha * 0.35 * rng()})`;
    ctx.fillRect(x, y, w, h);
  }
  // Subtle hairline plaster/floor cracks
  ctx.strokeStyle = `rgba(12,14,18,${alpha * 1.4})`;
  ctx.lineWidth = 1.2;
  for (let c = 0; c < 10; c++) {
    let cx = rng() * size;
    let cy = rng() * size;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let seg = 0; seg < 5; seg++) {
      cx += (rng() - 0.5) * 32;
      cy += (rng() - 0.5) * 32;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }
}

export function createSchoolTextures(renderer: THREE.WebGLRenderer): SchoolTextureSet {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const allTextures: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    allTextures.push(t);
    return t;
  };

  // 1. Corridor checkered aged linoleum floor (albedo + bump + roughness)
  const [cfC, cfCtx] = makeCanvas(512);
  const [cfBC, cfBCtx] = makeCanvas(512);
  const [cfRC, cfRCtx] = makeCanvas(512);
  const tiles = 4;
  const step = 512 / tiles;
  const rng1 = seededRand(101);
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      const dark = (x + y) % 2 === 0;
      const jitter = Math.floor((rng1() - 0.5) * 14);
      const base = dark ? 44 + jitter : 74 + jitter;
      cfCtx.fillStyle = `rgb(${base - 2},${base + 2},${base + 6})`;
      cfCtx.fillRect(x * step, y * step, step, step);
      cfCtx.strokeStyle = 'rgba(12,14,18,0.85)';
      cfCtx.lineWidth = 3;
      cfCtx.strokeRect(x * step + 1, y * step + 1, step - 2, step - 2);

      // Bump: recessed grout lines
      cfBCtx.fillStyle = '#c8c8c8';
      cfBCtx.fillRect(x * step, y * step, step, step);
      cfBCtx.strokeStyle = '#303030';
      cfBCtx.lineWidth = 4;
      cfBCtx.strokeRect(x * step + 1, y * step + 1, step - 2, step - 2);

      // Roughness: waxed worn patches vs scuffed dust
      const rVal = dark ? 110 : 145;
      cfRCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      cfRCtx.fillRect(x * step, y * step, step, step);
    }
  }
  addGrimeNoise(cfCtx, 512, 102, 0.14);
  addGrimeNoise(cfRCtx, 512, 103, 0.2);

  // 2. Corridor two-tone peeling institutional wall
  const [cwC, cwCtx] = makeCanvas(512);
  const [cwBC, cwBCtx] = makeCanvas(512);
  // Upper aged cream/grey plaster
  cwCtx.fillStyle = '#5f645e';
  cwCtx.fillRect(0, 0, 512, 290);
  // Dark wood/rubber dado chair rail
  cwCtx.fillStyle = '#2d312c';
  cwCtx.fillRect(0, 286, 512, 18);
  // Lower institutional slate-green paint
  cwCtx.fillStyle = '#33433d';
  cwCtx.fillRect(0, 304, 512, 186);
  // Baseboard
  cwCtx.fillStyle = '#1b1d1c';
  cwCtx.fillRect(0, 488, 512, 24);
  // Vertical water streaks & peeling cracks
  const rng2 = seededRand(202);
  for (let i = 0; i < 45; i++) {
    const sx = rng2() * 512;
    const sh = 60 + rng2() * 240;
    cwCtx.fillStyle = `rgba(18, 22, 18, ${0.08 + rng2() * 0.14})`;
    cwCtx.fillRect(sx, rng2() * 200, 2 + rng2() * 7, sh);
  }
  addGrimeNoise(cwCtx, 512, 203, 0.12);
  cwBCtx.fillStyle = '#808080';
  cwBCtx.fillRect(0, 0, 512, 512);
  cwBCtx.fillStyle = '#d8d8d8';
  cwBCtx.fillRect(0, 286, 512, 18);
  cwBCtx.fillRect(0, 488, 512, 24);
  addGrimeNoise(cwBCtx, 512, 204, 0.18);

  // 3. Classroom worn wood planks
  const [clfC, clfCtx] = makeCanvas(512);
  const [clfBC, clfBCtx] = makeCanvas(512);
  const rng3 = seededRand(303);
  for (let row = 0; row < 16; row++) {
    const y = row * 32;
    const tone = 56 + Math.floor(rng3() * 24);
    clfCtx.fillStyle = `rgb(${tone + 18},${tone + 4},${tone - 12})`;
    clfCtx.fillRect(0, y, 512, 31);
    clfCtx.fillStyle = '#1d1610';
    clfCtx.fillRect(0, y + 30, 512, 2);
    clfBCtx.fillStyle = '#b4b4b4';
    clfBCtx.fillRect(0, y, 512, 30);
    clfBCtx.fillStyle = '#2e2e2e';
    clfBCtx.fillRect(0, y + 30, 512, 2);
  }
  addGrimeNoise(clfCtx, 512, 304, 0.1);

  // 4. Library rich dark oak floor
  const [libC, libCtx] = makeCanvas(512);
  const [libBC, libBCtx] = makeCanvas(512);
  const rng4 = seededRand(404);
  for (let row = 0; row < 12; row++) {
    const y = row * (512 / 12);
    const tone = 44 + Math.floor(rng4() * 18);
    libCtx.fillStyle = `rgb(${tone + 26},${tone + 6},${tone - 10})`;
    libCtx.fillRect(0, y, 512, 42);
    libCtx.strokeStyle = 'rgba(20,10,6,0.75)';
    libCtx.lineWidth = 2;
    libCtx.strokeRect(0, y, 512, 42);
    libBCtx.fillStyle = '#bcbcbc';
    libBCtx.fillRect(0, y, 512, 40);
    libBCtx.fillStyle = '#333333';
    libBCtx.fillRect(0, y + 40, 512, 3);
  }
  addGrimeNoise(libCtx, 512, 405, 0.09);

  // 5. Basement damp concrete with glossy water puddles
  const [bfC, bfCtx] = makeCanvas(512);
  const [bfBC, bfBCtx] = makeCanvas(512);
  const [bfRC, bfRCtx] = makeCanvas(512);
  bfCtx.fillStyle = '#3b3d40';
  bfCtx.fillRect(0, 0, 512, 512);
  bfBCtx.fillStyle = '#888888';
  bfBCtx.fillRect(0, 0, 512, 512);
  bfRCtx.fillStyle = '#d0d0d0'; // matte rough concrete
  bfRCtx.fillRect(0, 0, 512, 512);
  const rng5 = seededRand(505);
  // Damp reflective puddle regions (darker albedo + smooth glossy low roughness!)
  for (let i = 0; i < 6; i++) {
    const px = 60 + rng5() * 390;
    const py = 60 + rng5() * 390;
    const pr = 35 + rng5() * 75;
    const grad = bfCtx.createRadialGradient(px, py, pr * 0.2, px, py, pr);
    grad.addColorStop(0, 'rgba(18, 24, 30, 0.55)');
    grad.addColorStop(1, 'rgba(18, 24, 30, 0)');
    bfCtx.fillStyle = grad;
    bfCtx.beginPath();
    bfCtx.arc(px, py, pr, 0, Math.PI * 2);
    bfCtx.fill();

    const rGrad = bfRCtx.createRadialGradient(px, py, pr * 0.1, px, py, pr);
    rGrad.addColorStop(0, 'rgba(28, 28, 28, 0.95)'); // Glossy mirror water
    rGrad.addColorStop(1, 'rgba(208, 208, 208, 0)');
    bfRCtx.fillStyle = rGrad;
    bfRCtx.beginPath();
    bfRCtx.arc(px, py, pr, 0, Math.PI * 2);
    bfRCtx.fill();
  }
  addGrimeNoise(bfCtx, 512, 506, 0.15);
  addGrimeNoise(bfBCtx, 512, 507, 0.22);

  // 6. Basement cinderblock / brick wall
  const [bwC, bwCtx] = makeCanvas(512);
  const [bwBC, bwBCtx] = makeCanvas(512);
  bwCtx.fillStyle = '#25272b';
  bwCtx.fillRect(0, 0, 512, 512);
  bwBCtx.fillStyle = '#303030';
  bwBCtx.fillRect(0, 0, 512, 512);
  const rng6 = seededRand(606);
  const bh = 42;
  const bw = 96;
  for (let row = 0; row < 13; row++) {
    const offset = (row % 2) * (bw / 2);
    for (let col = -1; col < 7; col++) {
      const x = col * bw + offset;
      const y = row * bh;
      const v = 54 + Math.floor(rng6() * 24);
      bwCtx.fillStyle = `rgb(${v + 4},${v + 2},${v})`;
      bwCtx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
      bwBCtx.fillStyle = `rgb(${150 + Math.floor(rng6() * 50)},${150 + Math.floor(rng6() * 50)},${150 + Math.floor(rng6() * 50)})`;
      bwBCtx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
    }
  }
  addGrimeNoise(bwCtx, 512, 607, 0.16);

  // 7. Playground night asphalt
  const [pgC, pgCtx] = makeCanvas(512);
  const [pgBC, pgBCtx] = makeCanvas(512);
  pgCtx.fillStyle = '#23282e';
  pgCtx.fillRect(0, 0, 512, 512);
  pgBCtx.fillStyle = '#808080';
  pgBCtx.fillRect(0, 0, 512, 512);
  addGrimeNoise(pgCtx, 512, 707, 0.22);
  addGrimeNoise(pgBCtx, 512, 708, 0.3);
  // Subtle faded playground paint line
  pgCtx.strokeStyle = 'rgba(180, 175, 145, 0.16)';
  pgCtx.lineWidth = 6;
  pgCtx.beginPath();
  pgCtx.moveTo(0, 256);
  pgCtx.lineTo(512, 256);
  pgCtx.stroke();

  // 8. Institutional ceiling tile
  const [clC, clCtx] = makeCanvas(512);
  clCtx.fillStyle = '#2a2e33';
  clCtx.fillRect(0, 0, 512, 512);
  clCtx.strokeStyle = '#15181c';
  clCtx.lineWidth = 6;
  for (let i = 0; i <= 4; i++) {
    clCtx.beginPath();
    clCtx.moveTo(i * 128, 0);
    clCtx.lineTo(i * 128, 512);
    clCtx.stroke();
    clCtx.beginPath();
    clCtx.moveTo(0, i * 128);
    clCtx.lineTo(512, i * 128);
    clCtx.stroke();
  }
  addGrimeNoise(clCtx, 512, 808, 0.14);

  // 9. Locker louvered steel door
  const [lkC, lkCtx] = makeCanvas(256);
  const [lkBC, lkBCtx] = makeCanvas(256);
  lkCtx.fillStyle = '#2d3b42';
  lkCtx.fillRect(0, 0, 256, 256);
  lkCtx.strokeStyle = '#141c20';
  lkCtx.lineWidth = 8;
  lkCtx.strokeRect(4, 4, 248, 248);
  lkBCtx.fillStyle = '#909090';
  lkBCtx.fillRect(0, 0, 256, 256);
  // Top and bottom air vents
  for (let i = 0; i < 6; i++) {
    lkCtx.fillStyle = '#0c1114';
    lkCtx.fillRect(36, 26 + i * 10, 184, 5);
    lkCtx.fillRect(36, 178 + i * 10, 184, 5);
    lkBCtx.fillStyle = '#202020';
    lkBCtx.fillRect(36, 26 + i * 10, 184, 5);
    lkBCtx.fillRect(36, 178 + i * 10, 184, 5);
  }
  addGrimeNoise(lkCtx, 256, 909, 0.14);

  // 10. Chalkboard with haunting chalk hints
  const [cbC, cbCtx] = makeCanvas(512);
  cbCtx.fillStyle = '#1b2c24';
  cbCtx.fillRect(0, 0, 512, 512);
  addGrimeNoise(cbCtx, 512, 950, 0.12);
  cbCtx.fillStyle = 'rgba(225, 228, 220, 0.45)';
  cbCtx.font = 'bold 34px serif';
  cbCtx.fillText("DON'T GET CAUGHT", 74, 150);
  cbCtx.font = '24px monospace';
  cbCtx.fillText('5 KEYS · 3 GENERATORS', 92, 235);
  cbCtx.fillText('HIDE IN THE LOCKERS', 105, 295);
  cbCtx.fillStyle = 'rgba(195, 65, 65, 0.42)';
  cbCtx.fillText('IT HEARS YOU RUN', 120, 385);

  // 11. Soft radial contact shadow disc
  const [csC, csCtx] = makeCanvas(128);
  const cGrad = csCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  cGrad.addColorStop(0, 'rgba(0,0,0,0.75)');
  cGrad.addColorStop(0.65, 'rgba(0,0,0,0.32)');
  cGrad.addColorStop(1, 'rgba(0,0,0,0)');
  csCtx.fillStyle = cGrad;
  csCtx.fillRect(0, 0, 128, 128);

  return {
    corridorFloor: {
      map: track(finalizeTexture(cfC, true, maxAniso, 1, 1)),
      bump: track(finalizeTexture(cfBC, false, maxAniso, 1, 1)),
      roughness: track(finalizeTexture(cfRC, false, maxAniso, 1, 1)),
    },
    corridorWall: {
      map: track(finalizeTexture(cwC, true, maxAniso, 1, 1)),
      bump: track(finalizeTexture(cwBC, false, maxAniso, 1, 1)),
    },
    classroomFloor: {
      map: track(finalizeTexture(clfC, true, maxAniso, 1, 1)),
      bump: track(finalizeTexture(clfBC, false, maxAniso, 1, 1)),
    },
    libraryFloor: {
      map: track(finalizeTexture(libC, true, maxAniso, 1, 1)),
      bump: track(finalizeTexture(libBC, false, maxAniso, 1, 1)),
    },
    basementFloor: {
      map: track(finalizeTexture(bfC, true, maxAniso, 1, 1)),
      bump: track(finalizeTexture(bfBC, false, maxAniso, 1, 1)),
      roughness: track(finalizeTexture(bfRC, false, maxAniso, 1, 1)),
    },
    basementWall: {
      map: track(finalizeTexture(bwC, true, maxAniso, 1, 1)),
      bump: track(finalizeTexture(bwBC, false, maxAniso, 1, 1)),
    },
    playgroundFloor: {
      map: track(finalizeTexture(pgC, true, maxAniso, 1, 1)),
      bump: track(finalizeTexture(pgBC, false, maxAniso, 1, 1)),
    },
    ceilingTile: {
      map: track(finalizeTexture(clC, true, maxAniso, 1, 1)),
    },
    lockerDoor: {
      map: track(finalizeTexture(lkC, true, maxAniso, 1, 1)),
      bump: track(finalizeTexture(lkBC, false, maxAniso, 1, 1)),
    },
    chalkboard: {
      map: track(finalizeTexture(cbC, true, maxAniso, 1, 1)),
    },
    contactShadow: track(finalizeTexture(csC, true, 1, 1, 1)),
    dispose: () => {
      for (const t of allTextures) t.dispose();
    },
  };
}
