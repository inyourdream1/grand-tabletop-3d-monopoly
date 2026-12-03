import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BOARD_SPACES } from '../game/boardData';
import { type CameraMode, resolveAutoCameraAction } from '../game/cameraPolicy';
import type { GameMode, Player, PropertyOwnership } from '../game/types';
import {
  createActiveIndicatorMesh,
  createDieMesh,
  createHotelMesh,
  createHouseMesh,
  createLandmarkMesh,
  createOwnershipMarkerMesh,
  createTokenMesh,
  DIE_FACE_NORMALS,
  DIE_FACE_ROTATIONS,
  DIE_SIZE,
  HALF_DIE,
} from './proceduralModels';
import {
  createCardDeckTexture,
  createCashPopupTexture,
  createCenterTrayTexture,
  createContactShadowTexture,
  createFestivalBadgeTexture,
  createLinenBumpTexture,
  createMortgagedPlaqueTexture,
  createSpaceTileTexture,
  createTabletopWoodTexture,
  createTileBorderGlowTexture,
  createWalnutTextures,
} from './proceduralTextures';

const CORNER_SIZE = 2.2;
const TILE_WIDTH = 1.28;
const INNER_SPAN = TILE_WIDTH * 9; // 11.52
const BOARD_SPAN = INNER_SPAN + CORNER_SIZE * 2; // 15.92
const HALF_BOARD = BOARD_SPAN / 2; // 7.96
const BOARD_TOP_Y = 0.25;

interface TileTransform {
  center: THREE.Vector3;
  rotY: number;
  isCorner: boolean;
}

interface HopAnimation {
  playerId: string;
  path: number[];
  stepIndex: number;
  stepElapsed: number;
  stepDuration: number;
  isHuman: boolean;
  onStepTap: (step: number) => void;
  onComplete: () => void;
}

interface DieBodyState {
  mesh: THREE.Group;
  shadow: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  quat: THREE.Quaternion;
  angVel: THREE.Vector3;
  targetQuat: THREE.Quaternion;
  targetValue: number;
  bounces: number;
  yawLocked: boolean;
  settled: boolean;
}

interface DiceAnimation {
  elapsed: number;
  maxDuration: number;
  bodies: [DieBodyState, DieBodyState];
  onBounce?: (strength: number) => void;
  onComplete: () => void;
}

interface DiceChargeState {
  charge: number;
  elapsed: number;
  anchor: THREE.Vector3;
  inwardDir: THREE.Vector3;
  lateralDir: THREE.Vector3;
}

export interface DiceRollOptions {
  power?: number;
  launchSpace?: number;
  isHuman?: boolean;
  onBounce?: (strength: number) => void;
}

interface CashPopupEntry {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  texture: THREE.CanvasTexture;
  startY: number;
  elapsed: number;
  duration: number;
}

interface BuildingEntry {
  group: THREE.Group;
  scale: number;
  velocity: number;
}

interface CameraGoal {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

export interface BoardSceneCallbacks {
  onTileClick: (spaceIndex: number) => void;
}

// Reusable scratch vectors & quaternions (zero GC in render loop)
const _scratchVecA = new THREE.Vector3();
const _scratchVecB = new THREE.Vector3();
const _scratchQuatA = new THREE.Quaternion();
const _scratchQuatB = new THREE.Quaternion();
const _scratchPointer = new THREE.Vector2();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class BoardSceneManager {
  private container: HTMLElement;
  private callbacks: BoardSceneCallbacks;
  private isSoftwareGl: boolean;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private raycaster = new THREE.Raycaster();

  private tileTransforms: TileTransform[] = [];
  private tileHitMeshes: THREE.Mesh[] = [];
  private modeTileMats = new Map<number, THREE.MeshStandardMaterial>();
  private centerTrayMat: THREE.MeshStandardMaterial | null = null;
  private currentBoardMode: GameMode = 'classic';
  private hoverHighlightMesh: THREE.Mesh;

  private tokenGroups = new Map<string, THREE.Group>();
  private tokenMeta = new Map<string, { token: string; color: string }>();
  private lastPlayers: Player[] = [];
  private activePlayerId: string | null = null;
  private activeIndicator: THREE.Group;
  private activePulseTime = 0;

  private plaqueMeshes = new Map<
    number,
    {
      group: THREE.Group;
      plaque: THREE.Mesh;
      markerGroup: THREE.Group;
      ownerId: string;
      mortgaged: boolean;
      hasBuildings: boolean;
      scale: number;
      velocity: number;
      disposables: Array<{ dispose: () => void }>;
    }
  >();
  private buildingGroups = new Map<
    number,
    {
      count: number;
      ownerId: string;
      mortgaged: boolean;
      isLandmark: boolean;
      gameMode: GameMode;
      entries: BuildingEntry[];
    }
  >();
  private festivalVisual: {
    spaceIndex: number;
    multiplier: number;
    group: THREE.Group;
    ring: THREE.Mesh;
    badge: THREE.Sprite;
    baseY: number;
    disposables: Array<{ dispose: () => void }>;
  } | null = null;
  private landingPulse: {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    elapsed: number;
    duration: number;
  } | null = null;

  private die1: THREE.Group;
  private die2: THREE.Group;
  private die1Shadow: THREE.Mesh;
  private die2Shadow: THREE.Mesh;

  private activeHop: HopAnimation | null = null;
  private activeDice: DiceAnimation | null = null;
  private diceCharge: DiceChargeState | null = null;
  private cashPopups: CashPopupEntry[] = [];
  private cameraGoal: CameraGoal | null = null;
  private cameraMode: CameraMode = 'steady';
  private userHasManualOrbit = false;
  private lobbyMode = true;
  private lobbyOrbitAngle = 0.65;
  private speedMultiplier = 1;

  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private pointerDownPos = { x: 0, y: 0 };
  private lastHoverCheck = 0;
  private hoveredSpaceIndex: number | null = null;

  private renderBusy = false;
  private renderDirty = false;
  private resizeObserver: ResizeObserver;

  private readonly overviewPos = new THREE.Vector3(0, 19.6, 15.2);
  private readonly overviewTarget = new THREE.Vector3(0, 0.1, 0.65);

  constructor(
    container: HTMLElement,
    callbacks: BoardSceneCallbacks,
    initialGameMode: GameMode = 'classic',
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.currentBoardMode = initialGameMode;
    this.isSoftwareGl = detectSoftwareGl();

    // Scene setup — warm dark-walnut studio atmosphere
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x16100c);
    this.scene.fog = new THREE.FogExp2(0x16100c, 0.0065);

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 180);
    this.camera.position.copy(this.getResponsiveOverviewPos());

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.touchAction = 'none';

    container.appendChild(this.renderer.domElement);

    // Mandatory studio environment map so brushed brass, pewter, silver, rose gold gleam
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.minPolarAngle = 0.2;
    this.controls.maxPolarAngle = Math.PI / 2.28; // Never clip under table
    this.controls.minDistance = 8.5;
    this.controls.maxDistance = 68;
    this.controls.target.copy(this.overviewTarget);
    this.controls.update();

    // Yield smart camera immediately when user grabs controls and never fight back
    this.controls.addEventListener('start', () => {
      this.cameraGoal = null;
      if (!this.lobbyMode) {
        this.userHasManualOrbit = true;
      }
    });
    this.controls.addEventListener('change', () => {
      this.wakeRender();
    });

    this.setupLighting();
    this.computeTileTransforms();
    this.buildTableAndBoard();

    // Subtle brass hover highlight frame
    const highlightMat = new THREE.MeshBasicMaterial({
      color: 0xe6be63,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.hoverHighlightMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(TILE_WIDTH * 0.96, CORNER_SIZE * 0.96),
      highlightMat,
    );
    this.hoverHighlightMesh.rotation.x = -Math.PI / 2;
    this.hoverHighlightMesh.position.y = BOARD_TOP_Y + 0.025;
    this.hoverHighlightMesh.visible = false;
    this.scene.add(this.hoverHighlightMesh);

    // Floating overhead chevron indicator above active player's token
    this.activeIndicator = createActiveIndicatorMesh();
    this.activeIndicator.visible = false;
    this.scene.add(this.activeIndicator);

    // 3D Dice on center tray (resting flush on felt with crisp visible pips)
    this.die1 = createDieMesh();
    this.die2 = createDieMesh();
    this.die1.position.set(-0.92, BOARD_TOP_Y + HALF_DIE, 0.35);
    this.die2.position.set(0.96, BOARD_TOP_Y + HALF_DIE, -0.35);
    this.die1.quaternion.setFromEuler(DIE_FACE_ROTATIONS[5]).premultiply(
      new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, 0.32),
    );
    this.die2.quaternion.setFromEuler(DIE_FACE_ROTATIONS[3]).premultiply(
      new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -0.44),
    );
    this.scene.add(this.die1, this.die2);

    const shadowTex = createContactShadowTexture();
    const shadowMat1 = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const shadowMat2 = shadowMat1.clone();
    this.die1Shadow = new THREE.Mesh(new THREE.CircleGeometry(0.46, 16), shadowMat1);
    this.die2Shadow = new THREE.Mesh(new THREE.CircleGeometry(0.46, 16), shadowMat2);
    this.die1Shadow.rotation.x = -Math.PI / 2;
    this.die2Shadow.rotation.x = -Math.PI / 2;
    this.die1Shadow.position.set(-0.92, BOARD_TOP_Y + 0.015, 0.35);
    this.die2Shadow.position.set(0.96, BOARD_TOP_Y + 0.015, -0.35);
    this.scene.add(this.die1Shadow, this.die2Shadow);

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind pointer & resize events
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Start loop / initial frame
    this.lastTimestamp = performance.now();
    this.wakeRender();
  }

  private setupLighting(): void {
    // Cool/warm hemisphere ambient balance
    const hemi = new THREE.HemisphereLight(0xdce8f7, 0x3b2618, 0.56);
    this.scene.add(hemi);

    // Warm studio key directional light with crisp PCFSoftShadowMap
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.38);
    keyLight.position.set(11, 20, 10);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 4;
      keyLight.shadow.camera.far = 48;
      const d = 12;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    // Warm fill light from opposite front-left
    const fillLight = new THREE.DirectionalLight(0xf2c997, 0.45);
    fillLight.position.set(-12, 10, 8);
    this.scene.add(fillLight);

    // Cool studio rim light from back to make metallic tokens gleam
    const rimLight = new THREE.DirectionalLight(0xb8d4f4, 0.72);
    rimLight.position.set(-6, 11, -15);
    this.scene.add(rimLight);

    // Warm overhead tabletop vignette spotlight calibrated so board ink stays deep black
    const tableSpot = new THREE.SpotLight(0xffdfb0, 1.05, 58, Math.PI / 3.1, 0.78, 1.35);
    tableSpot.position.set(0, 22, 2);
    tableSpot.target.position.set(0, 0, 0);
    this.scene.add(tableSpot, tableSpot.target);
  }

  private computeTileTransforms(): void {
    this.tileTransforms = [];
    const edge = HALF_BOARD - CORNER_SIZE / 2; // 6.86
    const innerEdge = HALF_BOARD - CORNER_SIZE; // 5.76

    for (let i = 0; i < 40; i++) {
      if (i === 0) {
        this.tileTransforms.push({
          center: new THREE.Vector3(edge, BOARD_TOP_Y, edge),
          rotY: 0,
          isCorner: true,
        });
      } else if (i < 10) {
        const x = innerEdge - (i - 0.5) * TILE_WIDTH;
        this.tileTransforms.push({
          center: new THREE.Vector3(x, BOARD_TOP_Y, edge),
          rotY: 0,
          isCorner: false,
        });
      } else if (i === 10) {
        this.tileTransforms.push({
          center: new THREE.Vector3(-edge, BOARD_TOP_Y, edge),
          rotY: 0,
          isCorner: true,
        });
      } else if (i < 20) {
        const k = i - 10;
        const z = innerEdge - (k - 0.5) * TILE_WIDTH;
        this.tileTransforms.push({
          center: new THREE.Vector3(-edge, BOARD_TOP_Y, z),
          rotY: -Math.PI / 2,
          isCorner: false,
        });
      } else if (i === 20) {
        this.tileTransforms.push({
          center: new THREE.Vector3(-edge, BOARD_TOP_Y, -edge),
          rotY: 0,
          isCorner: true,
        });
      } else if (i < 30) {
        const k = i - 20;
        const x = -innerEdge + (k - 0.5) * TILE_WIDTH;
        this.tileTransforms.push({
          center: new THREE.Vector3(x, BOARD_TOP_Y, -edge),
          rotY: Math.PI,
          isCorner: false,
        });
      } else if (i === 30) {
        this.tileTransforms.push({
          center: new THREE.Vector3(edge, BOARD_TOP_Y, -edge),
          rotY: 0,
          isCorner: true,
        });
      } else {
        const k = i - 30;
        const z = -innerEdge + (k - 0.5) * TILE_WIDTH;
        this.tileTransforms.push({
          center: new THREE.Vector3(edge, BOARD_TOP_Y, z),
          rotY: Math.PI / 2,
          isCorner: false,
        });
      }
    }
  }

  private buildTableAndBoard(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const walnut = createWalnutTextures(maxAniso);
    const linenBump = createLinenBumpTexture();

    // Expansive physical dark-walnut plank tabletop surrounding the board
    const tabletop = createTabletopWoodTexture(maxAniso);
    const tableMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tabletop.map,
      bumpMap: tabletop.bumpMap,
      bumpScale: 0.04,
      roughness: 0.56,
      metalness: 0.06,
      envMapIntensity: 0.65,
    });
    const tablePlane = new THREE.Mesh(new THREE.PlaneGeometry(76, 76), tableMat);
    tablePlane.rotation.x = -Math.PI / 2;
    tablePlane.position.y = -0.52;
    tablePlane.receiveShadow = true;
    this.scene.add(tablePlane);

    // Subtle soft contact drop shadow grounding the walnut board plinth onto the physical table
    const boardShadowMat = new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const boardShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(BOARD_SPAN + 5.8, BOARD_SPAN + 5.8),
      boardShadowMat,
    );
    boardShadow.rotation.x = -Math.PI / 2;
    boardShadow.position.y = -0.505;
    this.scene.add(boardShadow);

    // Bevelled Walnut Outer Board Frame
    const frameOuter = BOARD_SPAN + 1.5; // 17.42
    const walnutMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: walnut.map,
      bumpMap: walnut.bumpMap,
      bumpScale: 0.03,
      roughness: 0.42,
      metalness: 0.08,
    });

    // Lower plinth base
    const basePlinth = new THREE.Mesh(
      new THREE.BoxGeometry(frameOuter + 0.35, 0.36, frameOuter + 0.35),
      walnutMat,
    );
    basePlinth.position.y = -0.32;
    basePlinth.receiveShadow = true;
    basePlinth.castShadow = true;
    this.scene.add(basePlinth);

    // Upper bevelled walnut cabinet
    const cabinet = new THREE.Mesh(
      new THREE.BoxGeometry(frameOuter, 0.4, frameOuter),
      walnutMat,
    );
    cabinet.position.y = 0.02;
    cabinet.receiveShadow = true;
    cabinet.castShadow = true;
    this.scene.add(cabinet);

    // Brushed Brass Materials
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd6b05c,
      metalness: 0.92,
      roughness: 0.24,
      envMapIntensity: 1.3,
    });

    // Thin brass inlay border framing the playing surface
    const trimSpan = BOARD_SPAN + 0.16;
    const trimThickness = 0.08;
    const trimY = BOARD_TOP_Y + 0.012;
    const makeBar = (w: number, d: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), brassMat);
      m.position.set(x, trimY, z);
      m.receiveShadow = true;
      this.scene.add(m);
    };
    makeBar(trimSpan + trimThickness, trimThickness, 0, trimSpan / 2);
    makeBar(trimSpan + trimThickness, trimThickness, 0, -trimSpan / 2);
    makeBar(trimThickness, trimSpan + trimThickness, trimSpan / 2, 0);
    makeBar(trimThickness, trimSpan + trimThickness, -trimSpan / 2, 0);

    // 4 Brushed Brass Corner Inlays on the outer walnut frame
    const cornerOffset = frameOuter / 2 - 0.32;
    const cornerPositions: [number, number][] = [
      [cornerOffset, cornerOffset],
      [-cornerOffset, cornerOffset],
      [cornerOffset, -cornerOffset],
      [-cornerOffset, -cornerOffset],
    ];
    for (const [cx, cz] of cornerPositions) {
      const inlay = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.05, 0.66), brassMat);
      inlay.position.set(cx, 0.225, cz);
      inlay.castShadow = true;
      inlay.receiveShadow = true;
      this.scene.add(inlay);
    }

    // Playing Surface Base Slab
    const surfaceBase = new THREE.Mesh(
      new THREE.BoxGeometry(BOARD_SPAN, 0.06, BOARD_SPAN),
      new THREE.MeshStandardMaterial({
        color: 0xe6dcc4,
        roughness: 0.85,
        metalness: 0.02,
      }),
    );
    surfaceBase.position.y = BOARD_TOP_Y - 0.032;
    surfaceBase.receiveShadow = true;
    this.scene.add(surfaceBase);

    // 40 Individual High-DPI Procedural Board Tiles
    const regularGeo = new THREE.PlaneGeometry(TILE_WIDTH, CORNER_SIZE);
    const cornerGeo = new THREE.PlaneGeometry(CORNER_SIZE, CORNER_SIZE);

    BOARD_SPACES.forEach((space, idx) => {
      const tf = this.tileTransforms[idx];
      const tex = createSpaceTileTexture(space, maxAniso, this.currentBoardMode);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xdcd4c4,
        map: tex,
        bumpMap: linenBump,
        bumpScale: 0.001,
        roughness: 0.96,
        metalness: 0.0,
        envMapIntensity: 0.08,
      });

      if (space.kind === 'go' || space.kind === 'free_parking') {
        this.modeTileMats.set(idx, mat);
      }

      const mesh = new THREE.Mesh(tf.isCorner ? cornerGeo : regularGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = tf.rotY;
      mesh.position.set(tf.center.x, BOARD_TOP_Y + 0.004, tf.center.z);
      mesh.receiveShadow = true;
      mesh.userData.spaceIndex = idx;
      this.scene.add(mesh);
      this.tileHitMeshes.push(mesh);
    });

    // Raised Center Recessed Tray with Brass Lip
    const trayWallOuter = INNER_SPAN - 0.08;
    const trayBorderBar = (w: number, d: number, x: number, z: number) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, d), walnutMat);
      bar.position.set(x, BOARD_TOP_Y + 0.045, z);
      bar.castShadow = true;
      bar.receiveShadow = true;
      this.scene.add(bar);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, 0.018, d - 0.02), brassMat);
      cap.position.set(x, BOARD_TOP_Y + 0.095, z);
      this.scene.add(cap);
    };
    const rimW = 0.24;
    const halfTray = trayWallOuter / 2 - rimW / 2;
    trayBorderBar(trayWallOuter, rimW, 0, halfTray);
    trayBorderBar(trayWallOuter, rimW, 0, -halfTray);
    trayBorderBar(rimW, trayWallOuter - rimW * 2, halfTray, 0);
    trayBorderBar(rimW, trayWallOuter - rimW * 2, -halfTray, 0);

    // Center Embossed Linen Surface
    const centerTex = createCenterTrayTexture(maxAniso, this.currentBoardMode);
    const centerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: centerTex,
      bumpMap: linenBump,
      bumpScale: 0.008,
      roughness: 0.86,
      metalness: 0.02,
    });
    this.centerTrayMat = centerMat;
    const centerPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(INNER_SPAN - 0.45, INNER_SPAN - 0.45),
      centerMat,
    );
    centerPlane.rotation.x = -Math.PI / 2;
    centerPlane.position.y = BOARD_TOP_Y + 0.006;
    centerPlane.receiveShadow = true;
    this.scene.add(centerPlane);

    // Diagonal 3D Stacked Card Decks (Community Chest top-left, Chance bottom-right)
    const buildCardDeck = (
      deck: 'chance' | 'community_chest',
      x: number,
      z: number,
    ) => {
      const topTex = createCardDeckTexture(deck, maxAniso);
      const sideMat = new THREE.MeshStandardMaterial({
        color: 0xebe2cb,
        roughness: 0.72,
      });
      const topMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: topTex,
        roughness: 0.48,
        metalness: 0.06,
      });
      const stack = new THREE.Mesh(
        new THREE.BoxGeometry(2.55, 0.22, 1.62),
        [sideMat, sideMat, topMat, sideMat, sideMat, sideMat],
      );
      stack.position.set(x, BOARD_TOP_Y + 0.115, z);
      stack.rotation.y = Math.PI / 4;
      stack.castShadow = true;
      stack.receiveShadow = true;
      this.scene.add(stack);

      // Slight offset top card for authentic tabletop stack look
      const topCard = new THREE.Mesh(
        new THREE.BoxGeometry(2.55, 0.02, 1.62),
        [sideMat, sideMat, topMat, sideMat, sideMat, sideMat],
      );
      topCard.position.set(x + 0.03, BOARD_TOP_Y + 0.236, z - 0.02);
      topCard.rotation.y = Math.PI / 4 + 0.035;
      topCard.castShadow = true;
      this.scene.add(topCard);
    };

    // Align 3D card decks flush with the center tray's diagonal slots
    // Center plane is 11.07 wide: canvas (235,235) -> x=-3.00, z=-3.00; canvas (789,789) -> x=+3.00, z=+3.00
    // Canvas rotate(-PI/4) on XZ plane corresponds to Three.js rotation.y = +PI/4
    buildCardDeck('community_chest', -3.0, -3.0);
    buildCardDeck('chance', 3.0, 3.0);
  }

  public setLobbyMode(active: boolean): void {
    this.lobbyMode = active;
    if (!active) {
      this.resetOverviewCamera();
    }
    this.wakeRender();
  }

  public setGameMode(mode: GameMode): void {
    if (this.currentBoardMode === mode) return;
    this.currentBoardMode = mode;

    const maxAniso = this.isSoftwareGl
      ? 1
      : Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    this.modeTileMats.forEach((mat, spaceIndex) => {
      const space = BOARD_SPACES[spaceIndex];
      if (!space) return;
      const oldMap = mat.map;
      mat.map = createSpaceTileTexture(space, maxAniso, mode);
      mat.needsUpdate = true;
      oldMap?.dispose();
    });

    if (this.centerTrayMat) {
      const oldMap = this.centerTrayMat.map;
      this.centerTrayMat.map = createCenterTrayTexture(maxAniso, mode);
      this.centerTrayMat.needsUpdate = true;
      oldMap?.dispose();
    }

    this.wakeRender();
  }

  public setSpeedMultiplier(mult: number): void {
    this.speedMultiplier = mult;
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    if (mode === 'steady') {
      // Stop any ongoing auto-orbit immediately when returning to Steady mode
      this.cameraGoal = null;
    } else {
      // Opting into Follow mode re-enables dynamic tracking until user orbits manually
      this.userHasManualOrbit = false;
    }
    this.wakeRender();
  }

  private getResponsiveOverviewPos(): THREE.Vector3 {
    const aspect = this.camera.aspect || 1.6;
    if (aspect < 0.92) {
      // Mobile portrait: pull back proportionally to horizontal FOV so all 40 tiles fit unclipped
      const scale = Math.min(2.05, 0.95 / Math.max(aspect, 0.44));
      return new THREE.Vector3(0, this.overviewPos.y * scale, this.overviewPos.z * scale * 0.84);
    }
    if (aspect < 1.25) {
      return new THREE.Vector3(0, 25.0, 20.4);
    }
    return this.overviewPos.clone();
  }

  public resetOverviewCamera(): void {
    this.userHasManualOrbit = false;
    this.cameraGoal = {
      position: this.getResponsiveOverviewPos(),
      target: this.overviewTarget.clone(),
    };
    this.wakeRender();
  }

  public focusOnSpace(spaceIndex: number, isAutoEvent = false, isHumanActor = true): void {
    if (isAutoEvent) {
      const action = resolveAutoCameraAction(
        this.cameraMode,
        isHumanActor,
        this.userHasManualOrbit,
      );
      if (action === 'none') return;
      if (action === 'gentle_frame') {
        const tf = this.tileTransforms[spaceIndex];
        if (!tf) return;
        const baseOverview = this.getResponsiveOverviewPos();
        const pos = new THREE.Vector3(
          tf.center.x * 0.28,
          baseOverview.y * 0.88,
          baseOverview.z * 0.88 + tf.center.z * 0.2,
        );
        const target = new THREE.Vector3(tf.center.x * 0.35, BOARD_TOP_Y + 0.15, tf.center.z * 0.35);
        this.cameraGoal = { position: pos, target };
        this.wakeRender();
        return;
      }
    }

    const tf = this.tileTransforms[spaceIndex];
    if (!tf) return;
    // Place camera pulled slightly outward & elevated from the space
    const dir = tf.center.clone().setY(0);
    if (dir.lengthSq() < 0.01) dir.set(0, 0, 1);
    dir.normalize();

    const pos = tf.center
      .clone()
      .addScaledVector(dir, 5.2)
      .add(new THREE.Vector3(0, 6.2, 0));
    const target = tf.center.clone().multiplyScalar(0.75);
    target.y = BOARD_TOP_Y + 0.2;

    this.cameraGoal = { position: pos, target };
    this.wakeRender();
  }

  public focusOnDice(isHumanActor = true): void {
    const action = resolveAutoCameraAction(
      this.cameraMode,
      isHumanActor,
      this.userHasManualOrbit,
    );
    if (action === 'none') return;

    if (action === 'gentle_frame') {
      // Gentle front-facing lean toward center felt tray without breaking board orientation
      const base = this.getResponsiveOverviewPos();
      this.cameraGoal = {
        position: new THREE.Vector3(0, Math.max(15.2, base.y * 0.78), Math.max(12.2, base.z * 0.78)),
        target: new THREE.Vector3(0, BOARD_TOP_Y + 0.2, 0.35),
      };
      this.wakeRender();
      return;
    }

    this.cameraGoal = {
      position: new THREE.Vector3(0, 11.2, 8.2),
      target: new THREE.Vector3(0, BOARD_TOP_Y + 0.3, 0),
    };
    this.wakeRender();
  }

  /**
   * Computes non-overlapping sub-slot world coordinates for a token on a given board space.
   */
  private getTokenSlotWorldPos(
    spaceIndex: number,
    slotIdx: number,
    totalInSpace: number,
    inJail: boolean,
  ): THREE.Vector3 {
    const tf = this.tileTransforms[spaceIndex];
    const base = tf.center.clone();
    base.y = BOARD_TOP_Y + 0.01;

    // Special Jail placement: "In Jail" vs "Just Visiting"
    if (spaceIndex === 10) {
      const localOffset = inJail
        ? new THREE.Vector3(0.32 + (slotIdx % 2) * 0.42 - 0.2, 0, -0.35 + Math.floor(slotIdx / 2) * 0.42)
        : new THREE.Vector3(-0.75 + slotIdx * 0.46, 0, 0.72);
      return base.add(localOffset);
    }

    if (totalInSpace <= 1) {
      // Slightly toward outer half of non-corner tiles so color bar & houses stay clear
      if (!tf.isCorner) {
        const local = new THREE.Vector3(0, 0, 0.34);
        local.applyAxisAngle(THREE.Object3D.DEFAULT_UP, tf.rotY);
        base.add(local);
      }
      return base;
    }

    const col = slotIdx % 2;
    const row = Math.floor(slotIdx / 2);
    const localX = (col === 0 ? -0.32 : 0.32);
    const localZ = tf.isCorner ? (row === 0 ? -0.34 : 0.38) : (row === 0 ? 0.14 : 0.66);
    const offset = new THREE.Vector3(localX, 0, localZ);
    offset.applyAxisAngle(THREE.Object3D.DEFAULT_UP, tf.rotY);
    return base.add(offset);
  }

  public syncPlayers(players: Player[], snapImmediately = false): void {
    this.lastPlayers = players;
    const activeIds = new Set(players.filter((p) => !p.bankrupt).map((p) => p.id));

    // Remove bankrupt or removed players
    for (const [id, group] of this.tokenGroups.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(group);
        this.tokenGroups.delete(id);
        this.tokenMeta.delete(id);
      }
    }

    // Group active players by tile so multiple tokens arrange cleanly in sub-slots
    const bySpace = new Map<string, Player[]>();
    for (const p of players) {
      if (p.bankrupt) continue;
      const key = `${p.position}_${p.inJail ? 'J' : 'V'}`;
      const list = bySpace.get(key) ?? [];
      list.push(p);
      bySpace.set(key, list);
    }

    for (const p of players) {
      if (p.bankrupt) continue;
      const prevMeta = this.tokenMeta.get(p.id);
      let group = this.tokenGroups.get(p.id);

      if (!group || prevMeta?.token !== p.token || prevMeta?.color !== p.color) {
        if (group) this.scene.remove(group);
        group = createTokenMesh(p.token, p.color);
        this.scene.add(group);
        this.tokenGroups.set(p.id, group);
        this.tokenMeta.set(p.id, { token: p.token, color: p.color });
      }

      // Skip snapping the player currently mid-hop
      if (this.activeHop?.playerId === p.id && !snapImmediately) continue;

      const key = `${p.position}_${p.inJail ? 'J' : 'V'}`;
      const groupList = bySpace.get(key) ?? [p];
      const slotIdx = groupList.findIndex((item) => item.id === p.id);
      const targetPos = this.getTokenSlotWorldPos(
        p.position,
        Math.max(0, slotIdx),
        groupList.length,
        p.inJail,
      );
      group.position.copy(targetPos);
      group.rotation.y = this.tileTransforms[p.position]?.rotY ?? 0;
      group.scale.set(1, 1, 1);
    }

    this.wakeRender();
  }

  public setActivePlayer(playerId: string | null, colorHex?: string): void {
    this.activePlayerId = playerId;
    if (!playerId || this.lobbyMode) {
      this.activeIndicator.visible = false;
    } else {
      this.activeIndicator.visible = true;
      if (colorHex) {
        const tint = new THREE.Color(colorHex);
        this.activeIndicator.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            if (m.name === 'indicatorHalo') {
              (m.material as THREE.MeshBasicMaterial).color.copy(tint).lerp(new THREE.Color(0xffffff), 0.35);
            } else {
              const std = m.material as THREE.MeshStandardMaterial;
              std.color.copy(tint).lerp(new THREE.Color(0xf6d884), 0.45);
              std.emissive.copy(tint);
            }
          }
        });
      }
      const token = this.tokenGroups.get(playerId);
      if (token) {
        this.activeIndicator.position.set(token.position.x, token.position.y + 1.48, token.position.z);
      }
    }
    this.wakeRender();
  }

  public pulseLandingTile(spaceIndex: number, colorHex = '#f2c968'): void {
    const tf = this.tileTransforms[spaceIndex];
    if (!tf) return;

    if (this.landingPulse) {
      this.scene.remove(this.landingPulse.mesh);
      this.landingPulse.mesh.geometry.dispose();
      this.landingPulse.mat.dispose();
      this.landingPulse = null;
    }

    const w = tf.isCorner ? CORNER_SIZE * 0.98 : TILE_WIDTH * 0.98;
    const h = CORNER_SIZE * 0.98;
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex).lerp(new THREE.Color(0xfff1c4), 0.35),
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = tf.rotY;
    mesh.position.set(tf.center.x, BOARD_TOP_Y + 0.032, tf.center.z);
    this.scene.add(mesh);

    this.landingPulse = {
      mesh,
      mat,
      elapsed: 0,
      duration: 0.95 / Math.min(this.speedMultiplier, 1.4),
    };
    this.wakeRender();
  }

  public syncOwnership(
    ownership: Record<number, PropertyOwnership>,
    players: Player[],
    gameMode: GameMode = 'classic',
  ): void {
    const colorByPlayer = new Map(players.map((p) => [p.id, p.color]));

    // 1. Update bold ownership plaques/ribbons, 3D ownership miniatures, & tile border glow
    for (const [idxStr, existing] of this.plaqueMeshes.entries()) {
      const idx = Number(idxStr);
      const own = ownership[idx];
      const hasBuildings = (own?.houses ?? 0) > 0 || Boolean(own?.isLandmark);
      if (
        !own ||
        own.ownerId !== existing.ownerId ||
        own.mortgaged !== existing.mortgaged ||
        hasBuildings !== existing.hasBuildings
      ) {
        this.scene.remove(existing.group);
        for (const d of existing.disposables) d.dispose();
        this.plaqueMeshes.delete(idx);
      }
    }

    for (const [idxStr, own] of Object.entries(ownership)) {
      const idx = Number(idxStr);
      if (this.plaqueMeshes.has(idx)) continue;
      const tf = this.tileTransforms[idx];
      const space = BOARD_SPACES[idx];
      if (!tf || !space) continue;

      const hasBuildings = own.houses > 0 || Boolean(own.isLandmark);
      const ownerColor = colorByPlayer.get(own.ownerId) ?? '#d4a84f';
      const disposables: Array<{ dispose: () => void }> = [];
      const group = new THREE.Group();
      group.position.set(tf.center.x, BOARD_TOP_Y, tf.center.z);
      group.rotation.y = tf.rotY;

      // Subtle colored territory border glow on the tile itself
      const glowTex = createTileBorderGlowTexture(ownerColor, own.mortgaged);
      const glowGeo = new THREE.PlaneGeometry(TILE_WIDTH * 0.98, CORNER_SIZE * 0.98);
      const glowMat = new THREE.MeshBasicMaterial({
        map: glowTex,
        transparent: true,
        opacity: own.mortgaged ? 0.74 : 0.95,
        depthWrite: false,
      });
      const glowMesh = new THREE.Mesh(glowGeo, glowMat);
      glowMesh.rotation.x = -Math.PI / 2;
      glowMesh.position.y = 0.016;
      group.add(glowMesh);
      disposables.push(glowTex, glowGeo, glowMat);

      // Dark espresso contrast base under the colored curb so gold/light player colors pop
      const curbBaseGeo = new THREE.BoxGeometry(TILE_WIDTH * 0.96, 0.025, 0.27);
      const curbBaseMat = new THREE.MeshStandardMaterial({
        color: 0x1d140d,
        roughness: 0.58,
        metalness: 0.2,
      });
      const curbBase = new THREE.Mesh(curbBaseGeo, curbBaseMat);
      curbBase.position.set(0, 0.0125, CORNER_SIZE / 2 - 0.12);
      group.add(curbBase);
      disposables.push(curbBaseGeo, curbBaseMat);

      // Bold raised ownership ribbon/curb along the outer edge of the tile
      const plaqueGeo = new THREE.BoxGeometry(TILE_WIDTH * 0.92, 0.088, 0.23);
      let plaqueMat: THREE.MeshStandardMaterial;
      if (own.mortgaged) {
        const mortTex = createMortgagedPlaqueTexture(ownerColor);
        plaqueMat = new THREE.MeshStandardMaterial({
          map: mortTex,
          metalness: 0.15,
          roughness: 0.72,
        });
        disposables.push(mortTex);
      } else {
        plaqueMat = new THREE.MeshStandardMaterial({
          color: ownerColor,
          emissive: ownerColor,
          emissiveIntensity: 0.36,
          metalness: 0.32,
          roughness: 0.28,
        });
      }
      const plaque = new THREE.Mesh(plaqueGeo, plaqueMat);
      plaque.position.set(0, 0.068, CORNER_SIZE / 2 - 0.12);
      plaque.scale.set(0.08, 0.08, 0.08);
      plaque.castShadow = true;
      plaque.receiveShadow = true;
      group.add(plaque);
      disposables.push(plaqueGeo, plaqueMat);

      // 3D Player-Colored Ownership Miniature (House / Pennant / Locomotive / Utility Beacon)
      const markerGroup = createOwnershipMarkerMesh(
        space.kind,
        idx,
        ownerColor,
        own.mortgaged,
        hasBuildings,
      );
      markerGroup.position.set(0, 0.112, CORNER_SIZE / 2 - 0.11);
      markerGroup.scale.set(0.08, 0.08, 0.08);
      group.add(markerGroup);
      markerGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          disposables.push(m.geometry);
          if (Array.isArray(m.material)) {
            disposables.push(...m.material);
          } else {
            disposables.push(m.material);
          }
        }
      });

      this.scene.add(group);
      this.plaqueMeshes.set(idx, {
        group,
        plaque,
        markerGroup,
        ownerId: own.ownerId,
        mortgaged: own.mortgaged,
        hasBuildings,
        scale: 0.08,
        velocity: 7.2,
        disposables,
      });
    }

    // 2. Update 3D Houses, Hotels & Tycoon Landmarks on color bars in owner's player color
    for (const [idxStr, groupData] of this.buildingGroups.entries()) {
      const idx = Number(idxStr);
      const own = ownership[idx];
      const desired = own?.houses ?? 0;
      const desiredLandmark = Boolean(own?.isLandmark);
      if (
        desired !== groupData.count ||
        own?.ownerId !== groupData.ownerId ||
        own?.mortgaged !== groupData.mortgaged ||
        desiredLandmark !== groupData.isLandmark ||
        gameMode !== groupData.gameMode
      ) {
        for (const e of groupData.entries) {
          this.scene.remove(e.group);
        }
        this.buildingGroups.delete(idx);
      }
    }

    for (const [idxStr, own] of Object.entries(ownership)) {
      const idx = Number(idxStr);
      const isLandmark = Boolean(own.isLandmark);
      if ((own.houses <= 0 && !isLandmark) || this.buildingGroups.has(idx)) continue;
      const tf = this.tileTransforms[idx];
      if (!tf || tf.isCorner) continue;

      const ownerColor = colorByPlayer.get(own.ownerId) ?? '#d4a84f';
      const entries: BuildingEntry[] = [];
      const isHotelTier =
        gameMode === 'tycoon_rush' ? own.houses >= 3 : own.houses === 5;

      if (isLandmark) {
        const landmark = createLandmarkMesh(ownerColor, own.mortgaged);
        const local = new THREE.Vector3(0, 0.01, -CORNER_SIZE / 2 + 0.25);
        local.applyAxisAngle(THREE.Object3D.DEFAULT_UP, tf.rotY);
        landmark.position.copy(tf.center).add(local);
        landmark.rotation.y = tf.rotY;
        landmark.scale.set(0.01, 0.01, 0.01);
        this.scene.add(landmark);
        entries.push({ group: landmark, scale: 0.01, velocity: 0 });
      } else if (isHotelTier) {
        const hotel = createHotelMesh(ownerColor, own.mortgaged);
        const local = new THREE.Vector3(0, 0.01, -CORNER_SIZE / 2 + 0.25);
        local.applyAxisAngle(THREE.Object3D.DEFAULT_UP, tf.rotY);
        hotel.position.copy(tf.center).add(local);
        hotel.rotation.y = tf.rotY;
        hotel.scale.set(0.01, 0.01, 0.01);
        this.scene.add(hotel);
        entries.push({ group: hotel, scale: 0.01, velocity: 0 });
      } else {
        const spacing = 0.29;
        const startX = -((own.houses - 1) * spacing) / 2;
        for (let h = 0; h < own.houses; h++) {
          const house = createHouseMesh(ownerColor, own.mortgaged);
          const local = new THREE.Vector3(
            startX + h * spacing,
            0.01,
            -CORNER_SIZE / 2 + 0.25,
          );
          local.applyAxisAngle(THREE.Object3D.DEFAULT_UP, tf.rotY);
          house.position.copy(tf.center).add(local);
          house.rotation.y = tf.rotY;
          house.scale.set(0.01, 0.01, 0.01);
          this.scene.add(house);
          entries.push({ group: house, scale: 0.01, velocity: 0 });
        }
      }
      this.buildingGroups.set(idx, {
        count: own.houses,
        ownerId: own.ownerId,
        mortgaged: own.mortgaged,
        isLandmark,
        gameMode,
        entries,
      });
    }

    this.wakeRender();
  }

  public syncFestival(spaceIndex: number | null, multiplier: number): void {
    const valid = spaceIndex !== null && multiplier > 1 && this.tileTransforms[spaceIndex];
    if (!valid) {
      if (this.festivalVisual) {
        this.scene.remove(this.festivalVisual.group);
        for (const d of this.festivalVisual.disposables) d.dispose();
        this.festivalVisual = null;
        this.wakeRender();
      }
      return;
    }

    if (
      this.festivalVisual &&
      this.festivalVisual.spaceIndex === spaceIndex &&
      this.festivalVisual.multiplier === multiplier
    ) {
      return;
    }

    if (this.festivalVisual) {
      this.scene.remove(this.festivalVisual.group);
      for (const d of this.festivalVisual.disposables) d.dispose();
      this.festivalVisual = null;
    }

    const tf = this.tileTransforms[spaceIndex];
    const disposables: Array<{ dispose: () => void }> = [];
    const group = new THREE.Group();
    group.position.set(tf.center.x, BOARD_TOP_Y + 0.03, tf.center.z);

    // Glowing golden halo ring around the Festival property
    const ringGeo = new THREE.TorusGeometry(0.66, 0.055, 12, 32);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xffe07d,
      emissive: 0xe6a825,
      emissiveIntensity: 1.15,
      roughness: 0.2,
      metalness: 0.6,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.05;
    group.add(ring);
    disposables.push(ringGeo, ringMat);

    // Floating high-contrast Festival multiplier banner sprite above the tile
    const badgeTex = createFestivalBadgeTexture(multiplier);
    const badgeMat = new THREE.SpriteMaterial({
      map: badgeTex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const badge = new THREE.Sprite(badgeMat);
    const baseY = 1.65;
    badge.position.set(0, baseY, 0);
    badge.scale.set(2.35, 0.79, 1);
    badge.renderOrder = 22;
    group.add(badge);
    disposables.push(badgeTex, badgeMat);

    this.scene.add(group);
    this.festivalVisual = {
      spaceIndex,
      multiplier,
      group,
      ring,
      badge,
      baseY,
      disposables,
    };
    this.wakeRender();
  }

  public spawnCashPopup(playerId: string, delta: number): void {
    if (delta === 0) return;
    const token = this.tokenGroups.get(playerId);
    if (!token) return;

    const texture = createCashPopupTexture(delta);
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      opacity: 1,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(material);
    let offsetX = delta >= 0 ? 0.35 : -0.35;
    let startY = token.position.y + 1.48;

    // Prevent overlap when multiple players on the same or nearby tile transact simultaneously
    let nearbyCount = 0;
    for (const existing of this.cashPopups) {
      const dx = existing.sprite.position.x - token.position.x;
      const dz = existing.sprite.position.z - token.position.z;
      if (dx * dx + dz * dz < 6.5 && existing.elapsed < 0.75) {
        nearbyCount++;
      }
    }
    if (nearbyCount > 0) {
      startY += nearbyCount * 1.08;
      offsetX += (delta >= 0 ? 0.55 : -0.55) * nearbyCount;
    }

    // Keep popup inside horizontal board bounds so it never clips off narrow mobile viewports
    const clampedX = Math.max(-7.1, Math.min(7.1, token.position.x + offsetX));
    sprite.position.set(clampedX, startY, token.position.z);
    sprite.scale.set(2.65, 0.94, 1);
    sprite.renderOrder = 26 + nearbyCount;
    this.scene.add(sprite);

    this.cashPopups.push({
      sprite,
      material,
      texture,
      startY,
      elapsed: 0,
      duration: 1.9 / Math.min(this.speedMultiplier, 1.4),
    });
    this.wakeRender();
  }

  private getLaunchFrameForSpace(launchSpace?: number): {
    anchor: THREE.Vector3;
    inwardDir: THREE.Vector3;
    lateralDir: THREE.Vector3;
  } {
    // Map active player's board side to a natural throw edge overlooking the center felt tray
    let anchor = new THREE.Vector3(0, BOARD_TOP_Y + 2.45, 5.15);
    let inwardDir = new THREE.Vector3(0, 0, -1);

    if (typeof launchSpace === 'number') {
      const idx = ((launchSpace % 40) + 40) % 40;
      if (idx <= 10) {
        // South side (GO -> Jail)
        anchor = new THREE.Vector3(0.4, BOARD_TOP_Y + 2.45, 5.15);
        inwardDir = new THREE.Vector3(-0.08, 0, -1).normalize();
      } else if (idx <= 20) {
        // West side (St. Charles -> Free Parking)
        anchor = new THREE.Vector3(-5.15, BOARD_TOP_Y + 2.45, 0.35);
        inwardDir = new THREE.Vector3(1, 0, -0.07).normalize();
      } else if (idx <= 30) {
        // North side (Kentucky -> Go To Jail)
        anchor = new THREE.Vector3(-0.35, BOARD_TOP_Y + 2.45, -5.15);
        inwardDir = new THREE.Vector3(0.07, 0, 1).normalize();
      } else {
        // East side (Pacific -> Boardwalk)
        anchor = new THREE.Vector3(5.15, BOARD_TOP_Y + 2.45, -0.35);
        inwardDir = new THREE.Vector3(-1, 0, 0.07).normalize();
      }
    }

    const lateralDir = new THREE.Vector3(-inwardDir.z, 0, inwardDir.x).normalize();
    return { anchor, inwardDir, lateralDir };
  }

  private updateDieShadow(die: THREE.Group, shadow: THREE.Mesh): void {
    const heightAbove = Math.max(0, die.position.y - (BOARD_TOP_Y + HALF_DIE));
    shadow.position.set(die.position.x, BOARD_TOP_Y + 0.015, die.position.z);
    const scale = 1 + Math.min(heightAbove * 0.14, 0.55);
    shadow.scale.set(scale, scale, 1);
    const mat = shadow.material as THREE.MeshBasicMaterial;
    mat.opacity = Math.max(0.12, 0.44 - heightAbove * 0.065);
  }

  public setDiceCharge(charge: number | null, launchSpace?: number): void {
    if (charge === null) {
      this.diceCharge = null;
      this.wakeRender();
      return;
    }

    const clamped = THREE.MathUtils.clamp(charge, 0, 1);
    const frame = this.getLaunchFrameForSpace(launchSpace);

    if (!this.diceCharge) {
      this.diceCharge = {
        charge: clamped,
        elapsed: 0,
        anchor: frame.anchor,
        inwardDir: frame.inwardDir,
        lateralDir: frame.lateralDir,
      };
      if (!this.lobbyMode) {
        this.focusOnDice(true);
      }
    } else {
      this.diceCharge.charge = clamped;
      this.diceCharge.anchor.copy(frame.anchor);
      this.diceCharge.inwardDir.copy(frame.inwardDir);
      this.diceCharge.lateralDir.copy(frame.lateralDir);
    }

    this.wakeRender();
  }

  public getDieTopFaceValues(): { d1: number; d2: number } {
    const readTop = (die: THREE.Group): number => {
      let bestVal = 1;
      let bestDot = -Infinity;
      const worldNormal = new THREE.Vector3();
      for (let v = 1; v <= 6; v++) {
        const n = DIE_FACE_NORMALS[v];
        worldNormal.set(n[0], n[1], n[2]).applyQuaternion(die.quaternion);
        if (worldNormal.y > bestDot) {
          bestDot = worldNormal.y;
          bestVal = v;
        }
      }
      return bestVal;
    };
    return { d1: readTop(this.die1), d2: readTop(this.die2) };
  }

  public animateDiceRoll(
    d1: number,
    d2: number,
    onComplete: () => void,
    options?: DiceRollOptions,
  ): void {
    const power = THREE.MathUtils.clamp(options?.power ?? 0.55, 0.18, 1);
    const wasCharging = this.diceCharge !== null;
    const frame = this.diceCharge
      ? {
          anchor: this.diceCharge.anchor.clone(),
          inwardDir: this.diceCharge.inwardDir.clone(),
          lateralDir: this.diceCharge.lateralDir.clone(),
        }
      : this.getLaunchFrameForSpace(options?.launchSpace);

    this.diceCharge = null;

    // Launch from current gathered hover position (if player held) or active player's edge
    const start1 = wasCharging
      ? this.die1.position.clone()
      : frame.anchor
          .clone()
          .addScaledVector(frame.lateralDir, -0.52)
          .add(new THREE.Vector3(0, 0.2 + power * 0.65, 0));
    const start2 = wasCharging
      ? this.die2.position.clone()
      : frame.anchor
          .clone()
          .addScaledVector(frame.lateralDir, 0.52)
          .add(new THREE.Vector3(0, 0.35 + power * 0.72, 0));

    // Parabolic hand-thrown launch velocity scaled by charge power + natural spread
    const forwardSpeed = 4.6 + power * 5.6;
    const upwardLoft = 2.6 + power * 3.8;
    const spreadBase = 1.0 + power * 1.4;

    const makeVel = (sideSign: number) =>
      new THREE.Vector3()
        .addScaledVector(frame.inwardDir, forwardSpeed * (0.9 + Math.random() * 0.24))
        .addScaledVector(
          frame.lateralDir,
          sideSign * (0.35 + Math.random() * spreadBase) + (Math.random() - 0.5) * 1.1,
        )
        .add(new THREE.Vector3(0, upwardLoft * (0.92 + Math.random() * 0.2), 0));

    const makeAngVel = () => {
      const mag = 9.5 + power * 13.5;
      return new THREE.Vector3(
        (Math.random() * 1.4 + 0.5) * (Math.random() < 0.5 ? -1 : 1),
        (Math.random() * 1.2 + 0.35) * (Math.random() < 0.5 ? -1 : 1),
        (Math.random() * 1.4 + 0.5) * (Math.random() < 0.5 ? -1 : 1),
      )
        .normalize()
        .multiplyScalar(mag);
    };

    const makeTargetQuat = (val: number) => {
      const yaw = new THREE.Quaternion().setFromAxisAngle(
        THREE.Object3D.DEFAULT_UP,
        (Math.random() - 0.5) * Math.PI * 1.6,
      );
      return yaw.multiply(new THREE.Quaternion().setFromEuler(DIE_FACE_ROTATIONS[val]));
    };

    const body1: DieBodyState = {
      mesh: this.die1,
      shadow: this.die1Shadow,
      pos: start1,
      vel: makeVel(-1),
      quat: this.die1.quaternion.clone(),
      angVel: makeAngVel(),
      targetQuat: makeTargetQuat(d1),
      targetValue: d1,
      bounces: 0,
      yawLocked: false,
      settled: false,
    };

    const body2: DieBodyState = {
      mesh: this.die2,
      shadow: this.die2Shadow,
      pos: start2,
      vel: makeVel(1),
      quat: this.die2.quaternion.clone(),
      angVel: makeAngVel(),
      targetQuat: makeTargetQuat(d2),
      targetValue: d2,
      bounces: 0,
      yawLocked: false,
      settled: false,
    };

    this.die1.position.copy(body1.pos);
    this.die2.position.copy(body2.pos);
    this.updateDieShadow(this.die1, this.die1Shadow);
    this.updateDieShadow(this.die2, this.die2Shadow);

    this.activeDice = {
      elapsed: 0,
      maxDuration: (1.55 + power * 0.45) / this.speedMultiplier,
      bodies: [body1, body2],
      onBounce: options?.onBounce,
      onComplete,
    };

    if (!this.lobbyMode) {
      this.focusOnDice(options?.isHuman ?? false);
    }
    this.wakeRender();
  }

  public animateTokenPath(
    playerId: string,
    fromPos: number,
    toPos: number,
    onStepTap: (step: number) => void,
    onComplete: () => void,
    isHuman = false,
  ): void {
    const path: number[] = [fromPos];
    let curr = fromPos;
    const forwardDist = (toPos - fromPos + 40) % 40;
    const backwardDist = (fromPos - toPos + 40) % 40;

    if (backwardDist <= 4 && backwardDist < forwardDist) {
      // Short backwards move (e.g. Go Back 3 Spaces)
      for (let i = 0; i < backwardDist; i++) {
        curr = (curr - 1 + 40) % 40;
        path.push(curr);
      }
    } else {
      for (let i = 0; i < forwardDist; i++) {
        curr = (curr + 1) % 40;
        path.push(curr);
      }
    }

    if (path.length <= 1) {
      onComplete();
      return;
    }

    const baseStepDur = path.length > 14 ? 0.11 : 0.185;
    this.activeHop = {
      playerId,
      path,
      stepIndex: 0,
      stepElapsed: 0,
      stepDuration: baseStepDur / this.speedMultiplier,
      isHuman,
      onStepTap,
      onComplete,
    };

    this.wakeRender();
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.lobbyMode) return;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    // Distinguish crisp click from camera orbit drag
    if (dx * dx + dy * dy > 36) return;

    const hitIdx = this.pickTileAt(e.clientX, e.clientY);
    if (hitIdx !== null) {
      this.callbacks.onTileClick(hitIdx);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.lobbyMode) {
      this.hoverHighlightMesh.visible = false;
      return;
    }
    const now = performance.now();
    if (now - this.lastHoverCheck < 55) return;
    this.lastHoverCheck = now;

    const hitIdx = this.pickTileAt(e.clientX, e.clientY);
    if (hitIdx !== this.hoveredSpaceIndex) {
      this.hoveredSpaceIndex = hitIdx;
      if (hitIdx !== null) {
        const tf = this.tileTransforms[hitIdx];
        this.hoverHighlightMesh.visible = true;
        this.hoverHighlightMesh.position.set(tf.center.x, BOARD_TOP_Y + 0.025, tf.center.z);
        this.hoverHighlightMesh.rotation.z = tf.rotY;
        const scaleX = tf.isCorner ? CORNER_SIZE / TILE_WIDTH : 1;
        this.hoverHighlightMesh.scale.set(scaleX, 1, 1);
        this.renderer.domElement.style.cursor = 'pointer';
      } else {
        this.hoverHighlightMesh.visible = false;
        this.renderer.domElement.style.cursor = 'grab';
      }
      this.wakeRender();
    }
  };

  private pickTileAt(clientX: number, clientY: number): number | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _scratchPointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _scratchPointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_scratchPointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.tileHitMeshes, false);
    if (hits.length > 0 && typeof hits[0].object.userData.spaceIndex === 'number') {
      return hits[0].object.userData.spaceIndex as number;
    }
    return null;
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.setSize(width, height);
    if (!this.lobbyMode && !this.activeDice && !this.activeHop && !this.userHasManualOrbit) {
      this.resetOverviewCamera();
    }
    this.wakeRender();
  }

  private hasActiveMotion(): boolean {
    if (
      this.activeDice ||
      this.diceCharge ||
      this.activeHop ||
      this.cameraGoal ||
      this.cashPopups.length > 0 ||
      this.landingPulse !== null
    ) {
      return true;
    }
    if (!this.isSoftwareGl && (this.lobbyMode || this.activePlayerId !== null)) return true;
    for (const entry of this.plaqueMeshes.values()) {
      if (Math.abs(1 - entry.scale) > 0.004 || Math.abs(entry.velocity) > 0.004) {
        return true;
      }
    }
    for (const data of this.buildingGroups.values()) {
      for (const e of data.entries) {
        if (Math.abs(1 - e.scale) > 0.004 || Math.abs(e.velocity) > 0.004) {
          return true;
        }
      }
    }
    return false;
  }

  private wakeRender(): void {
    if (this.disposed) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame((now) => this.tick(now));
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
      if (this.disposed) return;
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(now: number): void {
    if (this.disposed) return;
    this.renderDirty = false;
    const rawDt = Math.max((now - this.lastTimestamp) / 1000, 0.001);
    this.lastTimestamp = now;
    // Clamp physics spring dt strictly to 0.05s; allow timed dice/hop/camera animations to stay real-time on software WebGL
    const physicsDt = Math.min(rawDt, 0.05);
    const animDt = Math.min(rawDt, 0.25);

    this.updateLobbyOrbit(animDt);
    this.updateCameraGoal(animDt);
    this.updateDiceCharge(animDt);
    this.updateDiceAnimation(animDt);
    this.updateHopAnimation(animDt);
    this.updateActiveTokenIndicator(animDt);
    this.updateLandingPulse(animDt);
    this.updateCashPopups(animDt);
    this.updateBuildingSprings(physicsDt);

    const controlsMoved = this.controls.update();
    this.renderer.render(this.scene, this.camera);

    const shouldContinue = this.hasActiveMotion() || (controlsMoved && !this.isSoftwareGl);

    const done = () => {
      this.renderBusy = false;
      if (this.disposed) return;
      if (shouldContinue || this.renderDirty) {
        this.wakeRender();
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(done);
    } else {
      done();
    }
  }

  private updateLobbyOrbit(dt: number): void {
    if (!this.lobbyMode) return;
    if (!this.isSoftwareGl) {
      this.lobbyOrbitAngle += dt * 0.12;
    }
    const isPortrait = (this.camera.aspect || 1.6) < 0.95;
    const radius = isPortrait ? 30.5 : 23.2;
    const targetX = isPortrait ? 0 : -2.6;
    const targetZ = isPortrait ? 0.4 : 0.6;
    const camY = isPortrait ? 22.0 : 16.8;
    this.camera.position.set(
      targetX + Math.sin(this.lobbyOrbitAngle) * radius,
      camY,
      targetZ + Math.cos(this.lobbyOrbitAngle) * radius,
    );
    this.controls.target.set(targetX, 0.2, targetZ);
    this.camera.lookAt(this.controls.target);
  }

  private updateCameraGoal(dt: number): void {
    if (!this.cameraGoal || this.lobbyMode) return;
    const lambda = 4.5;
    this.camera.position.x = THREE.MathUtils.damp(
      this.camera.position.x,
      this.cameraGoal.position.x,
      lambda,
      dt,
    );
    this.camera.position.y = THREE.MathUtils.damp(
      this.camera.position.y,
      this.cameraGoal.position.y,
      lambda,
      dt,
    );
    this.camera.position.z = THREE.MathUtils.damp(
      this.camera.position.z,
      this.cameraGoal.position.z,
      lambda,
      dt,
    );

    this.controls.target.x = THREE.MathUtils.damp(
      this.controls.target.x,
      this.cameraGoal.target.x,
      lambda,
      dt,
    );
    this.controls.target.y = THREE.MathUtils.damp(
      this.controls.target.y,
      this.cameraGoal.target.y,
      lambda,
      dt,
    );
    this.controls.target.z = THREE.MathUtils.damp(
      this.controls.target.z,
      this.cameraGoal.target.z,
      lambda,
      dt,
    );

    if (
      this.camera.position.distanceToSquared(this.cameraGoal.position) < 0.015 &&
      this.controls.target.distanceToSquared(this.cameraGoal.target) < 0.01
    ) {
      this.cameraGoal = null;
    }
  }

  private updateDiceCharge(dt: number): void {
    const ch = this.diceCharge;
    if (!ch || this.activeDice) return;

    ch.elapsed += dt;
    const p = ch.charge;
    const hoverY = BOARD_TOP_Y + 2.2 + p * 1.15;
    const shakeAmp = 0.04 + p * 0.2;
    const shakeFreq = 16 + p * 26;
    const sep = 0.44 + (1 - p) * 0.14;

    const target1 = ch.anchor
      .clone()
      .addScaledVector(ch.lateralDir, -sep)
      .setY(hoverY + Math.sin(ch.elapsed * shakeFreq) * shakeAmp);
    target1.x += Math.cos(ch.elapsed * shakeFreq * 1.3) * shakeAmp;
    target1.z += Math.sin(ch.elapsed * shakeFreq * 1.1) * shakeAmp;

    const target2 = ch.anchor
      .clone()
      .addScaledVector(ch.lateralDir, sep)
      .setY(hoverY + 0.12 + Math.cos(ch.elapsed * shakeFreq * 1.15) * shakeAmp);
    target2.x += Math.sin(ch.elapsed * shakeFreq * 1.45) * shakeAmp;
    target2.z += Math.cos(ch.elapsed * shakeFreq * 1.25) * shakeAmp;

    const gatherAlpha = 1 - Math.exp(-12 * dt);
    this.die1.position.lerp(target1, gatherAlpha);
    this.die2.position.lerp(target2, gatherAlpha);

    const spinRate = (3.5 + p * 15.0) * dt;
    _scratchQuatA.setFromEuler(
      new THREE.Euler(spinRate * 1.2, spinRate * 0.9, spinRate * 0.75),
    );
    _scratchQuatB.setFromEuler(
      new THREE.Euler(-spinRate * 0.95, spinRate * 1.25, -spinRate * 0.85),
    );
    this.die1.quaternion.premultiply(_scratchQuatA).normalize();
    this.die2.quaternion.premultiply(_scratchQuatB).normalize();

    this.updateDieShadow(this.die1, this.die1Shadow);
    this.updateDieShadow(this.die2, this.die2Shadow);
  }

  private updateDiceAnimation(dt: number): void {
    const anim = this.activeDice;
    if (!anim) return;

    const scaledDt = dt * Math.min(this.speedMultiplier, 1.85);
    anim.elapsed += dt;

    const FLOOR_Y = BOARD_TOP_Y + HALF_DIE;
    const GRAVITY = -26.5;
    const TRAY_BOUND = 4.45;
    const MIN_DIE_SEP = DIE_SIZE * 1.52;
    const MAX_SUBSTEP = 1 / 75;
    const steps = Math.max(1, Math.min(14, Math.ceil(scaledDt / MAX_SUBSTEP)));
    const subDt = scaledDt / steps;

    const [b1, b2] = anim.bodies;
    let bounceSoundCooldown = 0;

    for (let s = 0; s < steps; s++) {
      bounceSoundCooldown = Math.max(0, bounceSoundCooldown - subDt);

      for (const b of anim.bodies) {
        // Gravity + velocity integration
        b.vel.y += GRAVITY * subDt;
        b.pos.addScaledVector(b.vel, subDt);

        // Floor bounce against center felt tray
        if (b.pos.y <= FLOOR_Y) {
          b.pos.y = FLOOR_Y;
          if (b.vel.y < -0.85) {
            const impact = Math.abs(b.vel.y);
            const restitution = 0.43 + (b.bounces === 0 ? 0.06 : 0);
            b.vel.y = impact * restitution;
            b.vel.x *= 0.67;
            b.vel.z *= 0.67;
            b.angVel.multiplyScalar(0.66);
            b.angVel.x += (Math.random() - 0.5) * 2.2;
            b.angVel.z += (Math.random() - 0.5) * 2.2;
            b.bounces += 1;
            if (bounceSoundCooldown <= 0) {
              anim.onBounce?.(Math.min(1, impact / 11));
              bounceSoundCooldown = 0.045;
            }
          } else {
            b.vel.y = 0;
            const slideDamp = Math.exp(-8.5 * subDt);
            b.vel.x *= slideDamp;
            b.vel.z *= slideDamp;
            b.angVel.multiplyScalar(Math.exp(-7.5 * subDt));
          }
        }

        // Tray-boundary containment (keep both dice cleanly inside the felt tray)
        if (Math.abs(b.pos.x) > TRAY_BOUND) {
          b.pos.x = Math.sign(b.pos.x) * TRAY_BOUND;
          b.vel.x = -b.vel.x * 0.48;
          b.angVel.z *= -0.7;
          if (bounceSoundCooldown <= 0 && Math.abs(b.vel.x) > 0.7) {
            anim.onBounce?.(Math.min(0.65, Math.abs(b.vel.x) / 9));
            bounceSoundCooldown = 0.05;
          }
        }
        if (Math.abs(b.pos.z) > TRAY_BOUND) {
          b.pos.z = Math.sign(b.pos.z) * TRAY_BOUND;
          b.vel.z = -b.vel.z * 0.48;
          b.angVel.x *= -0.7;
          if (bounceSoundCooldown <= 0 && Math.abs(b.vel.z) > 0.7) {
            anim.onBounce?.(Math.min(0.65, Math.abs(b.vel.z) / 9));
            bounceSoundCooldown = 0.05;
          }
        }

        // Angular tumble while airborne; smooth settle onto exact target top face after first bounce
        const angSpeed = b.angVel.length();
        const shouldSettle =
          (b.bounces >= 1 && (b.vel.lengthSq() < 7.5 || anim.elapsed > anim.maxDuration * 0.42)) ||
          anim.elapsed > anim.maxDuration * 0.58;

        if (!shouldSettle && angSpeed > 0.01) {
          _scratchVecA.copy(b.angVel).divideScalar(angSpeed);
          _scratchQuatA.setFromAxisAngle(_scratchVecA, angSpeed * subDt);
          b.quat.premultiply(_scratchQuatA).normalize();
        } else {
          // Lock a natural world-Y yaw close to current heading once settling begins
          if (!b.yawLocked) {
            b.yawLocked = true;
            const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(b.quat);
            const naturalYaw = Math.atan2(-fwd.z, fwd.x);
            const yawQuat = new THREE.Quaternion().setFromAxisAngle(
              THREE.Object3D.DEFAULT_UP,
              naturalYaw,
            );
            b.targetQuat
              .copy(yawQuat)
              .multiply(new THREE.Quaternion().setFromEuler(DIE_FACE_ROTATIONS[b.targetValue]));
          }

          // Blend remaining gentle spin down while slerping crisply to exact top (+Y) face
          if (angSpeed > 0.15) {
            _scratchVecA.copy(b.angVel).divideScalar(angSpeed);
            _scratchQuatA.setFromAxisAngle(_scratchVecA, angSpeed * subDt * 0.35);
            b.quat.premultiply(_scratchQuatA).normalize();
          }
          const settleRate = b.pos.y <= FLOOR_Y + 0.02 ? 12.5 : 5.5;
          b.quat.slerp(b.targetQuat, 1 - Math.exp(-settleRate * subDt));
        }
      }

      // Die-to-die elastic separation so the two dice never overlap or clip
      const dx = b2.pos.x - b1.pos.x;
      const dz = b2.pos.z - b1.pos.z;
      const distSq = dx * dx + dz * dz;
      const verticalClose = Math.abs(b2.pos.y - b1.pos.y) < DIE_SIZE * 1.05;
      if (verticalClose && distSq < MIN_DIE_SEP * MIN_DIE_SEP) {
        const dist = Math.sqrt(distSq);
        const nx = dist > 0.001 ? dx / dist : 1;
        const nz = dist > 0.001 ? dz / dist : 0;
        const overlap = (MIN_DIE_SEP - dist) * 0.52;
        b1.pos.x = THREE.MathUtils.clamp(b1.pos.x - nx * overlap, -TRAY_BOUND, TRAY_BOUND);
        b1.pos.z = THREE.MathUtils.clamp(b1.pos.z - nz * overlap, -TRAY_BOUND, TRAY_BOUND);
        b2.pos.x = THREE.MathUtils.clamp(b2.pos.x + nx * overlap, -TRAY_BOUND, TRAY_BOUND);
        b2.pos.z = THREE.MathUtils.clamp(b2.pos.z + nz * overlap, -TRAY_BOUND, TRAY_BOUND);

        const relVx = b2.vel.x - b1.vel.x;
        const relVz = b2.vel.z - b1.vel.z;
        const relNorm = relVx * nx + relVz * nz;
        if (relNorm < 0) {
          const impulse = -0.68 * relNorm;
          b1.vel.x -= nx * impulse;
          b1.vel.z -= nz * impulse;
          b2.vel.x += nx * impulse;
          b2.vel.z += nz * impulse;
          if (bounceSoundCooldown <= 0 && Math.abs(relNorm) > 0.6) {
            anim.onBounce?.(Math.min(0.85, Math.abs(relNorm) / 8));
            bounceSoundCooldown = 0.05;
          }
        }
      }
    }

    // Apply transforms and update dynamic height-responsive shadows
    let allSettled = true;
    for (const b of anim.bodies) {
      b.mesh.position.copy(b.pos);
      b.mesh.quaternion.copy(b.quat);
      this.updateDieShadow(b.mesh, b.shadow);

      const onFloor = b.pos.y <= FLOOR_Y + 0.015;
      const slow = b.vel.lengthSq() < 0.025;
      const aligned = b.quat.angleTo(b.targetQuat) < 0.03;
      b.settled = b.bounces >= 1 && onFloor && slow && aligned;
      if (!b.settled) allSettled = false;
    }

    if (allSettled || anim.elapsed >= anim.maxDuration) {
      for (const b of anim.bodies) {
        b.pos.y = FLOOR_Y;
        b.mesh.position.copy(b.pos);
        b.mesh.quaternion.copy(b.targetQuat);
        this.updateDieShadow(b.mesh, b.shadow);
      }
      const cb = anim.onComplete;
      this.activeDice = null;
      cb();
    }
  }

  private updateCashPopups(dt: number): void {
    for (let i = this.cashPopups.length - 1; i >= 0; i--) {
      const p = this.cashPopups[i];
      p.elapsed += dt;
      const t = Math.min(p.elapsed / p.duration, 1);

      // Float upward with crisp initial pop and gentle final fade
      const easeOut = 1 - Math.pow(1 - t, 3);
      p.sprite.position.y = p.startY + easeOut * 2.3;

      const scalePop = t < 0.16 ? 0.68 + (t / 0.16) * 0.44 : 1.12 - Math.min(0.12, (t - 0.16) * 0.32);
      p.sprite.scale.set(2.65 * scalePop, 0.94 * scalePop, 1);

      p.material.opacity = t < 0.68 ? 1 : Math.max(0, 1 - (t - 0.68) / 0.32);

      if (t >= 1) {
        this.scene.remove(p.sprite);
        p.texture.dispose();
        p.material.dispose();
        this.cashPopups.splice(i, 1);
      }
    }
  }

  private updateHopAnimation(dt: number): void {
    const hop = this.activeHop;
    if (!hop) return;

    const group = this.tokenGroups.get(hop.playerId);
    if (!group) {
      const cb = hop.onComplete;
      this.activeHop = null;
      cb();
      return;
    }

    hop.stepElapsed += dt;
    const t = Math.min(hop.stepElapsed / hop.stepDuration, 1);

    const fromSpace = hop.path[hop.stepIndex];
    const toSpace = hop.path[hop.stepIndex + 1];

    const fromTf = this.tileTransforms[fromSpace];
    const toTf = this.tileTransforms[toSpace];
    _scratchVecA.copy(fromTf.center);
    _scratchVecA.y = BOARD_TOP_Y + 0.01;
    _scratchVecB.copy(toTf.center);
    _scratchVecB.y = BOARD_TOP_Y + 0.01;

    // Parabolic hop arc with subtle squash & landing bounce
    const arcHeight = 0.72;
    group.position.lerpVectors(_scratchVecA, _scratchVecB, t);
    group.position.y += Math.sin(t * Math.PI) * arcHeight;

    // Subtle squash on landing/takeoff
    const squash = t > 0.85 ? 1 - Math.sin(((t - 0.85) / 0.15) * Math.PI) * 0.12 : 1;
    group.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
    group.rotation.y = toTf.rotY;

    // Respect Camera Mode: Steady never moves during AI turns & only gently frames human turns
    // without orbiting sideways; Follow tracks dynamically unless user grabbed OrbitControls.
    const camAction = resolveAutoCameraAction(
      this.cameraMode,
      hop.isHuman,
      this.userHasManualOrbit,
    );
    if (camAction === 'gentle_frame') {
      const baseOverview = this.getResponsiveOverviewPos();
      const desiredPos = new THREE.Vector3(
        group.position.x * 0.25,
        baseOverview.y * 0.88,
        baseOverview.z * 0.88 + group.position.z * 0.18,
      );
      const desiredTarget = new THREE.Vector3(
        group.position.x * 0.28,
        BOARD_TOP_Y + 0.15,
        group.position.z * 0.28 + 0.4,
      );
      this.cameraGoal = { position: desiredPos, target: desiredTarget };
    } else if (camAction === 'follow_orbit') {
      const dir = _scratchVecB.clone().setY(0);
      if (dir.lengthSq() > 0.01) dir.normalize();
      const desiredPos = group.position
        .clone()
        .addScaledVector(dir, 7.5)
        .add(new THREE.Vector3(0, 9.4, 0));
      const desiredTarget = group.position.clone().multiplyScalar(0.7);
      desiredTarget.y = BOARD_TOP_Y + 0.2;
      this.cameraGoal = { position: desiredPos, target: desiredTarget };
    }

    if (t >= 1) {
      hop.onStepTap(hop.stepIndex);
      hop.stepIndex += 1;
      hop.stepElapsed = 0;

      if (hop.stepIndex >= hop.path.length - 1) {
        group.scale.set(1, 1, 1);
        const wasGentleFramed =
          this.cameraMode === 'steady' && hop.isHuman && !this.userHasManualOrbit;
        const cb = hop.onComplete;
        this.activeHop = null;
        this.syncPlayers(this.lastPlayers, true);
        if (wasGentleFramed) {
          // Smoothly relax back to ideal overview angle once the human hop finishes
          this.cameraGoal = {
            position: this.getResponsiveOverviewPos(),
            target: this.overviewTarget.clone(),
          };
        }
        cb();
      }
    }
  }

  private updateActiveTokenIndicator(dt: number): void {
    this.activePulseTime += dt;
    const pulse = 0.5 + 0.5 * Math.sin(this.activePulseTime * 4.2);

    // Gently pulse active token's colored glow ring and keep others steadily glowing
    for (const [id, group] of this.tokenGroups.entries()) {
      const glowRing = group.getObjectByName('playerGlowRing') as THREE.Mesh | undefined;
      if (!glowRing) continue;
      const mat = glowRing.material as THREE.MeshStandardMaterial;
      if (id === this.activePlayerId && !this.lobbyMode) {
        const s = 1 + pulse * 0.14;
        glowRing.scale.set(s, s, 1);
        mat.emissiveIntensity = 1.05 + pulse * 0.95;
      } else {
        glowRing.scale.set(1, 1, 1);
        mat.emissiveIntensity = 0.75;
      }
    }

    if (!this.activePlayerId || this.lobbyMode) {
      this.activeIndicator.visible = false;
      return;
    }

    const activeToken = this.tokenGroups.get(this.activePlayerId);
    if (!activeToken) {
      this.activeIndicator.visible = false;
      return;
    }

    this.activeIndicator.visible = true;
    const bob = Math.sin(this.activePulseTime * 4.6) * 0.14;
    this.activeIndicator.position.set(
      activeToken.position.x,
      activeToken.position.y + 1.46 + bob,
      activeToken.position.z,
    );
    this.activeIndicator.rotation.y = this.activePulseTime * 1.45;

    if (this.festivalVisual) {
      const fPulse = 0.5 + 0.5 * Math.sin(this.activePulseTime * 3.4);
      const rScale = 1 + fPulse * 0.1;
      this.festivalVisual.ring.scale.set(rScale, rScale, 1);
      this.festivalVisual.badge.position.y =
        this.festivalVisual.baseY + Math.sin(this.activePulseTime * 3.1) * 0.12;
    }
  }

  private updateLandingPulse(dt: number): void {
    const lp = this.landingPulse;
    if (!lp) return;

    lp.elapsed += dt;
    const t = Math.min(lp.elapsed / lp.duration, 1);
    const wave = Math.sin(t * Math.PI);
    lp.mat.opacity = wave * 0.65;
    const s = 0.96 + Math.sin(t * Math.PI * 0.5) * 0.08;
    lp.mesh.scale.set(s, s, 1);

    if (t >= 1) {
      this.scene.remove(lp.mesh);
      lp.mesh.geometry.dispose();
      lp.mat.dispose();
      this.landingPulse = null;
    }
  }

  private updateBuildingSprings(dt: number): void {
    const stiffness = 220;
    const damping = 16;

    // Pop-in spring for newly purchased ownership plaques & 3D ownership miniatures
    for (const entry of this.plaqueMeshes.values()) {
      if (Math.abs(1 - entry.scale) < 0.002 && Math.abs(entry.velocity) < 0.002) {
        entry.scale = 1;
        entry.velocity = 0;
        entry.plaque.scale.set(1, 1, 1);
        entry.markerGroup.scale.set(1, 1, 1);
        continue;
      }
      const force = (1 - entry.scale) * 260;
      entry.velocity = (entry.velocity + force * dt) * Math.exp(-15 * dt);
      entry.scale = Math.max(0.05, entry.scale + entry.velocity * dt);
      entry.plaque.scale.set(entry.scale, entry.scale, entry.scale);
      entry.markerGroup.scale.set(entry.scale, entry.scale, entry.scale);
    }

    for (const data of this.buildingGroups.values()) {
      for (const e of data.entries) {
        if (Math.abs(1 - e.scale) < 0.002 && Math.abs(e.velocity) < 0.002) {
          e.scale = 1;
          e.velocity = 0;
          e.group.scale.set(1, 1, 1);
          continue;
        }
        const force = (1 - e.scale) * stiffness;
        e.velocity = (e.velocity + force * dt) * Math.exp(-damping * dt);
        e.scale = Math.max(0.01, e.scale + e.velocity * dt);
        e.group.scale.set(e.scale, e.scale, e.scale);
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('webglcontextlost', this.onContextLost);

    this.controls.dispose();
    this.modeTileMats.clear();
    this.centerTrayMat = null;
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        const disposeMat = (m: THREE.Material) => {
          const std = m as THREE.MeshStandardMaterial;
          std.map?.dispose();
          m.dispose();
        };
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach(disposeMat);
        } else if (mesh.material) {
          disposeMat(mesh.material);
        }
      }
    });
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
