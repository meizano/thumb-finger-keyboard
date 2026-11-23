import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AIEnginePreference,
  AppScene,
  CameraPreset,
  DEFAULT_ELEVATION_SETTINGS,
  DEFAULT_SIM_POSE_ANGLES,
  ElevationSettings,
  FingerButtonSpec,
  HandSide,
  LEFT_HAND_BUTTONS,
  LeftLayerMode,
  PRACTICE_PHRASES,
  resolveButtonOutput,
  RIGHT_HAND_BUTTONS,
  SceneSnapshot,
  SimulatorPoseAngles,
  TrackingState,
  TypingMetrics,
  XR_JOINT_FOR_LANDMARK,
} from '../data/keyboardLayout';
import { PhalanxHandKeyboardRig } from './handRig';
import { MediaPipeHandTracker } from './mediapipeTracker';
import { TactileSoundEngine } from './sound';
import {
  createFloorGridTexture,
  createLandingHeaderTexture,
  createPortalCardCanvas,
  createSpatialButtonCanvas,
  createTypingConsoleCanvas,
} from './textures';

// Zero-GC math scratchpad
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _tempMatrix = new THREE.Matrix4();
const _tempVec = new THREE.Vector3();
const _tempQuat = new THREE.Quaternion();
const _camForward = new THREE.Vector3(0, 0, -1);
const _ndcCenter = new THREE.Vector2(0, 0);

interface InteractiveSpatialTarget {
  id: string;
  mesh: THREE.Mesh;
  group: THREE.Group;
  sceneScope: 'landing' | 'workspace';
  onActivate: () => void;
  redraw: (
    hovered: boolean,
    dwellProgress: number,
    overrideLabel?: string,
    activeHighlight?: boolean,
  ) => void;
  baseZ: number;
  hovered: boolean;
  lastDwellBucket: number;
}

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  ergonomic: { pos: [0.0, 1.52, 0.14], target: [0.0, 1.24, -0.68] },
  closeup: { pos: [0.0, 1.46, -0.14], target: [0.0, 1.11, -0.46] },
  overview: { pos: [0.54, 1.68, 0.3], target: [0.0, 1.24, -0.65] },
  console: { pos: [0.0, 1.56, -0.16], target: [0.0, 1.48, -1.16] },
};

const LANDING_CAMERA = {
  pos: [0.0, 1.48, 0.44] as [number, number, number],
  target: [0.0, 1.38, -1.45] as [number, number, number],
};

function detectSoftwareWebGL(): boolean {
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

export class VRSceneManager {
  private readonly container: HTMLElement;
  private readonly onSnapshot: (snap: SceneSnapshot) => void;
  private readonly isSoftwareGl: boolean;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly vrBgColor = new THREE.Color(0x0b0f17);
  private readonly vrFog = new THREE.FogExp2(0x0b0f17, 0.085);
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly clock = new THREE.Clock();

  private readonly sound = new TactileSoundEngine();
  private readonly rightHand: PhalanxHandKeyboardRig;
  private readonly leftHand: PhalanxHandKeyboardRig;
  private readonly allKeyHitProxies: THREE.Object3D[] = [];
  public readonly mediapipe = new MediaPipeHandTracker();

  // Scene hierarchy groups
  private readonly landingGroup = new THREE.Group();
  private readonly workspaceGroup = new THREE.Group();
  private readonly labEnvGroup = new THREE.Group();
  private readonly gazeReticleGroup = new THREE.Group();
  private readonly aiCursorMesh: THREE.Mesh;

  // Dynamic canvas updaters
  private readonly consoleDisplay: ReturnType<typeof createTypingConsoleCanvas>;
  private consoleDirty = true;
  private lastConsoleRedrawTime = 0;

  // Interactive spatial UI targets
  private readonly spatialTargets: InteractiveSpatialTarget[] = [];
  private demoWorkspaceTarget: InteractiveSpatialTarget | null = null;
  private cameraWorkspaceTarget: InteractiveSpatialTarget | null = null;
  private mrWorkspaceTarget: InteractiveSpatialTarget | null = null;
  private mrLandingTarget: InteractiveSpatialTarget | null = null;

  // Raycasting & Input
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2(-10, -10);
  private pointerInside = false;

  // Gaze dwell state
  private gazeRingMesh!: THREE.Mesh;
  private gazeFillMat!: THREE.MeshBasicMaterial;
  private gazeHoveredTarget: InteractiveSpatialTarget | null = null;
  private gazeDwellSec = 0;
  private readonly gazeDurationSec = 1.15;

  // WebXR controllers & hands
  private readonly controllers: THREE.XRTargetRaySpace[] = [];
  private readonly controllerLines: THREE.Line[] = [];
  private readonly controllerDots: THREE.Mesh[] = [];
  private readonly xrHands: THREE.XRHandSpace[] = [];
  private readonly xrRightJointBuf: THREE.Vector3[] = Array.from(
    { length: 21 },
    () => new THREE.Vector3(),
  );
  private readonly xrLeftJointBuf: THREE.Vector3[] = Array.from(
    { length: 21 },
    () => new THREE.Vector3(),
  );
  private xrPinchLatch = [false, false];
  private xrPokeCooldownUntil = 0;
  private currentXRSession: XRSession | null = null;
  private currentXRMode: 'immersive-vr' | 'immersive-ar' | null = null;

  // Application state
  private currentScene: AppScene = 'landing';
  private inXR = false;
  private xrSupported = false;
  private arSupported = false;
  private mixedReality = false;
  private leftLayer: LeftLayerMode = 'rst';
  private trackingState: TrackingState = 'simulator';
  private gazeEnabled = false;
  private tapThresholdMm = 19;
  private aiLandingPointer = false;
  private cameraPreset: CameraPreset = 'ergonomic';
  private elevationSettings: ElevationSettings = { ...DEFAULT_ELEVATION_SETTINGS };
  private simPoseAngles: SimulatorPoseAngles = { ...DEFAULT_SIM_POSE_ANGLES };
  private lastRightKeysVisible = true;
  private lastLeftKeysVisible = true;

  // Typing & Demo state
  private typedText = '';
  private phraseIndex = 0;
  private typingStartTimeMs: number | null = null;
  private totalKeystrokes = 0;
  private correctKeystrokes = 0;
  private lastPressedId: string | null = null;
  private closestButtonId: string | null = null;
  private closestDistanceMm: number | null = null;

  private demoRunning = false;
  private demoQueue: Array<{ hand: HandSide; buttonIndex: number }> = [];
  private demoTimer = 0;

  // Camera transition state
  private camTransitionActive = false;
  private readonly camGoalPos = new THREE.Vector3(...LANDING_CAMERA.pos);
  private readonly camGoalTarget = new THREE.Vector3(...LANDING_CAMERA.target);

  // Render loop handle
  private disposed = false;
  private frameId = 0;
  private lastSnapshotTime = 0;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(container: HTMLElement, onSnapshot: (snap: SceneSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.isSoftwareGl = detectSoftwareWebGL();

    // 1. Renderer setup with alpha: true for Mixed Reality passthrough transparency!
    this.renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.setClearColor(0x0b0f17, 1);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.xr.enabled = true;
    this.renderer.xr.setReferenceSpaceType('local-floor');

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Studio Environment Map, Fog
    this.scene = new THREE.Scene();
    this.scene.background = this.vrBgColor;
    this.scene.fog = this.vrFog;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.disposables.push(envTex);
    pmrem.dispose();

    // 3. Camera & OrbitControls
    this.camera = new THREE.PerspectiveCamera(56, w / h, 0.04, 40);
    this.camera.position.set(...LANDING_CAMERA.pos);
    this.scene.add(this.camera);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...LANDING_CAMERA.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI * 0.62;
    this.controls.minDistance = 0.25;
    this.controls.maxDistance = 4.2;
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.camTransitionActive = false;
    });

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // 4. Lighting & Grounded XR Studio Environment
    this.buildLightingAndStudio(maxAniso);

    // 5. Dual 12-Button Hand Rigs (Right: A-K Space | Left: L-T, UVW, XYZ, '.')
    this.rightHand = new PhalanxHandKeyboardRig('right', maxAniso);
    this.leftHand = new PhalanxHandKeyboardRig('left', maxAniso);
    this.scene.add(this.rightHand.root);
    this.scene.add(this.leftHand.root);
    this.allKeyHitProxies.push(...this.rightHand.hitProxies, ...this.leftHand.hitProxies);

    // 6. Landing Page 3D Spatial UI
    this.buildLandingScene(maxAniso);
    this.scene.add(this.landingGroup);

    // 7. Workspace 3D Spatial Typing Terminal & Console Buttons
    this.consoleDisplay = createTypingConsoleCanvas(maxAniso);
    this.buildWorkspaceScene(maxAniso);
    this.scene.add(this.workspaceGroup);
    this.workspaceGroup.visible = false;

    // 8. Gaze Dwell Reticle & AI Hand Pointer Cursor
    this.buildGazeReticle();
    const aiCurGeo = new THREE.RingGeometry(0.014, 0.022, 24);
    const aiCurMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    this.aiCursorMesh = new THREE.Mesh(aiCurGeo, aiCurMat);
    this.aiCursorMesh.visible = false;
    this.aiCursorMesh.renderOrder = 25;
    this.scene.add(this.aiCursorMesh);
    this.disposables.push(aiCurGeo, aiCurMat);

    // 9. WebXR Controllers & Native Hand Spaces
    this.setupWebXRInputs();

    // 10. Event listeners
    this.bindEvents();

    // Check WebXR VR & AR (Mixed Reality) support
    this.checkXRSupport();

    // Position dual preview hands on landing
    this.applyHandAnchorForScene('landing');

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.emitSnapshot(true);
    this.startDesktopLoop();
  }

  private buildLightingAndStudio(maxAniso: number): void {
    const hemi = new THREE.HemisphereLight(0xb8d4ff, 0x161f30, 0.8);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff3e0, 1.55);
    keyLight.position.set(1.8, 3.6, 2.2);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 10;
      keyLight.shadow.camera.left = -2.2;
      keyLight.shadow.camera.right = 2.2;
      keyLight.shadow.camera.top = 2.2;
      keyLight.shadow.camera.bottom = -2.2;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.72);
    rimLight.position.set(-2.4, 2.5, -2.6);
    this.scene.add(rimLight);

    // Architectural calibration floor (hidden in Mixed Reality passthrough!)
    const floorTex = createFloorGridTexture(maxAniso);
    const floorGeo = new THREE.CircleGeometry(9.5, 64);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.84,
      metalness: 0.14,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    this.labEnvGroup.add(floor);
    this.disposables.push(floorTex, floorGeo, floorMat);

    const daisGeo = new THREE.CylinderGeometry(1.45, 1.56, 0.024, 48);
    const daisMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.62,
      metalness: 0.32,
    });
    const dais = new THREE.Mesh(daisGeo, daisMat);
    dais.position.y = 0.012;
    dais.receiveShadow = true;
    this.labEnvGroup.add(dais);

    const daisTrimGeo = new THREE.TorusGeometry(1.46, 0.006, 12, 64);
    daisTrimGeo.rotateX(Math.PI / 2);
    const daisTrimMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      metalness: 0.85,
      roughness: 0.25,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.12,
    });
    const daisTrim = new THREE.Mesh(daisTrimGeo, daisTrimMat);
    daisTrim.position.y = 0.026;
    this.labEnvGroup.add(daisTrim);
    this.disposables.push(daisGeo, daisMat, daisTrimGeo, daisTrimMat);

    // 6 composite architectural lab perimeter columns
    const plinthGeo = new THREE.CylinderGeometry(0.14, 0.17, 0.16, 16);
    const shaftGeo = new THREE.CylinderGeometry(0.055, 0.065, 3.2, 16);
    const ringGeo = new THREE.TorusGeometry(0.075, 0.009, 10, 24);
    ringGeo.rotateX(Math.PI / 2);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x162032,
      metalness: 0.45,
      roughness: 0.55,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.82,
      roughness: 0.24,
    });
    this.disposables.push(plinthGeo, shaftGeo, ringGeo, pillarMat, accentMat);

    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const dist = 4.6;
      const col = new THREE.Group();
      const plinth = new THREE.Mesh(plinthGeo, pillarMat);
      plinth.position.y = 0.08;
      const shaft = new THREE.Mesh(shaftGeo, pillarMat);
      shaft.position.y = 1.68;
      const band1 = new THREE.Mesh(ringGeo, accentMat);
      band1.position.y = 0.85;
      const band2 = new THREE.Mesh(ringGeo, accentMat);
      band2.position.y = 2.45;
      col.add(plinth, shaft, band1, band2);
      col.position.set(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
      this.labEnvGroup.add(col);
    }

    this.scene.add(this.labEnvGroup);
  }

  private buildLandingScene(maxAniso: number): void {
    // 1. Floating VR Title Banner
    const headerTex = createLandingHeaderTexture(maxAniso);
    const headerGeo = new THREE.PlaneGeometry(1.85, 0.35);
    const headerMat = new THREE.MeshBasicMaterial({
      map: headerTex,
      transparent: true,
    });
    const headerMesh = new THREE.Mesh(headerGeo, headerMat);
    headerMesh.position.set(0, 2.08, -1.62);
    this.landingGroup.add(headerMesh);
    this.disposables.push(headerTex, headerGeo, headerMat);

    // 2. Three Sculpted 3D Spatial Portal Cards in an Ergonomic Curved Arc
    const createPortalCard = (
      id: string,
      xPos: number,
      zPos: number,
      rotY: number,
      options: Parameters<typeof createPortalCardCanvas>[0],
      onActivate: () => void,
    ) => {
      const group = new THREE.Group();
      group.position.set(xPos, 1.48, zPos);
      group.rotation.y = rotY;

      const cardW = 0.74;
      const cardH = 0.50;

      const chassisGeo = new THREE.BoxGeometry(cardW + 0.032, cardH + 0.032, 0.024);
      const chassisMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        metalness: 0.72,
        roughness: 0.3,
      });
      const chassis = new THREE.Mesh(chassisGeo, chassisMat);
      chassis.position.z = -0.014;
      chassis.castShadow = true;

      const lipGeo = new THREE.BoxGeometry(cardW + 0.04, cardH + 0.04, 0.008);
      const lipMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(options.accentColor),
        metalness: 0.85,
        roughness: 0.25,
      });
      const lip = new THREE.Mesh(lipGeo, lipMat);
      lip.position.z = -0.022;

      const cardCanvas = createPortalCardCanvas(options, maxAniso);
      const faceGeo = new THREE.PlaneGeometry(cardW, cardH);
      const faceMat = new THREE.MeshBasicMaterial({
        map: cardCanvas.texture,
        transparent: true,
      });
      const faceMesh = new THREE.Mesh(faceGeo, faceMat);
      faceMesh.position.z = 0.002;
      faceMesh.userData = { interactionType: 'spatial-target', targetId: id };

      group.add(chassis, lip, faceMesh);
      this.landingGroup.add(group);
      this.disposables.push(
        chassisGeo,
        chassisMat,
        lipGeo,
        lipMat,
        cardCanvas.texture,
        faceGeo,
        faceMat,
      );

      this.spatialTargets.push({
        id,
        mesh: faceMesh,
        group,
        sceneScope: 'landing',
        onActivate,
        redraw: cardCanvas.redraw,
        baseZ: zPos,
        hovered: false,
        lastDwellBucket: -1,
      });
    };

    createPortalCard(
      'select-native',
      -0.8,
      -1.46,
      0.28,
      {
        versionTag: 'VERSION 01 · WEBXR NATIVE',
        title: 'Native Hand Tracking',
        subtitle: 'Dual-hand XRHand 25-joint skeletal midpoint keyboard',
        bullets: [
          'Right A–K + Space · Left L–Q, Ring R–Z, Little RST/UVW/XYZ',
          'VR Studio + Quest 3 Mixed Reality passthrough',
          'Includes Auto Demo & dual-hand 3D simulator',
        ],
        devices: 'META QUEST 3  ·  MIXED REALITY  ·  WEBXR',
        accentColor: '#F59E0B',
        ctaLabel: 'Launch Native WebXR',
      },
      () => this.setScene('native'),
    );

    createPortalCard(
      'select-ai',
      0.0,
      -1.58,
      0.0,
      {
        versionTag: 'VERSION 02 · MEDIAPIPE AI',
        title: 'MediaPipe Vision',
        subtitle: 'Local exact-version WASM 21-landmark hand tracking',
        bullets: [
          'Tracks both hands via local MediaPipe WASM (CPU/GPU)',
          'Automatic TensorFlow.js failover + Auto Demo',
          'Front & Rear camera + Mixed Reality passthrough',
        ],
        devices: 'DESKTOP WEBCAM  ·  MOBILE CHROME  ·  MR',
        accentColor: '#38BDF8',
        ctaLabel: 'Launch MediaPipe AI',
      },
      () => this.setScene('ai'),
    );

    createPortalCard(
      'select-tfjs',
      0.8,
      -1.46,
      -0.28,
      {
        versionTag: 'VERSION 03 · TENSORFLOW.JS',
        title: 'TF.js HandPose',
        subtitle: 'Pure JS/WebGL HandPose · zero MediaPipe WASM',
        bullets: [
          'Rear Camera default (auto fallback to Front Camera)',
          'Built for Android Chrome (Samsung S25 Edge) & PC',
          'Includes Auto Demo + Mixed Reality passthrough',
        ],
        devices: 'SAMSUNG S25 EDGE  ·  REAR CAM  ·  TF.JS',
        accentColor: '#A78BFA',
        ctaLabel: 'Launch TF.js HandPose',
      },
      () => this.setScene('tfjs'),
    );

    // 3. Spatial Mixed Reality Toggle Button right on the VR Landing Page
    const mrBtnW = 0.42;
    const mrBtnH = 0.088;
    const mrGrp = new THREE.Group();
    mrGrp.position.set(0, 1.07, -1.46);
    const mrBackGeo = new THREE.BoxGeometry(mrBtnW + 0.012, mrBtnH + 0.012, 0.02);
    const mrBackMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.72,
      roughness: 0.3,
    });
    const mrBack = new THREE.Mesh(mrBackGeo, mrBackMat);
    mrBack.position.z = -0.011;

    const mrCanvas = createSpatialButtonCanvas('Mixed Reality: Off', '#10B981', maxAniso, false);
    const mrFaceGeo = new THREE.PlaneGeometry(mrBtnW, mrBtnH);
    const mrFaceMat = new THREE.MeshBasicMaterial({ map: mrCanvas.texture, transparent: true });
    const mrFace = new THREE.Mesh(mrFaceGeo, mrFaceMat);
    mrFace.position.z = 0.002;
    mrFace.userData = { interactionType: 'spatial-target', targetId: 'landing-mr-toggle' };

    mrGrp.add(mrBack, mrFace);
    this.landingGroup.add(mrGrp);
    this.disposables.push(mrBackGeo, mrBackMat, mrCanvas.texture, mrFaceGeo, mrFaceMat);

    this.mrLandingTarget = {
      id: 'landing-mr-toggle',
      mesh: mrFace,
      group: mrGrp,
      sceneScope: 'landing',
      onActivate: () => this.setMixedReality(!this.mixedReality),
      redraw: mrCanvas.redraw,
      baseZ: -1.46,
      hovered: false,
      lastDwellBucket: -1,
    };
    this.spatialTargets.push(this.mrLandingTarget);

    // Calibration ring beneath the dual preview hands on landing
    const previewRingGeo = new THREE.TorusGeometry(0.24, 0.004, 12, 64);
    previewRingGeo.rotateX(Math.PI / 2);
    const previewRingMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.8,
      roughness: 0.25,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.22,
    });
    const previewRing = new THREE.Mesh(previewRingGeo, previewRingMat);
    previewRing.position.set(0, 0.88, -0.78);
    this.landingGroup.add(previewRing);
    this.disposables.push(previewRingGeo, previewRingMat);
  }

  private buildWorkspaceScene(maxAniso: number): void {
    // 1. Floating 3D Spatial Typing Terminal
    const termGroup = new THREE.Group();
    termGroup.position.set(0, 1.63, -1.16);
    termGroup.rotation.x = 0.08;

    const termW = 1.28;
    const termH = 0.58;

    const frameGeo = new THREE.BoxGeometry(termW + 0.04, termH + 0.04, 0.028);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.78,
      roughness: 0.26,
    });
    const frameMesh = new THREE.Mesh(frameGeo, frameMat);
    frameMesh.position.z = -0.016;
    frameMesh.castShadow = true;

    const screenGeo = new THREE.PlaneGeometry(termW, termH);
    const screenMat = new THREE.MeshBasicMaterial({
      map: this.consoleDisplay.texture,
      transparent: true,
    });
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.z = 0.002;

    const railGeo = new THREE.BoxGeometry(termW * 0.92, 0.014, 0.022);
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.85,
      roughness: 0.22,
    });
    const railMesh = new THREE.Mesh(railGeo, railMat);
    railMesh.position.set(0, -termH / 2 - 0.036, -0.01);

    termGroup.add(frameMesh, screenMesh, railMesh);
    this.workspaceGroup.add(termGroup);
    this.disposables.push(
      frameGeo,
      frameMat,
      screenGeo,
      screenMat,
      railGeo,
      railMat,
      this.consoleDisplay.texture,
    );

    // 2. Seven Interactive 3D Spatial Console Action Buttons (Landing, MR, Auto Demo, Edit, Phrase, Camera/View)
    //    Both Auto Demo AND Mixed Reality are dedicated 3D controls available in EVERY version!
    const btnConfigs = [
      {
        id: 'btn-landing',
        label: '← Landing',
        accent: '#F59E0B',
        isPrimary: true,
        x: -0.558,
        onActivate: () => this.setScene('landing'),
      },
      {
        id: 'btn-mr',
        label: 'MR: Off',
        accent: '#10B981',
        isPrimary: false,
        x: -0.372,
        onActivate: () => this.setMixedReality(!this.mixedReality),
      },
      {
        id: 'btn-demo',
        label: 'Auto Demo',
        accent: '#38BDF8',
        isPrimary: false,
        x: -0.186,
        onActivate: () => this.toggleDemoTyping(),
      },
      {
        id: 'btn-backspace',
        label: 'Backspace',
        accent: '#94A3B8',
        isPrimary: false,
        x: 0.0,
        onActivate: () => this.handleBackspace(),
      },
      {
        id: 'btn-clear',
        label: 'Clear',
        accent: '#94A3B8',
        isPrimary: false,
        x: 0.186,
        onActivate: () => this.clearText(),
      },
      {
        id: 'btn-next',
        label: 'Next Phrase',
        accent: '#38BDF8',
        isPrimary: false,
        x: 0.372,
        onActivate: () => this.nextPhrase(),
      },
      {
        id: 'btn-camera-action',
        label: 'Start Cam',
        accent: '#A78BFA',
        isPrimary: false,
        x: 0.558,
        onActivate: () => {
          if (this.currentScene === 'ai' || this.currentScene === 'tfjs') {
            this.toggleCamera();
          } else {
            this.setCameraPreset('ergonomic');
          }
        },
      },
    ];

    const btnW = 0.172;
    const btnH = 0.064;
    const btnBackGeo = new THREE.BoxGeometry(btnW + 0.01, btnH + 0.01, 0.018);
    const btnBackMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.72,
      roughness: 0.3,
    });
    const btnFaceGeo = new THREE.PlaneGeometry(btnW, btnH);
    this.disposables.push(btnBackGeo, btnBackMat, btnFaceGeo);

    btnConfigs.forEach((cfg) => {
      const grp = new THREE.Group();
      grp.position.set(cfg.x, 1.24, -1.08);
      grp.rotation.x = -0.14;

      const back = new THREE.Mesh(btnBackGeo, btnBackMat);
      back.position.z = -0.01;

      const btnCanvas = createSpatialButtonCanvas(cfg.label, cfg.accent, maxAniso, cfg.isPrimary);
      const faceMat = new THREE.MeshBasicMaterial({
        map: btnCanvas.texture,
        transparent: true,
      });
      const face = new THREE.Mesh(btnFaceGeo, faceMat);
      face.position.z = 0.002;
      face.userData = { interactionType: 'spatial-target', targetId: cfg.id };

      grp.add(back, face);
      this.workspaceGroup.add(grp);
      this.disposables.push(btnCanvas.texture, faceMat);

      const target: InteractiveSpatialTarget = {
        id: cfg.id,
        mesh: face,
        group: grp,
        sceneScope: 'workspace',
        onActivate: cfg.onActivate,
        redraw: btnCanvas.redraw,
        baseZ: -1.08,
        hovered: false,
        lastDwellBucket: -1,
      };
      this.spatialTargets.push(target);
      if (cfg.id === 'btn-demo') this.demoWorkspaceTarget = target;
      if (cfg.id === 'btn-camera-action') this.cameraWorkspaceTarget = target;
      if (cfg.id === 'btn-mr') this.mrWorkspaceTarget = target;
    });
  }

  private buildGazeReticle(): void {
    const dotGeo = new THREE.CircleGeometry(0.0032, 16);
    const dotMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
    });
    const dot = new THREE.Mesh(dotGeo, dotMat);
    dot.renderOrder = 30;

    const ringGeo = new THREE.RingGeometry(0.0075, 0.011, 32);
    this.gazeFillMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    this.gazeRingMesh = new THREE.Mesh(ringGeo, this.gazeFillMat);
    this.gazeRingMesh.renderOrder = 30;

    this.gazeReticleGroup.add(dot, this.gazeRingMesh);
    this.gazeReticleGroup.position.set(0, 0, -0.85);
    this.gazeReticleGroup.visible = false;
    this.camera.add(this.gazeReticleGroup);
    this.disposables.push(dotGeo, dotMat, ringGeo, this.gazeFillMat);
  }

  private setupWebXRInputs(): void {
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -2.5),
    ]);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.72,
    });
    const dotGeo = new THREE.SphereGeometry(0.008, 12, 10);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    this.disposables.push(lineGeo, lineMat, dotGeo, dotMat);

    for (let i = 0; i < 2; i++) {
      const controller = this.renderer.xr.getController(i);
      const line = new THREE.Line(lineGeo, lineMat);
      line.visible = false;
      controller.add(line);

      const dot = new THREE.Mesh(dotGeo, dotMat);
      dot.visible = false;
      this.scene.add(dot);

      controller.addEventListener('connected', () => {
        line.visible = true;
      });
      controller.addEventListener('disconnected', () => {
        line.visible = false;
        dot.visible = false;
      });
      controller.addEventListener('selectstart', () => {
        this.handleControllerTrigger(controller);
      });

      this.scene.add(controller);
      this.controllers.push(controller);
      this.controllerLines.push(line);
      this.controllerDots.push(dot);

      const hand = this.renderer.xr.getHand(i);
      this.scene.add(hand);
      this.xrHands.push(hand);
    }
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointerleave', this.onPointerLeave);
    dom.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private onResize = (): void => {
    if (this.inXR) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.inXR) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.pointerInside = true;
  };

  private onPointerLeave = (): void => {
    this.pointerInside = false;
    this.pointerNdc.set(-10, -10);
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.inXR || e.button !== 0) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const activeTargets = this.getActiveSpatialMeshes();

    // 1. Check 3D spatial targets
    const uiHits = this.raycaster.intersectObjects(activeTargets, false);
    if (uiHits.length > 0) {
      const targetId = uiHits[0].object.userData.targetId as string;
      const target = this.spatialTargets.find((t) => t.id === targetId);
      if (target) {
        this.sound.playSelect();
        target.onActivate();
        return;
      }
    }

    // 2. Check all 24 phalanx buttons across both Left & Right hands (only when visible / palm up!)
    const keyHits = this.raycaster.intersectObjects(this.allKeyHitProxies, false);
    if (keyHits.length > 0) {
      const hitData = keyHits[0].object.userData;
      const hand = hitData.hand as HandSide;
      const btnIdx = hitData.buttonIndex as number;
      if ((hand === 'right' || hand === 'left') && typeof btnIdx === 'number') {
        const rig = hand === 'right' ? this.rightHand : this.leftHand;
        if (rig.keysVisible) {
          this.pressButtonSimulated(hand, btnIdx);
        }
      }
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (this.currentScene === 'landing') {
      if (e.key === '1') this.setScene('native');
      if (e.key === '2') this.setScene('ai');
      if (e.key === '3') this.setScene('tfjs');
      if (e.key === 'm' || e.key === 'M') this.setMixedReality(!this.mixedReality);
      return;
    }

    if (e.key === 'Escape') {
      this.setScene('landing');
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      this.handleBackspace();
      return;
    }
    if (e.key === ' ') {
      e.preventDefault();
      this.pressButtonSimulated('right', 11); // Space
      return;
    }

    const upper = e.key.toUpperCase();

    // Check Right Hand A-K
    const rightIdx = RIGHT_HAND_BUTTONS.findIndex((b) => b.char === upper);
    if (rightIdx >= 0) {
      this.pressButtonSimulated('right', rightIdx);
      return;
    }

    // Check Left Hand Index/Middle/Ring base (L-T)
    const leftBaseIdx = LEFT_HAND_BUTTONS.findIndex((b) => b.char === upper);
    if (leftBaseIdx >= 0) {
      // Ring finger keys are indices 6, 7, 8 (R, S, T)
      if (leftBaseIdx >= 6 && leftBaseIdx <= 8 && this.leftLayer !== 'rst') {
        this.setLeftLayer('rst');
      }
      this.pressButtonSimulated('left', leftBaseIdx);
      return;
    }

    // Check Left Hand Ring UVW layer (U, V, W)
    const uvwIdx = LEFT_HAND_BUTTONS.findIndex((b) => b.uvwChar === upper);
    if (uvwIdx >= 0) {
      if (this.leftLayer !== 'uvw') this.setLeftLayer('uvw');
      this.pressButtonSimulated('left', uvwIdx);
      return;
    }

    // Check Left Hand Ring XYZ layer (X, Y, Z)
    const xyzIdx = LEFT_HAND_BUTTONS.findIndex((b) => b.xyzChar === upper);
    if (xyzIdx >= 0) {
      if (this.leftLayer !== 'xyz') this.setLeftLayer('xyz');
      this.pressButtonSimulated('left', xyzIdx);
    }
  };

  private handleControllerTrigger(controller: THREE.XRTargetRaySpace): void {
    _tempMatrix.identity().extractRotation(controller.matrixWorld);
    _rayOrigin.setFromMatrixPosition(controller.matrixWorld);
    _rayDir.set(0, 0, -1).applyMatrix4(_tempMatrix).normalize();
    this.raycaster.set(_rayOrigin, _rayDir);

    const uiHits = this.raycaster.intersectObjects(this.getActiveSpatialMeshes(), false);
    if (uiHits.length > 0) {
      const targetId = uiHits[0].object.userData.targetId as string;
      const target = this.spatialTargets.find((t) => t.id === targetId);
      if (target) {
        this.sound.playSelect();
        target.onActivate();
        return;
      }
    }

    if (this.currentScene !== 'landing') {
      const keyHits = this.raycaster.intersectObjects(this.allKeyHitProxies, false);
      if (keyHits.length > 0) {
        const hand = keyHits[0].object.userData.hand as HandSide;
        const idx = keyHits[0].object.userData.buttonIndex as number;
        const rig = hand === 'right' ? this.rightHand : this.leftHand;
        if (rig.keysVisible) {
          this.pressButtonSimulated(hand, idx);
        }
      }
    }
  }

  private getActiveSpatialTargets(): InteractiveSpatialTarget[] {
    const scope = this.currentScene === 'landing' ? 'landing' : 'workspace';
    return this.spatialTargets.filter((t) => t.sceneScope === scope);
  }

  private getActiveSpatialMeshes(): THREE.Mesh[] {
    return this.getActiveSpatialTargets().map((t) => t.mesh);
  }

  private applyHandAnchorForScene(sceneMode: AppScene): void {
    if (sceneMode === 'landing') {
      this.leftHand.simAnchorPosition.set(-0.135, 0.96, -0.68);
      this.rightHand.simAnchorPosition.set(0.135, 0.96, -0.68);
    } else {
      this.leftHand.simAnchorPosition.set(-0.145, 1.09, -0.34);
      this.rightHand.simAnchorPosition.set(0.145, 1.09, -0.34);
    }
    this.leftHand.setSimulatorPoseAngles(this.simPoseAngles);
    this.rightHand.setSimulatorPoseAngles(this.simPoseAngles);
  }

  private refreshSpatialButtonLabels(): void {
    if (this.demoWorkspaceTarget) {
      this.demoWorkspaceTarget.redraw(
        this.demoWorkspaceTarget.hovered,
        0,
        this.demoRunning ? 'Stop Demo' : 'Auto Demo',
        this.demoRunning,
      );
    }
    if (this.cameraWorkspaceTarget) {
      const isCamScene = this.currentScene === 'ai' || this.currentScene === 'tfjs';
      const label = isCamScene
        ? this.mediapipe.isRunning
          ? 'Stop Cam'
          : 'Start Cam'
        : 'Reset View';
      this.cameraWorkspaceTarget.redraw(
        this.cameraWorkspaceTarget.hovered,
        0,
        label,
        isCamScene && this.mediapipe.isRunning,
      );
    }
    if (this.mrWorkspaceTarget) {
      this.mrWorkspaceTarget.redraw(
        this.mrWorkspaceTarget.hovered,
        0,
        this.mixedReality ? 'MR: On' : 'MR: Off',
        this.mixedReality,
      );
    }
    if (this.mrLandingTarget) {
      this.mrLandingTarget.redraw(
        this.mrLandingTarget.hovered,
        0,
        this.mixedReality ? 'Mixed Reality: On' : 'Mixed Reality: Off',
        this.mixedReality,
      );
    }
  }

  // ==================== PUBLIC API FOR REACT HUD ====================

  public setScene(next: AppScene): void {
    if (this.currentScene === next) return;
    this.currentScene = next;
    this.demoRunning = false;
    this.gazeHoveredTarget = null;
    this.gazeDwellSec = 0;

    this.landingGroup.visible = next === 'landing';
    this.workspaceGroup.visible = next !== 'landing';
    this.applyHandAnchorForScene(next);

    if (next === 'native') {
      if (this.mediapipe.isRunning && !this.mixedReality) {
        this.mediapipe.stop();
      }
      this.trackingState = this.inXR ? 'webxr-controller' : 'simulator';
    } else if (next === 'ai') {
      // Version 2: MediaPipe AI (auto failover to TF.js)
      this.mediapipe.enginePreference = 'auto';
      this.trackingState = 'mediapipe-loading';
      this.startCamera('user');
    } else if (next === 'tfjs') {
      // Version 3: TensorFlow.js HandPose — Rear Camera default, auto-fallback to Front Camera!
      this.mediapipe.enginePreference = 'tfjs';
      this.trackingState = 'mediapipe-loading';
      this.startCamera('environment');
    } else {
      if (!this.aiLandingPointer && !this.mixedReality && this.mediapipe.isRunning) {
        this.mediapipe.stop();
      }
      this.trackingState = 'simulator';
    }

    if (!this.inXR) {
      if (next === 'landing') {
        this.camGoalPos.set(...LANDING_CAMERA.pos);
        this.camGoalTarget.set(...LANDING_CAMERA.target);
      } else {
        const preset = CAMERA_PRESETS[this.cameraPreset];
        this.camGoalPos.set(...preset.pos);
        this.camGoalTarget.set(...preset.target);
      }
      this.camTransitionActive = true;
    }

    this.refreshSpatialButtonLabels();
    this.consoleDirty = true;
    this.emitSnapshot(true);
  }

  public setLeftLayer(mode: LeftLayerMode): void {
    this.leftLayer = mode;
    this.leftHand.setLeftLayerMode(mode);
    this.consoleDirty = true;
    this.emitSnapshot(true);
  }

  /**
   * Toggles Mixed Reality (Passthrough) mode seamlessly across Quest 3 WebXR (immersive-ar)
   * and Desktop/Mobile browsers (transparent WebGL canvas over live camera passthrough).
   */
  public async setMixedReality(enabled: boolean): Promise<void> {
    if (this.mixedReality === enabled) return;
    this.mixedReality = enabled;

    if (enabled) {
      this.scene.background = null;
      this.scene.fog = null;
      this.renderer.setClearAlpha(0);
      this.labEnvGroup.visible = false;

      // On Quest 3 if currently in VR session and AR is supported, switch seamlessly to immersive-ar!
      if (this.inXR && this.currentXRMode === 'immersive-vr' && this.arSupported) {
        await this.switchXRSessionMode('immersive-ar');
      }
    } else {
      this.scene.background = this.vrBgColor;
      this.scene.fog = this.vrFog;
      this.renderer.setClearColor(0x0b0f17, 1);
      this.renderer.setClearAlpha(1);
      this.labEnvGroup.visible = true;

      if (this.inXR && this.currentXRMode === 'immersive-ar' && this.xrSupported) {
        await this.switchXRSessionMode('immersive-vr');
      }
    }

    this.refreshSpatialButtonLabels();
    this.consoleDirty = true;
    this.emitSnapshot(true);
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.cameraPreset = preset;
    if (!this.inXR && this.currentScene !== 'landing') {
      const p = CAMERA_PRESETS[preset];
      this.camGoalPos.set(...p.pos);
      this.camGoalTarget.set(...p.target);
      this.camTransitionActive = true;
    }
    this.emitSnapshot(true);
  }

  public setGazeEnabled(enabled: boolean): void {
    this.gazeEnabled = enabled;
    this.gazeHoveredTarget = null;
    this.gazeDwellSec = 0;
    this.emitSnapshot(true);
  }

  public setAudioEnabled(enabled: boolean): void {
    this.sound.enabled = enabled;
    this.emitSnapshot(true);
  }

  public setTapThresholdMm(mm: number): void {
    this.tapThresholdMm = THREE.MathUtils.clamp(Math.round(mm), 12, 35);
    this.consoleDirty = true;
    this.emitSnapshot(true);
  }

  public setElevationSettings(partial: Partial<ElevationSettings>): void {
    const next: ElevationSettings = {
      ...this.elevationSettings,
      ...partial,
    };
    next.pitchMinDeg = THREE.MathUtils.clamp(Math.round(next.pitchMinDeg), -90, 0);
    next.pitchMaxDeg = THREE.MathUtils.clamp(Math.round(next.pitchMaxDeg), 0, 90);
    next.yawMinDeg = THREE.MathUtils.clamp(Math.round(next.yawMinDeg), -180, 0);
    next.yawMaxDeg = THREE.MathUtils.clamp(Math.round(next.yawMaxDeg), 0, 180);
    next.rollMinDeg = THREE.MathUtils.clamp(Math.round(next.rollMinDeg), -90, 0);
    next.rollMaxDeg = THREE.MathUtils.clamp(Math.round(next.rollMaxDeg), 0, 90);
    this.elevationSettings = next;
    this.consoleDirty = true;
    this.emitSnapshot(true);
  }

  public resetElevationSettings(): void {
    this.elevationSettings = { ...DEFAULT_ELEVATION_SETTINGS };
    this.consoleDirty = true;
    this.emitSnapshot(true);
  }

  public setSimulatorPoseAngles(partial: Partial<SimulatorPoseAngles>): void {
    this.simPoseAngles = {
      pitchDeg: THREE.MathUtils.clamp(
        Math.round(partial.pitchDeg ?? this.simPoseAngles.pitchDeg),
        -90,
        90,
      ),
      yawDeg: THREE.MathUtils.clamp(
        Math.round(partial.yawDeg ?? this.simPoseAngles.yawDeg),
        -180,
        180,
      ),
      rollDeg: THREE.MathUtils.clamp(
        Math.round(partial.rollDeg ?? this.simPoseAngles.rollDeg),
        -180,
        180,
      ),
    };
    this.leftHand.setSimulatorPoseAngles(this.simPoseAngles);
    this.rightHand.setSimulatorPoseAngles(this.simPoseAngles);
    this.consoleDirty = true;
    this.emitSnapshot(true);
  }

  public resetSimulatorPoseAngles(): void {
    this.setSimulatorPoseAngles({ ...DEFAULT_SIM_POSE_ANGLES });
  }

  public async startCamera(facing?: 'user' | 'environment'): Promise<void> {
    this.trackingState = 'mediapipe-loading';
    this.consoleDirty = true;
    this.emitSnapshot(true);

    const ok = await this.mediapipe.start(facing ?? this.mediapipe.facingMode);
    if (this.disposed) return;

    this.trackingState = ok ? 'mediapipe-live' : 'mediapipe-fallback';
    this.refreshSpatialButtonLabels();
    this.consoleDirty = true;
    this.emitSnapshot(true);
  }

  public stopCamera(): void {
    this.mediapipe.stop();
    this.aiCursorMesh.visible = false;
    this.trackingState =
      this.currentScene === 'ai' || this.currentScene === 'tfjs'
        ? 'mediapipe-fallback'
        : 'simulator';
    this.refreshSpatialButtonLabels();
    this.consoleDirty = true;
    this.emitSnapshot(true);
  }

  public toggleCamera(): void {
    if (this.mediapipe.isRunning || this.mediapipe.isLoading) {
      this.stopCamera();
    } else {
      this.startCamera();
    }
  }

  public flipCameraFacing(): void {
    const nextFacing = this.mediapipe.facingMode === 'user' ? 'environment' : 'user';
    this.mediapipe.facingMode = nextFacing;
    if (this.mediapipe.isRunning) {
      this.startCamera(nextFacing);
    } else {
      this.emitSnapshot(true);
    }
  }

  public toggleMirrorAIHand(): void {
    this.mediapipe.mirrorX = !this.mediapipe.mirrorX;
    this.emitSnapshot(true);
  }

  public setAIEnginePreference(pref: AIEnginePreference, restartIfActive = true): void {
    this.mediapipe.enginePreference = pref;
    this.consoleDirty = true;
    this.emitSnapshot(true);
    if (restartIfActive && (this.mediapipe.isRunning || this.mediapipe.isLoading)) {
      this.startCamera();
    }
  }

  public cycleAIEngine(): void {
    const order: AIEnginePreference[] = ['auto', 'tfjs', 'mediapipe'];
    const idx = order.indexOf(this.mediapipe.enginePreference);
    const next = order[(idx + 1) % order.length];
    this.setAIEnginePreference(next, true);
  }

  public async toggleAILandingPointer(): Promise<void> {
    this.aiLandingPointer = !this.aiLandingPointer;
    if (this.aiLandingPointer) {
      if (!this.mediapipe.isRunning) {
        await this.startCamera();
      }
    } else {
      this.aiCursorMesh.visible = false;
      if (this.currentScene === 'landing' && this.mediapipe.isRunning) {
        this.stopCamera();
      }
    }
    this.emitSnapshot(true);
  }

  public pressButtonSimulated(hand: HandSide, buttonIndex: number): void {
    const rig = hand === 'right' ? this.rightHand : this.leftHand;
    // Strictly block typing whenever this hand's palm is facing down or outside configured elevation bounds
    if (!rig.keysVisible) return;

    const list = hand === 'right' ? RIGHT_HAND_BUTTONS : LEFT_HAND_BUTTONS;
    const spec = list[buttonIndex];
    if (!spec) return;

    rig.triggerSimulatedTap(buttonIndex);
    this.handleButtonActivation(spec);
  }

  private handleButtonActivation(spec: FingerButtonSpec): void {
    // Handle Left Little Finger Layer Toggles (RST, UVW, XYZ) -> remaps Left Ring finger!
    if (spec.action === 'toggle-rst') {
      this.setLeftLayer('rst');
      this.sound.playSelect();
      this.lastPressedId = 'RST';
      this.consoleDirty = true;
      this.emitSnapshot(true);
      return;
    }

    if (spec.action === 'toggle-uvw') {
      this.setLeftLayer('uvw');
      this.sound.playSelect();
      this.lastPressedId = 'UVW';
      this.consoleDirty = true;
      this.emitSnapshot(true);
      return;
    }

    if (spec.action === 'toggle-xyz') {
      this.setLeftLayer('xyz');
      this.sound.playSelect();
      this.lastPressedId = 'XYZ';
      this.consoleDirty = true;
      this.emitSnapshot(true);
      return;
    }

    // Standard character output (resolving Left Hand UVW/XYZ overrides dynamically)
    const resolved = resolveButtonOutput(spec, this.leftLayer);
    this.sound.playKeyPress(spec.fingerIndex, spec.segmentIndex);
    this.lastPressedId = resolved.label;

    if (this.currentScene === 'landing') {
      this.emitSnapshot(true);
      return;
    }

    const now = performance.now();
    if (this.typingStartTimeMs === null) {
      this.typingStartTimeMs = now;
    }

    const target = PRACTICE_PHRASES[this.phraseIndex];
    const expectedChar = target[this.typedText.length];
    this.totalKeystrokes++;
    if (expectedChar === resolved.char) {
      this.correctKeystrokes++;
    }

    this.typedText += resolved.char;

    if (this.typedText === target) {
      this.sound.playPhraseComplete();
    }

    this.consoleDirty = true;
    this.emitSnapshot(true);
  }

  public handleBackspace(): void {
    if (this.typedText.length === 0) return;
    this.typedText = this.typedText.slice(0, -1);
    this.sound.playBackspace();
    this.consoleDirty = true;
    this.emitSnapshot(true);
  }

  public clearText(): void {
    this.typedText = '';
    this.typingStartTimeMs = null;
    this.totalKeystrokes = 0;
    this.correctKeystrokes = 0;
    this.lastPressedId = null;
    this.sound.playBackspace();
    this.consoleDirty = true;
    this.emitSnapshot(true);
  }

  public nextPhrase(): void {
    this.phraseIndex = (this.phraseIndex + 1) % PRACTICE_PHRASES.length;
    this.typedText = '';
    this.typingStartTimeMs = null;
    this.totalKeystrokes = 0;
    this.correctKeystrokes = 0;
    this.sound.playSelect();
    this.consoleDirty = true;
    this.emitSnapshot(true);
  }

  public toggleDemoTyping(): void {
    if (this.demoRunning) {
      this.demoRunning = false;
      this.demoQueue = [];
      this.refreshSpatialButtonLabels();
      this.emitSnapshot(true);
      return;
    }

    this.clearText();
    this.setLeftLayer('rst');

    // Bring simulator hands palm-up inside the active elevation bounds so Auto Demo visibly types
    if (!this.rightHand.keysVisible || !this.leftHand.keysVisible) {
      const safePitch = THREE.MathUtils.clamp(
        DEFAULT_SIM_POSE_ANGLES.pitchDeg,
        this.elevationSettings.pitchMinDeg,
        this.elevationSettings.pitchMaxDeg,
      );
      this.setSimulatorPoseAngles({ pitchDeg: safePitch, yawDeg: 0, rollDeg: 0 });
    }

    // Build full dual-hand tap sequence including actual Little finger RST / UVW / XYZ toggle presses!
    const target = PRACTICE_PHRASES[this.phraseIndex];
    const steps: Array<{ hand: HandSide; buttonIndex: number }> = [];
    let simLayer: LeftLayerMode = 'rst';

    for (const ch of target) {
      const rIdx = RIGHT_HAND_BUTTONS.findIndex((b) => b.char === ch);
      if (rIdx >= 0) {
        steps.push({ hand: 'right', buttonIndex: rIdx });
        continue;
      }

      const lUvwIdx = LEFT_HAND_BUTTONS.findIndex((b) => b.uvwChar === ch);
      if (lUvwIdx >= 0) {
        if (simLayer !== 'uvw') {
          steps.push({ hand: 'left', buttonIndex: 10 }); // Tap Little Intermediate (UVW toggle)
          simLayer = 'uvw';
        }
        steps.push({ hand: 'left', buttonIndex: lUvwIdx });
        continue;
      }

      const lXyzIdx = LEFT_HAND_BUTTONS.findIndex((b) => b.xyzChar === ch);
      if (lXyzIdx >= 0) {
        if (simLayer !== 'xyz') {
          steps.push({ hand: 'left', buttonIndex: 11 }); // Tap Little Proximal (XYZ toggle)
          simLayer = 'xyz';
        }
        steps.push({ hand: 'left', buttonIndex: lXyzIdx });
        continue;
      }

      const lBaseIdx = LEFT_HAND_BUTTONS.findIndex((b) => b.char === ch);
      if (lBaseIdx >= 0) {
        // Ring finger R/S/T are indices 6, 7, 8 — switch back via Little Distal (RST toggle, index 9)
        if (lBaseIdx >= 6 && lBaseIdx <= 8 && simLayer !== 'rst') {
          steps.push({ hand: 'left', buttonIndex: 9 });
          simLayer = 'rst';
        }
        steps.push({ hand: 'left', buttonIndex: lBaseIdx });
      }
    }

    this.demoQueue = steps;
    this.demoTimer = 0.15;
    this.demoRunning = true;
    this.refreshSpatialButtonLabels();
    this.emitSnapshot(true);
  }

  // ==================== WEBXR VR & MIXED REALITY SESSION MANAGEMENT ====================

  private async checkXRSupport(): Promise<void> {
    try {
      if ('xr' in navigator && navigator.xr) {
        const [vrOk, arOk] = await Promise.all([
          navigator.xr.isSessionSupported('immersive-vr').catch(() => false),
          navigator.xr.isSessionSupported('immersive-ar').catch(() => false),
        ]);
        this.xrSupported = vrOk;
        this.arSupported = arOk;
      }
    } catch {
      this.xrSupported = false;
      this.arSupported = false;
    }
    this.emitSnapshot(true);
  }

  private async switchXRSessionMode(targetMode: 'immersive-vr' | 'immersive-ar'): Promise<void> {
    if (this.currentXRSession) {
      await this.currentXRSession.end();
    }
    await this.startXRSession(targetMode);
  }

  private async startXRSession(mode: 'immersive-vr' | 'immersive-ar'): Promise<void> {
    if (!('xr' in navigator) || !navigator.xr) return;

    try {
      const session = await navigator.xr.requestSession(mode, {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking', 'layers'],
      });
      this.currentXRSession = session;
      this.currentXRMode = mode;
      this.inXR = true;
      this.controls.enabled = false;

      if (mode === 'immersive-ar') {
        this.mixedReality = true;
        this.scene.background = null;
        this.scene.fog = null;
        this.renderer.setClearAlpha(0);
        this.labEnvGroup.visible = false;
      }

      window.cancelAnimationFrame(this.frameId);
      window.clearTimeout(this.frameId);

      session.addEventListener('end', () => {
        this.currentXRSession = null;
        this.currentXRMode = null;
        this.inXR = false;
        this.controls.enabled = true;
        this.renderer.setAnimationLoop(null);
        this.onResize();
        this.emitSnapshot(true);
        if (!this.disposed) {
          this.startDesktopLoop();
        }
      });

      await this.renderer.xr.setSession(session);
      this.renderer.setAnimationLoop((time, frame) => {
        this.renderFrame(time, frame);
      });
      this.refreshSpatialButtonLabels();
      this.emitSnapshot(true);
    } catch {
      this.inXR = false;
      this.emitSnapshot(true);
    }
  }

  public async toggleVRSession(): Promise<void> {
    if (this.currentXRSession) {
      await this.currentXRSession.end();
      return;
    }
    const preferredMode: 'immersive-vr' | 'immersive-ar' =
      this.mixedReality && this.arSupported
        ? 'immersive-ar'
        : this.xrSupported
          ? 'immersive-vr'
          : 'immersive-ar';
    await this.startXRSession(preferredMode);
  }

  // ==================== RENDER & INTERACTION LOOP ====================

  private startDesktopLoop(): void {
    const tick = () => {
      if (this.disposed || this.inXR) return;
      this.renderFrame(performance.now(), undefined);
      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = window.requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = window.requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed || this.inXR) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private renderFrame(nowMs: number, xrFrame?: XRFrame): void {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.getElapsedTime();

    // 1. Camera smooth transitions
    if (!this.inXR) {
      if (this.camTransitionActive) {
        const lambda = 6.5;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.camGoalPos.x, lambda, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.camGoalPos.y, lambda, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.camGoalPos.z, lambda, dt);
        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.camGoalTarget.x, lambda, dt);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.camGoalTarget.y, lambda, dt);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.camGoalTarget.z, lambda, dt);
        if (
          this.camera.position.distanceToSquared(this.camGoalPos) < 0.0001 &&
          this.controls.target.distanceToSquared(this.camGoalTarget) < 0.0001
        ) {
          this.camTransitionActive = false;
        }
      }
      this.controls.update();
    }

    // 2. Dual-Hand Auto-Demo typing runner
    if (this.demoRunning && this.demoQueue.length > 0 && this.currentScene !== 'landing') {
      this.demoTimer -= dt;
      if (this.demoTimer <= 0) {
        const step = this.demoQueue.shift()!;
        this.pressButtonSimulated(step.hand, step.buttonIndex);
        this.demoTimer = 0.52;
        if (this.demoQueue.length === 0) {
          this.demoRunning = false;
          this.refreshSpatialButtonLabels();
          this.emitSnapshot(true);
        }
      }
    }

    // 3. Dual-Hand Tracking Update (Native WebXR vs MediaPipe AI vs Procedural Simulator)
    let rightHandLive = false;
    let leftHandLive = false;
    let aiPointerNdc: THREE.Vector2 | null = null;
    let aiPinchTrigger = false;

    const activeCam = this.inXR ? this.renderer.xr.getCamera() : this.camera;
    activeCam.getWorldDirection(_camForward);

    // A) Native WebXR Hand Tracking
    if (this.inXR && xrFrame && (this.currentScene === 'native' || this.currentScene === 'landing')) {
      const xrResult = this.readWebXRHands(xrFrame);
      rightHandLive = xrResult.hasRight;
      leftHandLive = xrResult.hasLeft;

      if (rightHandLive) {
        this.rightHand.updateFromJointPositions(
          this.xrRightJointBuf,
          dt,
          this.elevationSettings,
          _camForward,
        );
      }
      if (leftHandLive) {
        this.leftHand.updateFromJointPositions(
          this.xrLeftJointBuf,
          dt,
          this.elevationSettings,
          _camForward,
        );
      }
      if (rightHandLive || leftHandLive) {
        this.trackingState = 'webxr-hand';
      }

      this.processNativeXRHandUISelection(xrResult, nowMs);
    }

    // B) AI Vision Hand Tracking (Version 2 MediaPipe & Version 3 TensorFlow.js HandPose)
    if (!rightHandLive && !leftHandLive && this.mediapipe.isRunning) {
      const mp = this.mediapipe.update(activeCam, dt);
      if (mp) {
        aiPointerNdc = mp.aiPointerNdc;
        aiPinchTrigger = mp.aiPinchJustTriggered;

        const isAiWorkspace = this.currentScene === 'ai' || this.currentScene === 'tfjs';
        if (isAiWorkspace && !this.demoRunning) {
          if (mp.hasRightHand) {
            rightHandLive = true;
            this.rightHand.updateFromJointPositions(
              mp.rightJointsWorld,
              dt,
              this.elevationSettings,
              _camForward,
            );
          }
          if (mp.hasLeftHand) {
            leftHandLive = true;
            this.leftHand.updateFromJointPositions(
              mp.leftJointsWorld,
              dt,
              this.elevationSettings,
              _camForward,
            );
          }
          if (rightHandLive || leftHandLive) {
            this.trackingState = 'mediapipe-live';
          }
        }
      }
    }

    // C) Procedural Dual-Hand Simulator fallback (also drives visible Auto Demo in EVERY version!)
    if (!rightHandLive || this.demoRunning) {
      this.rightHand.updateSimulatedPose(elapsed, dt, this.elevationSettings, _camForward);
    }
    if (!leftHandLive || this.demoRunning) {
      this.leftHand.updateSimulatedPose(elapsed, dt, this.elevationSettings, _camForward);
    }

    // Sync 3D console + React HUD immediately whenever palm-up visibility transitions
    if (
      this.rightHand.keysVisible !== this.lastRightKeysVisible ||
      this.leftHand.keysVisible !== this.lastLeftKeysVisible
    ) {
      this.lastRightKeysVisible = this.rightHand.keysVisible;
      this.lastLeftKeysVisible = this.leftHand.keysVisible;
      this.consoleDirty = true;
      this.emitSnapshot(true);
    }

    if (!rightHandLive && !leftHandLive) {
      if (this.currentScene === 'native') {
        this.trackingState = this.inXR ? 'webxr-controller' : 'simulator';
      } else if (
        this.currentScene === 'ai' &&
        !this.mediapipe.isRunning &&
        !this.mediapipe.isLoading
      ) {
        this.trackingState = 'mediapipe-fallback';
      }
    }

    // 4. Evaluate physical fingertip-to-phalanx taps for BOTH Right & Left hands!
    if ((rightHandLive || leftHandLive) && this.currentScene !== 'landing') {
      const threshM = this.tapThresholdMm / 1000;
      let bestId: string | null = null;
      let bestDist: number | null = null;

      if (rightHandLive) {
        const rightTappers: THREE.Vector3[] = [this.rightHand.thumbTipWorld];
        if (leftHandLive) rightTappers.push(this.leftHand.indexTipWorld);
        const proxR = this.rightHand.evaluateTaps(rightTappers, threshM, nowMs, (spec) => {
          this.handleButtonActivation(spec);
        });
        if (proxR.closestId && proxR.closestDistanceMm !== null) {
          bestId = proxR.closestId;
          bestDist = proxR.closestDistanceMm;
        }
      }

      if (leftHandLive) {
        const leftTappers: THREE.Vector3[] = [this.leftHand.thumbTipWorld];
        if (rightHandLive) leftTappers.push(this.rightHand.indexTipWorld);
        const proxL = this.leftHand.evaluateTaps(leftTappers, threshM, nowMs, (spec) => {
          this.handleButtonActivation(spec);
        });
        if (
          proxL.closestId &&
          proxL.closestDistanceMm !== null &&
          (bestDist === null || proxL.closestDistanceMm < bestDist)
        ) {
          bestId = proxL.closestId;
          bestDist = proxL.closestDistanceMm;
        }
      }

      if (bestId !== this.closestButtonId || bestDist !== this.closestDistanceMm) {
        this.closestButtonId = bestId;
        this.closestDistanceMm = bestDist;
        this.consoleDirty = true;
      }
    } else if (this.closestButtonId !== null) {
      this.closestButtonId = null;
      this.closestDistanceMm = null;
      this.consoleDirty = true;
    }

    // 5. Evaluate 3D Spatial UI Interactions (Gaze, Controllers, AI Pointer, Mouse)
    this.updateSpatialUIInteractions(dt, aiPointerNdc, aiPinchTrigger);

    // 6. Redraw 3D Typing Terminal texture if dirty
    if (
      this.currentScene !== 'landing' &&
      this.consoleDirty &&
      nowMs - this.lastConsoleRedrawTime > 50
    ) {
      let palmGateHint: string | null = null;
      if (!this.rightHand.keysVisible && !this.leftHand.keysVisible) {
        const palmDown =
          this.elevationSettings.requirePalmUp &&
          (!this.rightHand.orientationStatus.palmUp || !this.leftHand.orientationStatus.palmUp);
        palmGateHint = palmDown
          ? 'Keys Hidden — Turn Palms Face Up'
          : 'Keys Hidden — Outside Elevation Limits';
      } else if (!this.rightHand.keysVisible) {
        palmGateHint = 'Right Keys Hidden — Check Palm / Angle';
      } else if (!this.leftHand.keysVisible) {
        palmGateHint = 'Left Keys Hidden — Check Palm / Angle';
      }

      this.consoleDisplay.redraw(
        this.currentScene,
        this.trackingState,
        this.getTypingMetrics(),
        this.tapThresholdMm,
        this.leftLayer,
        this.mixedReality,
        this.mediapipe.activeBackendLabel,
        palmGateHint,
      );
      this.consoleDirty = false;
      this.lastConsoleRedrawTime = nowMs;
    }

    if (nowMs - this.lastSnapshotTime > 220) {
      this.emitSnapshot(false);
      this.lastSnapshotTime = nowMs;
    }

    this.renderer.render(this.scene, this.camera);
  }

  private readWebXRHands(xrFrame: XRFrame): {
    hasRight: boolean;
    hasLeft: boolean;
  } {
    const refSpace = this.renderer.xr.getReferenceSpace();
    const session = this.renderer.xr.getSession();
    if (!refSpace || !session) return { hasRight: false, hasLeft: false };

    let hasRight = false;
    let hasLeft = false;

    for (const source of session.inputSources) {
      if (!source.hand) continue;
      const targetBuf =
        source.handedness === 'right'
          ? this.xrRightJointBuf
          : source.handedness === 'left'
            ? this.xrLeftJointBuf
            : null;
      if (!targetBuf) continue;

      let validCount = 0;
      for (let i = 0; i < XR_JOINT_FOR_LANDMARK.length; i++) {
        const jointName = XR_JOINT_FOR_LANDMARK[i] as XRHandJoint;
        const jointSpace = source.hand.get(jointName);
        if (!jointSpace) continue;
        const pose = xrFrame.getJointPose?.(jointSpace, refSpace);
        if (pose) {
          targetBuf[i].set(
            pose.transform.position.x,
            pose.transform.position.y,
            pose.transform.position.z,
          );
          validCount++;
        }
      }

      if (validCount >= 18) {
        if (source.handedness === 'right') hasRight = true;
        if (source.handedness === 'left') hasLeft = true;
      }
    }

    return { hasRight, hasLeft };
  }

  private processNativeXRHandUISelection(
    xrResult: { hasRight: boolean; hasLeft: boolean },
    nowMs: number,
  ): void {
    if (nowMs < this.xrPokeCooldownUntil) return;
    const targets = this.getActiveSpatialTargets();

    const checkHand = (joints: THREE.Vector3[], slotIdx: number) => {
      const indexTip = joints[8];
      const thumbTip = joints[4];
      const wrist = joints[0];

      // 1. Direct index-tip poke check
      for (const t of targets) {
        t.mesh.getWorldPosition(_tempVec);
        const dist = indexTip.distanceTo(_tempVec);
        const pokeRadius = t.sceneScope === 'landing' && t.id !== 'landing-mr-toggle' ? 0.24 : 0.085;
        if (dist < pokeRadius) {
          this.xrPokeCooldownUntil = nowMs + 650;
          this.sound.playSelect();
          t.onActivate();
          return;
        }
      }

      // 2. Thumb-Index pinch raycast from wrist -> index tip
      const pinchDist = thumbTip.distanceTo(indexTip);
      const isPinching = pinchDist < 0.025;
      if (isPinching && !this.xrPinchLatch[slotIdx]) {
        _rayOrigin.copy(wrist);
        _rayDir.subVectors(indexTip, wrist).normalize();
        this.raycaster.set(_rayOrigin, _rayDir);
        const hits = this.raycaster.intersectObjects(this.getActiveSpatialMeshes(), false);
        if (hits.length > 0) {
          const targetId = hits[0].object.userData.targetId as string;
          const target = targets.find((item) => item.id === targetId);
          if (target) {
            this.xrPokeCooldownUntil = nowMs + 550;
            this.sound.playSelect();
            target.onActivate();
          }
        }
      }
      this.xrPinchLatch[slotIdx] = isPinching;
    };

    if (xrResult.hasRight) checkHand(this.xrRightJointBuf, 0);
    if (xrResult.hasLeft) checkHand(this.xrLeftJointBuf, 1);
  }

  private updateSpatialUIInteractions(
    dt: number,
    aiPointerNdc: THREE.Vector2 | null,
    aiPinchTrigger: boolean,
  ): void {
    const activeTargets = this.getActiveSpatialTargets();
    const activeMeshes = activeTargets.map((t) => t.mesh);
    const hoveredSet = new Set<string>();

    // 1. Desktop Mouse Hover
    if (!this.inXR && this.pointerInside) {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const hits = this.raycaster.intersectObjects(activeMeshes, false);
      if (hits.length > 0) {
        hoveredSet.add(hits[0].object.userData.targetId as string);
        this.renderer.domElement.style.cursor = 'pointer';
      } else {
        const keyHits = this.raycaster.intersectObjects(this.allKeyHitProxies, false);
        const hitVisibleKey =
          keyHits.length > 0 &&
          ((keyHits[0].object.userData.hand === 'right' && this.rightHand.keysVisible) ||
            (keyHits[0].object.userData.hand === 'left' && this.leftHand.keysVisible));
        this.renderer.domElement.style.cursor = hitVisibleKey ? 'pointer' : 'grab';
      }
    }

    // 2. WebXR Controller Rays
    if (this.inXR) {
      for (let i = 0; i < this.controllers.length; i++) {
        const ctrl = this.controllers[i];
        const line = this.controllerLines[i];
        const dot = this.controllerDots[i];
        if (!line.visible) {
          dot.visible = false;
          continue;
        }
        _tempMatrix.identity().extractRotation(ctrl.matrixWorld);
        _rayOrigin.setFromMatrixPosition(ctrl.matrixWorld);
        _rayDir.set(0, 0, -1).applyMatrix4(_tempMatrix).normalize();
        this.raycaster.set(_rayOrigin, _rayDir);

        const hits = this.raycaster.intersectObjects(activeMeshes, false);
        if (hits.length > 0) {
          hoveredSet.add(hits[0].object.userData.targetId as string);
          dot.position.copy(hits[0].point);
          dot.visible = true;
        } else {
          dot.visible = false;
        }
      }
    }

    // 3. AI Model Hand Pointer Selection
    if (
      aiPointerNdc &&
      (this.currentScene === 'landing' || this.currentScene === 'ai' || this.currentScene === 'tfjs')
    ) {
      const cam = this.inXR ? this.renderer.xr.getCamera() : this.camera;
      this.raycaster.setFromCamera(aiPointerNdc, cam);
      const hits = this.raycaster.intersectObjects(activeMeshes, false);
      if (hits.length > 0) {
        const hit = hits[0];
        const targetId = hit.object.userData.targetId as string;
        hoveredSet.add(targetId);

        this.aiCursorMesh.visible = true;
        this.aiCursorMesh.position.copy(hit.point).addScaledVector(
          _tempVec.copy(cam.position).sub(hit.point).normalize(),
          0.015,
        );
        this.aiCursorMesh.lookAt(cam.position);

        if (aiPinchTrigger) {
          const target = activeTargets.find((t) => t.id === targetId);
          if (target) {
            this.sound.playSelect();
            target.onActivate();
          }
        }
      } else {
        this.aiCursorMesh.visible = false;
      }
    } else {
      this.aiCursorMesh.visible = false;
    }

    // 4. Gaze Dwell Selection
    const gazeActive = this.inXR || this.gazeEnabled;
    this.gazeReticleGroup.visible = gazeActive;
    let gazeTarget: InteractiveSpatialTarget | null = null;

    if (gazeActive) {
      const cam = this.inXR ? this.renderer.xr.getCamera() : this.camera;
      if (this.inXR) {
        cam.getWorldPosition(_rayOrigin);
        cam.getWorldQuaternion(_tempQuat);
        _rayDir.set(0, 0, -1).applyQuaternion(_tempQuat).normalize();
        this.raycaster.set(_rayOrigin, _rayDir);
      } else {
        this.raycaster.setFromCamera(_ndcCenter, this.camera);
      }

      const gazeHits = this.raycaster.intersectObjects(activeMeshes, false);
      if (gazeHits.length > 0) {
        const targetId = gazeHits[0].object.userData.targetId as string;
        gazeTarget = activeTargets.find((t) => t.id === targetId) ?? null;
        if (gazeTarget) hoveredSet.add(targetId);
      }
    }

    if (gazeTarget && gazeTarget === this.gazeHoveredTarget) {
      this.gazeDwellSec += dt;
      const progress = THREE.MathUtils.clamp(this.gazeDwellSec / this.gazeDurationSec, 0, 1);
      const scale = 1 + progress * 0.48;
      this.gazeRingMesh.scale.setScalar(scale);
      this.gazeFillMat.opacity = 0.45 + progress * 0.55;

      if (this.gazeDwellSec >= this.gazeDurationSec) {
        this.gazeDwellSec = 0;
        this.gazeHoveredTarget = null;
        this.sound.playSelect();
        gazeTarget.onActivate();
        return;
      }
    } else {
      this.gazeHoveredTarget = gazeTarget;
      this.gazeDwellSec = 0;
      this.gazeRingMesh.scale.setScalar(1);
      this.gazeFillMat.opacity = 0.4;
    }

    // 5. Update spatial target hover elevation & canvas redraws
    const gazeProgress = this.gazeHoveredTarget
      ? THREE.MathUtils.clamp(this.gazeDwellSec / this.gazeDurationSec, 0, 1)
      : 0;

    for (const t of activeTargets) {
      const isHovered = hoveredSet.has(t.id);
      const targetProgress = this.gazeHoveredTarget === t ? gazeProgress : 0;
      const dwellBucket = Math.floor(targetProgress * 20);

      if (isHovered && !t.hovered) {
        this.sound.playHover();
      }

      if (isHovered !== t.hovered || dwellBucket !== t.lastDwellBucket) {
        t.hovered = isHovered;
        t.lastDwellBucket = dwellBucket;
        let overrideLabel: string | undefined;
        let activeHighlight = false;

        if (t === this.demoWorkspaceTarget) {
          overrideLabel = this.demoRunning ? 'Stop Demo' : 'Auto Demo';
          activeHighlight = this.demoRunning;
        } else if (t === this.cameraWorkspaceTarget) {
          const isCamScene = this.currentScene === 'ai' || this.currentScene === 'tfjs';
          overrideLabel = isCamScene
            ? this.mediapipe.isRunning
              ? 'Stop Cam'
              : 'Start Cam'
            : 'Reset View';
          activeHighlight = isCamScene && this.mediapipe.isRunning;
        } else if (t === this.mrWorkspaceTarget) {
          overrideLabel = this.mixedReality ? 'MR: On' : 'MR: Off';
          activeHighlight = this.mixedReality;
        } else if (t === this.mrLandingTarget) {
          overrideLabel = this.mixedReality ? 'Mixed Reality: On' : 'Mixed Reality: Off';
          activeHighlight = this.mixedReality;
        }

        t.redraw(isHovered, targetProgress, overrideLabel, activeHighlight);
      }

      const goalZ = t.baseZ + (isHovered ? 0.032 : 0);
      t.group.position.z = THREE.MathUtils.damp(t.group.position.z, goalZ, 12, dt);
    }
  }

  private getTypingMetrics(): TypingMetrics {
    const targetPhrase = PRACTICE_PHRASES[this.phraseIndex];
    let wpm = 0;
    if (this.typingStartTimeMs !== null && this.typedText.length > 0) {
      const elapsedMin = Math.max((performance.now() - this.typingStartTimeMs) / 60000, 1 / 60);
      wpm = Math.round(this.typedText.length / 5 / elapsedMin);
    }
    const accuracy =
      this.totalKeystrokes > 0
        ? Math.round((this.correctKeystrokes / this.totalKeystrokes) * 100)
        : 100;

    return {
      typedText: this.typedText,
      targetPhrase,
      phraseIndex: this.phraseIndex,
      wpm,
      accuracy,
      totalKeystrokes: this.totalKeystrokes,
      lastPressedId: this.lastPressedId,
      closestButtonId: this.closestButtonId,
      closestDistanceMm: this.closestDistanceMm,
    };
  }

  private emitSnapshot(immediate: boolean): void {
    if (immediate) {
      this.lastSnapshotTime = performance.now();
    }
    this.onSnapshot({
      scene: this.currentScene,
      inXR: this.inXR,
      xrSupported: this.xrSupported,
      arSupported: this.arSupported,
      mixedReality: this.mixedReality,
      leftLayer: this.leftLayer,
      trackingState: this.trackingState,
      gazeEnabled: this.gazeEnabled,
      audioEnabled: this.sound.enabled,
      tapThresholdMm: this.tapThresholdMm,
      cameraActive: this.mediapipe.isRunning,
      cameraFacing: this.mediapipe.facingMode,
      mirrorAIHand: this.mediapipe.mirrorX,
      aiEnginePreference: this.mediapipe.enginePreference,
      aiBackendActive: this.mediapipe.activeBackendLabel,
      aiError: this.mediapipe.error,
      aiLandingPointer: this.aiLandingPointer,
      demoRunning: this.demoRunning,
      cameraPreset: this.cameraPreset,
      elevationSettings: { ...this.elevationSettings },
      simPoseAngles: { ...this.simPoseAngles },
      rightOrientation: { ...this.rightHand.orientationStatus },
      leftOrientation: { ...this.leftHand.orientationStatus },
      typing: this.getTypingMetrics(),
    });
  }

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.renderer.setAnimationLoop(null);

    if (this.currentXRSession) {
      this.currentXRSession.end().catch(() => {});
    }

    const dom = this.renderer.domElement;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointerleave', this.onPointerLeave);
    dom.removeEventListener('webglcontextlost', this.onContextLost);

    this.mediapipe.dispose();
    this.rightHand.dispose();
    this.leftHand.dispose();
    this.sound.dispose();
    this.controls.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.renderer.dispose();

    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
