import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { getCharacterConfig } from '../shared/characters';
import { resolveCircleWallCollision, worldToGrid } from '../shared/collision';
import {
  EXHAUSTION_SPEED_MULT,
  PLAYER_CROUCH_SPEED,
  PLAYER_RADIUS,
  PLAYER_SPRINT_SPEED,
  PLAYER_WALK_SPEED,
} from '../shared/gameRules';
import { getLevelConfig } from '../shared/levels';
import { getShopItemById } from '../shared/shopCatalog';
import type {
  GameEventMessage,
  LevelConfig,
  PlayerAnimState,
  RoomSnapshot,
  ZoneType,
} from '../shared/types';
import { getGunConfig, GUN_BULLET_CAPACITY, type GunType } from '../shared/weapons';
import { HorrorAudioEngine } from './audio';
import {
  animateMonsterRig,
  animateSurvivorRig,
  createExitGateModel,
  createFirstPersonWeaponRig,
  createGeneratorModel,
  createGunMesh,
  createGunPickupModel,
  createKeyModel,
  createLockerModel,
  createMedkitModel,
  createMonsterModel,
  createPropMesh,
  createSecretPassageModel,
  createSurvivorModel,
  type ExitGateRig,
  type FirstPersonWeaponRig,
  type GeneratorRig,
  type LockerRig,
  type MonsterRig,
  type SecretPassageRig,
  type SurvivorRig,
} from './models';
import { createSchoolTextures, type SchoolTextureSet } from './textures';

export type GraphicsQuality = 'ultra' | 'high' | 'performance';

export interface InteractionPrompt {
  action: 'key' | 'generator' | 'medkit' | 'gun' | 'locker' | 'secret' | 'exit';
  targetId: string;
  label: string;
  progress?: number;
}

export interface HudSnapshot {
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  battery: number;
  characterId: string;
  powerActiveTimer: number;
  powerCooldownTimer: number;
  powerDurationSec: number;
  powerCooldownSec: number;
  gunType: GunType;
  ammo: number;
  maxAmmo: number;
  flashlightOn: boolean;
  crouching: boolean;
  hiding: boolean;
  alive: boolean;
  escaped: boolean;
  pointerLocked: boolean;
  zone: ZoneType;
  prompt: InteractionPrompt | null;
  monsterDist: number;
  monsterChasing: boolean;
  monsterAlert: number;
  spectatingName: string | null;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  damageFlash: number;
  powerFlash: number;
  powerFlashColor: string;
  weaknessDebuffTimer: number;
  weaknessActiveReason: string | null;
  scoutPulseActive: boolean;
  activeEmote: string | null;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onPlayerNetworkSync: (payload: {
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
  }) => void;
  onInteract: (
    action: 'key' | 'generator' | 'medkit' | 'gun' | 'locker' | 'secret' | 'exit',
    targetId: string,
    holdDt?: number
  ) => void;
  onActivatePower: () => void;
  onTriggerEmote: () => void;
  onFireGun: (yaw: number, pitch: number) => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
}

interface BurstParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
}

const WALL_HEIGHT = 3.7;
const STAND_EYE_Y = 1.62;
const CROUCH_EYE_Y = 1.02;
const GRAVITY = 19.5;
const JUMP_VEL = 6.2;

// Module-scope reusable scratch math objects (Zero GC inside render loop)
const _mat4 = new THREE.Matrix4();
const _vec3 = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _color = new THREE.Color();

const HorrorPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uAbberation: { value: 0.0 },
    uVignette: { value: 0.24 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uAbberation;
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      vec2 offset = vUv - 0.5;
      float dist = length(offset);
      vec3 col;
      if (uAbberation > 0.0001) {
        vec2 ca = offset * uAbberation * (0.4 + dist);
        col = vec3(
          texture2D(tDiffuse, vUv + ca).r,
          texture2D(tDiffuse, vUv).g,
          texture2D(tDiffuse, vUv - ca).b
        );
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // Subtle optical lens vignette
      float vig = smoothstep(0.96, 0.32, dist);
      col *= mix(1.0 - uVignette, 1.0, vig);

      gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
    }
  `,
};

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  public audio: HorrorAudioEngine;

  private isSoftwareGl: boolean;
  private graphicsQuality: GraphicsQuality = 'high';
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private horrorPass: ShaderPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: SchoolTextureSet;

  private levelGroup: THREE.Group;
  private currentLevelId = 0;
  private currentLevel: LevelConfig;

  private flashlight: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;
  private hemiLight: THREE.HemisphereLight;
  private moonLight: THREE.DirectionalLight;
  private flickerLights: Array<{
    light: THREE.PointLight;
    baseIntensity: number;
    phase: number;
  }> = [];

  private monsterRig: MonsterRig | null = null;
  private remoteRigs = new Map<string, SurvivorRig>();
  private remoteMeta = new Map<string, string>();
  private keyMeshes = new Map<string, THREE.Group>();
  private medkitMeshes = new Map<string, THREE.Group>();
  private gunMeshes = new Map<string, THREE.Group>();
  private fpWeaponRig: FirstPersonWeaponRig;
  private weaponRecoil = 0;
  private muzzleFlashTimer = 0;
  private generatorRigs = new Map<string, GeneratorRig>();
  private lockerRigs = new Map<string, LockerRig>();
  private secretRigs = new Map<string, SecretPassageRig>();
  private exitGateRig: ExitGateRig | null = null;

  // Pooled dust motes + burst spark particles
  private dustMesh: THREE.InstancedMesh;
  private dustCoords: Float32Array;
  private burstMesh: THREE.InstancedMesh;
  private burstPool: BurstParticle[] = [];
  private burstCursor = 0;

  // Mode & authoritative room state
  private mode: 'title' | 'playing' | 'paused' | 'gameover' = 'title';
  private room: RoomSnapshot | null = null;
  private localPlayerId: string | null = null;

  // Local player physics & kinematics
  private px = 15;
  private py = 0;
  private pz = 42;
  private vy = 0;
  private yaw = 0;
  private pitch = 0;
  private eyeHeight = STAND_EYE_Y;
  private stamina = 100;
  private maxStamina = 100;
  private battery = 100;
  private flashlightOn = true;
  private crouching = false;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private headBobPhase = 0;
  private cameraTrauma = 0;
  private hitstopTimer = 0;
  private damageFlash = 0;
  private powerFlash = 0;
  private powerFlashColor = '#f59e0b';
  private powerCastAnim = 0;
  private lastKnownHealth = 100;

  // Spectator state
  private spectatorIndex = 0;
  private spectatorYaw = 0;

  // Input state
  private keysHeld = new Set<string>();
  private pointerLocked = false;
  private dragLooking = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private mobileMoveX = 0;
  private mobileMoveZ = 0;
  private mobileSprint = false;
  private mobileInteractHeld = false;
  private interactHoldAccum = 0;
  private currentPrompt: InteractionPrompt | null = null;

  // Loop & lifecycle
  private frameId = 0;
  private disposed = false;
  private lastFrameTime = performance.now();
  private elapsed = 0;
  private lastHudEmitMs = 0;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.audio = new HorrorAudioEngine();

    // Detect software WebGL (SwiftShader / llvmpipe / WARP) cleanly via GPU renderer string
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 0.65 : Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, w / Math.max(1, h), 0.08, 120);
    this.scene.add(this.camera);

    // First-person held 3D firearm attached to camera
    this.fpWeaponRig = createFirstPersonWeaponRig();
    this.fpWeaponRig.root.visible = false;
    this.camera.add(this.fpWeaponRig.root);
    this.syncEquippedGunMesh('pistol');

    // Mandatory procedural RoomEnvironment for PBR reflections (kept dim for dark horror mood)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.48;
    pmrem.dispose();

    this.textures = createSchoolTextures(this.renderer);

    // Base warm/cool lighting rig (moodier low-light horror balance)
    this.hemiLight = new THREE.HemisphereLight(0x526b96, 0x241d17, 0.36);
    this.scene.add(this.hemiLight);

    this.moonLight = new THREE.DirectionalLight(0x9cb4db, 0.52);
    this.moonLight.position.set(22, 34, 18);
    this.moonLight.castShadow = !this.isSoftwareGl;
    this.moonLight.shadow.mapSize.set(1024, 1024);
    this.moonLight.shadow.camera.near = 2;
    this.moonLight.shadow.camera.far = 90;
    const d = 34;
    this.moonLight.shadow.camera.left = -d;
    this.moonLight.shadow.camera.right = d;
    this.moonLight.shadow.camera.top = d;
    this.moonLight.shadow.camera.bottom = -d;
    this.moonLight.shadow.bias = -0.0005;
    this.moonLight.shadow.normalBias = 0.02;
    this.scene.add(this.moonLight);

    // Player handheld flashlight SpotLight (shadow casting enabled only in Ultra preset)
    this.flashlight = new THREE.SpotLight(0xfff0d4, 8.8, 24, Math.PI / 5.0, 0.62, 1.48);
    this.flashlight.castShadow = false;
    this.flashlight.shadow.mapSize.set(512, 512);
    this.flashlight.shadow.camera.near = 0.25;
    this.flashlight.shadow.camera.far = 26;
    this.flashlight.shadow.bias = -0.0005;
    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlight);
    this.scene.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    // Optional GPU Post-Processing Pipeline (used only when GFX is set to ULTRA)
    if (!this.isSoftwareGl) {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2))),
        0.24, // restrained glow for crimson eyes, EXIT signs & muzzle flash
        0.42, // tight soft radius
        0.9 // high threshold keeps hallways clean
      );
      composer.addPass(bloomPass);
      const horrorPass = new ShaderPass(HorrorPostShader);
      composer.addPass(horrorPass);
      composer.addPass(new OutputPass());

      this.composer = composer;
      this.bloomPass = bloomPass;
      this.horrorPass = horrorPass;
    }

    // Light ambient dust motes (55 subtle particles for cleaner visuals & faster frame rate)
    const dustCount = 55;
    const dustGeo = new THREE.PlaneGeometry(0.065, 0.065);
    const dustMat = new THREE.MeshBasicMaterial({
      color: 0xcfdbee,
      map: this.textures.dustParticle,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.dustMesh = new THREE.InstancedMesh(dustGeo, dustMat, dustCount);
    this.dustMesh.frustumCulled = false;
    this.dustCoords = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      this.dustCoords[i * 3] = Math.random() * 54;
      this.dustCoords[i * 3 + 1] = 0.35 + Math.random() * 3.0;
      this.dustCoords[i * 3 + 2] = Math.random() * 54;
    }
    this.scene.add(this.dustMesh);

    // Pooled spark/impact particles (48 instances, zero GC)
    const burstCount = 48;
    const burstGeo = new THREE.BoxGeometry(0.07, 0.07, 0.07);
    const burstMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
    this.burstMesh = new THREE.InstancedMesh(burstGeo, burstMat, burstCount);
    this.burstMesh.frustumCulled = false;
    for (let i = 0; i < burstCount; i++) {
      this.burstPool.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        scale: 0,
      });
      _mat4.makeScale(0, 0, 0);
      this.burstMesh.setMatrixAt(i, _mat4);
    }
    this.burstMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.burstMesh);

    this.levelGroup = new THREE.Group();
    this.scene.add(this.levelGroup);

    // Build Level 1 immediately for the atmospheric Title Screen live-world corridor flyover
    this.currentLevel = getLevelConfig(1);
    this.buildLevelScene(1);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastFrameTime = performance.now();
    // Render the first live-world Title Screen frame immediately so software WebGL never paints a blank frame
    this.updateWorldAnimations(0.016);
    this.updateTitleFlyover(0.016);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private buildLevelScene(levelId: number): void {
    if (this.currentLevelId === levelId && this.levelGroup.children.length > 0) {
      return;
    }
    this.currentLevelId = levelId;
    const level = getLevelConfig(levelId);
    this.currentLevel = level;

    // Clear previous level objects cleanly
    while (this.levelGroup.children.length > 0) {
      const child = this.levelGroup.children[0];
      this.levelGroup.remove(child);
    }
    this.flickerLights = [];
    this.keyMeshes.clear();
    this.medkitMeshes.clear();
    this.gunMeshes.clear();
    this.generatorRigs.clear();
    this.lockerRigs.clear();
    this.secretRigs.clear();
    this.remoteRigs.clear();
    this.remoteMeta.clear();
    this.exitGateRig = null;
    this.monsterRig = null;

    // Apply level lighting & horizon-matched fog
    this.scene.background = new THREE.Color(level.skyColor);
    this.scene.fog = new THREE.FogExp2(level.fogColor, level.fogDensity);
    this.hemiLight.color.setHex(level.moonColor);
    this.hemiLight.groundColor.setHex(level.ambientHex);
    this.moonLight.color.setHex(level.moonColor);
    this.moonLight.intensity = level.moonIntensity * 0.72;

    const ts = level.tileSize;
    const totalW = level.width * ts;
    const totalH = level.height * ts;

    // Extended outdoor night ground beyond school perimeter (prevents floating void!)
    const outerGroundMat = new THREE.MeshStandardMaterial({
      color: 0x151a1e,
      roughness: 0.96,
      metalness: 0.02,
    });
    const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(totalW + 90, totalH + 90), outerGroundMat);
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.set(totalW / 2, -0.05, totalH / 2);
    this.levelGroup.add(outerGround);

    // Night sky glowing moon + starfield visible over the outdoor playground
    const moonDisc = new THREE.Mesh(
      new THREE.SphereGeometry(2.8, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xe6eefc, fog: false })
    );
    moonDisc.position.set(totalW * 0.78, 38, -22);
    this.levelGroup.add(moonDisc);

    const moonHalo = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshBasicMaterial({
        color: 0x8fb0e8,
        map: this.textures.dustParticle,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    moonHalo.position.copy(moonDisc.position);
    moonHalo.lookAt(totalW / 2, 1.6, totalH / 2);
    this.levelGroup.add(moonHalo);

    const starPositions = new Float32Array(120 * 3);
    for (let s = 0; s < 120; s++) {
      const ang = (s * 2.39996) % (Math.PI * 2);
      const rad = 28 + (s % 17) * 3.5;
      starPositions[s * 3] = totalW / 2 + Math.cos(ang) * rad;
      starPositions[s * 3 + 1] = 28 + (s % 11) * 2.1;
      starPositions[s * 3 + 2] = totalH / 2 + Math.sin(ang) * rad;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xd8e4ff, size: 0.45, transparent: true, opacity: 0.72, fog: false })
    );
    this.levelGroup.add(stars);

    // Count tile categories for batched InstancedMeshes with true PBR normal maps & wet clearcoat reflections
    const corridorWallMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.corridorWall.map,
      normalMap: this.textures.corridorWall.normal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.82,
      metalness: 0.06,
    });
    const basementWallMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.basementWall.map,
      normalMap: this.textures.basementWall.normal,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughness: 0.86,
      metalness: 0.09,
    });

    const floorMats: Record<ZoneType, THREE.MeshStandardMaterial> = {
      corridor: new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: this.textures.corridorFloor.map,
        normalMap: this.textures.corridorFloor.normal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: this.textures.corridorFloor.roughness,
        roughness: 0.68,
        metalness: 0.08,
        clearcoat: 0.32,
        clearcoatRoughness: 0.34,
        clearcoatRoughnessMap: this.textures.corridorFloor.roughness,
        envMapIntensity: 0.55,
      }),
      classroom: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.classroomFloor.map,
        normalMap: this.textures.classroomFloor.normal,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughness: 0.78,
        metalness: 0.04,
      }),
      library: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.libraryFloor.map,
        normalMap: this.textures.libraryFloor.normal,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughness: 0.62,
        metalness: 0.06,
      }),
      basement: new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: this.textures.basementFloor.map,
        normalMap: this.textures.basementFloor.normal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughnessMap: this.textures.basementFloor.roughness,
        roughness: 0.62,
        metalness: 0.1,
        clearcoat: 0.52,
        clearcoatRoughness: 0.24,
        clearcoatRoughnessMap: this.textures.basementFloor.roughness,
        envMapIntensity: 0.65,
      }),
      playground: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.playgroundFloor.map,
        normalMap: this.textures.playgroundFloor.normal,
        normalScale: new THREE.Vector2(1.0, 1.0),
        roughness: 0.88,
        metalness: 0.05,
      }),
      secret: new THREE.MeshStandardMaterial({
        color: 0xd0c6ba,
        map: this.textures.basementFloor.map,
        normalMap: this.textures.basementFloor.normal,
        normalScale: new THREE.Vector2(0.9, 0.9),
        roughness: 0.78,
        metalness: 0.08,
      }),
    };

    const ceilingMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.ceilingTile.map,
      normalMap: this.textures.ceilingTile.normal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.9,
      metalness: 0.05,
    });

    const wallPositionsSchool: Array<[number, number]> = [];
    const wallPositionsBasement: Array<[number, number]> = [];
    const floorBuckets: Record<ZoneType, Array<[number, number]>> = {
      corridor: [],
      classroom: [],
      library: [],
      basement: [],
      playground: [],
      secret: [],
    };
    const ceilingPositions: Array<[number, number]> = [];

    for (let gz = 0; gz < level.height; gz++) {
      for (let gx = 0; gx < level.width; gx++) {
        const cell = level.grid[gz][gx];
        const zone = level.zones[gz][gx];
        const wx = (gx + 0.5) * ts;
        const wz = (gz + 0.5) * ts;

        if (cell === 'wall') {
          const darkConcreteStage =
            level.stageId === 3 ||
            level.stageId === 4 ||
            level.stageId === 8 ||
            level.stageId === 10;
          if (darkConcreteStage || zone === 'basement' || zone === 'secret') {
            wallPositionsBasement.push([wx, wz]);
          } else {
            wallPositionsSchool.push([wx, wz]);
          }
        } else {
          floorBuckets[zone].push([wx, wz]);
          // Keep outdoor playground open to the night sky!
          if (zone !== 'playground') {
            ceilingPositions.push([wx, wz]);
          }
        }
      }
    }

    const wallGeo = new THREE.BoxGeometry(ts, WALL_HEIGHT, ts);
    const buildInstancedWalls = (coords: Array<[number, number]>, mat: THREE.MeshStandardMaterial) => {
      if (coords.length === 0) return;
      const im = new THREE.InstancedMesh(wallGeo, mat, coords.length);
      im.receiveShadow = true;
      im.castShadow = !this.isSoftwareGl;
      coords.forEach(([x, z], i) => {
        _mat4.makeTranslation(x, WALL_HEIGHT / 2, z);
        im.setMatrixAt(i, _mat4);
      });
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      this.levelGroup.add(im);
    };

    buildInstancedWalls(wallPositionsSchool, corridorWallMat);
    buildInstancedWalls(wallPositionsBasement, basementWallMat);

    const tileGeo = new THREE.PlaneGeometry(ts, ts);
    tileGeo.rotateX(-Math.PI / 2);

    (Object.keys(floorBuckets) as ZoneType[]).forEach((zone) => {
      const coords = floorBuckets[zone];
      if (coords.length === 0) return;
      const im = new THREE.InstancedMesh(tileGeo, floorMats[zone], coords.length);
      im.receiveShadow = true;
      coords.forEach(([x, z], i) => {
        _mat4.makeTranslation(x, 0, z);
        im.setMatrixAt(i, _mat4);
      });
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      this.levelGroup.add(im);
    });

    if (ceilingPositions.length > 0) {
      const ceilGeo = new THREE.PlaneGeometry(ts, ts);
      ceilGeo.rotateX(Math.PI / 2);
      const ceilMesh = new THREE.InstancedMesh(ceilGeo, ceilingMat, ceilingPositions.length);
      ceilingPositions.forEach(([x, z], i) => {
        _mat4.makeTranslation(x, WALL_HEIGHT, z);
        ceilMesh.setMatrixAt(i, _mat4);
      });
      ceilMesh.instanceMatrix.needsUpdate = true;
      ceilMesh.computeBoundingSphere();
      this.levelGroup.add(ceilMesh);
    }

    // Exterior horizon trees around schoolyard perimeter for atmospheric depth
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2;
      const dist = Math.max(totalW, totalH) * 0.62 + (i % 3) * 4;
      const tree = createPropMesh('tree', this.textures);
      tree.position.set(totalW / 2 + Math.cos(angle) * dist, 0, totalH / 2 + Math.sin(angle) * dist);
      tree.scale.setScalar(1.1 + (i % 4) * 0.25);
      this.levelGroup.add(tree);
    }

    // Place level props (desks, chalkboards, bookshelves, boilers, swings, crates, benches)
    for (const prop of level.props) {
      const mesh = createPropMesh(prop.type, this.textures);
      mesh.position.set(prop.x, 0, prop.z);
      mesh.rotation.y = prop.yaw;
      this.levelGroup.add(mesh);
    }

    // Place Hiding Lockers
    level.lockers.forEach((l, idx) => {
      const rig = createLockerModel(this.textures);
      rig.root.position.set(l.x, 0, l.z);
      rig.root.rotation.y = l.facingYaw;
      this.levelGroup.add(rig.root);
      this.lockerRigs.set(`locker-${idx + 1}`, rig);
    });

    // Place Generators (3 per level)
    level.generatorSpots.slice(0, 3).forEach((g, idx) => {
      const rig = createGeneratorModel(this.textures, idx < 2); // Keep point light budget tight
      rig.root.position.set(g.x, 0, g.z);
      this.levelGroup.add(rig.root);
      this.generatorRigs.set(`gen-${idx + 1}`, rig);
    });

    // Place Secret Passages
    level.secretPassages.forEach((s, idx) => {
      const rig = createSecretPassageModel(ts, WALL_HEIGHT, this.textures);
      const wx = (s.gx + 0.5) * ts;
      const wz = (s.gz + 0.5) * ts;
      rig.root.position.set(wx, 0, wz);
      // Orient slab across corridor opening
      const wallLeftRight =
        s.gx > 0 && level.grid[s.gz][s.gx - 1] === 'wall' && s.gx + 1 < level.width && level.grid[s.gz][s.gx + 1] === 'wall';
      if (!wallLeftRight) {
        rig.root.rotation.y = Math.PI / 2;
      }
      this.levelGroup.add(rig.root);
      this.secretRigs.set(`secret-${idx + 1}`, rig);
    });

    // Place Main Exit Gate
    const exitRig = createExitGateModel(ts, WALL_HEIGHT);
    exitRig.root.position.set(level.exitGate.x, 0, level.exitGate.z);
    exitRig.root.rotation.y = level.exitGate.facingYaw;
    this.levelGroup.add(exitRig.root);
    this.exitGateRig = exitRig;

    // Place Flickering Ceiling Fluorescent Fixtures
    const tubeGeo = new THREE.BoxGeometry(1.18, 0.08, 0.22);
    const housingGeo = new THREE.BoxGeometry(1.32, 0.09, 0.34);
    const housingMat = new THREE.MeshStandardMaterial({
      color: 0x262b32,
      roughness: 0.45,
      metalness: 0.75,
    });
    const tubeMat = new THREE.MeshStandardMaterial({
      color: 0xfff6e0,
      emissive: level.flickerLights[0]?.color ?? 0xe8d098,
      emissiveIntensity: 1.45,
      roughness: 0.22,
    });
    level.flickerLights.forEach((fl, idx) => {
      const housing = new THREE.Mesh(housingGeo, housingMat);
      housing.position.set(fl.x, WALL_HEIGHT - 0.03, fl.z);
      this.levelGroup.add(housing);

      const fixture = new THREE.Mesh(tubeGeo, tubeMat);
      fixture.position.set(fl.x, WALL_HEIGHT - 0.09, fl.z);
      this.levelGroup.add(fixture);

      const pl = new THREE.PointLight(fl.color, fl.intensity * 0.72, 13.5, 1.85);
      pl.position.set(fl.x, WALL_HEIGHT - 0.35, fl.z);
      this.levelGroup.add(pl);
      this.flickerLights.push({ light: pl, baseIntensity: fl.intensity * 0.72, phase: idx * 2.17 });
    });

    // Place 3D Monster ("The Hollow Warden")
    this.monsterRig = createMonsterModel(this.textures);
    this.monsterRig.root.position.set(level.monsterSpawn.x, 0, level.monsterSpawn.z);
    this.levelGroup.add(this.monsterRig.root);

    // Position default spawn
    const sp = level.playerSpawns[0];
    this.px = sp.x;
    this.pz = sp.z;
    this.py = 0;
    this.yaw = sp.yaw;
    this.pitch = 0;
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQuality = quality;
    this.dustMesh.visible = quality !== 'performance';
    if (this.isSoftwareGl) return;
    if (quality === 'ultra') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
      this.renderer.shadowMap.enabled = true;
      this.moonLight.castShadow = true;
      this.flashlight.castShadow = true;
      if (this.bloomPass) this.bloomPass.enabled = true;
      if (this.horrorPass) this.horrorPass.enabled = true;
    } else if (quality === 'high') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.moonLight.castShadow = true;
      this.flashlight.castShadow = false;
      if (this.bloomPass) this.bloomPass.enabled = false;
      if (this.horrorPass) this.horrorPass.enabled = false;
    } else {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.moonLight.castShadow = false;
      this.flashlight.castShadow = false;
      if (this.bloomPass) this.bloomPass.enabled = false;
      if (this.horrorPass) this.horrorPass.enabled = false;
    }
    this.handleResize();
  }

  public setMode(mode: 'title' | 'playing' | 'paused' | 'gameover'): void {
    this.mode = mode;
    if (mode !== 'playing') {
      this.keysHeld.clear();
      this.mobileMoveX = 0;
      this.mobileMoveZ = 0;
      this.mobileInteractHeld = false;
      this.exitPointerLock();
      this.audio.setAmbientPaused(mode === 'paused');
    } else {
      this.audio.unlock();
      this.audio.setAmbientPaused(false);
    }
  }

  public syncRoomState(room: RoomSnapshot, localPlayerId: string): void {
    this.localPlayerId = localPlayerId;
    const prevPhase = this.room?.phase;
    const prevLevel = this.room?.levelId;
    this.room = room;

    if (this.currentLevelId !== room.levelId) {
      this.buildLevelScene(room.levelId);
    }

    // Re-sync randomized key meshes for this match
    const existingIds = new Set(room.keys.map((k) => k.id));
    for (const [id, mesh] of this.keyMeshes.entries()) {
      if (!existingIds.has(id)) {
        this.levelGroup.remove(mesh);
        this.keyMeshes.delete(id);
      }
    }
    for (const k of room.keys) {
      let mesh = this.keyMeshes.get(k.id);
      if (!mesh) {
        mesh = createKeyModel(this.textures);
        this.levelGroup.add(mesh);
        this.keyMeshes.set(k.id, mesh);
      }
      mesh.position.set(k.x, 0, k.z);
      mesh.visible = !k.collected;
    }

    // Re-sync randomized 3D First Aid Medkits for this match
    const activeMedkits = room.medkits ?? [];
    const existingMedkitIds = new Set(activeMedkits.map((m) => m.id));
    for (const [id, mesh] of this.medkitMeshes.entries()) {
      if (!existingMedkitIds.has(id)) {
        this.levelGroup.remove(mesh);
        this.medkitMeshes.delete(id);
      }
    }
    for (const m of activeMedkits) {
      let mesh = this.medkitMeshes.get(m.id);
      if (!mesh) {
        mesh = createMedkitModel(this.textures);
        this.levelGroup.add(mesh);
        this.medkitMeshes.set(m.id, mesh);
      }
      mesh.position.set(m.x, 0, m.z);
      mesh.visible = !m.collected;
    }

    // Re-sync 5 stage 3D Gun Pickups (7 bullets each)
    const activeGuns = room.guns ?? [];
    const existingGunIds = new Set(activeGuns.map((g) => g.id));
    for (const [id, mesh] of this.gunMeshes.entries()) {
      if (!existingGunIds.has(id)) {
        this.levelGroup.remove(mesh);
        this.gunMeshes.delete(id);
      }
    }
    for (const g of activeGuns) {
      let mesh = this.gunMeshes.get(g.id);
      if (!mesh) {
        mesh = createGunPickupModel(g.gunType, this.textures);
        this.levelGroup.add(mesh);
        this.gunMeshes.set(g.id, mesh);
      }
      mesh.position.set(g.x, 0, g.z);
      mesh.visible = !g.collected;
    }

    // Sync local player authoritative respawn/health/stamina/hiding/gun/flashlight cosmetic
    const localPlayer = room.players.find((p) => p.id === localPlayerId);
    if (localPlayer) {
      this.syncEquippedGunMesh(localPlayer.gunType ?? 'pistol');
      const flashItem = getShopItemById(localPlayer.flashlightId);
      this.flashlight.color.setHex(flashItem?.flashlightBeamHex ?? 0xfff0d4);
      this.maxStamina = localPlayer.maxStamina || 100;
      if ((prevPhase !== 'playing' && room.phase === 'playing') || prevLevel !== room.levelId) {
        this.px = localPlayer.x;
        this.pz = localPlayer.z;
        this.py = 0;
        this.vy = 0;
        this.yaw = localPlayer.yaw;
        this.pitch = 0;
        this.stamina = localPlayer.stamina;
        this.battery = localPlayer.battery;
        this.flashlightOn = true;
        this.crouching = false;
        this.lastKnownHealth = localPlayer.health;
      } else {
        // Reconcile upward immediately when server grants a power stamina/battery surge
        if (localPlayer.stamina > this.stamina + 12) {
          this.stamina = Math.min(this.maxStamina, localPlayer.stamina);
        }
        if (localPlayer.battery > this.battery + 12) {
          this.battery = Math.min(100, localPlayer.battery);
        }
      }

      if (localPlayer.health < this.lastKnownHealth) {
        this.triggerHitFeedback();
      }
      this.lastKnownHealth = localPlayer.health;

      if (localPlayer.hidingLockerId) {
        this.px = localPlayer.x;
        this.pz = localPlayer.z;
        this.flashlightOn = false;
      } else {
        // Soft reconciliation if server pushed us back from a wall or locker exit
        const drift = Math.hypot(localPlayer.x - this.px, localPlayer.z - this.pz);
        if (drift > 2.2) {
          this.px = localPlayer.x;
          this.pz = localPlayer.z;
        }
      }
    }

    // Sync remote survivor 3D rigs (rebuild if character/skin/flashlight/power VFX changed)
    const activeRemoteIds = new Set<string>();
    for (const p of room.players) {
      if (p.id === localPlayerId && p.alive && !p.escaped) continue;
      activeRemoteIds.add(p.id);
      const charCfg = getCharacterConfig(p.characterId);
      const sig = `${p.name}|${p.color}|${p.characterId}|${p.skinId ?? ''}|${p.flashlightId ?? ''}|${p.powerVfxId ?? ''}`;
      let rig = this.remoteRigs.get(p.id);
      if (rig && this.remoteMeta.get(p.id) !== sig) {
        this.levelGroup.remove(rig.root);
        this.remoteRigs.delete(p.id);
        rig = undefined;
      }
      if (!rig) {
        rig = createSurvivorModel(p.name, p.color, this.textures, {
          modelStyle: charCfg.modelStyle,
          skinId: p.skinId,
          flashlightId: p.flashlightId,
          powerVfxId: p.powerVfxId,
          defaultPowerHex: charCfg.powerVfxHex,
        });
        rig.root.position.set(p.x, p.y, p.z);
        this.levelGroup.add(rig.root);
        this.remoteRigs.set(p.id, rig);
        this.remoteMeta.set(p.id, sig);
      }
    }
    for (const [id, rig] of this.remoteRigs.entries()) {
      if (!activeRemoteIds.has(id)) {
        this.levelGroup.remove(rig.root);
        this.remoteRigs.delete(id);
        this.remoteMeta.delete(id);
      }
    }
  }

  public handleGameEvent(ev: GameEventMessage): void {
    switch (ev.type) {
      case 'key_collected':
        this.audio.playKeyPickup();
        if (ev.x !== undefined && ev.z !== undefined) this.spawnParticles(ev.x, 0.9, ev.z, 14);
        break;
      case 'medkit_used':
        this.audio.playMedkitUse();
        if (ev.x !== undefined && ev.z !== undefined) this.spawnParticles(ev.x, 0.45, ev.z, 16);
        break;
      case 'gun_collected':
        this.audio.playGunPickup();
        if (ev.x !== undefined && ev.z !== undefined) this.spawnParticles(ev.x, 0.55, ev.z, 18);
        break;
      case 'gun_fired': {
        const shooter = this.room?.players.find((p) => p.id === ev.actorId);
        this.audio.playGunshot(shooter?.gunType ?? 'pistol');
        if (ev.actorId === this.localPlayerId) {
          this.weaponRecoil = 1.0;
          this.muzzleFlashTimer = 0.065;
          this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.16);
        }
        break;
      }
      case 'monster_stunned':
        this.audio.playMonsterStunned();
        if (ev.x !== undefined && ev.z !== undefined) this.spawnParticles(ev.x, 1.5, ev.z, 26);
        break;
      case 'power_activated': {
        const actor = this.room?.players.find((p) => p.id === ev.actorId);
        const actorChar = getCharacterConfig(actor?.characterId);
        const powerKind = ev.powerKind ?? actorChar.powerKind;
        this.audio.playPowerActivate(powerKind);
        const vfxItem = getShopItemById(ev.powerVfxId);
        const vfxHex =
          ev.powerVfxId && ev.powerVfxId !== 'vfx_standard' && vfxItem?.powerVfxHex
            ? vfxItem.powerVfxHex
            : actorChar.powerVfxHex;
        const burstMat = this.burstMesh.material as THREE.MeshBasicMaterial;
        if (burstMat) {
          burstMat.color.setHex(vfxHex);
        }
        if (ev.actorId !== this.localPlayerId && ev.x !== undefined && ev.z !== undefined) {
          this.spawnParticles(ev.x, 1.15, ev.z, 26);
        }
        if (ev.actorId === this.localPlayerId) {
          this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.16);
          this.powerFlash = 0.88;
          this.powerFlashColor = `#${vfxHex.toString(16).padStart(6, '0')}`;
          this.powerCastAnim = 0.72;
          if (actorChar.forcesDarknessOnPower) {
            this.flashlightOn = false;
          }
          // Visible particle burst slightly ahead of local player camera
          const fx = this.px - Math.sin(this.yaw) * 1.3;
          const fz = this.pz - Math.cos(this.yaw) * 1.3;
          this.spawnParticles(fx, 1.25, fz, 22);
        }
        break;
      }
      case 'weakness_triggered': {
        if (ev.actorId === this.localPlayerId) {
          this.audio.playWeaknessCue();
          this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.18);
        }
        break;
      }
      case 'emote_used':
        this.audio.playFlashlightClick();
        if (ev.x !== undefined && ev.z !== undefined && ev.actorId !== this.localPlayerId) {
          this.spawnParticles(ev.x, 1.55, ev.z, 8);
        }
        break;
      case 'generator_activated':
        this.audio.playGeneratorActivate();
        if (ev.x !== undefined && ev.z !== undefined) this.spawnParticles(ev.x, 1.3, ev.z, 22);
        break;
      case 'exit_unlocked':
        this.audio.playExitUnlocked();
        break;
      case 'secret_opened':
        this.audio.playSecretOpen();
        if (ev.x !== undefined && ev.z !== undefined) this.spawnParticles(ev.x, 1.4, ev.z, 16);
        break;
      case 'locker_toggle':
        this.audio.playLockerDoor();
        break;
      case 'monster_spotted':
        this.audio.playMonsterSpotted();
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.25);
        break;
      case 'player_hit':
      case 'player_eliminated':
        if (ev.targetId === this.localPlayerId) {
          this.triggerHitFeedback();
        }
        break;
    }
  }

  private triggerHitFeedback(): void {
    this.audio.playPlayerHit();
    this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.85);
    this.hitstopTimer = 0.055; // Brief 55ms visceral impact hitstop
    this.damageFlash = 1.0;
    this.spawnParticles(this.px, 1.2, this.pz, 18);
  }

  private spawnParticles(x: number, y: number, z: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.burstPool[this.burstCursor % this.burstPool.length];
      this.burstCursor++;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      const angle = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 3.4;
      p.vx = Math.cos(angle) * spd;
      p.vy = 1.4 + Math.random() * 2.8;
      p.vz = Math.sin(angle) * spd;
      p.life = 0;
      p.maxLife = 0.35 + Math.random() * 0.4;
      p.scale = 0.7 + Math.random() * 0.7;
    }
  }

  public requestPointerLock(): void {
    if (this.mode !== 'playing') return;
    this.audio.unlock();
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Fallback drag-look stays active
    }
  }

  public exitPointerLock(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.pointerLocked = false;
  }

  public cycleSpectator(delta: number): void {
    this.spectatorIndex += delta;
  }

  // Mobile / Touch API
  public setMobileMove(dx: number, dz: number): void {
    this.mobileMoveX = Math.max(-1, Math.min(1, dx));
    this.mobileMoveZ = Math.max(-1, Math.min(1, dz));
  }

  public addLookDelta(dx: number, dy: number): void {
    this.yaw -= dx * 0.0045;
    this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch - dy * 0.004));
  }

  public setMobileSprint(active: boolean): void {
    this.mobileSprint = active;
  }

  public triggerMobileJump(): void {
    this.jumpBufferTimer = 0.14;
  }

  public toggleMobileCrouch(): void {
    this.crouching = !this.crouching;
  }

  public toggleFlashlight(): void {
    if (this.battery <= 0) return;
    const local = this.getLocalPlayer();
    if (local?.hidingLockerId) return;
    const char = getCharacterConfig(local?.characterId);
    // Weakness: Nadia's Shadow Cloak forces darkness (cannot switch flashlight ON while cloaked)
    if (char.forcesDarknessOnPower && (local?.powerActiveTimer ?? 0) > 0 && !this.flashlightOn) {
      this.audio.playWeaknessCue();
      return;
    }
    this.flashlightOn = !this.flashlightOn;
    this.audio.playFlashlightClick();
  }

  public triggerPower(): void {
    if (this.mode !== 'playing') return;
    const local = this.getLocalPlayer();
    if (!local || !local.alive || local.escaped || local.hidingLockerId) return;
    if (local.powerActiveTimer > 0 || local.powerCooldownTimer > 0 || (local.weaknessDebuffTimer ?? 0) > 0) {
      this.audio.playWeaknessCue();
      return;
    }
    this.audio.unlock();
    this.callbacks.onActivatePower();
  }

  public triggerEmote(): void {
    if (this.mode !== 'playing') return;
    const local = this.getLocalPlayer();
    if (!local || !local.alive || local.escaped || local.hidingLockerId) return;
    this.audio.unlock();
    this.callbacks.onTriggerEmote();
  }

  public triggerFireGun(): void {
    if (this.mode !== 'playing') return;
    const local = this.getLocalPlayer();
    if (!local || !local.alive || local.escaped || local.hidingLockerId) return;
    this.audio.unlock();
    if (local.ammo <= 0) {
      this.audio.playDryFire();
      return;
    }
    if (local.fireCooldownTimer > 0) return;
    this.weaponRecoil = 1.0;
    this.muzzleFlashTimer = 0.065;
    this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.14);
    this.callbacks.onFireGun(this.yaw, this.pitch);
  }

  private syncEquippedGunMesh(gunType: GunType): void {
    if (this.fpWeaponRig.currentGunType === gunType) return;
    this.fpWeaponRig.currentGunType = gunType;
    while (this.fpWeaponRig.gunSlot.children.length > 0) {
      this.fpWeaponRig.gunSlot.remove(this.fpWeaponRig.gunSlot.children[0]);
    }
    const mesh = createGunMesh(gunType);
    this.fpWeaponRig.gunSlot.add(mesh);
  }

  public setMobileInteract(held: boolean): void {
    if (held && !this.mobileInteractHeld) {
      this.triggerSingleInteract();
    }
    this.mobileInteractHeld = held;
  }

  private getLocalPlayer() {
    if (!this.room || !this.localPlayerId) return null;
    return this.room.players.find((p) => p.id === this.localPlayerId) ?? null;
  }

  private findBestPrompt(): InteractionPrompt | null {
    if (!this.room || this.mode !== 'playing') return null;
    const local = this.getLocalPlayer();
    if (!local || !local.alive || local.escaped) return null;

    if (local.hidingLockerId) {
      return {
        action: 'locker',
        targetId: local.hidingLockerId,
        label: 'Exit Locker',
      };
    }

    // Priority 1: Exit if unlocked
    if (this.room.exitUnlocked) {
      const distExit = Math.hypot(this.px - this.currentLevel.exitGate.x, this.pz - this.currentLevel.exitGate.z);
      if (distExit <= 3.3) {
        return { action: 'exit', targetId: 'exit', label: 'ESCAPE THROUGH MAIN EXIT' };
      }
    }

    // Priority 2: Nearby Key
    let bestKey: { id: string; dist: number } | null = null;
    for (const k of this.room.keys) {
      if (k.collected) continue;
      const d = Math.hypot(this.px - k.x, this.pz - k.z);
      if (d <= 2.65 && (!bestKey || d < bestKey.dist)) {
        bestKey = { id: k.id, dist: d };
      }
    }
    if (bestKey) {
      return { action: 'key', targetId: bestKey.id, label: 'Collect Hidden Key' };
    }

    // Priority 2.5: Nearby First Aid Medkit
    let bestMedkit: { id: string; dist: number; healAmount: number } | null = null;
    for (const m of this.room.medkits ?? []) {
      if (m.collected) continue;
      const d = Math.hypot(this.px - m.x, this.pz - m.z);
      if (d <= 2.65 && (!bestMedkit || d < bestMedkit.dist)) {
        bestMedkit = { id: m.id, dist: d, healAmount: m.healAmount };
      }
    }
    if (bestMedkit) {
      const fullHp = local.health >= local.maxHealth;
      return {
        action: 'medkit',
        targetId: bestMedkit.id,
        label: fullHp
          ? `Medkit (+${bestMedkit.healAmount} HP — Full Health)`
          : `Use Medkit (+${bestMedkit.healAmount} HP)`,
      };
    }

    // Priority 2.7: Nearby Stage Firearm (7 Bullets)
    let bestGun: { id: string; gunType: GunType; ammo: number; dist: number } | null = null;
    for (const g of this.room.guns ?? []) {
      if (g.collected) continue;
      const d = Math.hypot(this.px - g.x, this.pz - g.z);
      if (d <= 2.75 && (!bestGun || d < bestGun.dist)) {
        bestGun = { id: g.id, gunType: g.gunType, ammo: g.ammo, dist: d };
      }
    }
    if (bestGun) {
      const cfg = getGunConfig(bestGun.gunType);
      return {
        action: 'gun',
        targetId: bestGun.id,
        label: `Equip ${cfg.name} (${bestGun.ammo} Bullets)`,
      };
    }

    // Priority 3: Nearby Unpowered Generator
    for (const g of this.room.generators) {
      if (g.activated) continue;
      const d = Math.hypot(this.px - g.x, this.pz - g.z);
      if (d <= 3.1) {
        return {
          action: 'generator',
          targetId: g.id,
          label: `Hold to Power Generator (${Math.round(g.progress)}%)`,
          progress: g.progress,
        };
      }
    }

    // Priority 4: Nearby Secret Passage
    for (const sp of this.room.secretPassages) {
      if (sp.opened) continue;
      const d = Math.hypot(this.px - sp.x, this.pz - sp.z);
      if (d <= 3.0) {
        return { action: 'secret', targetId: sp.id, label: `Open ${sp.label}` };
      }
    }

    // Priority 5: Empty Hiding Locker
    let bestLocker: { id: string; dist: number } | null = null;
    for (const l of this.room.lockers) {
      if (l.occupiedBy) continue;
      const d = Math.hypot(this.px - l.x, this.pz - l.z);
      if (d <= 2.55 && (!bestLocker || d < bestLocker.dist)) {
        bestLocker = { id: l.id, dist: d };
      }
    }
    if (bestLocker) {
      return { action: 'locker', targetId: bestLocker.id, label: 'Hide Inside Locker' };
    }

    return null;
  }

  private triggerSingleInteract(): void {
    const prompt = this.findBestPrompt();
    if (!prompt) return;
    this.audio.unlock();
    this.callbacks.onInteract(prompt.action, prompt.targetId, 0.35);
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    window.addEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.addEventListener('mousedown', this.onCanvasMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
      return;
    }

    if (e.code === 'KeyM') {
      this.callbacks.onToggleMute();
      return;
    }

    if (this.mode === 'playing' || this.mode === 'paused') {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        this.callbacks.onTogglePause();
        return;
      }
    }

    if (this.mode !== 'playing') return;

    const wasHeld = this.keysHeld.has(e.code);
    this.keysHeld.add(e.code);

    if (!wasHeld) {
      this.audio.unlock();
      if (e.code === 'Space') {
        e.preventDefault();
        this.jumpBufferTimer = 0.14;
      } else if (e.code === 'KeyF') {
        this.toggleFlashlight();
      } else if (e.code === 'KeyR') {
        this.triggerPower();
      } else if (e.code === 'KeyB') {
        this.triggerEmote();
      } else if (e.code === 'KeyG') {
        this.triggerFireGun();
      } else if (e.code === 'KeyC' || e.code === 'ControlLeft') {
        this.crouching = !this.crouching;
      } else if (e.code === 'KeyE') {
        this.triggerSingleInteract();
      } else if (e.code === 'BracketLeft') {
        this.cycleSpectator(-1);
      } else if (e.code === 'BracketRight') {
        this.cycleSpectator(1);
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
    if (e.code === 'Space' && this.vy > 0) {
      this.vy *= 0.48; // Crisp variable jump cut
    }
  };

  private onWindowBlur = (): void => {
    this.keysHeld.clear();
    this.dragLooking = false;
    this.mobileInteractHeld = false;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.keysHeld.clear();
      this.dragLooking = false;
      this.mobileInteractHeld = false;
    }
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
  };

  private onCanvasMouseDown = (e: MouseEvent): void => {
    if (this.mode !== 'playing') return;
    this.audio.unlock();
    if (e.button === 0) {
      if (this.pointerLocked) {
        this.triggerFireGun();
      } else {
        this.dragLooking = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.requestPointerLock();
      }
    }
  };

  private onMouseUp = (): void => {
    this.dragLooking = false;
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.mode !== 'playing') return;
    if (this.pointerLocked) {
      this.yaw -= e.movementX * 0.0024;
      this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch - e.movementY * 0.0022));
    } else if (this.dragLooking) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.yaw -= dx * 0.0042;
      this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch - dy * 0.0038));
    }
  };

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
    }
    this.renderFrame();
  }

  private renderFrame(): void {
    if (this.composer && !this.isSoftwareGl && this.graphicsQuality === 'ultra') {
      if (this.horrorPass) {
        this.horrorPass.uniforms.uAbberation.value = this.damageFlash * 0.0055;
      }
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05); // Clamped dt <= 0.05s
    this.elapsed += dt;

    // Hitstop ticks real dt for camera shake & flash while briefly freezing sim feel
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    }
    const simDt = this.hitstopTimer > 0 ? dt * 0.08 : dt;

    this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.45);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.1);
    this.powerFlash = Math.max(0, this.powerFlash - dt * 1.45);
    this.powerCastAnim = Math.max(0, this.powerCastAnim - dt);

    this.updateWorldAnimations(dt);

    if (this.mode === 'title') {
      this.updateTitleFlyover(dt);
    } else if (this.mode === 'playing') {
      this.updateGameplay(simDt, now);
    }

    this.renderFrame();
    this.scheduleNextFrame();
  };

  private updateTitleFlyover(dt: number): void {
    this.fpWeaponRig.root.visible = false;
    // Atmospheric live-world corridor camera pan down Level 1's unobstructed 3-tile-wide south main hallway (z=45..52)
    const t = this.elapsed * 0.22;
    const camX = 19.5 + Math.sin(t * 0.5) * 1.4;
    const camZ = 48.2 + Math.cos(t * 0.7) * 0.75;
    this.camera.position.set(camX, 1.75 + Math.sin(t * 2.1) * 0.05, camZ);
    _lookTarget.set(34.5, 1.5, 46.2 + Math.sin(t * 0.6) * 0.9);
    this.camera.lookAt(_lookTarget);

    // Aim warm flashlight beam down the right-two-thirds corridor illuminating The Warden & hallway lockers
    this.flashlight.intensity = 10.5;
    this.flashlight.position.copy(this.camera.position);
    this.flashlightTarget.position.copy(_lookTarget);
    this.flashlightTarget.updateMatrixWorld();

    // Stalking Warden silhouette clearly framed in the illuminated corridor mid-ground
    if (this.monsterRig) {
      const mx = 29.8 + Math.sin(this.elapsed * 0.55) * 1.4;
      const mz = 45.6 + Math.cos(this.elapsed * 0.7) * 0.9;
      this.monsterRig.root.position.set(mx, 0, mz);
      this.monsterRig.root.rotation.y = Math.atan2(camX - mx, camZ - mz);
      animateMonsterRig(this.monsterRig, dt, 3.6, 'INVESTIGATE', this.elapsed);
    }
  }

  private updateWorldAnimations(dt: number): void {
    // Flickering school hallway bulbs
    for (const fl of this.flickerLights) {
      const wave = Math.sin(this.elapsed * 7.5 + fl.phase) * Math.sin(this.elapsed * 23 + fl.phase * 3);
      const drop = wave > 0.78 ? 0.22 : 1.0;
      const factor = (0.85 + 0.15 * Math.sin(this.elapsed * 2.1 + fl.phase)) * drop;
      fl.light.intensity = fl.baseIntensity * factor;
    }

    // Floating rotating brass keys
    for (const keyGroup of this.keyMeshes.values()) {
      if (!keyGroup.visible) continue;
      const spinner = keyGroup.getObjectByName('keySpinner');
      if (spinner) {
        spinner.rotation.y += dt * 1.9;
        spinner.position.y = 0.85 + Math.sin(this.elapsed * 2.8 + keyGroup.position.x) * 0.09;
      }
    }

    // Gentle hover & slow rotation for 3D First Aid Medkits so they catch flashlight beams cleanly
    for (const medGroup of this.medkitMeshes.values()) {
      if (!medGroup.visible) continue;
      const body = medGroup.getObjectByName('medkitBody');
      if (body) {
        body.rotation.y += dt * 0.65;
        body.position.y = 0.24 + Math.sin(this.elapsed * 2.4 + medGroup.position.z) * 0.04;
      }
    }

    // Hovering rotating 3D stage firearms (5 per stage)
    for (const gunGroup of this.gunMeshes.values()) {
      if (!gunGroup.visible) continue;
      const body = gunGroup.getObjectByName('gunBody');
      if (body) {
        body.rotation.y += dt * 1.15;
        body.position.y = 0.54 + Math.sin(this.elapsed * 2.6 + gunGroup.position.x) * 0.055;
      }
    }

    // First-person weapon recoil recovery & muzzle flash timer
    this.weaponRecoil = Math.max(0, this.weaponRecoil - dt * 6.8);
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
      const active = this.muzzleFlashTimer > 0;
      this.fpWeaponRig.muzzleFlash.visible = active;
      this.fpWeaponRig.muzzleFlash.rotation.z = this.elapsed * 40;
      this.fpWeaponRig.muzzleLight.intensity = active ? 9.5 : 0;
    } else {
      this.fpWeaponRig.muzzleFlash.visible = false;
      this.fpWeaponRig.muzzleLight.intensity = 0;
    }

    // Generators: flywheel spin + beacon color shift
    if (this.room) {
      for (const g of this.room.generators) {
        const rig = this.generatorRigs.get(g.id);
        if (!rig) continue;
        if (g.activated) {
          rig.flywheel.rotation.x += dt * 12;
          rig.beaconMat.color.setHex(0x28e07c);
          rig.beaconMat.emissive.setHex(0x1fc76a);
          rig.beaconMat.emissiveIntensity = 2.6;
          if (rig.statusLight) rig.statusLight.color.setHex(0x28e07c);
        } else if (g.progress > 0) {
          rig.flywheel.rotation.x += dt * (2 + g.progress * 0.08);
          rig.beaconMat.color.setHex(0xf5a623);
          rig.beaconMat.emissive.setHex(0xd98218);
          rig.beaconMat.emissiveIntensity = 1.6 + Math.sin(this.elapsed * 14) * 0.8;
          if (rig.statusLight) rig.statusLight.color.setHex(0xf5a623);
        } else {
          rig.beaconMat.color.setHex(0xd93838);
          rig.beaconMat.emissive.setHex(0xb82525);
          rig.beaconMat.emissiveIntensity = 1.2 + Math.sin(this.elapsed * 3) * 0.4;
          if (rig.statusLight) rig.statusLight.color.setHex(0xd93838);
        }
      }

      // Lockers: door hinge animation when occupied
      for (const l of this.room.lockers) {
        const rig = this.lockerRigs.get(l.id);
        if (!rig) continue;
        const targetAngle = l.occupiedBy ? 0.14 : 0; // Slightly ajar slats feel when hiding
        rig.currentOpenAngle = THREE.MathUtils.damp(rig.currentOpenAngle, targetAngle, 8, dt);
        rig.doorPivot.rotation.y = rig.currentOpenAngle;
      }

      // Secret passages: slide sideways smoothly when opened
      for (const sp of this.room.secretPassages) {
        const rig = this.secretRigs.get(sp.id);
        if (!rig) continue;
        const target = sp.opened ? 1 : 0;
        rig.openProgress = THREE.MathUtils.damp(rig.openProgress, target, 4.5, dt);
        rig.slab.position.x = rig.openProgress * this.currentLevel.tileSize * 0.96;
      }

      // Exit Gate: swing double doors open & switch EXIT sign to glowing emerald!
      if (this.exitGateRig) {
        const targetOpen = this.room.exitUnlocked ? 1 : 0;
        this.exitGateRig.openProgress = THREE.MathUtils.damp(this.exitGateRig.openProgress, targetOpen, 4, dt);
        this.exitGateRig.leftDoor.rotation.y = -this.exitGateRig.openProgress * 1.45;
        this.exitGateRig.rightDoor.rotation.y = this.exitGateRig.openProgress * 1.45;
        const hex = this.room.exitUnlocked ? 0x22e57b : 0xff3b30;
        this.exitGateRig.signMat.color.setHex(hex);
        this.exitGateRig.signMat.emissive.setHex(hex);
        this.exitGateRig.exitLight.color.setHex(hex);
      }

      // Monster smooth interpolation & articulated animation
      if (this.monsterRig) {
        const m = this.room.monster;
        this.monsterRig.root.position.x = THREE.MathUtils.damp(this.monsterRig.root.position.x, m.x, 12, dt);
        this.monsterRig.root.position.z = THREE.MathUtils.damp(this.monsterRig.root.position.z, m.z, 12, dt);
        let dYaw = m.yaw - this.monsterRig.root.rotation.y;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        this.monsterRig.root.rotation.y += dYaw * Math.min(1, dt * 10);
        animateMonsterRig(this.monsterRig, dt, m.speed, m.aiState, this.elapsed);
      }

      // Remote teammates smooth interpolation + animation
      for (const p of this.room.players) {
        const rig = this.remoteRigs.get(p.id);
        if (!rig) continue;
        const pChar = getCharacterConfig(p.characterId);
        rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, p.x, 14, dt);
        rig.root.position.y = THREE.MathUtils.damp(rig.root.position.y, p.y, 14, dt);
        rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, p.z, 14, dt);
        // Survivor faces forward (+Z in model local space; yaw 0 faces -Z so offset by PI)
        rig.root.rotation.y = p.yaw + Math.PI;
        animateSurvivorRig(rig, dt, p.animState, p.flashlightOn, {
          elapsed: this.elapsed,
          powerActive: p.powerActiveTimer > 0,
          powerKind: pChar.powerKind,
          powerAnimTimer: p.powerAnimTimer ?? 0,
          weaknessDebuffActive: (p.weaknessDebuffTimer ?? 0) > 0,
          activeEmote: p.activeEmote ?? null,
        });
      }
    }

    // Pooled drifting dust motes
    const dustCount = this.dustCoords.length / 3;
    for (let i = 0; i < dustCount; i++) {
      const bx = this.dustCoords[i * 3];
      const by = this.dustCoords[i * 3 + 1];
      const bz = this.dustCoords[i * 3 + 2];
      _vec3.set(
        bx + Math.sin(this.elapsed * 0.4 + i) * 0.35,
        by + Math.cos(this.elapsed * 0.55 + i * 0.7) * 0.22,
        bz + Math.cos(this.elapsed * 0.35 + i) * 0.35
      );
      _quat.copy(this.camera.quaternion);
      _scale.setScalar(1);
      _mat4.compose(_vec3, _quat, _scale);
      this.dustMesh.setMatrixAt(i, _mat4);
    }
    this.dustMesh.instanceMatrix.needsUpdate = true;

    // Pooled burst particles
    let anyBurst = false;
    for (let i = 0; i < this.burstPool.length; i++) {
      const p = this.burstPool[i];
      if (!p.active) continue;
      anyBurst = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.burstMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 9.5 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const s = p.scale * (1 - p.life / p.maxLife);
      _vec3.set(p.x, p.y, p.z);
      _scale.setScalar(s);
      _quat.identity();
      _mat4.compose(_vec3, _quat, _scale);
      this.burstMesh.setMatrixAt(i, _mat4);
    }
    if (anyBurst) {
      this.burstMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateGameplay(dt: number, nowMs: number): void {
    const local = this.getLocalPlayer();
    const isHiding = Boolean(local?.hidingLockerId);
    const isAlive = local ? local.alive : true;
    const isEscaped = local ? local.escaped : false;

    // Keyboard turn fallback (Q / ArrowLeft / ArrowRight when not using mouse)
    if (this.keysHeld.has('KeyQ')) this.yaw += dt * 2.1;

    // SPECTATOR MODE: if eliminated or already escaped while teammates still play
    if (!isAlive || isEscaped) {
      this.fpWeaponRig.root.visible = false;
      const targets = (this.room?.players ?? []).filter((p) => p.alive && !p.escaped);
      let spectatingName: string | null = null;
      this.spectatorYaw += dt * 0.35;

      if (targets.length > 0) {
        const idx = ((this.spectatorIndex % targets.length) + targets.length) % targets.length;
        const target = targets[idx];
        spectatingName = target.name;
        const desiredX = target.x + Math.sin(target.yaw) * 3.1;
        const desiredZ = target.z + Math.cos(target.yaw) * 3.1;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, desiredX, 7, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 2.55, 7, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, desiredZ, 7, dt);
        _lookTarget.set(target.x, 1.45, target.z);
        this.camera.lookAt(_lookTarget);
      } else if (this.room) {
        // Orbit around monster if everyone fell
        const m = this.room.monster;
        this.camera.position.set(m.x + Math.cos(this.spectatorYaw) * 4.5, 2.7, m.z + Math.sin(this.spectatorYaw) * 4.5);
        _lookTarget.set(m.x, 1.5, m.z);
        this.camera.lookAt(_lookTarget);
      }
      this.flashlight.intensity = 2.5;
      this.flashlight.position.copy(this.camera.position);
      this.flashlightTarget.position.copy(_lookTarget);
      this.flashlightTarget.updateMatrixWorld();

      this.emitHud(nowMs, spectatingName, 99);
      return;
    }

    // Active First-Person Survivor Movement
    let inputForward = 0;
    let inputRight = 0;
    if (!isHiding) {
      if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) inputForward += 1;
      if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) inputForward -= 1;
      if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) inputRight += 1;
      if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) inputRight -= 1;

      inputForward += -this.mobileMoveZ;
      inputRight += this.mobileMoveX;
    }

    const char = getCharacterConfig(local?.characterId);
    const powerActive = (local?.powerActiveTimer ?? 0) > 0;
    const exhausted = (local?.weaknessDebuffTimer ?? 0) > 0;
    const surgeActive = powerActive && char.powerKind === 'stamina_surge';
    const flareActive = powerActive && char.powerKind === 'flash_flare';
    const cloakLockedLight = powerActive && char.forcesDarknessOnPower;
    if (cloakLockedLight && this.flashlightOn) {
      this.flashlightOn = false;
    }

    const maxStam = local?.maxStamina ?? char.maxStamina;
    this.maxStamina = maxStam;

    const inputLen = Math.hypot(inputForward, inputRight);
    const moving = inputLen > 0.05 && !isHiding;
    const wantsSprint =
      !exhausted &&
      (this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight') || this.mobileSprint) &&
      moving &&
      !this.crouching &&
      (this.stamina > 4 || surgeActive);

    if (wantsSprint) {
      if (!surgeActive) {
        this.stamina = Math.max(0, this.stamina - dt * 26 * char.sprintDrainMult);
      }
    } else if (!exhausted) {
      this.stamina = Math.min(maxStam, this.stamina + dt * (moving ? 8.5 : 14.5) * char.staminaRegenMult);
    }

    const exhaustMult = exhausted ? EXHAUSTION_SPEED_MULT : 1.0;
    const sprintSpeed = (PLAYER_SPRINT_SPEED + char.sprintSpeedBonus) * (surgeActive ? 1.18 : 1.0) * exhaustMult;
    const speed = wantsSprint
      ? sprintSpeed
      : this.crouching
        ? PLAYER_CROUCH_SPEED * char.walkSpeedMult * exhaustMult
        : PLAYER_WALK_SPEED * char.walkSpeedMult * exhaustMult;

    if (moving) {
      const nf = inputForward / Math.max(1, inputLen);
      const nr = inputRight / Math.max(1, inputLen);
      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      // Forward is (-sin(yaw), -cos(yaw)), Right is (cos(yaw), -sin(yaw))
      const dx = (-sinY * nf + cosY * nr) * speed * dt;
      const dz = (-cosY * nf - sinY * nr) * speed * dt;

      const resolved = resolveCircleWallCollision(
        this.px + dx,
        this.pz + dz,
        PLAYER_RADIUS,
        this.currentLevel,
        this.room?.secretPassages ?? [],
        this.room?.exitUnlocked ?? false
      );
      this.px = resolved.x;
      this.pz = resolved.z;
      this.headBobPhase += dt * (wantsSprint ? 13 : this.crouching ? 5.5 : 8.5);
    }

    // Jump physics with coyote time & input buffering
    if (this.grounded) {
      this.coyoteTimer = 0.1;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    if (!isHiding && this.jumpBufferTimer > 0 && this.coyoteTimer > 0 && !this.crouching && (this.stamina >= 10 || surgeActive)) {
      this.vy = JUMP_VEL;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      if (!surgeActive) {
        this.stamina = Math.max(0, this.stamina - 10);
      }
    }

    if (!this.grounded || this.py > 0) {
      this.vy -= GRAVITY * dt;
      this.py += this.vy * dt;
      if (this.py <= 0) {
        this.py = 0;
        this.vy = 0;
        this.grounded = true;
      }
    }

    // Flashlight battery drain scaled by character efficiency
    if (this.flashlightOn && !isHiding) {
      this.battery = Math.max(0, this.battery - dt * 1.95 * char.batteryDrainMult);
      if (this.battery <= 0) {
        this.flashlightOn = false;
        this.audio.playFlashlightClick();
      }
    } else {
      // Dynamo hand-crank trickle when flashlight is switched off
      this.battery = Math.min(100, this.battery + dt * 0.55);
    }

    // Continuous generator hold interaction
    this.currentPrompt = this.findBestPrompt();
    const holdingE = this.keysHeld.has('KeyE') || this.mobileInteractHeld;
    if (holdingE && this.currentPrompt?.action === 'generator') {
      this.interactHoldAccum += dt;
      if (this.interactHoldAccum >= 0.16) {
        this.callbacks.onInteract('generator', this.currentPrompt.targetId, this.interactHoldAccum);
        this.interactHoldAccum = 0;
      }
    } else {
      this.interactHoldAccum = 0;
    }

    // Smooth camera position, crouch height, dynamic sprint/surge FOV, headbob, and trauma shake
    const targetFov = surgeActive ? 80 : wantsSprint ? 76 : 72;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    const targetEye = this.crouching ? CROUCH_EYE_Y : STAND_EYE_Y;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 11, dt);
    const bobOffset = moving && this.grounded ? Math.sin(this.headBobPhase) * (wantsSprint ? 0.065 : 0.035) : 0;

    const shake = this.cameraTrauma * this.cameraTrauma;
    const shakeX = (Math.random() * 2 - 1) * shake * 0.14;
    const shakeY = (Math.random() * 2 - 1) * shake * 0.14;
    const shakeRoll = (Math.random() * 2 - 1) * shake * 0.08;

    this.camera.position.set(this.px + shakeX, this.py + this.eyeHeight + bobOffset + shakeY, this.pz);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.z = shakeRoll;

    // Animate first-person held 3D gun sway + kickback recoil + power cast lift
    this.fpWeaponRig.root.visible = !isHiding;
    if (!isHiding) {
      const swayX = moving && this.grounded ? Math.cos(this.headBobPhase * 0.5) * 0.014 : 0;
      const swayY = moving && this.grounded ? Math.abs(Math.sin(this.headBobPhase * 0.5)) * -0.012 : Math.sin(this.elapsed * 1.8) * 0.004;
      const kick = this.weaponRecoil * this.weaponRecoil;
      const castWave = this.powerCastAnim > 0 ? Math.sin((this.powerCastAnim / 0.72) * Math.PI) : 0;
      const baseX = Math.min(0.25, Math.max(0.11, this.camera.aspect * 0.25));
      this.fpWeaponRig.root.position.set(
        baseX + swayX,
        -0.22 + swayY + kick * 0.025 - castWave * 0.06,
        -0.44 + kick * 0.09 + castWave * 0.04
      );
      this.fpWeaponRig.root.rotation.set(kick * 0.28 - castWave * 0.22, -0.05, -swayX * 1.4 - castWave * 0.14);
    }

    // Update handheld flashlight beam (boosted during Flash Overdrive)
    if (this.flashlightOn && !isHiding && this.battery > 0) {
      const lowFlicker =
        this.battery < 18 && Math.sin(this.elapsed * 34) > 0.6 ? 0.25 : 1.0;
      this.flashlight.intensity = (flareActive ? 13.5 : 8.8) * lowFlicker;
    } else {
      this.flashlight.intensity = 0;
    }
    this.flashlight.position.copy(this.camera.position);
    this.camera.getWorldDirection(_vec3);
    this.flashlightTarget.position.copy(this.camera.position).addScaledVector(_vec3, 8);
    this.flashlightTarget.updateMatrixWorld();

    // Audio proximity & footsteps
    this.audio.tickPlayerFootstep(moving && this.grounded, wantsSprint, this.crouching);
    const mDist = this.room
      ? Math.hypot(this.room.monster.x - this.px, this.room.monster.z - this.pz)
      : 99;
    this.audio.tickProximity(mDist, this.room?.monster.aiState === 'CHASE');

    // Sync local state to authoritative multiplayer server (~20Hz throttled)
    const animState: PlayerAnimState = isHiding
      ? 'hiding'
      : !this.grounded
        ? 'jump'
        : this.crouching
          ? 'crouch'
          : wantsSprint
            ? 'sprint'
            : moving
              ? 'walk'
              : 'idle';

    this.callbacks.onPlayerNetworkSync({
      x: this.px,
      y: this.py,
      z: this.pz,
      yaw: this.yaw,
      pitch: this.pitch,
      stamina: this.stamina,
      battery: this.battery,
      flashlightOn: this.flashlightOn,
      crouching: this.crouching,
      sprinting: wantsSprint,
      jumping: !this.grounded,
      animState,
    });

    this.emitHud(nowMs, null, mDist);
  }

  private emitHud(nowMs: number, spectatingName: string | null, monsterDist: number): void {
    if (nowMs - this.lastHudEmitMs < 95) return; // <= 10Hz React HUD updates
    this.lastHudEmitMs = nowMs;

    const local = this.getLocalPlayer();
    const { gx, gz } = worldToGrid(this.px, this.pz, this.currentLevel.tileSize);
    const zone: ZoneType =
      gz >= 0 && gz < this.currentLevel.height && gx >= 0 && gx < this.currentLevel.width
        ? this.currentLevel.zones[gz][gx]
        : 'corridor';

    const char = getCharacterConfig(local?.characterId);
    const weaknessTimer = Number((local?.weaknessDebuffTimer ?? 0).toFixed(1));
    let weaknessActiveReason: string | null = null;
    if (weaknessTimer > 0) {
      weaknessActiveReason = `EXHAUSTED ${weaknessTimer.toFixed(1)}s (-22% SPD)`;
    } else if (char.forcesDarknessOnPower && (local?.powerActiveTimer ?? 0) > 0) {
      weaknessActiveReason = 'CLOAK DARKNESS: LIGHT LOCKED';
    } else if (char.powerAlertRadius > 0 && (local?.powerActiveTimer ?? 0) > 0) {
      weaknessActiveReason = 'SONAR PING: WARDEN ALERTED';
    }

    this.callbacks.onHudUpdate({
      health: Math.round(local?.health ?? char.maxHealth),
      maxHealth: local?.maxHealth ?? char.maxHealth,
      stamina: Math.round(this.stamina),
      maxStamina: Math.round(local?.maxStamina ?? this.maxStamina),
      battery: Math.round(this.battery),
      characterId: char.id,
      powerActiveTimer: Number((local?.powerActiveTimer ?? 0).toFixed(1)),
      powerCooldownTimer: Number((local?.powerCooldownTimer ?? 0).toFixed(1)),
      powerDurationSec: char.powerDurationSec,
      powerCooldownSec: char.powerCooldownSec,
      gunType: local?.gunType ?? 'pistol',
      ammo: local?.ammo ?? GUN_BULLET_CAPACITY,
      maxAmmo: local?.maxAmmo ?? GUN_BULLET_CAPACITY,
      flashlightOn: this.flashlightOn,
      crouching: this.crouching,
      hiding: Boolean(local?.hidingLockerId),
      alive: local ? local.alive : true,
      escaped: local ? local.escaped : false,
      pointerLocked: this.pointerLocked,
      zone,
      prompt: this.currentPrompt,
      monsterDist: Math.round(monsterDist),
      monsterChasing: this.room?.monster.aiState === 'CHASE' || this.room?.monster.aiState === 'ATTACK_WINDUP',
      monsterAlert: this.room?.monster.alertLevel ?? 0,
      spectatingName,
      playerX: this.px,
      playerZ: this.pz,
      playerYaw: this.yaw,
      damageFlash: this.damageFlash,
      powerFlash: this.powerFlash,
      powerFlashColor: this.powerFlashColor,
      weaknessDebuffTimer: weaknessTimer,
      weaknessActiveReason,
      scoutPulseActive: char.powerKind === 'scout_pulse' && (local?.powerActiveTimer ?? 0) > 0,
      activeEmote: local?.activeEmote ?? null,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.removeEventListener('mousedown', this.onCanvasMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.exitPointerLock();
    this.textures.dispose();
    this.audio.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
