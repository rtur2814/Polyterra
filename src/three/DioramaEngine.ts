import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { TRIBES } from '../game/data';
import { canUnitAct } from '../game/engine';
import { GameState, TribeId, VisualEvent } from '../game/types';
import {
  buildCityModel,
  buildImprovementModel,
  buildUnitModel,
  getMat,
} from './models';

export interface ProjectedCityBadge {
  cityId: string;
  name: string;
  level: number;
  population: number;
  populationTarget: number;
  hasWall: boolean;
  isCapital: boolean;
  accentHex: string;
  ownerId: string;
  screenX: number;
  screenY: number;
  visible: boolean;
}

export interface ProjectedUnitBadge {
  unitId: string;
  tileIndex: number;
  hp: number;
  maxHp: number;
  isVeteran: boolean;
  canAct: boolean;
  accentHex: string;
  ownerId: string;
  screenX: number;
  screenY: number;
  visible: boolean;
}

export interface ProjectedFloatText {
  id: number;
  text: string;
  color: string;
  screenX: number;
  screenY: number;
  alpha: number;
}

export interface DioramaCallbacks {
  onTileClick: (tileIndex: number) => void;
  onTileHover: (tileIndex: number | null) => void;
  onProjections: (
    cities: ProjectedCityBadge[],
    units: ProjectedUnitBadge[],
    floats: ProjectedFloatText[],
  ) => void;
}

interface ActiveUnitAnim {
  unitId: string;
  from: THREE.Vector3;
  to: THREE.Vector3;
  elapsed: number;
  duration: number;
  arcHeight: number;
}

interface ProjectileAnim {
  mesh: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  elapsed: number;
  duration: number;
}

interface FloatingWorldLabel {
  id: number;
  text: string;
  color: string;
  pos: THREE.Vector3;
  elapsed: number;
  duration: number;
}

// Reusable math objects (Zero GC inside render loop)
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _euler = new THREE.Euler();
const _proj = new THREE.Vector3();
const _rayHit = new THREE.Vector3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.62);

const TILE_SIZE = 1.0;

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class DioramaEngine {
  private container: HTMLDivElement;
  private callbacks: DioramaCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private keyLight: THREE.DirectionalLight;

  // Endless sunlit cerulean ocean plane stretching smoothly to the horizon
  private endlessSeaMesh: THREE.Mesh;
  private skyCloudsGroup = new THREE.Group();

  // Scene groups
  private titleGroup = new THREE.Group();
  private worldGroup = new THREE.Group();
  private dynamicGroup = new THREE.Group();
  private highlightGroup = new THREE.Group();
  private fxGroup = new THREE.Group();

  // Instanced meshes for high performance (11x11 up to 90x90)
  // Cover-art strata: stepped rocky cliffs + outcrops + warm earth rim + seamless turf + glowing reef foam + 2-tier pines/palms/blossoms + multi-peak alpine snow mountains + sculpted resources + volumetric clouds
  private cliffMesh: THREE.InstancedMesh | null = null;
  private cliffOutcropMesh: THREE.InstancedMesh | null = null;
  private soilRimMesh: THREE.InstancedMesh | null = null;
  private landMesh: THREE.InstancedMesh | null = null;
  private waterMesh: THREE.InstancedMesh | null = null;
  private shoreFoamMesh: THREE.InstancedMesh | null = null;
  private mountainMesh: THREE.InstancedMesh | null = null;
  private mountainSnowMesh: THREE.InstancedMesh | null = null;
  private forestTrunkMesh: THREE.InstancedMesh | null = null;
  private forestPineCrownMesh: THREE.InstancedMesh | null = null;
  private forestBlossomCrownMesh: THREE.InstancedMesh | null = null;
  private meadowDetailMesh: THREE.InstancedMesh | null = null;
  private fruitBerryMesh: THREE.InstancedMesh | null = null;
  private cropMesh: THREE.InstancedMesh | null = null;
  private oreMesh: THREE.InstancedMesh | null = null;
  private wildlifeMesh: THREE.InstancedMesh | null = null;
  private waterRippleMesh: THREE.InstancedMesh | null = null;
  private roadMesh: THREE.InstancedMesh | null = null;
  private borderMesh: THREE.InstancedMesh | null = null;
  private cloudMesh: THREE.InstancedMesh | null = null;

  // Dynamic model registries
  private unitMeshes = new Map<string, THREE.Group>();
  private cityMeshes = new Map<string, THREE.Group>();
  private improvementMeshes = new Map<number, THREE.Group>();
  private windmillBlades: THREE.Object3D[] = [];
  private landmarkCrystals: THREE.Object3D[] = [];
  private navalUnitEntries: {
    unitId: string;
    mesh: THREE.Group;
    baseY: number;
    phase: number;
  }[] = [];

  // Highlight instanced overlays
  private moveHighlightMesh: THREE.InstancedMesh;
  private attackHighlightMesh: THREE.InstancedMesh;
  private selectedTileRing: THREE.Mesh;
  private hoverTileRing: THREE.Mesh;
  private ownerCityBeacon: THREE.Group;
  private ownerCityHalo: THREE.Mesh;
  private ownerCityDiamond: THREE.Mesh;
  private cityTerritoryMesh: THREE.InstancedMesh;
  private cityTetherDots: THREE.InstancedMesh;
  private hoverPathDots: THREE.InstancedMesh;
  private highlightedCityId: string | null = null;

  // Camera state (locked isometric view with damped pan & zoom)
  private panTarget = new THREE.Vector3(0, 0, 0);
  private panCurrent = new THREE.Vector3(0, 0, 0);
  private zoomTarget = 1.0;
  private zoomCurrent = 1.0;
  private baseFrustum = 14;
  private worldSize = 14;

  // Interaction state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private isDragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragMoved = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private keysHeld = new Set<string>();
  private lastHoveredTile: number | null = null;
  private lastHoverCheck = 0;

  // Game snapshot + animation state
  private state: GameState | null = null;
  private isTitleMode = true;
  private unitAnims: ActiveUnitAnim[] = [];
  private projectiles: ProjectileAnim[] = [];
  private floatLabels: FloatingWorldLabel[] = [];
  private processedEventIds = new Set<number>();

  // Loop & lifecycle
  private startTimeMs = performance.now();
  private lastFrameMs = performance.now();
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private frameId = 0;
  private disposed = false;
  private lastProjectionTime = 0;

  constructor(container: HTMLDivElement, callbacks: DioramaCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const aspect = width / height;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    // Rich sunlit cerulean sky-to-sea horizon
    const skyHex = 0x1eb8f0;
    this.scene.background = new THREE.Color(skyHex);
    this.scene.fog = new THREE.Fog(skyHex, 60, 170);

    // Mandatory studio environment reflections (RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Locked Isometric Orthographic Camera
    this.camera = new THREE.OrthographicCamera(
      (-this.baseFrustum * aspect) / 2,
      (this.baseFrustum * aspect) / 2,
      this.baseFrustum / 2,
      -this.baseFrustum / 2,
      -80,
      240,
    );
    this.updateCameraTransform();

    // Rich Balanced Cross-Directional Sunlit Lighting Rig (vibrant color without washout):
    const hemi = new THREE.HemisphereLight(0xdff6ff, 0x1d5f8a, 0.64);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfff1c9, 1.65);
    this.keyLight.position.set(-22, 34, 14);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 96;
    const sd = 20;
    this.keyLight.shadow.camera.left = -sd;
    this.keyLight.shadow.camera.right = sd;
    this.keyLight.shadow.camera.top = sd;
    this.keyLight.shadow.camera.bottom = -sd;
    this.keyLight.shadow.bias = -0.00045;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // Vivid turquoise-azure back-right bounce fill for luminous shadows
    const rimLight = new THREE.DirectionalLight(0x56d8ff, 0.44);
    rimLight.position.set(20, 14, -22);
    this.scene.add(rimLight);

    // Continuous Endless Vibrant Cerulean Ocean Backdrop
    const seaGeo = new THREE.PlaneGeometry(420, 420);
    seaGeo.rotateX(-Math.PI / 2);
    const seaMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.28,
      metalness: 0.08,
      flatShading: true,
    });
    this.endlessSeaMesh = new THREE.Mesh(seaGeo, seaMat);
    this.endlessSeaMesh.position.set(0, 0.02, 0);
    this.endlessSeaMesh.receiveShadow = true;
    this.scene.add(this.endlessSeaMesh);

    this.scene.add(this.skyCloudsGroup);
    this.scene.add(this.titleGroup);
    this.scene.add(this.worldGroup);
    this.scene.add(this.dynamicGroup);
    this.scene.add(this.highlightGroup);
    this.scene.add(this.fxGroup);

    // Selection & Tactical Highlight Rings
    const ringGeo = new THREE.RingGeometry(0.32, 0.45, 4);
    ringGeo.rotateX(-Math.PI / 2);
    ringGeo.rotateY(Math.PI / 4);

    const moveMat = new THREE.MeshBasicMaterial({
      color: 0x14b8a6,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.moveHighlightMesh = new THREE.InstancedMesh(ringGeo, moveMat, 128);
    this.moveHighlightMesh.count = 0;
    this.moveHighlightMesh.frustumCulled = false;
    this.highlightGroup.add(this.moveHighlightMesh);

    const atkMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    this.attackHighlightMesh = new THREE.InstancedMesh(ringGeo, atkMat, 64);
    this.attackHighlightMesh.count = 0;
    this.attackHighlightMesh.frustumCulled = false;
    this.highlightGroup.add(this.attackHighlightMesh);

    const selGeo = new THREE.RingGeometry(0.42, 0.52, 4);
    selGeo.rotateX(-Math.PI / 2);
    selGeo.rotateY(Math.PI / 4);
    this.selectedTileRing = new THREE.Mesh(
      selGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      }),
    );
    this.selectedTileRing.visible = false;
    this.highlightGroup.add(this.selectedTileRing);

    this.hoverTileRing = new THREE.Mesh(
      selGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.68,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      }),
    );
    this.hoverTileRing.visible = false;
    this.highlightGroup.add(this.hoverTileRing);

    // Respective Village/City Owner Highlight (Territory tint + Pulsing Castle Beacon + Tether Arc)
    const territoryGeo = new THREE.PlaneGeometry(0.95, 0.95);
    territoryGeo.rotateX(-Math.PI / 2);
    const territoryMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.cityTerritoryMesh = new THREE.InstancedMesh(
      territoryGeo,
      territoryMat,
      36,
    );
    this.cityTerritoryMesh.count = 0;
    this.cityTerritoryMesh.frustumCulled = false;
    this.highlightGroup.add(this.cityTerritoryMesh);

    this.ownerCityBeacon = new THREE.Group();
    const cityHaloGeo = new THREE.RingGeometry(0.47, 0.62, 4);
    cityHaloGeo.rotateX(-Math.PI / 2);
    cityHaloGeo.rotateY(Math.PI / 4);
    this.ownerCityHalo = new THREE.Mesh(
      cityHaloGeo,
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -5,
      }),
    );
    this.ownerCityBeacon.add(this.ownerCityHalo);

    const pillarGeo = new THREE.BoxGeometry(0.06, 0.44, 0.06);
    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.85,
    });
    for (const [cx, cz] of [
      [-0.44, -0.44],
      [0.44, -0.44],
      [-0.44, 0.44],
      [0.44, 0.44],
    ]) {
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(cx, 0.22, cz);
      this.ownerCityBeacon.add(p);
    }

    this.ownerCityDiamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
    );
    this.ownerCityDiamond.position.set(0, 1.85, 0);
    this.ownerCityBeacon.add(this.ownerCityDiamond);
    this.ownerCityBeacon.visible = false;
    this.highlightGroup.add(this.ownerCityBeacon);

    const dotGeo = new THREE.OctahedronGeometry(0.075, 0);
    const dotMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.92,
    });
    this.cityTetherDots = new THREE.InstancedMesh(dotGeo, dotMat, 16);
    this.cityTetherDots.count = 0;
    this.cityTetherDots.frustumCulled = false;
    this.highlightGroup.add(this.cityTetherDots);

    const pathDotMat = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.94,
    });
    this.hoverPathDots = new THREE.InstancedMesh(dotGeo, pathDotMat, 14);
    this.hoverPathDots.count = 0;
    this.hoverPathDots.frustumCulled = false;
    this.highlightGroup.add(this.hoverPathDots);

    this.buildAmbientSkyClouds();
    this.buildTitleDiorama();
    this.bindEvents();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.startLoop();
  }

  private buildAmbientSkyClouds(): void {
    const cloudMat = getMat(0xffffff, 0.86, 0.0);
    const spots: [number, number, number, number][] = [
      [-10, 4.8, -8, 1.2],
      [9, 5.2, -10, 1.05],
      [-12, 4.4, 6, 0.9],
      [12, 4.9, 5, 1.15],
      [0, 5.6, -13, 1.3],
    ];
    for (const [cx, cy, cz, sc] of spots) {
      const cg = new THREE.Group();
      const p1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68 * sc, 0), cloudMat);
      const p2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48 * sc, 0), cloudMat);
      p2.position.set(0.5 * sc, -0.08, 0.14);
      const p3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.44 * sc, 0), cloudMat);
      p3.position.set(-0.46 * sc, -0.1, -0.1);
      const p4 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36 * sc, 0), cloudMat);
      p4.position.set(0.12 * sc, -0.06, -0.34 * sc);
      p1.scale.y = 0.68;
      p2.scale.y = 0.66;
      p3.scale.y = 0.66;
      p4.scale.y = 0.62;
      cg.add(p1, p2, p3, p4);
      cg.position.set(cx, cy, cz);
      this.skyCloudsGroup.add(cg);
    }
  }

  /**
   * Live 3D Title Island built directly from the Tech Tree Cover Artwork:
   * Stepped limestone cliffs, glowing turquoise reef & foam halo, walled blue-roof citadel,
   * cherry blossom grove, dense 2-tier evergreens, tall snowy alpine peaks, golden desert with palms,
   * patchwork wheat farm, spinning cloth-sail windmill, twin-sail boats, and mossy Colossus Giant!
   */
  private buildTitleDiorama(): void {
    const islandSize = 9;
    const half = (islandSize - 1) / 2;
    const reefGeo = new THREE.BoxGeometry(1.02, 0.14, 1.02);
    const foamGeo = new THREE.BoxGeometry(1.22, 0.035, 1.22);
    const cliffGeo = new THREE.BoxGeometry(1.005, 0.66, 1.005);
    const rimGeo = new THREE.BoxGeometry(1.01, 0.09, 1.01);
    const turfGeo = new THREE.BoxGeometry(1.008, 0.14, 1.008);

    const reefMat = getMat(0x16e0ea, 0.24, 0.08);
    const foamMat = getMat(0xaef7fc, 0.35, 0.02);
    const cliffMat = getMat(0xbac5d0, 0.86, 0.04);
    const cliffShadeMat = getMat(0xa0aebc, 0.88, 0.04);
    const iceCliffMat = getMat(0x94d2f5, 0.72, 0.08);
    const sandCliffMat = getMat(0xd4a35d, 0.86, 0.04);
    const soilMat = getMat(0xa67c52, 0.9, 0.02);
    const grassMat = getMat(TRIBES.solari.fieldColor, 0.8, 0.02);
    const snowFieldMat = getMat(TRIBES.nordmark.fieldColor, 0.74, 0.04);
    const sandMat = getMat(TRIBES.aurelian.fieldColor, 0.82, 0.02);
    const pineMat = getMat(TRIBES.solari.forestColor, 0.78, 0.03);
    const pineLightMat = getMat(0x3ca832, 0.78, 0.03);
    const blossomMat = getMat(0xf9a8cc, 0.78, 0.02);
    const blossomSoftMat = getMat(0xfce7f3, 0.78, 0.02);
    const trunkMat = getMat(0x7c4e24, 0.88, 0.02);
    const mtMat = getMat(0x8898a8, 0.84, 0.05);
    const snowMat = getMat(0xffffff, 0.64, 0.03);

    const isLandCell = (x: number, y: number) => {
      const wx = x - half;
      const wz = y - half;
      return Math.hypot(wx, wz) <= 2.95;
    };

    for (let y = 0; y < islandSize; y++) {
      for (let x = 0; x < islandSize; x++) {
        const wx = x - half;
        const wz = y - half;
        const dist = Math.hypot(wx, wz);

        if (dist > 3.95) continue;
        if (dist > 2.95) {
          const reef = new THREE.Mesh(reefGeo, reefMat);
          reef.position.set(wx, 0.07, wz);
          reef.receiveShadow = true;
          this.titleGroup.add(reef);
          continue;
        }

        const isSnow = wx >= 0.4 && wz <= -1.2;
        const isDesert = wx >= 1.2 && wz >= 0.2;

        // Glowing coastal shoreline foam around island perimeter
        const touchesSea =
          !isLandCell(x - 1, y) ||
          !isLandCell(x + 1, y) ||
          !isLandCell(x, y - 1) ||
          !isLandCell(x, y + 1);
        if (touchesSea) {
          const foam = new THREE.Mesh(foamGeo, foamMat);
          foam.position.set(wx, 0.145, wz);
          foam.receiveShadow = true;
          this.titleGroup.add(foam);
        }

        // Tall stepped rocky cliff pillar
        const cliff = new THREE.Mesh(
          cliffGeo,
          isSnow
            ? iceCliffMat
            : isDesert
              ? sandCliffMat
              : (x + y) % 2 === 0
                ? cliffMat
                : cliffShadeMat,
        );
        cliff.position.set(wx, 0.21, wz);
        cliff.castShadow = true;
        cliff.receiveShadow = true;
        this.titleGroup.add(cliff);

        // Warm earth/sand rim right under grass cap
        if (!isSnow) {
          const rim = new THREE.Mesh(rimGeo, isDesert ? sandCliffMat : soilMat);
          rim.position.set(wx, 0.56, wz);
          rim.receiveShadow = true;
          this.titleGroup.add(rim);
        }

        // Sunlit grass / snow / desert top cap
        const turf = new THREE.Mesh(
          turfGeo,
          isSnow ? snowFieldMat : isDesert ? sandMat : grassMat,
        );
        turf.position.set(wx, 0.65, wz);
        turf.castShadow = true;
        turf.receiveShadow = true;
        this.titleGroup.add(turf);

        // Tall dramatic alpine snow mountains in the back-right corner
        if ((x === 4 && y === 2) || (x === 5 && y === 2) || (x === 5 && y === 3)) {
          const hScale = x === 4 && y === 2 ? 1.25 : 0.92;
          const mt = new THREE.Mesh(
            new THREE.ConeGeometry(0.5 * hScale, 1.32 * hScale, 6),
            mtMat,
          );
          mt.position.set(wx, 0.72 + 0.64 * hScale, wz);
          mt.castShadow = true;
          this.titleGroup.add(mt);
          const snow = new THREE.Mesh(
            new THREE.ConeGeometry(0.24 * hScale, 0.56 * hScale, 6),
            snowMat,
          );
          snow.position.set(wx, 0.72 + 1.05 * hScale, wz);
          this.titleGroup.add(snow);
        } else if ((x === 2 && y === 3) || (x === 3 && y === 2)) {
          // Cherry blossom grove
          for (const [ox, oz, s, pink] of [
            [-0.22, -0.18, 1.0, true],
            [0.2, 0.14, 0.88, false],
            [-0.04, 0.22, 0.92, true],
          ] as [number, number, number, boolean][]) {
            const tr = new THREE.Mesh(
              new THREE.CylinderGeometry(0.04, 0.06, 0.24, 5),
              trunkMat,
            );
            tr.position.set(wx + ox, 0.82, wz + oz);
            this.titleGroup.add(tr);
            const bl = new THREE.Mesh(
              new THREE.DodecahedronGeometry(0.24 * s, 0),
              pink ? blossomMat : blossomSoftMat,
            );
            bl.position.set(wx + ox, 1.06, wz + oz);
            bl.castShadow = true;
            this.titleGroup.add(bl);
          }
        } else if ((x === 2 && y === 5) || (x === 3 && y === 5) || (x === 2 && y === 4)) {
          // Dense 2-tier spruce forest
          for (const [ox, oz, s] of [
            [-0.22, -0.2, 1.04],
            [0.2, -0.12, 0.88],
            [-0.18, 0.2, 0.9],
            [0.18, 0.22, 0.96],
          ]) {
            const tr = new THREE.Mesh(
              new THREE.CylinderGeometry(0.036, 0.055, 0.2, 5),
              trunkMat,
            );
            tr.position.set(wx + ox, 0.8, wz + oz);
            this.titleGroup.add(tr);
            const low = new THREE.Mesh(
              new THREE.ConeGeometry(0.2 * s, 0.36 * s, 6),
              pineMat,
            );
            low.position.set(wx + ox, 0.98 + 0.05 * s, wz + oz);
            low.castShadow = true;
            this.titleGroup.add(low);
            const top = new THREE.Mesh(
              new THREE.ConeGeometry(0.14 * s, 0.3 * s, 6),
              pineLightMat,
            );
            top.position.set(wx + ox, 1.18 + 0.08 * s, wz + oz);
            top.castShadow = true;
            this.titleGroup.add(top);
          }
        } else if (isDesert && (x === 6 && y === 5)) {
          // Cute desert oasis palm trees
          for (const [ox, oz] of [
            [-0.18, -0.14],
            [0.2, 0.16],
          ]) {
            const tr = new THREE.Mesh(
              new THREE.CylinderGeometry(0.032, 0.05, 0.42, 5),
              trunkMat,
            );
            tr.position.set(wx + ox, 0.92, wz + oz);
            tr.rotation.z = 0.12;
            this.titleGroup.add(tr);
            for (let f = 0; f < 4; f++) {
              const frond = new THREE.Mesh(
                new THREE.BoxGeometry(0.28, 0.035, 0.09),
                pineLightMat,
              );
              const ang = (f * Math.PI) / 2 + 0.4;
              frond.position.set(
                wx + ox + Math.cos(ang) * 0.11,
                1.12,
                wz + oz + Math.sin(ang) * 0.11,
              );
              frond.rotation.y = -ang;
              frond.rotation.z = -0.3;
              this.titleGroup.add(frond);
            }
          }
        }
      }
    }

    // Center Walled Blue-Roof Medieval Citadel (Cover-Art Hero!)
    const demoCity = buildCityModel(
      {
        id: 'demo',
        name: 'Solara',
        ownerId: 'player',
        tileIndex: 0,
        x: 0,
        y: 0,
        level: 4,
        population: 2,
        populationTarget: 5,
        hasWall: true,
        hasWorkshop: true,
        borderRadius: 1,
        isCapital: true,
        founderTribe: 'solari',
      },
      'solari',
    );
    demoCity.position.set(0, 0.72, 0);
    this.titleGroup.add(demoCity);

    // Patchwork Wheat & Veggie Farm + Spinning Windmill
    const demoFarm = buildImprovementModel('farm');
    demoFarm.position.set(0, 0.72, 1);
    this.titleGroup.add(demoFarm);

    const demoMill = buildImprovementModel('windmill');
    demoMill.position.set(1, 0.72, 1);
    this.titleGroup.add(demoMill);

    // Iconic Mossy Stone Colossus Giant standing tall on the eastern shore!
    const demoGiant = buildUnitModel('giant', 'solari', false);
    demoGiant.position.set(3.25, 0.16, -1.65);
    demoGiant.scale.setScalar(1.38);
    demoGiant.rotation.y = -Math.PI * 0.18;
    this.titleGroup.add(demoGiant);

    // Twin-Sail Wooden Boats gliding on the glowing turquoise reef
    const boat1 = buildUnitModel('boat', 'solari', false);
    boat1.position.set(-2.65, 0.14, 2.35);
    boat1.rotation.y = Math.PI * 0.35;
    this.titleGroup.add(boat1);

    const boat2 = buildUnitModel('boat', 'aurelian', false);
    boat2.position.set(2.85, 0.14, 2.15);
    boat2.rotation.y = -Math.PI * 0.25;
    this.titleGroup.add(boat2);

    const boat3 = buildUnitModel('battleship', 'thalassa', false);
    boat3.position.set(-3.3, 0.14, 0.65);
    boat3.rotation.y = Math.PI * 0.22;
    this.titleGroup.add(boat3);

    // Tiny satellite islet in the foreground (just like the cover art!)
    const miniIsletPos: [number, number][] = [
      [-3.3, 3.1],
      [1.2, 3.6],
    ];
    for (const [ix, iz] of miniIsletPos) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.03, 0.92), foamMat);
      f.position.set(ix, 0.11, iz);
      this.titleGroup.add(f);
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.36, 0.7), cliffMat);
      c.position.set(ix, 0.16, iz);
      c.castShadow = true;
      this.titleGroup.add(c);
      const g = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.1, 0.72), grassMat);
      g.position.set(ix, 0.38, iz);
      this.titleGroup.add(g);
    }
  }

  public setTitleMode(active: boolean): void {
    this.isTitleMode = active;
    this.titleGroup.visible = active;
    this.worldGroup.visible = !active;
    this.dynamicGroup.visible = !active;
    this.highlightGroup.visible = !active;
    if (active) {
      for (const p of this.projectiles) {
        this.fxGroup.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
      }
      this.projectiles = [];
      this.unitAnims = [];
      this.floatLabels = [];
      this.panTarget.set(0, 0, 0);
      this.panCurrent.set(0, 0, 0);
      this.zoomTarget = 1.15;
      this.zoomCurrent = 1.15;
      this.baseFrustum = 12.6;
      this.updateCameraProjection();
      this.callbacks.onProjections([], [], []);
    } else {
      this.baseFrustum = 13.5;
      this.updateCameraProjection();
    }
  }

  private tileSurfaceY(terrain: string): number {
    if (terrain === 'deep_water') return 0.1;
    if (terrain === 'shallow_water') return 0.16;
    return 0.69; // Top of stepped rocky cliff + earth rim + sunlit turf cap!
  }

  public focusTile(x: number, y: number, immediate = false): void {
    const half = (this.worldSize - 1) / 2;
    this.panTarget.set((x - half) * TILE_SIZE, 0, (y - half) * TILE_SIZE);
    if (immediate) {
      this.panCurrent.copy(this.panTarget);
    }
  }

  public adjustZoom(deltaFactor: number): void {
    this.zoomTarget = THREE.MathUtils.clamp(
      this.zoomTarget * deltaFactor,
      0.38,
      2.6,
    );
  }

  public setHighlights(
    selectedTile: number | null,
    moveTiles: number[],
    attackTiles: number[],
    highlightedCityId: string | null = null,
    tetherFromTile: number | null = null,
    hoveredTile: number | null = null,
  ): void {
    this.highlightedCityId = highlightedCityId;

    if (selectedTile !== null && this.state) {
      const t = this.state.tiles[selectedTile];
      if (t) {
        const half = (this.worldSize - 1) / 2;
        this.selectedTileRing.position.set(
          t.x - half,
          this.tileSurfaceY(t.terrain) + 0.03,
          t.y - half,
        );
        this.selectedTileRing.visible = true;
      }
    } else {
      this.selectedTileRing.visible = false;
    }

    // Highlight respective village/city that the interacted tile belongs to
    const ownerCity =
      highlightedCityId && this.state
        ? this.state.cities[highlightedCityId]
        : null;
    if (ownerCity && this.state) {
      const half = (this.worldSize - 1) / 2;
      const explored = this.state.tribes[this.state.humanTribeId].explored;
      const tribeDef = TRIBES[this.state.tribes[ownerCity.ownerId].tribeId];
      const cityX = ownerCity.x - half;
      const cityZ = ownerCity.y - half;
      const cityY = this.tileSurfaceY(
        this.state.tiles[ownerCity.tileIndex].terrain,
      );

      this.ownerCityBeacon.position.set(cityX, cityY + 0.035, cityZ);
      this.ownerCityBeacon.visible = true;
      (this.ownerCityHalo.material as THREE.MeshBasicMaterial).color.set(
        tribeDef.accentHex,
      );

      // Illuminate all explored tiles belonging to this city/village
      let tCount = 0;
      _color.set(tribeDef.accentHex);
      for (const tile of this.state.tiles) {
        if (tile.ownerCityId !== ownerCity.id || !explored[tile.index]) continue;
        if (tCount >= 36) break;
        _pos.set(
          tile.x - half,
          this.tileSurfaceY(tile.terrain) + 0.015,
          tile.y - half,
        );
        _quat.identity();
        _scale.set(1, 1, 1);
        _mat4.compose(_pos, _quat, _scale);
        this.cityTerritoryMesh.setMatrixAt(tCount, _mat4);
        this.cityTerritoryMesh.setColorAt(tCount, _color);
        tCount++;
      }
      this.cityTerritoryMesh.count = tCount;
      this.cityTerritoryMesh.instanceMatrix.needsUpdate = true;
      if (this.cityTerritoryMesh.instanceColor) {
        this.cityTerritoryMesh.instanceColor.needsUpdate = true;
      }

      // Draw graceful arc of glowing markers from interacted child tile to its parent city
      const srcIdx = tetherFromTile ?? selectedTile;
      const srcTile = srcIdx !== null ? this.state.tiles[srcIdx] : null;
      if (
        srcTile &&
        srcTile.index !== ownerCity.tileIndex &&
        srcTile.ownerCityId === ownerCity.id
      ) {
        const sx = srcTile.x - half;
        const sz = srcTile.y - half;
        const sy = this.tileSurfaceY(srcTile.terrain) + 0.16;
        const ey = cityY + 0.48;
        const dotCount = 9;
        for (let i = 0; i < dotCount; i++) {
          const u = (i + 1) / (dotCount + 1);
          const lx = THREE.MathUtils.lerp(sx, cityX, u);
          const lz = THREE.MathUtils.lerp(sz, cityZ, u);
          const ly =
            THREE.MathUtils.lerp(sy, ey, u) + Math.sin(u * Math.PI) * 0.62;
          const sc = 0.72 + Math.sin(u * Math.PI) * 0.45;
          _pos.set(lx, ly, lz);
          _quat.identity();
          _scale.setScalar(sc);
          _mat4.compose(_pos, _quat, _scale);
          this.cityTetherDots.setMatrixAt(i, _mat4);
        }
        this.cityTetherDots.count = dotCount;
        this.cityTetherDots.instanceMatrix.needsUpdate = true;
      } else {
        this.cityTetherDots.count = 0;
      }
    } else {
      this.ownerCityBeacon.visible = false;
      this.cityTerritoryMesh.count = 0;
      this.cityTetherDots.count = 0;
    }

    const mCount = Math.min(moveTiles.length, 128);
    this.moveHighlightMesh.count = mCount;
    if (this.state) {
      const half = (this.worldSize - 1) / 2;
      for (let i = 0; i < mCount; i++) {
        const t = this.state.tiles[moveTiles[i]];
        _pos.set(t.x - half, this.tileSurfaceY(t.terrain) + 0.028, t.y - half);
        _quat.identity();
        _scale.set(1, 1, 1);
        _mat4.compose(_pos, _quat, _scale);
        this.moveHighlightMesh.setMatrixAt(i, _mat4);
      }
      this.moveHighlightMesh.instanceMatrix.needsUpdate = true;
    }

    // 3D Hover Movement Path Preview (graceful glowing teal stepping-stone arc from selected unit to hovered destination)
    if (
      this.state &&
      selectedTile !== null &&
      hoveredTile !== null &&
      hoveredTile !== selectedTile &&
      moveTiles.includes(hoveredTile)
    ) {
      const fromT = this.state.tiles[selectedTile];
      const toT = this.state.tiles[hoveredTile];
      if (fromT && toT) {
        const half = (this.worldSize - 1) / 2;
        const sx = fromT.x - half;
        const sz = fromT.y - half;
        const ex = toT.x - half;
        const ez = toT.y - half;
        const sy = this.tileSurfaceY(fromT.terrain) + 0.16;
        const ey = this.tileSurfaceY(toT.terrain) + 0.16;
        const dist = Math.hypot(ex - sx, ez - sz);
        const dotCount = Math.min(12, Math.max(5, Math.round(dist * 3.5)));
        const arcH = Math.min(0.75, 0.24 + dist * 0.14);
        for (let i = 0; i < dotCount; i++) {
          const u = (i + 1) / (dotCount + 1);
          const lx = THREE.MathUtils.lerp(sx, ex, u);
          const lz = THREE.MathUtils.lerp(sz, ez, u);
          const ly =
            THREE.MathUtils.lerp(sy, ey, u) + Math.sin(u * Math.PI) * arcH;
          const sc = 0.72 + Math.sin(u * Math.PI) * 0.42;
          _pos.set(lx, ly, lz);
          _quat.identity();
          _scale.setScalar(sc);
          _mat4.compose(_pos, _quat, _scale);
          this.hoverPathDots.setMatrixAt(i, _mat4);
        }
        this.hoverPathDots.count = dotCount;
        this.hoverPathDots.instanceMatrix.needsUpdate = true;
      } else {
        this.hoverPathDots.count = 0;
      }
    } else {
      this.hoverPathDots.count = 0;
    }

    const aCount = Math.min(attackTiles.length, 64);
    this.attackHighlightMesh.count = aCount;
    if (this.state) {
      const half = (this.worldSize - 1) / 2;
      for (let i = 0; i < aCount; i++) {
        const t = this.state.tiles[attackTiles[i]];
        _pos.set(t.x - half, this.tileSurfaceY(t.terrain) + 0.034, t.y - half);
        _quat.identity();
        _scale.set(1.06, 1, 1.06);
        _mat4.compose(_pos, _quat, _scale);
        this.attackHighlightMesh.setMatrixAt(i, _mat4);
      }
      this.attackHighlightMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public syncState(state: GameState, isNewMatch = false): void {
    this.state = state;
    this.worldSize = state.size;
    this.setTitleMode(false);

    if (isNewMatch) {
      this.processedEventIds.clear();
      this.unitAnims = [];
      this.floatLabels = [];
    }

    this.rebuildWorldInstances(state);
    this.syncDynamicObjects(state);

    for (const ev of state.lastEvents) {
      if (this.processedEventIds.has(ev.id)) continue;
      this.processedEventIds.add(ev.id);
      this.triggerVisualEvent(ev);
    }

    if (isNewMatch) {
      const humanCapId = state.tribes[state.humanTribeId]?.capitalCityId;
      const cap = humanCapId ? state.cities[humanCapId] : null;
      if (cap) {
        this.focusTile(cap.x, cap.y, true);
        this.zoomTarget = 1.2;
        this.zoomCurrent = 1.2;
      }
    }
  }

  private disposeGroupInstanced(): void {
    const meshes = [
      this.cliffMesh,
      this.cliffOutcropMesh,
      this.soilRimMesh,
      this.landMesh,
      this.waterMesh,
      this.shoreFoamMesh,
      this.mountainMesh,
      this.mountainSnowMesh,
      this.forestTrunkMesh,
      this.forestPineCrownMesh,
      this.forestBlossomCrownMesh,
      this.meadowDetailMesh,
      this.fruitBerryMesh,
      this.cropMesh,
      this.oreMesh,
      this.wildlifeMesh,
      this.waterRippleMesh,
      this.roadMesh,
      this.borderMesh,
      this.cloudMesh,
    ];
    for (const m of meshes) {
      if (m) {
        this.worldGroup.remove(m);
        m.geometry.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mt) => mt.dispose());
        } else {
          m.material.dispose();
        }
      }
    }
    this.cliffMesh = null;
    this.cliffOutcropMesh = null;
    this.soilRimMesh = null;
    this.landMesh = null;
    this.waterMesh = null;
    this.shoreFoamMesh = null;
    this.mountainMesh = null;
    this.mountainSnowMesh = null;
    this.forestTrunkMesh = null;
    this.forestPineCrownMesh = null;
    this.forestBlossomCrownMesh = null;
    this.meadowDetailMesh = null;
    this.fruitBerryMesh = null;
    this.cropMesh = null;
    this.oreMesh = null;
    this.wildlifeMesh = null;
    this.waterRippleMesh = null;
    this.roadMesh = null;
    this.borderMesh = null;
    this.cloudMesh = null;
  }

  private rebuildWorldInstances(state: GameState): void {
    this.disposeGroupInstanced();

    const size = state.size;
    const half = (size - 1) / 2;
    const explored = state.tribes[state.humanTribeId].explored;
    const highDetail = size <= 30;
    const treesPerTile = size >= 50 ? 2 : 4;

    let landCount = 0;
    let coastalLandCount = 0;
    let shallowWaterCount = 0;
    let mtCount = 0;
    let pineForestCount = 0;
    let blossomForestCount = 0;
    let fruitCount = 0;
    let cropCount = 0;
    let oreCount = 0;
    let wildlifeCount = 0;
    let rippleCount = 0;
    let meadowDetailCount = 0;
    let roadCount = 0;
    let cloudTileCount = 0;
    let borderSegCount = 0;

    const isWaterOrEdgeAt = (tx: number, ty: number): boolean => {
      if (tx < 0 || ty < 0 || tx >= size || ty >= size) return true;
      const idx = ty * size + tx;
      const tr = state.tiles[idx].terrain;
      return tr === 'deep_water' || tr === 'shallow_water';
    };

    for (let i = 0; i < state.tiles.length; i++) {
      const t = state.tiles[i];
      if (!explored[i]) {
        cloudTileCount++;
        continue;
      }
      if (t.terrain === 'shallow_water') {
        shallowWaterCount++;
      } else if (t.terrain !== 'deep_water') {
        landCount++;
        const touchesWaterOrEdge =
          isWaterOrEdgeAt(t.x - 1, t.y) ||
          isWaterOrEdgeAt(t.x + 1, t.y) ||
          isWaterOrEdgeAt(t.x, t.y - 1) ||
          isWaterOrEdgeAt(t.x, t.y + 1);
        if (touchesWaterOrEdge) coastalLandCount++;

        if (
          highDetail &&
          t.terrain === 'field' &&
          t.improvement === 'none' &&
          t.resource === 'none' &&
          !t.hasRoad
        ) {
          meadowDetailCount++;
        }
      }

      if (t.terrain === 'mountain') mtCount++;
      if (t.terrain === 'forest') {
        if (
          t.biome === 'kuroshima' ||
          t.biome === 'solari' ||
          t.biome === 'thalassa' ||
          t.biome === 'ferro'
        ) {
          blossomForestCount++;
        } else {
          pineForestCount++;
        }
      }
      if (t.resource === 'fruit') fruitCount++;
      else if (t.resource === 'crop') cropCount++;
      else if (t.resource === 'ore') oreCount++;
      else if (
        t.resource === 'game' ||
        t.resource === 'fish' ||
        t.resource === 'whales'
      ) {
        wildlifeCount++;
        if (t.resource === 'fish' || t.resource === 'whales') rippleCount++;
      }
      if (t.hasRoad) roadCount++;

      if (t.ownerCityId) {
        const ownerId = state.cities[t.ownerCityId]?.ownerId;
        if (ownerId) {
          const dirs: [number, number][] = [
            [0, -1],
            [1, 0],
            [0, 1],
            [-1, 0],
          ];
          for (const [dx, dy] of dirs) {
            const nx = t.x + dx;
            const ny = t.y + dy;
            if (nx < 0 || ny < 0 || nx >= size || ny >= size) {
              borderSegCount++;
            } else {
              const nt = state.tiles[ny * size + nx];
              const nOwner = nt.ownerCityId
                ? state.cities[nt.ownerCityId]?.ownerId
                : null;
              if (nOwner !== ownerId) borderSegCount++;
            }
          }
        }
      }
    }

    // 1. Cover-Art 3-Strata Sculpted Land Islands (Tall Limestone/Sandstone/Ice Cliff + Warm Soil Rim + Seamless Sunlit Turf Cap)
    if (landCount > 0) {
      this.cliffMesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1.004, 0.64, 1.004),
        new THREE.MeshStandardMaterial({
          roughness: 0.88,
          metalness: 0.04,
          flatShading: true,
        }),
        landCount,
      );
      this.cliffMesh.castShadow = !this.isSoftwareGl;
      this.cliffMesh.receiveShadow = true;
      this.cliffMesh.frustumCulled = false;
      this.worldGroup.add(this.cliffMesh);

      this.soilRimMesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1.009, 0.085, 1.009),
        new THREE.MeshStandardMaterial({
          roughness: 0.9,
          metalness: 0.02,
          flatShading: true,
        }),
        landCount,
      );
      this.soilRimMesh.receiveShadow = true;
      this.soilRimMesh.frustumCulled = false;
      this.worldGroup.add(this.soilRimMesh);

      this.landMesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1.006, 0.135, 1.006),
        new THREE.MeshStandardMaterial({
          roughness: 0.8,
          metalness: 0.02,
          flatShading: true,
        }),
        landCount,
      );
      this.landMesh.castShadow = !this.isSoftwareGl;
      this.landMesh.receiveShadow = true;
      this.landMesh.frustumCulled = false;
      this.worldGroup.add(this.landMesh);
    }

    // Stepped coastal cliff buttresses + glowing turquoise/white sea-foam halos!
    if (coastalLandCount > 0) {
      this.shoreFoamMesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1.24, 0.032, 1.24),
        new THREE.MeshStandardMaterial({
          color: 0xc4fcff,
          roughness: 0.28,
          metalness: 0.04,
          flatShading: true,
        }),
        coastalLandCount,
      );
      this.shoreFoamMesh.receiveShadow = true;
      this.shoreFoamMesh.frustumCulled = false;
      this.worldGroup.add(this.shoreFoamMesh);

      if (highDetail) {
        this.cliffOutcropMesh = new THREE.InstancedMesh(
          new THREE.BoxGeometry(0.42, 0.34, 0.42),
          new THREE.MeshStandardMaterial({
            roughness: 0.88,
            metalness: 0.04,
            flatShading: true,
          }),
          coastalLandCount * 2,
        );
        this.cliffOutcropMesh.castShadow = !this.isSoftwareGl;
        this.cliffOutcropMesh.receiveShadow = true;
        this.cliffOutcropMesh.frustumCulled = false;
        this.worldGroup.add(this.cliffOutcropMesh);
      }
    }

    // 2. Seamless Glowing Turquoise Shallow Reef Shelves (deep ocean is handled smoothly by endlessSeaMesh!)
    if (shallowWaterCount > 0) {
      this.waterMesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1.015, 0.14, 1.015),
        new THREE.MeshStandardMaterial({
          roughness: 0.24,
          metalness: 0.1,
          flatShading: true,
        }),
        shallowWaterCount,
      );
      this.waterMesh.receiveShadow = true;
      this.waterMesh.frustumCulled = false;
      this.worldGroup.add(this.waterMesh);
    }

    // 3. Dramatic Multi-Peak Snow-Capped Alpine Mountains (3 interlocking faceted peaks per mountain tile!)
    if (mtCount > 0) {
      const peaksPerMt = highDetail ? 3 : 2;
      this.mountainMesh = new THREE.InstancedMesh(
        new THREE.ConeGeometry(0.46, 1.26, 6),
        new THREE.MeshStandardMaterial({
          roughness: 0.84,
          metalness: 0.05,
          flatShading: true,
        }),
        mtCount * peaksPerMt,
      );
      this.mountainMesh.castShadow = !this.isSoftwareGl;
      this.mountainMesh.receiveShadow = true;
      this.mountainMesh.frustumCulled = false;
      this.worldGroup.add(this.mountainMesh);

      this.mountainSnowMesh = new THREE.InstancedMesh(
        new THREE.ConeGeometry(0.22, 0.54, 6),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.62,
          metalness: 0.03,
          flatShading: true,
        }),
        mtCount * peaksPerMt,
      );
      this.mountainSnowMesh.frustumCulled = false;
      this.worldGroup.add(this.mountainSnowMesh);
    }

    // 4. Biome-Distinct Forests (Broadleaf Groves, Sakura Blossoms, Dark Ironwood, Snow-Tipped Pines & Oasis Palms)
    const totalTrunks = (pineForestCount + blossomForestCount) * treesPerTile + fruitCount;
    if (totalTrunks > 0) {
      this.forestTrunkMesh = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.036, 0.058, 0.24, 5),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.88,
          metalness: 0.02,
          flatShading: true,
        }),
        totalTrunks,
      );
      this.forestTrunkMesh.frustumCulled = false;
      this.worldGroup.add(this.forestTrunkMesh);
    }
    if (pineForestCount > 0) {
      // 2 stacked faceted cones per pine tree (or 2 frond crowns per desert palm)
      this.forestPineCrownMesh = new THREE.InstancedMesh(
        new THREE.ConeGeometry(0.18, 0.36, 6),
        new THREE.MeshStandardMaterial({
          roughness: 0.78,
          metalness: 0.03,
          flatShading: true,
        }),
        pineForestCount * treesPerTile * 2,
      );
      this.forestPineCrownMesh.castShadow = !this.isSoftwareGl;
      this.forestPineCrownMesh.receiveShadow = true;
      this.forestPineCrownMesh.frustumCulled = false;
      this.worldGroup.add(this.forestPineCrownMesh);
    }
    if (blossomForestCount > 0 || fruitCount > 0) {
      this.forestBlossomCrownMesh = new THREE.InstancedMesh(
        new THREE.DodecahedronGeometry(0.2, 0),
        new THREE.MeshStandardMaterial({
          roughness: 0.76,
          metalness: 0.02,
          flatShading: true,
        }),
        blossomForestCount * treesPerTile * 2 + fruitCount,
      );
      this.forestBlossomCrownMesh.castShadow = !this.isSoftwareGl;
      this.forestBlossomCrownMesh.receiveShadow = true;
      this.forestBlossomCrownMesh.frustumCulled = false;
      this.worldGroup.add(this.forestBlossomCrownMesh);
    }

    // Subtle handcrafted meadow grass tufts & wildflowers on open fields
    if (meadowDetailCount > 0) {
      this.meadowDetailMesh = new THREE.InstancedMesh(
        new THREE.DodecahedronGeometry(0.065, 0),
        new THREE.MeshStandardMaterial({
          roughness: 0.82,
          metalness: 0.02,
          flatShading: true,
        }),
        meadowDetailCount * 2,
      );
      this.meadowDetailMesh.frustumCulled = false;
      this.worldGroup.add(this.meadowDetailMesh);
    }

    // 5. Sculpted Natural Resources (Vivid Ruby Berries, Golden Wheat Crops, Sparkling Ore Crystals, Game/Fish/Whales)
    if (fruitCount > 0) {
      this.fruitBerryMesh = new THREE.InstancedMesh(
        new THREE.DodecahedronGeometry(0.055, 0),
        new THREE.MeshStandardMaterial({
          color: 0xff2e58,
          roughness: 0.34,
          metalness: 0.08,
          flatShading: true,
        }),
        fruitCount * 3,
      );
      this.fruitBerryMesh.frustumCulled = false;
      this.worldGroup.add(this.fruitBerryMesh);
    }
    if (cropCount > 0) {
      this.cropMesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.16, 0.15, 0.58),
        new THREE.MeshStandardMaterial({
          color: 0xffd414,
          roughness: 0.68,
          metalness: 0.04,
          flatShading: true,
        }),
        cropCount * 3,
      );
      this.cropMesh.frustumCulled = false;
      this.worldGroup.add(this.cropMesh);
    }
    if (oreCount > 0) {
      this.oreMesh = new THREE.InstancedMesh(
        new THREE.OctahedronGeometry(0.13, 0),
        new THREE.MeshStandardMaterial({
          color: 0x22d3ee,
          roughness: 0.18,
          metalness: 0.68,
          flatShading: true,
        }),
        oreCount * 2,
      );
      this.oreMesh.frustumCulled = false;
      this.worldGroup.add(this.oreMesh);
    }
    if (wildlifeCount > 0) {
      this.wildlifeMesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.2, 0.16, 0.34),
        new THREE.MeshStandardMaterial({
          roughness: 0.65,
          metalness: 0.08,
          flatShading: true,
        }),
        wildlifeCount,
      );
      this.wildlifeMesh.frustumCulled = false;
      this.worldGroup.add(this.wildlifeMesh);
    }
    if (rippleCount > 0) {
      const rpGeo = new THREE.RingGeometry(0.18, 0.27, 12);
      rpGeo.rotateX(-Math.PI / 2);
      this.waterRippleMesh = new THREE.InstancedMesh(
        rpGeo,
        new THREE.MeshBasicMaterial({
          color: 0xe6fbff,
          transparent: true,
          opacity: 0.8,
          side: THREE.DoubleSide,
        }),
        rippleCount,
      );
      this.waterRippleMesh.frustumCulled = false;
      this.worldGroup.add(this.waterRippleMesh);
    }

    if (roadCount > 0) {
      this.roadMesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.42, 0.045, 0.42),
        new THREE.MeshStandardMaterial({
          color: 0xe6d6b5,
          roughness: 0.88,
          metalness: 0.02,
        }),
        roadCount,
      );
      this.roadMesh.frustumCulled = false;
      this.worldGroup.add(this.roadMesh);
    }

    if (borderSegCount > 0) {
      this.borderMesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.96, 0.055, 0.085),
        new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.1 }),
        borderSegCount,
      );
      this.borderMesh.frustumCulled = false;
      this.worldGroup.add(this.borderMesh);
    }

    // 6. Sculpted Volumetric Faceted White Fog-of-War Clouds (Cover-Art Clouds!)
    const puffsPerTile = state.size >= 50 ? 1 : 4;
    if (cloudTileCount > 0) {
      this.cloudMesh = new THREE.InstancedMesh(
        new THREE.DodecahedronGeometry(puffsPerTile === 1 ? 0.6 : 0.46, 0),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.84,
          metalness: 0.0,
          flatShading: true,
        }),
        cloudTileCount * puffsPerTile,
      );
      this.cloudMesh.castShadow = !this.isSoftwareGl && state.size <= 30;
      this.cloudMesh.receiveShadow = true;
      this.cloudMesh.frustumCulled = false;
      this.worldGroup.add(this.cloudMesh);
    }

    // Populate all instances
    let li = 0,
      coi = 0,
      sfi = 0,
      wi = 0,
      mi = 0,
      ti = 0,
      pi = 0,
      bli = 0,
      mdi = 0,
      fbi = 0,
      cri = 0,
      ori = 0,
      wli = 0,
      rpi = 0,
      rdi = 0,
      bi = 0,
      ci = 0;

    const peaksPerMt = highDetail ? 3 : 2;

    for (let i = 0; i < state.tiles.length; i++) {
      const t = state.tiles[i];
      const wx = t.x - half;
      const wz = t.y - half;

      if (!explored[i]) {
        if (this.cloudMesh) {
          const jitter = ((i * 73) % 100) * 0.0025;
          if (puffsPerTile === 1) {
            _pos.set(wx, 0.88 + jitter, wz);
            _euler.set(0, (i * 1.1) % 6.28, 0);
            _quat.setFromEuler(_euler);
            _scale.set(1.08, 0.56, 1.08);
            _mat4.compose(_pos, _quat, _scale);
            this.cloudMesh.setMatrixAt(ci, _mat4);
            _color.setHex(i % 2 === 0 ? 0xffffff : 0xf2f9ff);
            this.cloudMesh.setColorAt(ci, _color);
            ci++;
          } else {
            const puffs: [number, number, number, number][] = [
              [0, 0.92 + jitter, 0, 1.16],
              [0.26, 0.86 + jitter, 0.18, 0.84],
              [-0.25, 0.84 + jitter, -0.16, 0.8],
              [0.14, 0.85 + jitter, -0.24, 0.72],
            ];
            for (const [px, py, pz, ps] of puffs) {
              _pos.set(wx + px, py, wz + pz);
              _euler.set(0, (i * 0.9 + ci) % 6.28, 0);
              _quat.setFromEuler(_euler);
              _scale.set(ps, ps * 0.64, ps);
              _mat4.compose(_pos, _quat, _scale);
              this.cloudMesh.setMatrixAt(ci, _mat4);
              _color.setHex(ci % 3 === 0 ? 0xffffff : 0xf4faff);
              this.cloudMesh.setColorAt(ci, _color);
              ci++;
            }
          }
        }
        continue;
      }

      const biome = TRIBES[t.biome];

      if (t.terrain === 'shallow_water') {
        if (this.waterMesh) {
          _pos.set(wx, 0.09, wz);
          _quat.identity();
          _scale.set(1, 1, 1);
          _mat4.compose(_pos, _quat, _scale);
          this.waterMesh.setMatrixAt(wi, _mat4);
          _color.setHex(0x00c8dc);
          if ((t.x + t.y) % 2 === 0) _color.offsetHSL(0, 0, 0.02);
          this.waterMesh.setColorAt(wi, _color);
          wi++;
        }
      } else if (t.terrain !== 'deep_water') {
        const elevBump = ((i * 31) % 8) * 0.004;
        const bId = t.biome;
        const alt = (t.x + t.y) % 2 === 0;

        // 1. Tall Stepped Biome Cliff Slab (6 Distinct Reference Strata)
        if (this.cliffMesh) {
          _pos.set(wx, 0.22 + elevBump, wz);
          _quat.identity();
          _scale.set(1, 1, 1);
          _mat4.compose(_pos, _quat, _scale);
          this.cliffMesh.setMatrixAt(li, _mat4);
          let cHex = alt ? 0xb6c0cb : 0x9eaab8;
          if (bId === 'nordmark') cHex = alt ? 0x8daac4 : 0x7694b0;
          else if (bId === 'aurelian') cHex = alt ? 0x9e7454 : 0x876045;
          else if (bId === 'kuroshima') cHex = alt ? 0x8e7d6c : 0x7c6c5c;
          else if (bId === 'ferro') cHex = alt ? 0x28323e : 0x1f2732;
          else if (bId === 'thalassa') cHex = alt ? 0xaec0cc : 0x96aab8;
          _color.setHex(cHex);
          this.cliffMesh.setColorAt(li, _color);
        }

        // 2. Signature Biome Sub-Soil Rim (Panel 1–6 Cross-Sections)
        if (this.soilRimMesh) {
          _pos.set(wx, 0.56 + elevBump, wz);
          _quat.identity();
          _scale.set(1, 1, 1);
          _mat4.compose(_pos, _quat, _scale);
          this.soilRimMesh.setMatrixAt(li, _mat4);
          let rimHex = 0x8d5a34; // Panel 1 Solari warm earth
          if (bId === 'nordmark') rimHex = 0x6b4b35; // Panel 3 dark alpine earth
          else if (bId === 'aurelian') rimHex = 0xb87e4c; // Panel 6 ochre canyon clay
          else if (bId === 'kuroshima') rimHex = 0xe6d3a3; // Panel 4 cream sandstone band
          else if (bId === 'ferro') rimHex = 0x4d3a2f; // Panel 5 dark basalt earth
          else if (bId === 'thalassa') rimHex = 0x7f502d; // Panel 2 rich temple loam
          _color.setHex(rimHex);
          this.soilRimMesh.setColorAt(li, _color);
        }

        // 3. Seamless Sunlit Turf / Snow / Sand / Basalt Top Cap
        if (this.landMesh) {
          _pos.set(wx, 0.64 + elevBump, wz);
          _quat.identity();
          _scale.set(1, 1, 1);
          _mat4.compose(_pos, _quat, _scale);
          this.landMesh.setMatrixAt(li, _mat4);
          _color.setHex(biome.fieldColor);
          if (alt) _color.offsetHSL(0, 0, bId === 'ferro' ? 0.024 : 0.018);
          this.landMesh.setColorAt(li, _color);
        }
        li++;

        // Coastal Shoreline Foam Halo + Stepped Cliff Buttress Outcrops
        const touchesWaterOrEdge =
          isWaterOrEdgeAt(t.x - 1, t.y) ||
          isWaterOrEdgeAt(t.x + 1, t.y) ||
          isWaterOrEdgeAt(t.x, t.y - 1) ||
          isWaterOrEdgeAt(t.x, t.y + 1);
        if (touchesWaterOrEdge) {
          if (this.shoreFoamMesh) {
            _pos.set(wx, 0.148, wz);
            _quat.identity();
            _scale.set(1, 1, 1);
            _mat4.compose(_pos, _quat, _scale);
            this.shoreFoamMesh.setMatrixAt(sfi++, _mat4);
          }
          if (this.cliffOutcropMesh) {
            let outHex = 0xa9b6c2;
            if (bId === 'nordmark') outHex = 0x82a1be;
            else if (bId === 'aurelian') outHex = 0x946a4b;
            else if (bId === 'ferro') outHex = 0x26303c;
            else if (bId === 'kuroshima') outHex = 0x857463;
            _color.setHex(outHex);
            for (const [ox, oy, oz, sy] of [
              [0.36, 0.24, 0.34, 1.0],
              [-0.34, 0.16, 0.36, 0.72],
            ]) {
              _pos.set(wx + ox, oy, wz + oz);
              _quat.identity();
              _scale.set(1, sy, 1);
              _mat4.compose(_pos, _quat, _scale);
              this.cliffOutcropMesh.setMatrixAt(coi, _mat4);
              this.cliffOutcropMesh.setColorAt(coi, _color);
              coi++;
            }
          }
        }

        // Biome-Specific Open Field Props (Wildflowers, Temple Stones, Snow Mounds, Sakura Shrubs, Basalt Flagstones, Canyon Rocks)
        if (
          this.meadowDetailMesh &&
          highDetail &&
          t.terrain === 'field' &&
          t.improvement === 'none' &&
          t.resource === 'none' &&
          !t.hasRoad
        ) {
          const spots: [number, number][] = [
            [-0.26, -0.2],
            [0.24, 0.22],
          ];
          for (let d = 0; d < spots.length; d++) {
            const [dx, dz] = spots[d];
            _pos.set(wx + dx, 0.71, wz + dz);
            _euler.set(0, (i + d) * 1.4, 0);
            _quat.setFromEuler(_euler);
            _scale.set(
              bId === 'ferro' ? 1.35 : 1.1,
              bId === 'ferro' ? 0.32 : 0.65,
              bId === 'ferro' ? 1.35 : 1.1,
            );
            _mat4.compose(_pos, _quat, _scale);
            this.meadowDetailMesh.setMatrixAt(mdi, _mat4);
            if (bId === 'nordmark') {
              _color.setHex((i + d) % 3 === 0 ? 0xcbd5e1 : 0xffffff);
            } else if (bId === 'aurelian') {
              _color.setHex((i + d) % 2 === 0 ? 0xc79558 : 0xe3be68);
            } else if (bId === 'kuroshima') {
              _color.setHex((i + d) % 3 === 0 ? 0xf472b6 : 0xfacc15);
            } else if (bId === 'ferro') {
              _color.setHex((i + d) % 4 === 0 ? 0x3f6e4e : 0x5c6b7c);
            } else if (bId === 'thalassa') {
              _color.setHex((i + d) % 3 === 0 ? 0xdbe6ee : 0x2f9e44);
            } else {
              _color.setHex((i + d) % 4 === 0 ? 0xfef08a : 0x57b828);
            }
            this.meadowDetailMesh.setColorAt(mdi, _color);
            mdi++;
          }
        }
      }

      // Dramatic Multi-Peak Snow-Capped Alpine Mountains
      if (t.terrain === 'mountain' && this.mountainMesh && this.mountainSnowMesh) {
        const peaks: [number, number, number, number][] =
          peaksPerMt === 3
            ? [
                [-0.06, 1.24, -0.06, 1.06],
                [0.24, 1.02, 0.18, 0.72],
                [-0.24, 0.9, 0.22, 0.56],
              ]
            : [
                [-0.05, 1.22, -0.04, 1.04],
                [0.22, 1.0, 0.18, 0.7],
              ];
        for (const [ox, py, oz, sc] of peaks) {
          const rotY = ((i * 17 + mi) % 6) * 0.9;
          _pos.set(wx + ox, py, wz + oz);
          _euler.set(0, rotY, 0);
          _quat.setFromEuler(_euler);
          _scale.set(sc, sc, sc);
          _mat4.compose(_pos, _quat, _scale);
          this.mountainMesh.setMatrixAt(mi, _mat4);
          _color.setHex(biome.mountainColor);
          this.mountainMesh.setColorAt(mi, _color);

          _pos.set(wx + ox, py + 0.37 * sc, wz + oz);
          _mat4.compose(_pos, _quat, _scale);
          this.mountainSnowMesh.setMatrixAt(mi, _mat4);
          mi++;
        }
      }

      // Biome-Distinct Forests (Panel 1 Broadleaf, Panel 2 Jade Groves, Panel 3 Snow-Capped Pines, Panel 4 Pink Sakura, Panel 5 Dark Ironwood, Panel 6 Oasis Palms)
      if (t.terrain === 'forest' && this.forestTrunkMesh) {
        const offsets: [number, number, number][] =
          treesPerTile === 4
            ? [
                [-0.24, -0.22, 1.06],
                [0.22, -0.18, 0.9],
                [-0.2, 0.22, 0.92],
                [0.2, 0.2, 1.0],
              ]
            : [
                [-0.2, -0.18, 1.04],
                [0.2, 0.16, 0.92],
              ];
        const isPalm = t.biome === 'aurelian';
        const isBroadleaf =
          t.biome === 'kuroshima' ||
          t.biome === 'solari' ||
          t.biome === 'thalassa' ||
          t.biome === 'ferro';
        const trunkHex =
          t.biome === 'ferro'
            ? 0x3b3532
            : t.biome === 'nordmark'
              ? 0x593a24
              : isPalm
                ? 0x9e6b3a
                : 0x7c4e24;

        for (const [ox, oz, sc] of offsets) {
          _pos.set(wx + ox, isPalm ? 0.89 : t.biome === 'ferro' ? 0.84 : 0.8, wz + oz);
          _euler.set(
            0,
            0,
            isPalm
              ? ox > 0
                ? -0.14
                : 0.14
              : t.biome === 'ferro'
                ? ox > 0
                  ? 0.12
                  : -0.1
                : 0,
          );
          _quat.setFromEuler(_euler);
          _scale.set(
            isPalm ? sc * 0.82 : sc,
            isPalm ? sc * 1.78 : t.biome === 'ferro' ? sc * 1.38 : sc * 1.08,
            isPalm ? sc * 0.82 : sc,
          );
          _mat4.compose(_pos, _quat, _scale);
          this.forestTrunkMesh.setMatrixAt(ti, _mat4);
          _color.setHex(trunkHex);
          this.forestTrunkMesh.setColorAt(ti, _color);
          ti++;

          if (isBroadleaf && this.forestBlossomCrownMesh) {
            const rotY = (bli * 0.9) % 6.28;
            // Lower primary faceted leafy cluster
            _pos.set(wx + ox, 0.98 + 0.06 * sc, wz + oz);
            _euler.set(0, rotY, 0);
            _quat.setFromEuler(_euler);
            _scale.set(
              sc * (t.biome === 'ferro' ? 0.92 : 1.08),
              sc * (t.biome === 'ferro' ? 0.72 : 0.94),
              sc * (t.biome === 'ferro' ? 0.92 : 1.08),
            );
            _mat4.compose(_pos, _quat, _scale);
            this.forestBlossomCrownMesh.setMatrixAt(bli, _mat4);
            if (t.biome === 'kuroshima') {
              _color.setHex(bli % 3 === 0 ? 0xfbcfe8 : bli % 2 === 0 ? 0xf472b6 : 0xec4899);
            } else if (t.biome === 'ferro') {
              _color.setHex(bli % 2 === 0 ? 0x344152 : 0x263140);
            } else if (t.biome === 'thalassa') {
              _color.setHex(bli % 2 === 0 ? 0x2b8a3e : 0x1f6e33);
            } else {
              _color.setHex(bli % 2 === 0 ? 0x4ea832 : 0x3b8c28);
            }
            this.forestBlossomCrownMesh.setColorAt(bli, _color);
            bli++;

            // Upper sunlit secondary foliage crown (gives sculptural volume like Panels 1, 2, 4 & 5!)
            _pos.set(wx + ox + 0.05 * sc, 1.14 + 0.07 * sc, wz + oz - 0.04 * sc);
            _euler.set(0.25, rotY + 0.7, 0.15);
            _quat.setFromEuler(_euler);
            _scale.set(
              sc * (t.biome === 'ferro' ? 0.68 : 0.84),
              sc * (t.biome === 'ferro' ? 0.62 : 0.78),
              sc * (t.biome === 'ferro' ? 0.68 : 0.84),
            );
            _mat4.compose(_pos, _quat, _scale);
            this.forestBlossomCrownMesh.setMatrixAt(bli, _mat4);
            if (t.biome === 'kuroshima') {
              _color.setHex(bli % 2 === 0 ? 0xfce7f3 : 0xf9a8d4);
            } else if (t.biome === 'ferro') {
              _color.setHex(0x455468);
            } else if (t.biome === 'thalassa') {
              _color.setHex(0x40a64b);
            } else {
              _color.setHex(0x68c43f);
            }
            this.forestBlossomCrownMesh.setColorAt(bli, _color);
            bli++;
          } else if (this.forestPineCrownMesh) {
            const rotY = (pi * 0.9) % 6.28;
            if (isPalm) {
              // Panel 6 / Desert: Fanned oasis palm canopy
              _pos.set(wx + ox, 1.12 + 0.04 * sc, wz + oz);
              _euler.set(0, rotY, 0);
              _quat.setFromEuler(_euler);
              _scale.set(sc * 1.48, sc * 0.34, sc * 1.48);
              _mat4.compose(_pos, _quat, _scale);
              this.forestPineCrownMesh.setMatrixAt(pi, _mat4);
              _color.setHex(0x3ea832);
              this.forestPineCrownMesh.setColorAt(pi, _color);
              pi++;

              _pos.set(wx + ox, 1.18 + 0.04 * sc, wz + oz);
              _euler.set(0, rotY + 0.55, 0);
              _quat.setFromEuler(_euler);
              _scale.set(sc * 1.12, sc * 0.28, sc * 1.12);
              _mat4.compose(_pos, _quat, _scale);
              this.forestPineCrownMesh.setMatrixAt(pi, _mat4);
              _color.setHex(0x65c93c);
              this.forestPineCrownMesh.setColorAt(pi, _color);
              pi++;
            } else {
              // Panel 3 (Nordmark): Snow-Dusted Layered Alpine Evergreens!
              _pos.set(wx + ox, 0.98 + 0.04 * sc, wz + oz);
              _euler.set(0, rotY, 0);
              _quat.setFromEuler(_euler);
              _scale.set(sc * 1.1, sc * 0.96, sc * 1.1);
              _mat4.compose(_pos, _quat, _scale);
              this.forestPineCrownMesh.setMatrixAt(pi, _mat4);
              _color.setHex(biome.forestColor);
              _color.offsetHSL(0, 0, -0.02 + ((pi % 3) - 1) * 0.015);
              this.forestPineCrownMesh.setColorAt(pi, _color);
              pi++;

              // Crisp snow-blanketed upper evergreen tier (Reference Panel 3!)
              _pos.set(wx + ox, 1.18 + 0.08 * sc, wz + oz);
              _euler.set(0, rotY + 0.5, 0);
              _quat.setFromEuler(_euler);
              _scale.set(sc * 0.8, sc * 0.9, sc * 0.8);
              _mat4.compose(_pos, _quat, _scale);
              this.forestPineCrownMesh.setMatrixAt(pi, _mat4);
              _color.setHex(0xf4f9ff);
              this.forestPineCrownMesh.setColorAt(pi, _color);
              pi++;
            }
          }
        }
      }

      // Sculpted Natural Resources (Fruit Orchard, Wheat Crops, Glowing Ore, Wildlife & Water Ripples)
      if (t.resource === 'fruit') {
        if (this.forestTrunkMesh && this.forestBlossomCrownMesh) {
          _pos.set(wx, 0.78, wz);
          _quat.identity();
          _scale.set(0.92, 0.92, 0.92);
          _mat4.compose(_pos, _quat, _scale);
          this.forestTrunkMesh.setMatrixAt(ti, _mat4);
          _color.setHex(0x7c4e24);
          this.forestTrunkMesh.setColorAt(ti, _color);
          ti++;

          _pos.set(wx, 1.02, wz);
          _quat.identity();
          _scale.set(1.08, 0.96, 1.08);
          _mat4.compose(_pos, _quat, _scale);
          this.forestBlossomCrownMesh.setMatrixAt(bli, _mat4);
          _color.setHex(0x3cd42a);
          this.forestBlossomCrownMesh.setColorAt(bli, _color);
          bli++;
        }
        if (this.fruitBerryMesh) {
          for (const [bx, by, bz] of [
            [0.14, 1.08, 0.14],
            [-0.14, 1.05, 0.12],
            [0.02, 1.17, -0.12],
          ]) {
            _pos.set(wx + bx, by, wz + bz);
            _quat.identity();
            _scale.set(1, 1, 1);
            _mat4.compose(_pos, _quat, _scale);
            this.fruitBerryMesh.setMatrixAt(fbi++, _mat4);
          }
        }
      } else if (t.resource === 'crop' && this.cropMesh) {
        for (const ox of [-0.24, 0, 0.24]) {
          _pos.set(wx + ox, 0.76, wz);
          _quat.identity();
          _scale.set(1, 1, 1);
          _mat4.compose(_pos, _quat, _scale);
          this.cropMesh.setMatrixAt(cri++, _mat4);
        }
      } else if (t.resource === 'ore' && this.oreMesh) {
        const baseY = t.terrain === 'mountain' ? 1.24 : 0.82;
        for (const [ox, oz, sc] of [
          [-0.14, 0.16, 1.15],
          [0.16, -0.1, 0.85],
        ]) {
          _pos.set(wx + ox, baseY, wz + oz);
          _euler.set(0.3, ox * 4, 0.2);
          _quat.setFromEuler(_euler);
          _scale.setScalar(sc);
          _mat4.compose(_pos, _quat, _scale);
          this.oreMesh.setMatrixAt(ori++, _mat4);
        }
      } else if (
        (t.resource === 'game' ||
          t.resource === 'fish' ||
          t.resource === 'whales') &&
        this.wildlifeMesh
      ) {
        const isSea = t.resource === 'fish' || t.resource === 'whales';
        const ry = isSea ? this.tileSurfaceY(t.terrain) + 0.07 : 0.82;
        _pos.set(wx, ry, wz);
        _euler.set(0, ((i * 23) % 6) * 0.9, 0);
        _quat.setFromEuler(_euler);
        _scale.setScalar(
          t.resource === 'whales' ? 1.55 : t.resource === 'fish' ? 0.88 : 1.0,
        );
        _mat4.compose(_pos, _quat, _scale);
        this.wildlifeMesh.setMatrixAt(wli, _mat4);
        _color.setHex(
          t.resource === 'game'
            ? 0xb4622b
            : t.resource === 'fish'
              ? 0xfb923c
              : 0x1e3a8a,
        );
        this.wildlifeMesh.setColorAt(wli, _color);
        wli++;

        if (isSea && this.waterRippleMesh) {
          _pos.set(wx, this.tileSurfaceY(t.terrain) + 0.02, wz);
          _quat.identity();
          _scale.setScalar(t.resource === 'whales' ? 1.45 : 1.0);
          _mat4.compose(_pos, _quat, _scale);
          this.waterRippleMesh.setMatrixAt(rpi++, _mat4);
        }
      }

      if (t.hasRoad && this.roadMesh) {
        _pos.set(wx, 0.71, wz);
        _quat.identity();
        _scale.set(1, 1, 1);
        _mat4.compose(_pos, _quat, _scale);
        this.roadMesh.setMatrixAt(rdi++, _mat4);
      }

      if (t.ownerCityId && this.borderMesh) {
        const ownerCity = state.cities[t.ownerCityId];
        if (ownerCity) {
          const ownerTribe = state.tribes[ownerCity.ownerId];
          const tDef = TRIBES[ownerTribe.tribeId];
          _color.setHex(tDef.primaryColor);
          const yB = this.tileSurfaceY(t.terrain) + 0.032;
          const edges: [number, number, number, number, number][] = [
            [0, -1, 0, -0.46, 0],
            [1, 0, 0.46, 0, Math.PI / 2],
            [0, 1, 0, 0.46, 0],
            [-1, 0, -0.46, 0, Math.PI / 2],
          ];
          for (const [dx, dy, ox, oz, rot] of edges) {
            const nx = t.x + dx;
            const ny = t.y + dy;
            let same = false;
            if (nx >= 0 && ny >= 0 && nx < size && ny < size) {
              const nt = state.tiles[ny * size + nx];
              if (
                nt.ownerCityId &&
                state.cities[nt.ownerCityId]?.ownerId === ownerCity.ownerId
              ) {
                same = true;
              }
            }
            if (!same) {
              _pos.set(wx + ox, yB, wz + oz);
              _euler.set(0, rot, 0);
              _quat.setFromEuler(_euler);
              _scale.set(1, 1, 1);
              _mat4.compose(_pos, _quat, _scale);
              this.borderMesh.setMatrixAt(bi, _mat4);
              this.borderMesh.setColorAt(bi, _color);
              bi++;
            }
          }
        }
      }
    }

    const mark = (m: THREE.InstancedMesh | null) => {
      if (!m) return;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    };
    mark(this.cliffMesh);
    mark(this.cliffOutcropMesh);
    mark(this.soilRimMesh);
    mark(this.landMesh);
    mark(this.waterMesh);
    mark(this.shoreFoamMesh);
    mark(this.mountainMesh);
    mark(this.mountainSnowMesh);
    mark(this.forestTrunkMesh);
    mark(this.forestPineCrownMesh);
    mark(this.forestBlossomCrownMesh);
    mark(this.meadowDetailMesh);
    mark(this.fruitBerryMesh);
    mark(this.cropMesh);
    mark(this.oreMesh);
    mark(this.wildlifeMesh);
    mark(this.waterRippleMesh);
    mark(this.roadMesh);
    mark(this.borderMesh);
    mark(this.cloudMesh);
  }

  /**
   * Computes camera-facing foreground offset (+X, +Z) for a unit standing on a tile
   * so it is always clearly visible IN FRONT of villages, castles, buildings, and trees.
   */
  private getUnitTileOffset(
    tile: GameState['tiles'][number],
  ): { ox: number; oz: number; yBase: number } {
    const surfaceY = this.tileSurfaceY(tile.terrain);
    if (tile.improvement === 'city' || tile.improvement === 'village') {
      return { ox: 0.28, oz: 0.28, yBase: surfaceY + 0.04 };
    }
    if (tile.terrain === 'mountain') {
      return { ox: 0.2, oz: 0.2, yBase: 1.15 };
    }
    if (tile.terrain === 'forest') {
      return { ox: 0.22, oz: 0.22, yBase: surfaceY + 0.02 };
    }
    if (
      tile.improvement !== 'none' &&
      tile.improvement !== 'port' &&
      tile.improvement !== 'farm'
    ) {
      return { ox: 0.24, oz: 0.24, yBase: surfaceY + 0.03 };
    }
    return { ox: 0, oz: 0, yBase: surfaceY };
  }

  private syncDynamicObjects(state: GameState): void {
    while (this.dynamicGroup.children.length > 0) {
      this.dynamicGroup.remove(this.dynamicGroup.children[0]);
    }
    this.unitMeshes.clear();
    this.cityMeshes.clear();
    this.improvementMeshes.clear();
    this.windmillBlades = [];
    this.landmarkCrystals = [];
    this.navalUnitEntries = [];

    const explored = state.tribes[state.humanTribeId].explored;
    const half = (state.size - 1) / 2;

    // 1. Neutral Villages & Tile Improvements
    for (const tile of state.tiles) {
      if (!explored[tile.index]) continue;
      if (tile.improvement === 'none' || tile.improvement === 'city') continue;

      if (tile.improvement === 'village') {
        const vm = buildCityModel(null, tile.biome);
        vm.position.set(tile.x - half - 0.1, 0.7, tile.y - half - 0.1);
        vm.scale.setScalar(0.84);
        this.dynamicGroup.add(vm);
        this.improvementMeshes.set(tile.index, vm);
      } else {
        const im = buildImprovementModel(tile.improvement);
        const yBase =
          tile.improvement === 'port'
            ? 0.16
            : this.tileSurfaceY(tile.terrain);
        const shiftBack =
          tile.improvement !== 'port' && tile.improvement !== 'farm'
            ? -0.06
            : 0;
        im.position.set(
          tile.x - half + shiftBack,
          yBase,
          tile.y - half + shiftBack,
        );
        this.dynamicGroup.add(im);
        this.improvementMeshes.set(tile.index, im);

        const blades = im.getObjectByName('windmill_blades');
        if (blades) this.windmillBlades.push(blades);
        const crystal = im.getObjectByName('landmark_crystal');
        if (crystal) this.landmarkCrystals.push(crystal);
      }
    }

    // 2. Cities (Medieval Walled Castles tucked slightly back-left to showcase garrisoned units in front)
    for (const city of Object.values(state.cities)) {
      if (!explored[city.tileIndex]) continue;
      const cm = buildCityModel(city, state.tiles[city.tileIndex].biome);
      cm.position.set(city.x - half - 0.1, 0.7, city.y - half - 0.1);
      cm.scale.setScalar(0.82);
      this.dynamicGroup.add(cm);
      this.cityMeshes.set(city.id, cm);
    }

    // 3. Units (Positioned on the camera-facing foreground of villages/cities/buildings so never hidden!)
    for (const unit of Object.values(state.units)) {
      if (!explored[unit.tileIndex]) continue;
      const tribeId: TribeId = state.tribes[unit.ownerId].tribeId;
      const um = buildUnitModel(unit.type, tribeId, unit.isVeteran);
      const tile = state.tiles[unit.tileIndex];
      const { ox, oz, yBase } = this.getUnitTileOffset(tile);
      um.position.set(unit.x - half + ox, yBase, unit.y - half + oz);
      um.rotation.y =
        unit.ownerId === state.humanTribeId ? Math.PI * 0.25 : -Math.PI * 0.75;
      const baseScale = unit.type === 'giant' ? 0.8 : 0.74;
      const isExhausted =
        unit.ownerId === state.humanTribeId && !canUnitAct(state, unit);
      um.scale.setScalar(isExhausted ? baseScale * 0.92 : baseScale);
      this.dynamicGroup.add(um);
      this.unitMeshes.set(unit.id, um);
      if (unit.type === 'boat' || unit.type === 'battleship') {
        this.navalUnitEntries.push({
          unitId: unit.id,
          mesh: um,
          baseY: yBase,
          phase: (unit.tileIndex * 1.37) % (Math.PI * 2),
        });
      }
    }
  }

  private triggerVisualEvent(ev: VisualEvent): void {
    const half = (this.worldSize - 1) / 2;
    const fromTile = this.state?.tiles[ev.fromY * this.worldSize + ev.fromX];
    const toTile = this.state?.tiles[ev.toY * this.worldSize + ev.toX];
    const fromOff = fromTile
      ? this.getUnitTileOffset(fromTile)
      : { ox: 0, oz: 0, yBase: 0.71 };
    const toOff = toTile
      ? this.getUnitTileOffset(toTile)
      : { ox: 0, oz: 0, yBase: 0.71 };
    const fromVec = new THREE.Vector3(
      ev.fromX - half + fromOff.ox,
      fromOff.yBase,
      ev.fromY - half + fromOff.oz,
    );
    const toVec = new THREE.Vector3(
      ev.toX - half + toOff.ox,
      toOff.yBase,
      ev.toY - half + toOff.oz,
    );

    if (ev.kind === 'move' && ev.unitId) {
      this.unitAnims.push({
        unitId: ev.unitId,
        from: fromVec,
        to: toVec,
        elapsed: 0,
        duration: 0.26,
        arcHeight: 0.45,
      });
    } else if (ev.kind === 'attack') {
      const dist = Math.hypot(ev.toX - ev.fromX, ev.toY - ev.fromY);
      if (dist > 1.5) {
        const proj = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.11, 0),
          new THREE.MeshBasicMaterial({ color: 0xfef08a }),
        );
        proj.position.copy(fromVec).add(new THREE.Vector3(0, 0.55, 0));
        this.fxGroup.add(proj);
        this.projectiles.push({
          mesh: proj,
          from: proj.position.clone(),
          to: toVec.clone().add(new THREE.Vector3(0, 0.4, 0)),
          elapsed: 0,
          duration: 0.28,
        });
      }
      if (ev.damage) {
        this.floatLabels.push({
          id: ev.id * 10 + 1,
          text: `-${ev.damage}`,
          color: '#ef4444',
          pos: toVec.clone().add(new THREE.Vector3(0, 1.15, 0)),
          elapsed: 0,
          duration: 1.05,
        });
      }
      if (ev.retaliation && ev.retaliation > 0) {
        this.floatLabels.push({
          id: ev.id * 10 + 2,
          text: `-${ev.retaliation}`,
          color: '#f97316',
          pos: fromVec.clone().add(new THREE.Vector3(0, 1.15, 0)),
          elapsed: 0,
          duration: 1.05,
        });
      }
    } else if (ev.label) {
      this.floatLabels.push({
        id: ev.id * 10 + 3,
        text: ev.label,
        color: ev.color ?? '#f59e0b',
        pos: toVec.clone().add(new THREE.Vector3(0, 1.25, 0)),
        elapsed: 0,
        duration: 1.35,
      });
    }
  }

  private updateCameraProjection(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const aspect = w / h;
    const f = this.baseFrustum / this.zoomCurrent;
    this.camera.left = (-f * aspect) / 2;
    this.camera.right = (f * aspect) / 2;
    this.camera.top = f / 2;
    this.camera.bottom = -f / 2;
    this.camera.updateProjectionMatrix();
  }

  private updateCameraTransform(): void {
    const dist = 34;
    this.camera.position.set(
      this.panCurrent.x + dist,
      this.panCurrent.y + dist * 0.9,
      this.panCurrent.z + dist,
    );
    this.camera.lookAt(this.panCurrent.x, 0.2, this.panCurrent.z);

    if (this.keyLight) {
      // Strong upper-left golden sun for dramatic sunlit/shaded diorama faces!
      this.keyLight.position.set(
        this.panCurrent.x - 22,
        34,
        this.panCurrent.z + 14,
      );
      this.keyLight.target.position.set(this.panCurrent.x, 0, this.panCurrent.z);
    }
    if (this.endlessSeaMesh) {
      this.endlessSeaMesh.position.x = this.panCurrent.x;
      this.endlessSeaMesh.position.z = this.panCurrent.z;
    }
  }

  private pickTileAtClient(clientX: number, clientY: number): number | null {
    if (!this.state || this.isTitleMode) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const hit = this.raycaster.ray.intersectPlane(_groundPlane, _rayHit);
    if (!hit) return null;

    const half = (this.worldSize - 1) / 2;
    const tx = Math.round(hit.x + half);
    const ty = Math.round(hit.z + half);
    if (tx < 0 || ty < 0 || tx >= this.worldSize || ty >= this.worldSize) {
      return null;
    }
    return ty * this.worldSize + tx;
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (this.isTitleMode) return;
      this.isDragging = true;
      this.dragMoved = false;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      dom.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.isTitleMode) return;
      if (this.isDragging) {
        const dx = e.clientX - this.lastDragX;
        const dy = e.clientY - this.lastDragY;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;

        if (
          Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY) >
          6
        ) {
          this.dragMoved = true;
        }

        if (this.dragMoved) {
          const panSpeed =
            this.baseFrustum /
            this.zoomCurrent /
            Math.max(300, this.container.clientHeight);
          const worldDx = (-dx - dy * 1.35) * panSpeed * 0.72;
          const worldDz = (dx - dy * 1.35) * panSpeed * 0.72;
          this.panTarget.x += worldDx;
          this.panTarget.z += worldDz;
          this.clampPanTarget();
        }
        return;
      }

      const now = performance.now();
      if (now - this.lastHoverCheck < 40) return;
      this.lastHoverCheck = now;

      const idx = this.pickTileAtClient(e.clientX, e.clientY);
      if (idx !== this.lastHoveredTile) {
        this.lastHoveredTile = idx;
        this.callbacks.onTileHover(idx);
        if (idx !== null && this.state) {
          const t = this.state.tiles[idx];
          const half = (this.worldSize - 1) / 2;
          this.hoverTileRing.position.set(
            t.x - half,
            this.tileSurfaceY(t.terrain) + 0.032,
            t.y - half,
          );
          this.hoverTileRing.visible = true;
          dom.style.cursor = 'pointer';
        } else {
          this.hoverTileRing.visible = false;
          dom.style.cursor = 'grab';
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      try {
        dom.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      if (!this.dragMoved && !this.isTitleMode) {
        const idx = this.pickTileAtClient(e.clientX, e.clientY);
        if (idx !== null) {
          this.callbacks.onTileClick(idx);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (this.isTitleMode) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      this.adjustZoom(factor);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      this.keysHeld.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keysHeld.delete(e.code);
    };

    const onBlur = () => {
      this.keysHeld.clear();
      this.isDragging = false;
    };

    const onResize = () => {
      if (this.disposed) return;
      const w = Math.max(1, this.container.clientWidth);
      const h = Math.max(1, this.container.clientHeight);
      this.renderer.setSize(w, h);
      this.updateCameraProjection();
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
    dom.addEventListener('webglcontextlost', onContextLost);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', onResize);

    this.unbindEvents = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('webglcontextlost', onContextLost);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onResize);
    };
  }

  private unbindEvents: () => void = () => {};

  private clampPanTarget(): void {
    const limit = this.worldSize * 0.52;
    this.panTarget.x = THREE.MathUtils.clamp(this.panTarget.x, -limit, limit);
    this.panTarget.z = THREE.MathUtils.clamp(this.panTarget.z, -limit, limit);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (st === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    this.startTimeMs = performance.now();
    this.lastFrameMs = this.startTimeMs;
    const tick = () => {
      if (this.disposed) return;
      const nowMs = performance.now();
      const dt = Math.min(Math.max((nowMs - this.lastFrameMs) / 1000, 0), 0.05);
      this.lastFrameMs = nowMs;
      const elapsed = (nowMs - this.startTimeMs) / 1000;

      this.updateSimulation(dt, elapsed);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  private updateSimulation(dt: number, elapsed: number): void {
    // Gentle sky cloud drift
    this.skyCloudsGroup.position.x =
      this.panCurrent.x + Math.sin(elapsed * 0.16) * 0.85;
    this.skyCloudsGroup.position.z =
      this.panCurrent.z + Math.cos(elapsed * 0.12) * 0.45;

    if (this.isTitleMode) {
      this.titleGroup.rotation.y = Math.sin(elapsed * 0.24) * 0.18;
      this.titleGroup.position.y = Math.sin(elapsed * 0.85) * 0.04;
      const wm = this.titleGroup.getObjectByName('windmill_blades');
      if (wm) wm.rotation.z -= dt * 1.6;
      this.updateCameraTransform();
      return;
    }

    const moveSpeed = (12 / this.zoomCurrent) * dt;
    let kx = 0,
      kz = 0;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) {
      kx -= 1;
      kz -= 1;
    }
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) {
      kx += 1;
      kz += 1;
    }
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) {
      kx -= 1;
      kz += 1;
    }
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) {
      kx += 1;
      kz -= 1;
    }
    if (kx !== 0 || kz !== 0) {
      const len = Math.hypot(kx, kz);
      this.panTarget.x += (kx / len) * moveSpeed;
      this.panTarget.z += (kz / len) * moveSpeed;
      this.clampPanTarget();
    }

    const dampLambda = 11;
    this.panCurrent.x = THREE.MathUtils.damp(
      this.panCurrent.x,
      this.panTarget.x,
      dampLambda,
      dt,
    );
    this.panCurrent.z = THREE.MathUtils.damp(
      this.panCurrent.z,
      this.panTarget.z,
      dampLambda,
      dt,
    );
    const prevZoom = this.zoomCurrent;
    this.zoomCurrent = THREE.MathUtils.damp(
      this.zoomCurrent,
      this.zoomTarget,
      dampLambda,
      dt,
    );
    if (Math.abs(this.zoomCurrent - prevZoom) > 0.0005) {
      this.updateCameraProjection();
    }
    this.updateCameraTransform();

    if (this.waterMesh) {
      this.waterMesh.position.y = Math.sin(elapsed * 1.8) * 0.012;
    }
    if (this.shoreFoamMesh) {
      this.shoreFoamMesh.position.y = Math.sin(elapsed * 2.1 + 0.6) * 0.008;
    }
    for (const blades of this.windmillBlades) {
      blades.rotation.z -= dt * 1.6;
    }
    for (const crystal of this.landmarkCrystals) {
      crystal.rotation.y += dt * 1.35;
      if (crystal.userData.baseY === undefined) {
        crystal.userData.baseY = crystal.position.y;
      }
      crystal.position.y =
        (crystal.userData.baseY as number) +
        Math.sin(elapsed * 2.6 + crystal.id * 0.7) * 0.045;
    }

    if (this.ownerCityBeacon.visible && this.highlightedCityId) {
      const pulse = 1 + Math.sin(elapsed * 4.2) * 0.06;
      this.ownerCityHalo.scale.set(pulse, 1, pulse);
      this.ownerCityDiamond.position.y = 1.85 + Math.sin(elapsed * 3.8) * 0.14;
      this.ownerCityDiamond.rotation.y = elapsed * 2.1;
    }

    // Gentle boat & battleship water bobbing (skip any ship mid-movement lerp)
    if (this.navalUnitEntries.length > 0) {
      for (const nav of this.navalUnitEntries) {
        let moving = false;
        for (let k = 0; k < this.unitAnims.length; k++) {
          if (this.unitAnims[k].unitId === nav.unitId) {
            moving = true;
            break;
          }
        }
        if (moving) continue;
        nav.mesh.position.y =
          nav.baseY + Math.sin(elapsed * 2.2 + nav.phase) * 0.045;
        nav.mesh.rotation.z = Math.sin(elapsed * 1.65 + nav.phase) * 0.055;
      }
    }

    for (let i = this.unitAnims.length - 1; i >= 0; i--) {
      const anim = this.unitAnims[i];
      anim.elapsed += dt;
      const t = Math.min(1, anim.elapsed / anim.duration);
      const mesh = this.unitMeshes.get(anim.unitId);
      if (mesh) {
        mesh.position.lerpVectors(anim.from, anim.to, t);
        mesh.position.y += Math.sin(t * Math.PI) * anim.arcHeight;
      }
      if (t >= 1) {
        this.unitAnims.splice(i, 1);
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.elapsed += dt;
      const t = Math.min(1, p.elapsed / p.duration);
      p.mesh.position.lerpVectors(p.from, p.to, t);
      p.mesh.position.y += Math.sin(t * Math.PI) * 1.1;
      if (t >= 1) {
        this.fxGroup.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.floatLabels.length - 1; i >= 0; i--) {
      const fl = this.floatLabels[i];
      fl.elapsed += dt;
      fl.pos.y += dt * 0.65;
      if (fl.elapsed >= fl.duration) {
        this.floatLabels.splice(i, 1);
      }
    }

    const now = performance.now();
    if (this.state && now - this.lastProjectionTime >= 32) {
      this.lastProjectionTime = now;
      this.emitProjections(this.state);
    }
  }

  private projectWorldPoint(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
  ): { sx: number; sy: number; onScreen: boolean } {
    _proj.set(x, y, z).project(this.camera);
    const sx = ((_proj.x + 1) / 2) * w;
    const sy = (-(_proj.y - 1) / 2) * h;
    const onScreen = sx > -80 && sx < w + 80 && sy > -40 && sy < h + 40;
    return { sx, sy, onScreen };
  }

  private emitProjections(state: GameState): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const half = (state.size - 1) / 2;
    const explored = state.tribes[state.humanTribeId].explored;

    const cities: ProjectedCityBadge[] = [];
    for (const c of Object.values(state.cities)) {
      if (!explored[c.tileIndex]) continue;
      const p = this.projectWorldPoint(c.x - half, 0.45, c.y - half + 0.56, w, h);
      if (!p.onScreen) continue;
      const tribeDef = TRIBES[state.tribes[c.ownerId].tribeId];
      cities.push({
        cityId: c.id,
        name: c.name,
        level: c.level,
        population: c.population,
        populationTarget: c.populationTarget,
        hasWall: c.hasWall,
        isCapital: c.isCapital,
        accentHex: tribeDef.accentHex,
        ownerId: c.ownerId,
        screenX: p.sx,
        screenY: p.sy,
        visible: true,
      });
    }

    const units: ProjectedUnitBadge[] = [];
    for (const u of Object.values(state.units)) {
      if (!explored[u.tileIndex]) continue;
      const tile = state.tiles[u.tileIndex];
      const { ox, oz, yBase } = this.getUnitTileOffset(tile);
      const headHeight = u.type === 'giant' ? 1.14 : 0.72;
      const p = this.projectWorldPoint(
        u.x - half + ox,
        yBase + headHeight,
        u.y - half + oz,
        w,
        h,
      );
      if (!p.onScreen) continue;
      // Nudge unit HP chip upward if it would collide with a city nameplate behind it
      let sy = p.sy;
      for (const cb of cities) {
        if (Math.abs(p.sx - cb.screenX) < 56 && sy > cb.screenY - 8 && sy < cb.screenY + 34) {
          sy = cb.screenY - 12;
        }
      }
      const tribeDef = TRIBES[state.tribes[u.ownerId].tribeId];
      const canAct =
        u.ownerId === state.humanTribeId && canUnitAct(state, u);
      units.push({
        unitId: u.id,
        tileIndex: u.tileIndex,
        hp: u.hp,
        maxHp: u.maxHp,
        isVeteran: u.isVeteran,
        canAct,
        accentHex: tribeDef.accentHex,
        ownerId: u.ownerId,
        screenX: p.sx,
        screenY: sy,
        visible: true,
      });
    }

    const floats: ProjectedFloatText[] = [];
    for (const fl of this.floatLabels) {
      const p = this.projectWorldPoint(fl.pos.x, fl.pos.y, fl.pos.z, w, h);
      if (!p.onScreen) continue;
      floats.push({
        id: fl.id,
        text: fl.text,
        color: fl.color,
        screenX: p.sx,
        screenY: p.sy,
        alpha: Math.max(0, 1 - fl.elapsed / fl.duration),
      });
    }

    this.callbacks.onProjections(cities, units, floats);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();
    this.disposeGroupInstanced();
    this.endlessSeaMesh.geometry.dispose();
    (this.endlessSeaMesh.material as THREE.Material).dispose();
    this.moveHighlightMesh.geometry.dispose();
    (this.moveHighlightMesh.material as THREE.Material).dispose();
    (this.attackHighlightMesh.material as THREE.Material).dispose();
    this.selectedTileRing.geometry.dispose();
    (this.selectedTileRing.material as THREE.Material).dispose();
    (this.hoverTileRing.material as THREE.Material).dispose();
    this.cityTerritoryMesh.geometry.dispose();
    (this.cityTerritoryMesh.material as THREE.Material).dispose();
    this.cityTetherDots.geometry.dispose();
    (this.cityTetherDots.material as THREE.Material).dispose();
    (this.hoverPathDots.material as THREE.Material).dispose();
    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
      this.envRenderTarget = null;
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
