import * as THREE from 'three';
import type { CharacterModelStyle, CharacterPowerKind } from '../shared/characters';
import { getShopItemById } from '../shared/shopCatalog';
import type { MonsterAIState, PlayerAnimState } from '../shared/types';
import { getGunConfig, type GunType } from '../shared/weapons';
import type { SchoolTextureSet } from './textures';

export interface MonsterRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  jaw: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  eyeMaterial: THREE.MeshStandardMaterial;
  auraLight: THREE.PointLight;
  gaitPhase: number;
}

export interface SurvivorRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  flashlightCone: THREE.Mesh;
  powerAuraRing: THREE.Mesh;
  powerAuraMat: THREE.MeshBasicMaterial;
  powerBurstRing: THREE.Mesh;
  powerBurstMat: THREE.MeshBasicMaterial;
  weaknessRing: THREE.Mesh;
  weaknessMat: THREE.MeshBasicMaterial;
  bodyMaterials: THREE.MeshStandardMaterial[];
  nameSprite: THREE.Sprite | null;
  gaitPhase: number;
  modelStyle: CharacterModelStyle;
}

export interface LockerRig {
  root: THREE.Group;
  doorPivot: THREE.Group;
  currentOpenAngle: number;
}

export interface GeneratorRig {
  root: THREE.Group;
  flywheel: THREE.Mesh;
  beaconMat: THREE.MeshStandardMaterial;
  statusLight: THREE.PointLight | null;
}

export interface ExitGateRig {
  root: THREE.Group;
  leftDoor: THREE.Group;
  rightDoor: THREE.Group;
  signMat: THREE.MeshStandardMaterial;
  exitLight: THREE.PointLight;
  openProgress: number;
}

export interface SecretPassageRig {
  root: THREE.Group;
  slab: THREE.Group;
  openProgress: number;
  baseX: number;
}

function addContactShadow(parent: THREE.Object3D, tex: THREE.CanvasTexture, radius = 0.7): void {
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 18), mat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.015;
  parent.add(disc);
}

/**
 * Terrifying composite 3D Monster ("The Hollow Warden") — 12+ articulated PBR parts,
 * gaunt tall silhouette (~2.5m), glowing sunken crimson eyes, hinged jaw, clawed hands.
 */
export function createMonsterModel(textures: SchoolTextureSet): MonsterRig {
  const root = new THREE.Group();
  addContactShadow(root, textures.contactShadow, 0.85);

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x6b645c,
    roughness: 0.78,
    metalness: 0.06,
  });
  const coatMat = new THREE.MeshStandardMaterial({
    color: 0x161419,
    roughness: 0.92,
    metalness: 0.05,
  });
  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xb9aa96,
    roughness: 0.42,
    metalness: 0.12,
  });
  const clawMat = new THREE.MeshStandardMaterial({
    color: 0x1f1416,
    roughness: 0.22,
    metalness: 0.55,
  });
  const eyeMaterial = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xff1e1e,
    emissiveIntensity: 3.2,
    roughness: 0.1,
    metalness: 0.2,
  });

  const body = new THREE.Group();
  body.position.y = 1.05;
  root.add(body);

  // Primary silhouette: elongated hunched torso + tattered warden coat
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.2, 0.95, 10), coatMat);
  torso.position.y = 0.42;
  torso.rotation.x = 0.16;
  torso.castShadow = true;
  body.add(torso);

  // Tattered coat tails
  const coatSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 0.72, 9, 1, true), coatMat);
  coatSkirt.material.side = THREE.DoubleSide;
  coatSkirt.position.y = -0.15;
  body.add(coatSkirt);

  // Secondary detail: exposed pale ribcage & spine ridges
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.22 - i * 0.015, 0.022, 6, 12, Math.PI * 1.1), boneMat);
    rib.position.set(0, 0.62 - i * 0.11, 0.11);
    rib.rotation.x = Math.PI / 2 + 0.15;
    rib.rotation.z = -Math.PI * 0.05;
    body.add(rib);
  }

  // Hunched broad shoulders
  const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.2, 0.34), coatMat);
  shoulders.position.set(0, 0.88, 0.08);
  shoulders.castShadow = true;
  body.add(shoulders);

  // Articulated Head + hinged jaw + sunken glowing crimson eyes
  const head = new THREE.Group();
  head.position.set(0, 1.06, 0.18);
  body.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.22, 8), skinMat);
  neck.position.set(0, -0.02, -0.03);
  neck.rotation.x = 0.28;
  head.add(neck);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), skinMat);
  skull.scale.set(0.86, 1.24, 0.96);
  skull.position.set(0, 0.18, 0.02);
  skull.castShadow = true;
  head.add(skull);

  // Cheekbones / brow ridge
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.14), boneMat);
  brow.position.set(0, 0.24, 0.14);
  head.add(brow);

  // Glowing crimson eyes
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), eyeMaterial);
  leftEye.position.set(-0.075, 0.2, 0.17);
  head.add(leftEye);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), eyeMaterial);
  rightEye.position.set(0.075, 0.2, 0.17);
  head.add(rightEye);

  // Hinged jaw
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.16), skinMat);
  jaw.position.set(0, 0.01, 0.09);
  head.add(jaw);

  // Articulated elongated Arms with 3 claws each
  function buildArm(side: -1 | 1): THREE.Group {
    const arm = new THREE.Group();
    arm.position.set(side * 0.45, 0.86, 0.08);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.62, 8), coatMat);
    upper.position.y = -0.3;
    upper.castShadow = true;
    arm.add(upper);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.04, 0.64, 8), skinMat);
    forearm.position.set(0, -0.84, 0.12);
    forearm.rotation.x = -0.35;
    arm.add(forearm);

    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.24, 6), clawMat);
      claw.position.set(c * 0.04, -1.2, 0.26);
      claw.rotation.x = Math.PI + 0.35;
      arm.add(claw);
    }
    return arm;
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  body.add(leftArm, rightArm);

  // Articulated Legs
  function buildLeg(side: -1 | 1): THREE.Group {
    const leg = new THREE.Group();
    leg.position.set(side * 0.18, 1.05, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.58, 8), coatMat);
    thigh.position.y = -0.28;
    leg.add(thigh);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.05, 0.54, 8), skinMat);
    shin.position.y = -0.78;
    leg.add(shin);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.28), clawMat);
    foot.position.set(0, -1.01, 0.07);
    leg.add(foot);
    return leg;
  }

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  root.add(leftLeg, rightLeg);

  // Subtle eerie crimson close-range rim light
  const auraLight = new THREE.PointLight(0xcc1e24, 1.8, 7, 2);
  auraLight.position.set(0, 2.0, 0.4);
  root.add(auraLight);

  return {
    root,
    body,
    head,
    jaw,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    eyeMaterial,
    auraLight,
    gaitPhase: 0,
  };
}

export function animateMonsterRig(
  rig: MonsterRig,
  dt: number,
  speed: number,
  aiState: MonsterAIState,
  elapsed: number
): void {
  const isChasing = aiState === 'CHASE';
  const isWindup = aiState === 'ATTACK_WINDUP';
  const isSearching = aiState === 'INVESTIGATE';
  const isStunned = aiState === 'STUNNED';

  // Distance-synced stride
  rig.gaitPhase += dt * (isStunned ? 0.6 : Math.max(1.2, speed * 1.45));
  const swing = Math.sin(rig.gaitPhase);
  const strideAmp = isStunned ? 0.12 : isChasing ? 0.78 : isWindup ? 0.25 : 0.45;

  rig.leftLeg.rotation.x = swing * strideAmp;
  rig.rightLeg.rotation.x = -swing * strideAmp;

  if (isStunned) {
    // Reeling backward from gunshot impact, flailing arms, flickering eyes
    const stagger = Math.sin(elapsed * 22);
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -1.6 + stagger * 0.45, 14, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -1.4 - stagger * 0.45, 14, dt);
    rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, -0.75, 12, dt);
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, 0.75, 12, dt);
    rig.jaw.rotation.x = 0.72;
    rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, -0.34, 12, dt);
    rig.eyeMaterial.emissiveIntensity = Math.sin(elapsed * 38) > 0 ? 5.2 : 0.6;
    rig.auraLight.intensity = 1.2 + Math.abs(stagger) * 1.6;
  } else if (isWindup) {
    // Dramatic visible lunge telegraph: arms raised high, jaw wide open, eyes blazing!
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -2.25, 14, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -2.25, 14, dt);
    rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, -0.45, 12, dt);
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, 0.45, 12, dt);
    rig.jaw.rotation.x = 0.65;
    rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, -0.22, 12, dt);
    rig.eyeMaterial.emissiveIntensity = 6.5;
    rig.auraLight.intensity = 4.2;
  } else if (isChasing) {
    // Aggressive reaching sprint
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -1.1 + swing * 0.55, 10, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -1.1 - swing * 0.55, 10, dt);
    rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, -0.18, 10, dt);
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, 0.18, 10, dt);
    rig.jaw.rotation.x = 0.35 + Math.abs(Math.sin(elapsed * 9)) * 0.2;
    rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, 0.28, 8, dt);
    rig.eyeMaterial.emissiveIntensity = 4.5;
    rig.auraLight.intensity = 2.6;
  } else {
    // Eerie stalking gait
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -swing * 0.35, 8, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, swing * 0.35, 8, dt);
    rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, -0.08, 8, dt);
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, 0.08, 8, dt);
    rig.jaw.rotation.x = 0.08 + Math.sin(elapsed * 2.5) * 0.04;
    rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, 0.12, 6, dt);
    rig.eyeMaterial.emissiveIntensity = isSearching ? 3.8 : 2.4;
    rig.auraLight.intensity = isSearching ? 2.1 : 1.3;
  }

  // Creepy twitching head in search/chase
  const twitch = isSearching
    ? Math.sin(elapsed * 4.5) * 0.45
    : Math.sin(elapsed * 13) > 0.94
      ? 0.32
      : Math.sin(elapsed * 1.9) * 0.12;
  rig.head.rotation.z = twitch;
  rig.head.rotation.y = isSearching ? Math.sin(elapsed * 2.6) * 0.5 : 0;
  rig.body.position.y = 1.05 + Math.abs(Math.cos(rig.gaitPhase)) * 0.07;
}

function createNameplateSprite(name: string, colorHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 72;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 320, 72);

  ctx.fillStyle = 'rgba(8, 10, 14, 0.78)';
  ctx.beginPath();
  ctx.roundRect(16, 12, 288, 48, 8);
  ctx.fill();

  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#f2ede4';
  ctx.font = '700 26px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 18), 160, 36);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.65, 0.38, 1);
  sprite.position.y = 2.18;
  sprite.renderOrder = 20;
  return sprite;
}

export interface SurvivorModelOptions {
  modelStyle?: CharacterModelStyle;
  skinId?: string;
  flashlightId?: string;
  powerVfxId?: string;
  defaultPowerHex?: number;
  showNameplate?: boolean;
}

/**
 * Composite 3D Survivor Character with archetype-specific geometry, equipped skin,
 * custom flashlight design, animated power aura, and multiplayer nameplate.
 */
export function createSurvivorModel(
  name: string,
  colorHex: string,
  textures: SchoolTextureSet | null,
  options: SurvivorModelOptions = {}
): SurvivorRig {
  const root = new THREE.Group();
  if (textures) {
    addContactShadow(root, textures.contactShadow, 0.52);
  }

  const modelStyle: CharacterModelStyle = options.modelStyle ?? 'survivor';
  const skinItem = getShopItemById(options.skinId);
  const flashItem = getShopItemById(options.flashlightId);
  const vfxItem = getShopItemById(options.powerVfxId);

  const primaryColorHex =
    skinItem && skinItem.skinPrimaryHex ? skinItem.skinPrimaryHex : colorHex;
  const accentColorHex =
    skinItem && skinItem.skinAccentHex ? skinItem.skinAccentHex : '#242830';
  const beamHex = flashItem?.flashlightBeamHex ?? 0xfff1cc;
  const torchBodyHex = flashItem?.flashlightBodyHex ?? 0x20242a;
  const powerHex =
    options.powerVfxId && options.powerVfxId !== 'vfx_standard' && vfxItem?.powerVfxHex
      ? vfxItem.powerVfxHex
      : options.defaultPowerHex ?? vfxItem?.powerVfxHex ?? 0xf0c259;

  const jacketMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(primaryColorHex),
    roughness: 0.72,
    metalness: 0.08,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentColorHex),
    roughness: 0.84,
    metalness: 0.06,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd9b092,
    roughness: 0.65,
    metalness: 0.02,
  });
  const packMat = new THREE.MeshStandardMaterial({
    color: 0x3b352c,
    roughness: 0.86,
    metalness: 0.1,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: torchBodyHex,
    roughness: 0.28,
    metalness: 0.78,
  });
  const accentGlowMat = new THREE.MeshStandardMaterial({
    color: powerHex,
    emissive: powerHex,
    emissiveIntensity: 1.4,
    roughness: 0.25,
  });

  const body = new THREE.Group();
  body.position.y = 0.86;
  root.add(body);

  const torsoW = modelStyle === 'survivor' || modelStyle === 'tactician' ? 0.5 : modelStyle === 'runner' ? 0.42 : 0.46;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(torsoW, 0.62, 0.26), jacketMat);
  torso.position.y = 0.31;
  torso.castShadow = true;
  body.add(torso);

  // Survivor backpack (varies by archetype)
  const backpack = new THREE.Mesh(
    new THREE.BoxGeometry(modelStyle === 'runner' ? 0.26 : 0.34, modelStyle === 'runner' ? 0.36 : 0.44, 0.16),
    packMat
  );
  backpack.position.set(0, 0.33, -0.19);
  body.add(backpack);

  // Head + Archetype-Specific Headgear & Accessories
  const head = new THREE.Group();
  head.position.set(0, 0.78, 0);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), skinMat);
  skull.castShadow = true;
  head.add(skull);

  if (modelStyle === 'medic') {
    // Medic white cap + crimson medical cross on chest & backpack
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xeff6ff, roughness: 0.55 });
    const redCrossMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 0.7,
    });
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), whiteMat);
    cap.position.y = 0.03;
    head.add(cap);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.15, 0.02), redCrossMat);
    crossV.position.set(0, 0.34, 0.14);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.045, 0.02), redCrossMat);
    crossH.position.set(0, 0.34, 0.14);
    body.add(crossV, crossH);
  } else if (modelStyle === 'engineer') {
    // Yellow safety hard hat + glowing visor lamp + tool belt
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.2 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.195, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.55), hatMat);
    dome.position.y = 0.04;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.025, 14), hatMat);
    brim.position.y = 0.04;
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.04), accentGlowMat);
    lamp.position.set(0, 0.11, 0.19);
    head.add(dome, brim, lamp);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.3), packMat);
    belt.position.set(0, 0.06, 0);
    body.add(belt);
  } else if (modelStyle === 'ghost') {
    // Hooded stealth cowl + glowing cyan spectral visor + cloak mantle
    const cowlMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85, metalness: 0.1 });
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.34, 10), cowlMat);
    hood.position.set(0, 0.12, -0.02);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.045, 0.06), accentGlowMat);
    visor.position.set(0, 0.02, 0.15);
    head.add(hood, visor);
    const cloak = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.34), cowlMat);
    cloak.position.set(0, 0.56, -0.02);
    body.add(cloak);
  } else if (modelStyle === 'scout') {
    // Recon tactical headset + antenna + chest scanner
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.02, 8, 16, Math.PI), metalMat);
    band.position.y = 0.03;
    const earL = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10), metalMat);
    earL.rotation.z = Math.PI / 2;
    earL.position.set(-0.18, 0.02, 0);
    const earR = earL.clone();
    earR.position.x = 0.18;
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.28, 6), metalMat);
    antenna.position.set(0.19, 0.16, -0.02);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), accentGlowMat);
    tip.position.set(0.19, 0.3, -0.02);
    head.add(band, earL, earR, antenna, tip);
  } else if (modelStyle === 'runner') {
    // Athletic sprint headband + chest racing stripe
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 });
    const headband = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.024, 8, 18), bandMat);
    headband.rotation.x = Math.PI / 2;
    headband.position.y = 0.07;
    head.add(headband);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.58, 0.275), bandMat);
    stripe.position.y = 0.31;
    body.add(stripe);
  } else if (modelStyle === 'archivist') {
    // Scholar brim hat + glowing occult lantern tag
    const hatMat = new THREE.MeshStandardMaterial({ color: 0x3b2f26, roughness: 0.8 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.025, 14), hatMat);
    brim.position.y = 0.11;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.14, 12), hatMat);
    crown.position.y = 0.18;
    head.add(brim, crown);
  } else {
    // Survivor / Tactician beanie + armored shoulder pads
    const beanie = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
      jacketMat
    );
    beanie.position.y = 0.03;
    head.add(beanie);
    const padGeo = new THREE.BoxGeometry(0.16, 0.1, 0.28);
    const padL = new THREE.Mesh(padGeo, pantsMat);
    padL.position.set(-0.26, 0.58, 0);
    const padR = new THREE.Mesh(padGeo, pantsMat);
    padR.position.set(0.26, 0.58, 0);
    body.add(padL, padR);
  }

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.3, 0.56, 0);
  const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.54, 8), jacketMat);
  lSleeve.position.y = -0.25;
  leftArm.add(lSleeve);
  body.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.3, 0.56, 0);
  const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.54, 8), jacketMat);
  rSleeve.position.y = -0.25;
  rightArm.add(rSleeve);

  // Held flashlight cylinder + subtle horizontal beam cone aligned along arm axis (-Y)
  const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.03, 0.23, 8), metalMat);
  torch.position.set(0, -0.56, 0);
  rightArm.add(torch);

  const coneMat = new THREE.MeshBasicMaterial({
    color: beamHex,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const flashlightCone = new THREE.Mesh(new THREE.ConeGeometry(0.62, 3.4, 12, 1, true), coneMat);
  flashlightCone.position.set(0, -2.35, 0);
  rightArm.add(flashlightCone);
  body.add(rightArm);

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.13, 0.86, 0);
  const lPant = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.07, 0.82, 8), pantsMat);
  lPant.position.y = -0.41;
  leftLeg.add(lPant);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.13, 0.86, 0);
  const rPant = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.07, 0.82, 8), pantsMat);
  rPant.position.y = -0.41;
  rightLeg.add(rPant);

  root.add(leftLeg, rightLeg);

  // Power Cosmetic Aura Ring (visible during active character power!)
  const powerAuraMat = new THREE.MeshBasicMaterial({
    color: powerHex,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const powerAuraRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.74, 24), powerAuraMat);
  powerAuraRing.rotation.x = -Math.PI / 2;
  powerAuraRing.position.y = 0.08;
  powerAuraRing.visible = false;
  root.add(powerAuraRing);

  // Expanding Power Activation Shockwave Ring (visible during activation animation!)
  const powerBurstMat = new THREE.MeshBasicMaterial({
    color: powerHex,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const powerBurstRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.62, 28), powerBurstMat);
  powerBurstRing.rotation.x = -Math.PI / 2;
  powerBurstRing.position.y = 0.25;
  powerBurstRing.visible = false;
  root.add(powerBurstRing);

  // Weakness / Exhaustion Indicator Ring (visible when post-power exhaustion or debuff is active)
  const weaknessMat = new THREE.MeshBasicMaterial({
    color: 0xe11d48,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const weaknessRing = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.56, 20), weaknessMat);
  weaknessRing.rotation.x = -Math.PI / 2;
  weaknessRing.position.y = 0.05;
  weaknessRing.visible = false;
  root.add(weaknessRing);

  let nameSprite: THREE.Sprite | null = null;
  if (options.showNameplate !== false) {
    nameSprite = createNameplateSprite(name, primaryColorHex);
    root.add(nameSprite);
  }

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    flashlightCone,
    powerAuraRing,
    powerAuraMat,
    powerBurstRing,
    powerBurstMat,
    weaknessRing,
    weaknessMat,
    bodyMaterials: [jacketMat, pantsMat, skinMat, packMat],
    nameSprite,
    gaitPhase: 0,
    modelStyle,
  };
}

export function animateSurvivorRig(
  rig: SurvivorRig,
  dt: number,
  animState: PlayerAnimState,
  flashlightOn: boolean,
  opts?: {
    elapsed?: number;
    powerActive?: boolean;
    powerKind?: CharacterPowerKind;
    powerAnimTimer?: number;
    weaknessDebuffActive?: boolean;
    activeEmote?: string | null;
  }
): void {
  const elapsed = opts?.elapsed ?? 0;
  const powerActive = Boolean(opts?.powerActive);
  const powerKind = opts?.powerKind;
  const powerAnimTimer = Math.max(0, opts?.powerAnimTimer ?? 0);
  const weaknessDebuffActive = Boolean(opts?.weaknessDebuffActive);
  const activeEmote = opts?.activeEmote ?? null;

  const cloakActive = powerActive && powerKind === 'silent_veil';
  rig.flashlightCone.visible =
    flashlightOn && !cloakActive && animState !== 'hiding' && animState !== 'dead' && !activeEmote;

  if (animState === 'dead' || animState === 'hiding') {
    rig.root.visible = false;
    return;
  }
  rig.root.visible = true;

  // Spectral translucency shimmer for Shadow Cloak (Nadia)
  const targetOpacity = cloakActive ? 0.34 + Math.sin(elapsed * 7) * 0.06 : 1.0;
  for (const mat of rig.bodyMaterials) {
    const needsTransparent = targetOpacity < 0.99;
    if (mat.transparent !== needsTransparent) {
      mat.transparent = needsTransparent;
      mat.needsUpdate = true;
    }
    mat.opacity = targetOpacity;
  }

  // Power Aura VFX animation
  rig.powerAuraRing.visible = powerActive;
  if (powerActive) {
    const pulse = 1 + Math.sin(elapsed * 8) * 0.16;
    rig.powerAuraRing.scale.set(pulse, pulse, 1);
    rig.powerAuraRing.position.y = 0.12 + Math.sin(elapsed * 4.5) * 0.08;
    rig.powerAuraMat.opacity = 0.48 + Math.sin(elapsed * 10) * 0.24;
  }

  // Expanding Activation Burst Shockwave Ring (0..1.1s activation window)
  rig.powerBurstRing.visible = powerAnimTimer > 0.02;
  if (powerAnimTimer > 0.02) {
    const progress = 1 - Math.min(1, powerAnimTimer / 1.1);
    const burstScale = 0.7 + progress * 2.2;
    rig.powerBurstRing.scale.set(burstScale, burstScale, 1);
    rig.powerBurstRing.position.y = 0.18 + progress * 1.1;
    rig.powerBurstMat.opacity = (1 - progress) * 0.82;
  }

  // Weakness / Exhaustion Crimson Ring
  rig.weaknessRing.visible = weaknessDebuffActive && !powerActive;
  if (rig.weaknessRing.visible) {
    const wp = 0.96 + Math.sin(elapsed * 6) * 0.08;
    rig.weaknessRing.scale.set(wp, wp, 1);
    rig.weaknessMat.opacity = 0.34 + Math.sin(elapsed * 6) * 0.16;
  }

  // Emote animations override idle arm/body poses cleanly!
  if (activeEmote) {
    const emoteItem = getShopItemById(activeEmote);
    const kind = emoteItem?.emoteAnim ?? 'wave';
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, dt);

    if (kind === 'wave') {
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -2.55, 12, dt);
      rig.rightArm.rotation.z = Math.sin(elapsed * 11) * 0.35 + 0.35;
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, 0, 10, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0, 10, dt);
      rig.body.position.y = 0.86 + Math.abs(Math.sin(elapsed * 4)) * 0.03;
    } else if (kind === 'victory') {
      const pump = Math.sin(elapsed * 9) * 0.32;
      rig.leftArm.rotation.x = -2.6 + pump;
      rig.rightArm.rotation.x = -2.6 - pump;
      rig.leftArm.rotation.z = -0.35;
      rig.rightArm.rotation.z = 0.35;
      rig.body.position.y = 0.86 + Math.abs(Math.sin(elapsed * 9)) * 0.12;
    } else if (kind === 'moonwalk') {
      const step = Math.sin(elapsed * 8);
      rig.leftLeg.rotation.x = step * 0.55;
      rig.rightLeg.rotation.x = -step * 0.55;
      rig.leftArm.rotation.x = -step * 0.45;
      rig.rightArm.rotation.x = step * 0.45;
      rig.body.rotation.y = Math.sin(elapsed * 4) * 0.28;
      rig.body.position.y = 0.86 + Math.abs(Math.cos(elapsed * 8)) * 0.05;
    } else if (kind === 'spooky') {
      const sway = Math.sin(elapsed * 10);
      rig.leftArm.rotation.x = -1.35;
      rig.rightArm.rotation.x = -1.35;
      rig.leftArm.rotation.z = -0.6 + sway * 0.45;
      rig.rightArm.rotation.z = 0.6 + sway * 0.45;
      rig.leftLeg.rotation.x = sway * 0.35;
      rig.rightLeg.rotation.x = -sway * 0.35;
      rig.head.rotation.z = sway * 0.3;
      rig.body.position.y = 0.86 + Math.abs(sway) * 0.1;
    } else {
      // panic tremble
      rig.leftArm.rotation.x = -2.1;
      rig.rightArm.rotation.x = -2.1;
      rig.leftArm.rotation.z = 0.35;
      rig.rightArm.rotation.z = -0.35;
      rig.head.rotation.y = Math.sin(elapsed * 22) * 0.26;
      rig.body.position.y = 0.82;
    }
    return;
  }

  // Distinct Power Activation Pose Animations (visible on activation & in 3D preview)
  if (powerAnimTimer > 0.05) {
    const isMoving = animState === 'walk' || animState === 'sprint' || animState === 'crouch';
    if (!isMoving) {
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, dt);
    }
    if (powerKind === 'iron_skin') {
      // Fortified guard stance: arms crossed defensively, braced shoulders
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -1.25, 14, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -1.25, 14, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0.55, 14, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, -0.55, 14, dt);
      rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, 0.8, 12, dt);
      rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, 0.08, 12, dt);
      return;
    }
    if (powerKind === 'stamina_surge') {
      // Explosive sprinter launch: aggressive forward lean + pumping arms
      const pump = Math.sin(elapsed * 18) * 0.65;
      rig.leftArm.rotation.x = -1.2 + pump;
      rig.rightArm.rotation.x = -1.2 - pump;
      rig.leftArm.rotation.z = -0.15;
      rig.rightArm.rotation.z = 0.15;
      rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, 0.28, 14, dt);
      rig.body.position.y = 0.85 + Math.abs(Math.cos(elapsed * 18)) * 0.04;
      return;
    }
    if (powerKind === 'self_patch') {
      // Field Triage healing wave: arms lifted outward pulsing restorative energy
      const wave = Math.sin(elapsed * 8) * 0.16;
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -2.0 + wave, 12, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -2.0 - wave, 12, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, -0.55, 12, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, 0.55, 12, dt);
      rig.body.position.y = 0.88 + Math.sin(elapsed * 6) * 0.03;
      return;
    }
    if (powerKind === 'silent_veil') {
      // Shadow Cloak vanish: low stealth crouch + swept phantom cloak arms
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, 0.45, 12, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, 0.45, 12, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, -0.62, 12, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, 0.62, 12, dt);
      rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, 0.72, 12, dt);
      rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, 0.24, 12, dt);
      return;
    }
    if (powerKind === 'overclock') {
      // Engineer Overclock: dual rapid mechanical wrench thrust forward
      const crank = Math.sin(elapsed * 20) * 0.32;
      rig.leftArm.rotation.x = -1.45 + crank;
      rig.rightArm.rotation.x = -1.45 - crank;
      rig.leftArm.rotation.z = 0.2;
      rig.rightArm.rotation.z = -0.2;
      rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, 0.14, 12, dt);
      return;
    }
    if (powerKind === 'scout_pulse') {
      // Recon Pulse: right hand raised to tactical headset, scanning horizon
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -2.15, 14, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, -0.35, 14, dt);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.65, 12, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, -0.25, 12, dt);
      rig.head.rotation.y = Math.sin(elapsed * 7) * 0.48;
      return;
    }
    // Flash flare / fallback raise overhead
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -2.75, 14, dt);
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.8, 12, dt);
    return;
  }

  // Standard movement + distinct subtle archetype idle breathing
  rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0, 10, dt);
  rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, 0, 10, dt);
  rig.body.rotation.y = THREE.MathUtils.damp(rig.body.rotation.y, 0, 10, dt);
  rig.head.rotation.z = THREE.MathUtils.damp(rig.head.rotation.z, 0, 10, dt);
  rig.head.rotation.y = THREE.MathUtils.damp(
    rig.head.rotation.y,
    rig.modelStyle === 'scout' ? Math.sin(elapsed * 1.4) * 0.25 : 0,
    8,
    dt
  );

  const isMoving = animState === 'walk' || animState === 'sprint' || animState === 'crouch';
  const freq = animState === 'sprint' ? 11 : animState === 'crouch' ? 5 : 7.5;
  if (isMoving) {
    rig.gaitPhase += dt * (weaknessDebuffActive ? freq * 0.72 : freq);
  }
  const swing = isMoving ? Math.sin(rig.gaitPhase) : 0;
  const amp = animState === 'sprint' ? 0.72 : animState === 'crouch' ? 0.35 : 0.48;

  rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, swing * amp, 12, dt);
  rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -swing * amp, 12, dt);
  rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -swing * amp * 0.8, 12, dt);
  rig.rightArm.rotation.x = THREE.MathUtils.damp(
    rig.rightArm.rotation.x,
    flashlightOn && !cloakActive ? -Math.PI / 2 : swing * amp * 0.8,
    12,
    dt
  );

  const breathSpeed = weaknessDebuffActive ? 5.2 : rig.modelStyle === 'runner' ? 3.2 : 2.1;
  const breathAmp = weaknessDebuffActive ? 0.032 : 0.018;
  const idleBreath = !isMoving ? Math.sin(elapsed * breathSpeed) * breathAmp : 0;
  const targetBodyY = (animState === 'crouch' ? 0.62 : weaknessDebuffActive ? 0.81 : 0.86) + idleBreath;
  rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, targetBodyY, 10, dt);
  rig.body.rotation.x = THREE.MathUtils.damp(
    rig.body.rotation.x,
    animState === 'crouch' ? 0.28 : weaknessDebuffActive ? 0.22 : 0,
    10,
    dt
  );
}

/**
 * Composite 3D Hiding Locker with animated hinged steel door & brass plate.
 */
export function createLockerModel(textures: SchoolTextureSet): LockerRig {
  const root = new THREE.Group();

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x263238,
    roughness: 0.55,
    metalness: 0.48,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.lockerDoor.map,
    bumpMap: textures.lockerDoor.bump,
    bumpScale: 0.03,
    roughness: 0.45,
    metalness: 0.52,
  });
  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e11,
    roughness: 0.9,
    metalness: 0.1,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0xc9b478,
    roughness: 0.25,
    metalness: 0.85,
  });

  // Back + sides + top + bottom cabinet
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.35, 0.08), frameMat);
  back.position.set(0, 1.175, -0.4);
  root.add(back);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.35, 0.85), frameMat);
  leftWall.position.set(-0.44, 1.175, 0);
  root.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.35, 0.85), frameMat);
  rightWall.position.set(0.44, 1.175, 0);
  root.add(rightWall);

  const topCap = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.92), frameMat);
  topCap.position.set(0, 2.38, 0);
  root.add(topCap);

  const darkCore = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.25, 0.72), interiorMat);
  darkCore.position.set(0, 1.15, -0.02);
  root.add(darkCore);

  // Hinged front door pivoted on left edge
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-0.42, 0, 0.42);
  root.add(doorPivot);

  const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.84, 2.26, 0.06), doorMat);
  doorMesh.position.set(0.42, 1.16, 0);
  doorMesh.castShadow = true;
  doorPivot.add(doorMesh);

  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.08), handleMat);
  handle.position.set(0.75, 1.18, 0.05);
  doorPivot.add(handle);

  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.02), handleMat);
  tag.position.set(0.42, 1.98, 0.04);
  doorPivot.add(tag);

  return { root, doorPivot, currentOpenAngle: 0 };
}

/**
 * Composite 3D Brass Skeleton Key (4 parts + warm specular glint).
 */
export function createKeyModel(textures: SchoolTextureSet): THREE.Group {
  const root = new THREE.Group();
  addContactShadow(root, textures.contactShadow, 0.38);

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xf4c553,
    emissive: 0x8a5c0d,
    emissiveIntensity: 0.75,
    roughness: 0.22,
    metalness: 0.92,
  });

  const holder = new THREE.Group();
  holder.position.y = 0.85;
  holder.name = 'keySpinner';
  root.add(holder);

  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 8, 18), brassMat);
  bow.position.x = -0.18;
  holder.add(bow);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.46, 8), brassMat);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = 0.12;
  holder.add(shaft);

  const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.03), brassMat);
  tooth1.position.set(0.24, -0.07, 0);
  holder.add(tooth1);

  const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.03), brassMat);
  tooth2.position.set(0.32, -0.055, 0);
  holder.add(tooth2);

  // Subtle translucent halo ring so hidden keys remain readable in dark rooms
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xffd26a,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.34, 16), haloMat);
  halo.position.y = 0.02;
  halo.rotation.x = -Math.PI / 2;
  root.add(halo);

  return root;
}

/**
 * Composite 3D First Aid Medkit Case (steel medical box, crimson cross emblems,
 * chrome clasps, carry handle, pulsing medical LED, and ground visibility halo).
 */
export function createMedkitModel(textures: SchoolTextureSet): THREE.Group {
  const root = new THREE.Group();
  addContactShadow(root, textures.contactShadow, 0.44);

  const caseMat = new THREE.MeshStandardMaterial({
    color: 0xeae6df,
    roughness: 0.38,
    metalness: 0.22,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x262b33,
    roughness: 0.65,
    metalness: 0.4,
  });
  const latchMat = new THREE.MeshStandardMaterial({
    color: 0xbac4d0,
    roughness: 0.22,
    metalness: 0.88,
  });
  const crossMat = new THREE.MeshStandardMaterial({
    color: 0xd6242a,
    emissive: 0x991218,
    emissiveIntensity: 0.9,
    roughness: 0.35,
    metalness: 0.1,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x22c55e,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });

  const holder = new THREE.Group();
  holder.position.y = 0.24;
  holder.name = 'medkitBody';
  root.add(holder);

  // Main medical case body + lid seam
  const baseBox = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.38), caseMat);
  baseBox.castShadow = true;
  holder.add(baseBox);

  const lidSeam = new THREE.Mesh(new THREE.BoxGeometry(0.575, 0.024, 0.395), trimMat);
  lidSeam.position.y = 0.04;
  holder.add(lidSeam);

  // Corner bumper guards (4 corners)
  const bumperGeo = new THREE.BoxGeometry(0.07, 0.235, 0.07);
  for (const sx of [-0.26, 0.26]) {
    for (const sz of [-0.17, 0.17]) {
      const bumper = new THREE.Mesh(bumperGeo, trimMat);
      bumper.position.set(sx, 0, sz);
      holder.add(bumper);
    }
  }

  // Twin chrome front clasps
  for (const sx of [-0.15, 0.15]) {
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.085, 0.028), latchMat);
    clasp.position.set(sx, 0.02, 0.195);
    holder.add(clasp);
  }

  // Arched carry handle on front/top side
  const handleBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.032, 0.035), trimMat);
  handleBar.position.set(0, 0.01, 0.245);
  holder.add(handleBar);
  for (const sx of [-0.08, 0.08]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.032, 0.06), latchMat);
    post.position.set(sx, 0.01, 0.215);
    holder.add(post);
  }

  // Raised Crimson Medical Cross on top face
  const topCrossV = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.018, 0.21), crossMat);
  topCrossV.position.set(0, 0.116, 0);
  holder.add(topCrossV);
  const topCrossH = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.018, 0.065), crossMat);
  topCrossH.position.set(0, 0.116, 0);
  holder.add(topCrossH);

  // Raised Crimson Medical Cross on back/front readability face
  const frontCrossV = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.125, 0.016), crossMat);
  frontCrossV.position.set(0, 0, -0.194);
  holder.add(frontCrossV);
  const frontCrossH = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.042, 0.016), crossMat);
  frontCrossH.position.set(0, 0, -0.194);
  holder.add(frontCrossH);

  // Emergency medical status LED dot
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), ledMat);
  led.position.set(0.2, 0.12, -0.12);
  holder.add(led);

  // Subtle crimson/white floor beacon ring so medkits stay readable in dark corridors
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xf43f5e,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.42, 18), haloMat);
  halo.position.y = 0.02;
  halo.rotation.x = -Math.PI / 2;
  root.add(halo);

  return root;
}

/**
 * Composite 3D Industrial Diesel Generator (7 parts + animated flywheel + status beacon).
 */
export function createGeneratorModel(
  textures: SchoolTextureSet,
  withPointLight: boolean
): GeneratorRig {
  const root = new THREE.Group();
  addContactShadow(root, textures.contactShadow, 1.05);

  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x3b423f,
    roughness: 0.72,
    metalness: 0.42,
  });
  const rustMat = new THREE.MeshStandardMaterial({
    color: 0x6b3a26,
    roughness: 0.85,
    metalness: 0.25,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x8e969d,
    roughness: 0.28,
    metalness: 0.85,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xd93838,
    emissive: 0xc92a2a,
    emissiveIntensity: 1.8,
    roughness: 0.18,
    metalness: 0.1,
  });

  // Heavy steel skid
  const skid = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.96), steelMat);
  skid.position.y = 0.07;
  root.add(skid);

  // Engine housing
  const block = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.78, 0.72), chassisMat);
  block.position.set(-0.08, 0.53, 0);
  block.castShadow = true;
  root.add(block);

  // Top fuel tank
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.86, 12), rustMat);
  tank.rotation.z = Math.PI / 2;
  tank.position.set(-0.08, 1.08, 0);
  root.add(tank);

  // Spinning flywheel
  const flywheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 14), steelMat);
  flywheel.rotation.z = Math.PI / 2;
  flywheel.position.set(0.56, 0.55, 0);
  root.add(flywheel);

  // Exhaust pipe
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.95, 8), rustMat);
  pipe.position.set(-0.55, 1.25, -0.22);
  root.add(pipe);

  // Status mast + glowing beacon
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 6), steelMat);
  mast.position.set(0.45, 1.2, 0.28);
  root.add(mast);

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), beaconMat);
  beacon.position.set(0.45, 1.52, 0.28);
  root.add(beacon);

  let statusLight: THREE.PointLight | null = null;
  if (withPointLight) {
    statusLight = new THREE.PointLight(0xd93838, 1.8, 7, 2);
    statusLight.position.set(0.45, 1.7, 0.28);
    root.add(statusLight);
  }

  return { root, flywheel, beaconMat, statusLight };
}

/**
 * Composite 3D Secret Passage sliding bookcase/stone door.
 */
export function createSecretPassageModel(
  tileSize: number,
  wallHeight: number,
  textures: SchoolTextureSet
): SecretPassageRig {
  const root = new THREE.Group();
  const slab = new THREE.Group();
  root.add(slab);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x4b4844,
    map: textures.basementWall.map,
    normalMap: textures.basementWall.normal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.88,
    metalness: 0.08,
  });
  const runeMat = new THREE.MeshStandardMaterial({
    color: 0xc29b59,
    emissive: 0x6e4e1c,
    emissiveIntensity: 0.85,
    roughness: 0.3,
    metalness: 0.75,
  });

  const mainSlab = new THREE.Mesh(new THREE.BoxGeometry(tileSize * 0.96, wallHeight, tileSize * 0.36), stoneMat);
  mainSlab.position.y = wallHeight / 2;
  slab.add(mainSlab);

  // Subtle brass lever/latch clues on both faces so attentive players can spot secret passages
  const latchF = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.14), runeMat);
  latchF.position.set(0, 1.35, tileSize * 0.2);
  slab.add(latchF);
  const latchB = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.14), runeMat);
  latchB.position.set(0, 1.35, -tileSize * 0.2);
  slab.add(latchB);

  return { root, slab, openProgress: 0, baseX: 0 };
}

/**
 * Composite 3D Main School Exit Double Doors + illuminated overhead EXIT sign.
 */
export function createExitGateModel(tileSize: number, wallHeight: number): ExitGateRig {
  const root = new THREE.Group();

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x20252b,
    roughness: 0.45,
    metalness: 0.65,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x3a2824,
    roughness: 0.6,
    metalness: 0.35,
  });
  const barMat = new THREE.MeshStandardMaterial({
    color: 0xcfd6dc,
    roughness: 0.22,
    metalness: 0.88,
  });
  const signMat = new THREE.MeshStandardMaterial({
    color: 0xff3b30,
    emissive: 0xe62e25,
    emissiveIntensity: 2.6,
    roughness: 0.2,
    metalness: 0.1,
  });

  // Heavy structural jambs + header
  const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(0.28, wallHeight, 0.45), frameMat);
  leftJamb.position.set(-tileSize * 0.45, wallHeight / 2, 0);
  root.add(leftJamb);

  const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(0.28, wallHeight, 0.45), frameMat);
  rightJamb.position.set(tileSize * 0.45, wallHeight / 2, 0);
  root.add(rightJamb);

  const header = new THREE.Mesh(new THREE.BoxGeometry(tileSize, 0.9, 0.48), frameMat);
  header.position.set(0, wallHeight - 0.45, 0);
  root.add(header);

  // Illuminated EXIT sign box
  const signBox = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.34, 0.18), signMat);
  signBox.position.set(0, wallHeight - 0.55, 0.28);
  root.add(signBox);

  // Double swinging doors
  const doorW = tileSize * 0.38;
  const doorH = wallHeight - 0.9;

  const leftDoor = new THREE.Group();
  leftDoor.position.set(-doorW, 0, 0);
  const lPanel = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.14), doorMat);
  lPanel.position.set(doorW / 2, doorH / 2, 0);
  leftDoor.add(lPanel);
  const lBar = new THREE.Mesh(new THREE.BoxGeometry(doorW * 0.72, 0.08, 0.12), barMat);
  lBar.position.set(doorW / 2, 1.1, 0.1);
  leftDoor.add(lBar);
  root.add(leftDoor);

  const rightDoor = new THREE.Group();
  rightDoor.position.set(doorW, 0, 0);
  const rPanel = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.14), doorMat);
  rPanel.position.set(-doorW / 2, doorH / 2, 0);
  rightDoor.add(rPanel);
  const rBar = new THREE.Mesh(new THREE.BoxGeometry(doorW * 0.72, 0.08, 0.12), barMat);
  rBar.position.set(-doorW / 2, 1.1, 0.1);
  rightDoor.add(rBar);
  root.add(rightDoor);

  const exitLight = new THREE.PointLight(0xff3b30, 3.2, 10, 2);
  exitLight.position.set(0, wallHeight - 0.8, 0.9);
  root.add(exitLight);

  return { root, leftDoor, rightDoor, signMat, exitLight, openProgress: 0 };
}

/**
 * Architectural School Props (all composite multi-part THREE.Group meshes, bottom-center pivoted)
 */
export function createPropMesh(
  type: 'desk' | 'chalkboard' | 'bookshelf' | 'boiler' | 'swing' | 'tree' | 'bench' | 'crate',
  textures: SchoolTextureSet
): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.78, metalness: 0.04 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.82, metalness: 0.04 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.38, metalness: 0.72 });

  if (type === 'desk') {
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.56), woodMat);
    top.position.y = 0.74;
    g.add(top);
    for (const sx of [-0.38, 0.38]) {
      for (const sz of [-0.22, 0.22]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.74, 6), ironMat);
        leg.position.set(sx, 0.37, sz);
        g.add(leg);
      }
    }
    const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.4), woodMat);
    chairSeat.position.set(0, 0.45, 0.48);
    g.add(chairSeat);
    const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 0.05), woodMat);
    chairBack.position.set(0, 0.68, 0.66);
    g.add(chairBack);
  } else if (type === 'chalkboard') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.32, 0.08), darkWoodMat);
    frame.position.y = 1.65;
    g.add(frame);
    const boardMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.chalkboard.map,
      roughness: 0.9,
      metalness: 0.02,
    });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(2.18, 1.15), boardMat);
    board.position.set(0, 1.65, 0.045);
    g.add(board);
    const tray = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.06, 0.16), darkWoodMat);
    tray.position.set(0, 0.98, 0.06);
    g.add(tray);
  } else if (type === 'bookshelf') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.55, 0.46), darkWoodMat);
    body.position.y = 1.275;
    g.add(body);
    const bookColors = [0x6e2424, 0x264436, 0x293954, 0x6b5328, 0x4a2c4a];
    for (let s = 0; s < 4; s++) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.05, 0.5), woodMat);
      shelf.position.set(0, 0.45 + s * 0.54, 0.02);
      g.add(shelf);
      for (let b = 0; b < 5; b++) {
        const bMat = new THREE.MeshStandardMaterial({
          color: bookColors[(s * 3 + b) % bookColors.length],
          roughness: 0.85,
        });
        const book = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.32), bMat);
        book.position.set(-0.6 + b * 0.3, 0.65 + s * 0.54, 0.06);
        g.add(book);
      }
    }
  } else if (type === 'boiler') {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.2, 12), ironMat);
    tank.position.y = 1.1;
    g.add(tank);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.9, 8), ironMat);
    pipe.position.set(0.48, 1.5, 0.15);
    g.add(pipe);
    const gaugeMat = new THREE.MeshStandardMaterial({
      color: 0xe38b3b,
      emissive: 0x8a3d0a,
      emissiveIntensity: 0.8,
      roughness: 0.3,
    });
    const furnaceGlow = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.12), gaugeMat);
    furnaceGlow.position.set(0, 0.65, 0.52);
    g.add(furnaceGlow);
  } else if (type === 'swing') {
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.4, 8), ironMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.y = 2.45;
    g.add(topBar);
    for (const sx of [-1.1, 1.1]) {
      for (const tilt of [-0.26, 0.26]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.6, 8), ironMat);
        leg.position.set(sx, 1.22, tilt * 1.3);
        leg.rotation.x = tilt;
        g.add(leg);
      }
    }
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 0.24), woodMat);
    seat.position.set(0, 0.65, 0);
    g.add(seat);
  } else if (type === 'tree') {
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x26201c, roughness: 0.95 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x16241c, roughness: 0.9 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 3.2, 8), barkMat);
    trunk.position.y = 1.6;
    g.add(trunk);
    const canopy1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4, 1), leafMat);
    canopy1.position.set(0, 3.6, 0);
    g.add(canopy1);
    const canopy2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 1), leafMat);
    canopy2.position.set(0.75, 3.1, 0.45);
    g.add(canopy2);
  } else if (type === 'bench') {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.46), woodMat);
    plank.position.y = 0.48;
    g.add(plank);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.38, 0.07), woodMat);
    back.position.set(0, 0.78, -0.2);
    g.add(back);
    for (const sx of [-0.62, 0.62]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.44), ironMat);
      leg.position.set(sx, 0.24, 0);
      g.add(leg);
    }
  } else {
    // Crate cluster
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.78, 0.78), woodMat);
    c1.position.y = 0.39;
    g.add(c1);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.1, 0.82), darkWoodMat);
    trim.position.y = 0.74;
    g.add(trim);
  }

  return g;
}

export interface FirstPersonWeaponRig {
  root: THREE.Group;
  gunSlot: THREE.Group;
  muzzleFlash: THREE.Mesh;
  muzzleLight: THREE.PointLight;
  currentGunType: GunType | null;
}

/**
 * Builds 5 distinct, multi-part PBR 3D firearms (barrel pointing along -Z).
 */
export function createGunMesh(gunType: GunType): THREE.Group {
  const g = new THREE.Group();
  const gunSteel = new THREE.MeshStandardMaterial({
    color: 0x262b33,
    roughness: 0.34,
    metalness: 0.84,
  });
  const brushedChrome = new THREE.MeshStandardMaterial({
    color: 0xaab4c2,
    roughness: 0.22,
    metalness: 0.92,
  });
  const polymer = new THREE.MeshStandardMaterial({
    color: 0x161920,
    roughness: 0.78,
    metalness: 0.12,
  });
  const walnut = new THREE.MeshStandardMaterial({
    color: 0x5c3620,
    roughness: 0.68,
    metalness: 0.06,
  });
  const sightGlow = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    emissive: 0x22c55e,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  if (gunType === 'pistol') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.052, 0.27), gunSteel);
    slide.position.set(0, 0.032, -0.06);
    g.add(slide);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.032, 0.22), polymer);
    frame.position.set(0, 0.0, -0.04);
    g.add(frame);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.08, 10), brushedChrome);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.032, -0.21);
    g.add(barrel);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.125, 0.062), polymer);
    grip.position.set(0, -0.062, 0.035);
    grip.rotation.x = 0.24;
    g.add(grip);

    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.036, 0.065), polymer);
    guard.position.set(0, -0.03, -0.025);
    g.add(guard);

    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.012, 0.012), sightGlow);
    frontSight.position.set(0, 0.064, -0.18);
    g.add(frontSight);
  } else if (gunType === 'shotgun') {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.075, 0.24), gunSteel);
    receiver.position.set(0, 0.02, -0.02);
    g.add(receiver);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 12), gunSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.038, -0.34);
    g.add(barrel);

    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.36, 10), brushedChrome);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.005, -0.3);
    g.add(tube);

    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.054, 0.18), walnut);
    pump.position.set(0, 0.0, -0.29);
    g.add(pump);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.088, 0.24), walnut);
    stock.position.set(0, -0.018, 0.19);
    stock.rotation.x = -0.14;
    g.add(stock);

    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), sightGlow);
    bead.position.set(0, 0.062, -0.54);
    g.add(bead);
  } else if (gunType === 'smg') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.078, 0.31), polymer);
    body.position.set(0, 0.024, -0.05);
    g.add(body);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.28, 10), gunSteel);
    upper.rotation.x = Math.PI / 2;
    upper.position.set(0, 0.058, -0.08);
    g.add(upper);

    const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.17, 10), gunSteel);
    suppressor.rotation.x = Math.PI / 2;
    suppressor.position.set(0, 0.032, -0.29);
    g.add(suppressor);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.17, 0.044), gunSteel);
    mag.position.set(0, -0.08, -0.11);
    mag.rotation.x = -0.18;
    g.add(mag);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.115, 0.055), polymer);
    grip.position.set(0, -0.06, 0.05);
    grip.rotation.x = 0.22;
    g.add(grip);

    const railSight = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.032, 0.05), sightGlow);
    railSight.position.set(0, 0.085, -0.05);
    g.add(railSight);
  } else if (gunType === 'rifle') {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.082, 0.28), gunSteel);
    receiver.position.set(0, 0.022, -0.02);
    g.add(receiver);

    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.062, 0.25), polymer);
    handguard.position.set(0, 0.028, -0.27);
    g.add(handguard);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.22, 10), gunSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.032, -0.47);
    g.add(barrel);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.16, 0.068), polymer);
    mag.position.set(0, -0.082, -0.1);
    mag.rotation.x = -0.14;
    g.add(mag);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.052), polymer);
    grip.position.set(0, -0.06, 0.05);
    grip.rotation.x = 0.24;
    g.add(grip);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.095, 0.2), polymer);
    stock.position.set(0, 0.008, 0.21);
    g.add(stock);

    const optic = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.12, 10), gunSteel);
    optic.rotation.x = Math.PI / 2;
    optic.position.set(0, 0.086, -0.04);
    g.add(optic);

    const opticDot = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), sightGlow);
    opticDot.position.set(0, 0.086, 0.022);
    g.add(opticDot);
  } else {
    // .44 Magnum Revolver
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.072, 0.16), brushedChrome);
    frame.position.set(0, 0.02, -0.02);
    g.add(frame);

    const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.072, 12), gunSteel);
    cylinder.rotation.x = Math.PI / 2;
    cylinder.position.set(0, 0.026, -0.045);
    g.add(cylinder);

    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.048, 0.24), brushedChrome);
    barrel.position.set(0, 0.036, -0.2);
    g.add(barrel);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.135, 0.066), walnut);
    grip.position.set(0, -0.065, 0.055);
    grip.rotation.x = 0.34;
    g.add(grip);

    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.018, 0.018), sightGlow);
    sight.position.set(0, 0.068, -0.3);
    g.add(sight);
  }

  return g;
}

/**
 * 3D World Gun Pickup with glowing tactical beacon ring and hovering rotating firearm.
 */
export function createGunPickupModel(gunType: GunType, textures: SchoolTextureSet): THREE.Group {
  const root = new THREE.Group();
  addContactShadow(root, textures.contactShadow, 0.52);

  const cfg = getGunConfig(gunType);
  const accentColor = new THREE.Color(cfg.accentHex);

  // Glowing floor ring so survivors can clearly spot all 5 firearms across the stage
  const ringMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.42, 24), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.025;
  root.add(ring);

  // Tactical weapon crate base
  const crateMat = new THREE.MeshStandardMaterial({
    color: 0x1b2029,
    roughness: 0.72,
    metalness: 0.28,
  });
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.36), crateMat);
  crate.position.y = 0.07;
  root.add(crate);

  const stripeMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 1.4,
    roughness: 0.3,
  });
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.69, 0.028, 0.37), stripeMat);
  stripe.position.y = 0.125;
  root.add(stripe);

  // Hovering rotated firearm scaled nicely for readability
  const gunHolder = new THREE.Group();
  gunHolder.name = 'gunBody';
  gunHolder.position.y = 0.56;
  const weapon = createGunMesh(gunType);
  weapon.scale.setScalar(1.45);
  weapon.rotation.z = 0.18;
  gunHolder.add(weapon);
  root.add(gunHolder);

  return root;
}

/**
 * First-Person Held Weapon Viewmodel Rig attached to camera.
 */
export function createFirstPersonWeaponRig(): FirstPersonWeaponRig {
  const root = new THREE.Group();
  root.position.set(0.25, -0.22, -0.44);

  const gunSlot = new THREE.Group();
  root.add(gunSlot);

  // Brief bright muzzle flash star + point light
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffe49e,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), flashMat);
  muzzleFlash.position.set(0, 0.04, -0.42);
  muzzleFlash.visible = false;
  root.add(muzzleFlash);

  const muzzleLight = new THREE.PointLight(0xffbe55, 0, 10, 2);
  muzzleLight.position.set(0, 0.06, -0.45);
  root.add(muzzleLight);

  return {
    root,
    gunSlot,
    muzzleFlash,
    muzzleLight,
    currentGunType: null,
  };
}

