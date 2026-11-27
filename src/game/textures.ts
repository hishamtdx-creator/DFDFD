import * as THREE from 'three';

export interface SchoolTextureSet {
  corridorFloor: {
    map: THREE.CanvasTexture;
    normal: THREE.CanvasTexture;
    roughness: THREE.CanvasTexture;
  };
  corridorWall: {
    map: THREE.CanvasTexture;
    normal: THREE.CanvasTexture;
  };
  classroomFloor: {
    map: THREE.CanvasTexture;
    normal: THREE.CanvasTexture;
  };
  libraryFloor: {
    map: THREE.CanvasTexture;
    normal: THREE.CanvasTexture;
  };
  basementFloor: {
    map: THREE.CanvasTexture;
    normal: THREE.CanvasTexture;
    roughness: THREE.CanvasTexture;
  };
  basementWall: {
    map: THREE.CanvasTexture;
    normal: THREE.CanvasTexture;
  };
  playgroundFloor: {
    map: THREE.CanvasTexture;
    normal: THREE.CanvasTexture;
  };
  ceilingTile: {
    map: THREE.CanvasTexture;
    normal: THREE.CanvasTexture;
  };
  lockerDoor: {
    map: THREE.CanvasTexture;
    bump: THREE.CanvasTexture;
    normal: THREE.CanvasTexture;
  };
  chalkboard: { map: THREE.CanvasTexture };
  contactShadow: THREE.CanvasTexture;
  dustParticle: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

/**
 * Converts a grayscale height/bump canvas into a true tangent-space RGB normal map
 * using a fast 3x3 Sobel filter so PBR surfaces catch dramatic flashlight grazing light.
 */
function bumpCanvasToNormalCanvas(src: HTMLCanvasElement, strength = 2.4): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const srcCtx = src.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const outCtx = out.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const cx = (x + w) % w;
    const cy = (y + h) % h;
    return srcData[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return out;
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
  // Fine horizontal/vertical micro-grain scuff lines (no polka-dot blobs)
  for (let i = 0; i < 720; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 1 + rng() * 3;
    const h = 4 + rng() * 26;
    const dark = rng() > 0.35;
    ctx.fillStyle = dark
      ? `rgba(10,12,15,${alpha * (0.4 + rng() * 0.6)})`
      : `rgba(195,200,190,${alpha * 0.35 * rng()})`;
    ctx.fillRect(x, y, w, h);
  }
  // Subtle hairline plaster/floor cracks
  ctx.strokeStyle = `rgba(12,14,18,${alpha * 1.45})`;
  ctx.lineWidth = 1.2;
  for (let c = 0; c < 12; c++) {
    let cx = rng() * size;
    let cy = rng() * size;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let seg = 0; seg < 6; seg++) {
      cx += (rng() - 0.5) * 34;
      cy += (rng() - 0.5) * 34;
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

  // 1. Corridor checkered waxed/damp linoleum floor (albedo + normal + roughness with glossy wet patches)
  const [cfC, cfCtx] = makeCanvas(512);
  const [cfBC, cfBCtx] = makeCanvas(512);
  const [cfRC, cfRCtx] = makeCanvas(512);
  const tiles = 4;
  const step = 512 / tiles;
  const rng1 = seededRand(101);
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      const dark = (x + y) % 2 === 0;
      const jitter = Math.floor((rng1() - 0.5) * 16);
      const base = dark ? 42 + jitter : 76 + jitter;
      cfCtx.fillStyle = `rgb(${base - 2},${base + 3},${base + 8})`;
      cfCtx.fillRect(x * step, y * step, step, step);
      cfCtx.strokeStyle = 'rgba(10,12,16,0.88)';
      cfCtx.lineWidth = 3;
      cfCtx.strokeRect(x * step + 1, y * step + 1, step - 2, step - 2);

      // Height map: recessed grout + slight tile bevel
      cfBCtx.fillStyle = '#cfcfcf';
      cfBCtx.fillRect(x * step, y * step, step, step);
      cfBCtx.strokeStyle = '#252525';
      cfBCtx.lineWidth = 5;
      cfBCtx.strokeRect(x * step + 1, y * step + 1, step - 2, step - 2);

      // Roughness: waxed glossy tiles mixed with scuffed dust
      const rVal = dark ? 84 : 122;
      cfRCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      cfRCtx.fillRect(x * step, y * step, step, step);
    }
  }
  // Subtle damp rain-tracked sheen patches in hallway linoleum
  for (let i = 0; i < 4; i++) {
    const px = 70 + rng1() * 370;
    const py = 70 + rng1() * 370;
    const pr = 40 + rng1() * 68;
    const rGrad = cfRCtx.createRadialGradient(px, py, pr * 0.12, px, py, pr);
    rGrad.addColorStop(0, 'rgba(22, 22, 22, 0.92)');
    rGrad.addColorStop(1, 'rgba(120, 120, 120, 0)');
    cfRCtx.fillStyle = rGrad;
    cfRCtx.beginPath();
    cfRCtx.arc(px, py, pr, 0, Math.PI * 2);
    cfRCtx.fill();
  }
  addGrimeNoise(cfCtx, 512, 102, 0.14);
  addGrimeNoise(cfRCtx, 512, 103, 0.16);

  // 2. Corridor two-tone peeling institutional wall + normal map
  const [cwC, cwCtx] = makeCanvas(512);
  const [cwBC, cwBCtx] = makeCanvas(512);
  // Upper aged cream/grey plaster
  cwCtx.fillStyle = '#626860';
  cwCtx.fillRect(0, 0, 512, 288);
  // Dark wood/rubber dado chair rail
  cwCtx.fillStyle = '#292d28';
  cwCtx.fillRect(0, 286, 512, 20);
  // Lower institutional slate-green paint
  cwCtx.fillStyle = '#31443e';
  cwCtx.fillRect(0, 306, 512, 182);
  // Baseboard
  cwCtx.fillStyle = '#181a1a';
  cwCtx.fillRect(0, 488, 512, 24);
  // Vertical water streaks & peeling plaster exposure
  const rng2 = seededRand(202);
  for (let i = 0; i < 55; i++) {
    const sx = rng2() * 512;
    const sh = 60 + rng2() * 250;
    cwCtx.fillStyle = `rgba(16, 20, 18, ${0.08 + rng2() * 0.15})`;
    cwCtx.fillRect(sx, rng2() * 200, 2 + rng2() * 7, sh);
  }
  // Peeling paint patches revealing darker mortar beneath
  cwBCtx.fillStyle = '#868686';
  cwBCtx.fillRect(0, 0, 512, 512);
  cwBCtx.fillStyle = '#e0e0e0';
  cwBCtx.fillRect(0, 286, 512, 20);
  cwBCtx.fillRect(0, 488, 512, 24);
  for (let p = 0; p < 10; p++) {
    const px = 20 + rng2() * 440;
    const py = 40 + rng2() * 400;
    const pw = 18 + rng2() * 44;
    const ph = 14 + rng2() * 34;
    cwCtx.fillStyle = 'rgba(42, 40, 36, 0.55)';
    cwCtx.fillRect(px, py, pw, ph);
    cwBCtx.fillStyle = '#404040';
    cwBCtx.fillRect(px, py, pw, ph);
  }
  addGrimeNoise(cwCtx, 512, 203, 0.12);
  addGrimeNoise(cwBCtx, 512, 204, 0.18);

  // 3. Classroom worn wood planks + wood grain normal
  const [clfC, clfCtx] = makeCanvas(512);
  const [clfBC, clfBCtx] = makeCanvas(512);
  const rng3 = seededRand(303);
  for (let row = 0; row < 16; row++) {
    const y = row * 32;
    const tone = 56 + Math.floor(rng3() * 26);
    clfCtx.fillStyle = `rgb(${tone + 20},${tone + 5},${tone - 12})`;
    clfCtx.fillRect(0, y, 512, 31);
    // Horizontal wood grain streaks
    for (let g = 0; g < 6; g++) {
      clfCtx.fillStyle = `rgba(24,14,8,${0.08 + rng3() * 0.12})`;
      clfCtx.fillRect(0, y + 3 + rng3() * 24, 512, 1.5);
    }
    clfCtx.fillStyle = '#1b140e';
    clfCtx.fillRect(0, y + 30, 512, 2);
    clfBCtx.fillStyle = '#bcbcbc';
    clfBCtx.fillRect(0, y, 512, 30);
    clfBCtx.fillStyle = '#282828';
    clfBCtx.fillRect(0, y + 30, 512, 2);
  }
  addGrimeNoise(clfCtx, 512, 304, 0.1);

  // 4. Library rich dark oak floor
  const [libC, libCtx] = makeCanvas(512);
  const [libBC, libBCtx] = makeCanvas(512);
  const rng4 = seededRand(404);
  for (let row = 0; row < 12; row++) {
    const y = row * (512 / 12);
    const tone = 44 + Math.floor(rng4() * 20);
    libCtx.fillStyle = `rgb(${tone + 28},${tone + 7},${tone - 10})`;
    libCtx.fillRect(0, y, 512, 42);
    libCtx.strokeStyle = 'rgba(20,10,6,0.78)';
    libCtx.lineWidth = 2;
    libCtx.strokeRect(0, y, 512, 42);
    libBCtx.fillStyle = '#c0c0c0';
    libBCtx.fillRect(0, y, 512, 40);
    libBCtx.fillStyle = '#2d2d2d';
    libBCtx.fillRect(0, y + 40, 512, 3);
  }
  addGrimeNoise(libCtx, 512, 405, 0.09);

  // 5. Basement damp concrete with glossy mirror-like water puddles
  const [bfC, bfCtx] = makeCanvas(512);
  const [bfBC, bfBCtx] = makeCanvas(512);
  const [bfRC, bfRCtx] = makeCanvas(512);
  bfCtx.fillStyle = '#383b3f';
  bfCtx.fillRect(0, 0, 512, 512);
  bfBCtx.fillStyle = '#888888';
  bfBCtx.fillRect(0, 0, 512, 512);
  bfRCtx.fillStyle = '#d4d4d4';
  bfRCtx.fillRect(0, 0, 512, 512);
  const rng5 = seededRand(505);
  for (let i = 0; i < 8; i++) {
    const px = 55 + rng5() * 400;
    const py = 55 + rng5() * 400;
    const pr = 40 + rng5() * 82;
    const grad = bfCtx.createRadialGradient(px, py, pr * 0.18, px, py, pr);
    grad.addColorStop(0, 'rgba(15, 22, 30, 0.62)');
    grad.addColorStop(1, 'rgba(15, 22, 30, 0)');
    bfCtx.fillStyle = grad;
    bfCtx.beginPath();
    bfCtx.arc(px, py, pr, 0, Math.PI * 2);
    bfCtx.fill();

    const rGrad = bfRCtx.createRadialGradient(px, py, pr * 0.1, px, py, pr);
    rGrad.addColorStop(0, 'rgba(14, 14, 14, 0.98)'); // Mirror-wet puddle reflection
    rGrad.addColorStop(1, 'rgba(212, 212, 212, 0)');
    bfRCtx.fillStyle = rGrad;
    bfRCtx.beginPath();
    bfRCtx.arc(px, py, pr, 0, Math.PI * 2);
    bfRCtx.fill();
  }
  addGrimeNoise(bfCtx, 512, 506, 0.15);
  addGrimeNoise(bfBCtx, 512, 507, 0.22);

  // 6. Basement cinderblock / brick wall with deep mortar normals
  const [bwC, bwCtx] = makeCanvas(512);
  const [bwBC, bwBCtx] = makeCanvas(512);
  bwCtx.fillStyle = '#222428';
  bwCtx.fillRect(0, 0, 512, 512);
  bwBCtx.fillStyle = '#262626';
  bwBCtx.fillRect(0, 0, 512, 512);
  const rng6 = seededRand(606);
  const bh = 42;
  const bw = 96;
  for (let row = 0; row < 13; row++) {
    const offset = (row % 2) * (bw / 2);
    for (let col = -1; col < 7; col++) {
      const x = col * bw + offset;
      const y = row * bh;
      const v = 54 + Math.floor(rng6() * 26);
      bwCtx.fillStyle = `rgb(${v + 4},${v + 2},${v})`;
      bwCtx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
      bwBCtx.fillStyle = `rgb(${165 + Math.floor(rng6() * 55)},${165 + Math.floor(rng6() * 55)},${165 + Math.floor(rng6() * 55)})`;
      bwBCtx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
    }
  }
  addGrimeNoise(bwCtx, 512, 607, 0.16);

  // 7. Playground damp night asphalt
  const [pgC, pgCtx] = makeCanvas(512);
  const [pgBC, pgBCtx] = makeCanvas(512);
  pgCtx.fillStyle = '#232930';
  pgCtx.fillRect(0, 0, 512, 512);
  pgBCtx.fillStyle = '#808080';
  pgBCtx.fillRect(0, 0, 512, 512);
  addGrimeNoise(pgCtx, 512, 707, 0.22);
  addGrimeNoise(pgBCtx, 512, 708, 0.3);
  pgCtx.strokeStyle = 'rgba(190, 185, 152, 0.18)';
  pgCtx.lineWidth = 6;
  pgCtx.beginPath();
  pgCtx.moveTo(0, 256);
  pgCtx.lineTo(512, 256);
  pgCtx.stroke();

  // 8. Institutional ceiling tile with recessed grid normal
  const [clC, clCtx] = makeCanvas(512);
  const [clBC, clBCtx] = makeCanvas(512);
  clCtx.fillStyle = '#2b3036';
  clCtx.fillRect(0, 0, 512, 512);
  clBCtx.fillStyle = '#b0b0b0';
  clBCtx.fillRect(0, 0, 512, 512);
  clCtx.strokeStyle = '#14171b';
  clCtx.lineWidth = 6;
  clBCtx.strokeStyle = '#303030';
  clBCtx.lineWidth = 8;
  for (let i = 0; i <= 4; i++) {
    clCtx.beginPath();
    clCtx.moveTo(i * 128, 0);
    clCtx.lineTo(i * 128, 512);
    clCtx.stroke();
    clCtx.beginPath();
    clCtx.moveTo(0, i * 128);
    clCtx.lineTo(512, i * 128);
    clCtx.stroke();

    clBCtx.beginPath();
    clBCtx.moveTo(i * 128, 0);
    clBCtx.lineTo(i * 128, 512);
    clBCtx.stroke();
    clBCtx.beginPath();
    clBCtx.moveTo(0, i * 128);
    clBCtx.lineTo(512, i * 128);
    clBCtx.stroke();
  }
  addGrimeNoise(clCtx, 512, 808, 0.14);

  // 9. Locker louvered steel door
  const [lkC, lkCtx] = makeCanvas(256);
  const [lkBC, lkBCtx] = makeCanvas(256);
  lkCtx.fillStyle = '#2c3d46';
  lkCtx.fillRect(0, 0, 256, 256);
  lkCtx.strokeStyle = '#131b20';
  lkCtx.lineWidth = 8;
  lkCtx.strokeRect(4, 4, 248, 248);
  lkBCtx.fillStyle = '#909090';
  lkBCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6; i++) {
    lkCtx.fillStyle = '#0c1114';
    lkCtx.fillRect(36, 26 + i * 10, 184, 5);
    lkCtx.fillRect(36, 178 + i * 10, 184, 5);
    lkBCtx.fillStyle = '#181818';
    lkBCtx.fillRect(36, 26 + i * 10, 184, 5);
    lkBCtx.fillRect(36, 178 + i * 10, 184, 5);
  }
  addGrimeNoise(lkCtx, 256, 909, 0.14);

  // 10. Chalkboard with haunting chalk hints
  const [cbC, cbCtx] = makeCanvas(512);
  cbCtx.fillStyle = '#1b2c24';
  cbCtx.fillRect(0, 0, 512, 512);
  addGrimeNoise(cbCtx, 512, 950, 0.12);
  cbCtx.fillStyle = 'rgba(228, 232, 224, 0.52)';
  cbCtx.font = 'bold 34px serif';
  cbCtx.fillText("DON'T GET CAUGHT", 74, 150);
  cbCtx.font = '24px monospace';
  cbCtx.fillText('5 KEYS · 3 GENERATORS', 92, 235);
  cbCtx.fillText('HIDE IN THE LOCKERS', 105, 295);
  cbCtx.fillStyle = 'rgba(210, 65, 65, 0.5)';
  cbCtx.fillText('IT HEARS YOU RUN', 120, 385);

  // 11. Soft radial contact shadow disc
  const [csC, csCtx] = makeCanvas(128);
  const cGrad = csCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  cGrad.addColorStop(0, 'rgba(0,0,0,0.78)');
  cGrad.addColorStop(0.65, 'rgba(0,0,0,0.34)');
  cGrad.addColorStop(1, 'rgba(0,0,0,0)');
  csCtx.fillStyle = cGrad;
  csCtx.fillRect(0, 0, 128, 128);

  // 12. Soft radial glowing dust mote particle
  const [dpC, dpCtx] = makeCanvas(64);
  const dGrad = dpCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  dGrad.addColorStop(0, 'rgba(255,248,232,0.95)');
  dGrad.addColorStop(0.4, 'rgba(210,226,255,0.45)');
  dGrad.addColorStop(1, 'rgba(180,200,240,0)');
  dpCtx.fillStyle = dGrad;
  dpCtx.fillRect(0, 0, 64, 64);

  return {
    corridorFloor: {
      map: track(finalizeTexture(cfC, true, maxAniso, 1, 1)),
      normal: track(finalizeTexture(bumpCanvasToNormalCanvas(cfBC, 2.2), false, maxAniso, 1, 1)),
      roughness: track(finalizeTexture(cfRC, false, maxAniso, 1, 1)),
    },
    corridorWall: {
      map: track(finalizeTexture(cwC, true, maxAniso, 1, 1)),
      normal: track(finalizeTexture(bumpCanvasToNormalCanvas(cwBC, 2.4), false, maxAniso, 1, 1)),
    },
    classroomFloor: {
      map: track(finalizeTexture(clfC, true, maxAniso, 1, 1)),
      normal: track(finalizeTexture(bumpCanvasToNormalCanvas(clfBC, 2.2), false, maxAniso, 1, 1)),
    },
    libraryFloor: {
      map: track(finalizeTexture(libC, true, maxAniso, 1, 1)),
      normal: track(finalizeTexture(bumpCanvasToNormalCanvas(libBC, 2.2), false, maxAniso, 1, 1)),
    },
    basementFloor: {
      map: track(finalizeTexture(bfC, true, maxAniso, 1, 1)),
      normal: track(finalizeTexture(bumpCanvasToNormalCanvas(bfBC, 2.6), false, maxAniso, 1, 1)),
      roughness: track(finalizeTexture(bfRC, false, maxAniso, 1, 1)),
    },
    basementWall: {
      map: track(finalizeTexture(bwC, true, maxAniso, 1, 1)),
      normal: track(finalizeTexture(bumpCanvasToNormalCanvas(bwBC, 3.0), false, maxAniso, 1, 1)),
    },
    playgroundFloor: {
      map: track(finalizeTexture(pgC, true, maxAniso, 1, 1)),
      normal: track(finalizeTexture(bumpCanvasToNormalCanvas(pgBC, 2.6), false, maxAniso, 1, 1)),
    },
    ceilingTile: {
      map: track(finalizeTexture(clC, true, maxAniso, 1, 1)),
      normal: track(finalizeTexture(bumpCanvasToNormalCanvas(clBC, 1.8), false, maxAniso, 1, 1)),
    },
    lockerDoor: {
      map: track(finalizeTexture(lkC, true, maxAniso, 1, 1)),
      bump: track(finalizeTexture(lkBC, false, maxAniso, 1, 1)),
      normal: track(finalizeTexture(bumpCanvasToNormalCanvas(lkBC, 2.5), false, maxAniso, 1, 1)),
    },
    chalkboard: {
      map: track(finalizeTexture(cbC, true, maxAniso, 1, 1)),
    },
    contactShadow: track(finalizeTexture(csC, true, 1, 1, 1)),
    dustParticle: track(finalizeTexture(dpC, true, 1, 1, 1)),
    dispose: () => {
      for (const t of allTextures) t.dispose();
    },
  };
}
