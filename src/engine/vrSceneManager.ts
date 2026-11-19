import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AppScene,
  CameraPreset,
  FINGER_BUTTONS,
  FingerButtonSpec,
  PRACTICE_PHRASES,
  SceneSnapshot,
  TrackingState,
  TypingMetrics,
  XR_JOINT_FOR_LANDMARK,
} from '../data/keyboardLayout';
import { LeftPointerHandRig, RightHandKeyboardRig } from './handRig';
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
const _ndcCenter = new THREE.Vector2(0, 0);

interface InteractiveSpatialTarget {
  id: string;
  mesh: THREE.Mesh;
  group: THREE.Group;
  sceneScope: 'landing' | 'workspace';
  onActivate: () => void;
  redraw: (hovered: boolean, dwellProgress: number, overrideLabel?: string) => void;
  baseZ: number;
  hovered: boolean;
  lastDwellBucket: number;
}

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  ergonomic: { pos: [0.02, 1.42, 0.04], target: [0.02, 1.31, -0.78] },
  closeup: { pos: [-0.02, 1.24, -0.14], target: [0.04, 1.21, -0.45] },
  overview: { pos: [0.46, 1.62, 0.28], target: [0.0, 1.28, -0.72] },
  console: { pos: [0.0, 1.52, -0.18], target: [0.0, 1.44, -1.16] },
};

const LANDING_CAMERA = {
  pos: [0.0, 1.48, 0.24] as [number, number, number],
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
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly clock = new THREE.Clock();

  private readonly sound = new TactileSoundEngine();
  private readonly rightHand: RightHandKeyboardRig;
  private readonly leftHand: LeftPointerHandRig;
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

  // Interactive spatial UI targets (Landing cards + Workspace 3D buttons)
  private readonly spatialTargets: InteractiveSpatialTarget[] = [];
  private action5Target: InteractiveSpatialTarget | null = null;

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

  // Application state
  private currentScene: AppScene = 'landing';
  private inXR = false;
  private xrSupported = false;
  private trackingState: TrackingState = 'simulator';
  private gazeEnabled = false;
  private tapThresholdMm = 19;
  private aiLandingPointer = false;
  private cameraPreset: CameraPreset = 'ergonomic';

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
  private demoQueue: string[] = [];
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

    // 1. Renderer setup with modern color pipeline & software WebGL guard
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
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
    this.scene.background = new THREE.Color(0x0b0f17);
    this.scene.fog = new THREE.FogExp2(0x0b0f17, 0.085);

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

    // 5. Hand Rigs (Right 12-Button Phalanx Keyboard + Left Pointer)
    this.rightHand = new RightHandKeyboardRig(maxAniso);
    this.leftHand = new LeftPointerHandRig();
    this.scene.add(this.rightHand.root);
    this.scene.add(this.leftHand.root);

    // 6. Landing Page 3D Spatial UI
    this.buildLandingScene(maxAniso);
    this.scene.add(this.landingGroup);

    // 7. Workspace 3D Spatial Typing Terminal & Console Buttons
    this.consoleDisplay = createTypingConsoleCanvas(maxAniso);
    this.buildWorkspaceScene(maxAniso);
    this.scene.add(this.workspaceGroup);
    this.workspaceGroup.visible = false;

    // 8. Gaze Dwell Reticle (attached to camera) & AI Hand Pointer Cursor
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

    // Check WebXR immersive-vr capability
    this.checkXRSupport();

    // Position preview hand on landing pedestal
    this.applyHandAnchorForScene('landing');

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.emitSnapshot(true);
    this.startDesktopLoop();
  }

  private buildLightingAndStudio(maxAniso: number): void {
    // 3-point warm/cool studio rig
    const hemi = new THREE.HemisphereLight(0xb8d4ff, 0x161f30, 0.78);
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

    // Architectural calibration floor (y = 0)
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

    // Subtle elevated center standing calibration dais (grounded flush at y=0, +0.02 offset)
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

    // 6 composite architectural lab perimeter columns (3-part: plinth, shaft, cap)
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
    const headerGeo = new THREE.PlaneGeometry(1.75, 0.35);
    const headerMat = new THREE.MeshBasicMaterial({
      map: headerTex,
      transparent: true,
    });
    const headerMesh = new THREE.Mesh(headerGeo, headerMat);
    headerMesh.position.set(0, 2.06, -1.62);
    this.landingGroup.add(headerMesh);
    this.disposables.push(headerTex, headerGeo, headerMat);

    // 2. Two Sculpted 3D Spatial Portal Cards (Version 1 Native & Version 2 AI)
    const createPortalCard = (
      id: string,
      xPos: number,
      rotY: number,
      options: Parameters<typeof createPortalCardCanvas>[0],
      onActivate: () => void,
    ) => {
      const group = new THREE.Group();
      group.position.set(xPos, 1.46, -1.52);
      group.rotation.y = rotY;

      const cardW = 0.94;
      const cardH = 0.62;

      // Composite backing frame chassis
      const chassisGeo = new THREE.BoxGeometry(cardW + 0.036, cardH + 0.036, 0.026);
      const chassisMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        metalness: 0.72,
        roughness: 0.3,
      });
      const chassis = new THREE.Mesh(chassisGeo, chassisMat);
      chassis.position.z = -0.015;
      chassis.castShadow = true;

      // Thin brushed metallic accent frame lip
      const lipGeo = new THREE.BoxGeometry(cardW + 0.044, cardH + 0.044, 0.008);
      const lipMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(options.accentColor),
        metalness: 0.85,
        roughness: 0.25,
      });
      const lip = new THREE.Mesh(lipGeo, lipMat);
      lip.position.z = -0.024;

      // Front crisp canvas face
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
        baseZ: -1.52,
        hovered: false,
        lastDwellBucket: -1,
      });
    };

    createPortalCard(
      'select-native',
      -0.54,
      0.22,
      {
        versionTag: 'VERSION 01 · WEBXR NATIVE',
        title: 'Native Hand Tracking',
        subtitle: 'Direct XRHand 25-joint skeletal midpoint alignment',
        bullets: [
          'Zero-latency Quest 3 native WebXR hand joints',
          'Thumb-to-phalanx & left-index tap recognition',
          'Includes 3D interactive simulator on PC & mobile',
        ],
        devices: 'META QUEST 3  ·  PCVR LINK  ·  WEBXR',
        accentColor: '#F59E0B',
        ctaLabel: 'Launch Native WebXR Version',
      },
      () => this.setScene('native'),
    );

    createPortalCard(
      'select-ai',
      0.54,
      -0.22,
      {
        versionTag: 'VERSION 02 · MEDIAPIPE AI',
        title: 'AI Vision Hand Tracking',
        subtitle: 'Real-time 21-landmark 3D camera hand inference',
        bullets: [
          'Powered by MediaPipe HandLandmarker model',
          'Front & rear camera support for S25 Edge & PC',
          'Works in standard browser without XR headset',
        ],
        devices: 'SAMSUNG S25 EDGE  ·  LEGION 5 WEBCAM  ·  VR',
        accentColor: '#38BDF8',
        ctaLabel: 'Launch AI Vision Version',
      },
      () => this.setScene('ai'),
    );

    // Subtle calibration ring beneath the live preview hand on the landing page
    const previewRingGeo = new THREE.TorusGeometry(0.15, 0.004, 12, 48);
    previewRingGeo.rotateX(Math.PI / 2);
    const previewRingMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.8,
      roughness: 0.25,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.25,
    });
    const previewRing = new THREE.Mesh(previewRingGeo, previewRingMat);
    previewRing.position.set(0, 0.88, -0.78);
    this.landingGroup.add(previewRing);
    this.disposables.push(previewRingGeo, previewRingMat);
  }

  private buildWorkspaceScene(maxAniso: number): void {
    // 1. Floating 3D Spatial Typing Terminal
    const termGroup = new THREE.Group();
    termGroup.position.set(0, 1.62, -1.16);
    termGroup.rotation.x = 0.08;

    const termW = 1.24;
    const termH = 0.55;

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

    // Subtle machined support rail underneath monitor
    const railGeo = new THREE.BoxGeometry(termW * 0.86, 0.014, 0.022);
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

    // 2. Five Interactive 3D Spatial Console Action Buttons (including prominent Return to Landing!)
    const btnConfigs = [
      {
        id: 'btn-landing',
        label: '← Landing Page',
        accent: '#F59E0B',
        isPrimary: true,
        x: -0.48,
        onActivate: () => this.setScene('landing'),
      },
      {
        id: 'btn-backspace',
        label: 'Backspace',
        accent: '#94A3B8',
        isPrimary: false,
        x: -0.24,
        onActivate: () => this.handleBackspace(),
      },
      {
        id: 'btn-clear',
        label: 'Clear Text',
        accent: '#94A3B8',
        isPrimary: false,
        x: 0.0,
        onActivate: () => this.clearText(),
      },
      {
        id: 'btn-next',
        label: 'Next Phrase',
        accent: '#10B981',
        isPrimary: false,
        x: 0.24,
        onActivate: () => this.nextPhrase(),
      },
      {
        id: 'btn-mode-action',
        label: 'Auto Demo',
        accent: '#38BDF8',
        isPrimary: false,
        x: 0.48,
        onActivate: () => {
          if (this.currentScene === 'ai') {
            this.toggleCamera();
          } else {
            this.toggleDemoTyping();
          }
        },
      },
    ];

    const btnW = 0.215;
    const btnH = 0.068;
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
      if (cfg.id === 'btn-mode-action') {
        this.action5Target = target;
      }
    });
  }

  private buildGazeReticle(): void {
    // Center subtle dot
    const dotGeo = new THREE.CircleGeometry(0.0032, 16);
    const dotMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
    });
    const dot = new THREE.Mesh(dotGeo, dotMat);
    dot.renderOrder = 30;

    // Outer progress ring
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

    // 1. Check 3D spatial targets (Landing cards or Workspace console buttons)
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

    // 2. Check the 12 phalanx finger buttons directly!
    const keyHits = this.raycaster.intersectObjects(this.rightHand.hitProxies, false);
    if (keyHits.length > 0) {
      const btnIdx = keyHits[0].object.userData.buttonIndex as number;
      if (typeof btnIdx === 'number') {
        this.pressButtonSimulated(btnIdx);
      }
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (this.currentScene === 'landing') {
      if (e.key === '1') this.setScene('native');
      if (e.key === '2') this.setScene('ai');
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
      this.pressButtonSimulated(11); // Space button at Little Proximal
      return;
    }
    const upper = e.key.toUpperCase();
    const idx = FINGER_BUTTONS.findIndex((b) => b.id === upper);
    if (idx >= 0) {
      this.pressButtonSimulated(idx);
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
      const keyHits = this.raycaster.intersectObjects(this.rightHand.hitProxies, false);
      if (keyHits.length > 0) {
        const idx = keyHits[0].object.userData.buttonIndex as number;
        this.pressButtonSimulated(idx);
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
      this.rightHand.simAnchorPosition.set(0.0, 0.94, -0.78);
      this.rightHand.simAnchorEuler.set(-0.2, -0.1, 0.04);
    } else {
      this.rightHand.simAnchorPosition.set(0.04, 1.11, -0.44);
      this.rightHand.simAnchorEuler.set(-0.22, -0.16, 0.06);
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

    // Update 5th spatial console button label dynamically
    if (this.action5Target) {
      const label =
        next === 'ai'
          ? this.mediapipe.isRunning
            ? 'Stop Camera'
            : 'Start Camera'
          : 'Auto Demo';
      this.action5Target.redraw(false, 0, label);
    }

    // Stop camera if leaving AI (unless AI landing pointer is explicitly enabled)
    if (next === 'native') {
      if (this.mediapipe.isRunning) this.mediapipe.stop();
      this.trackingState = this.inXR ? 'webxr-controller' : 'simulator';
    } else if (next === 'ai') {
      this.trackingState = this.mediapipe.isRunning ? 'mediapipe-live' : 'mediapipe-fallback';
      // Auto-start MediaPipe camera when entering Version 2 (AI)
      if (!this.mediapipe.isRunning && !this.mediapipe.isLoading) {
        this.startCamera();
      }
    } else {
      // Returned to landing
      if (!this.aiLandingPointer && this.mediapipe.isRunning) {
        this.mediapipe.stop();
      }
      this.trackingState = 'simulator';
    }

    // Smooth camera choreography outside XR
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

  public async startCamera(facing?: 'user' | 'environment'): Promise<void> {
    this.trackingState = 'mediapipe-loading';
    this.consoleDirty = true;
    this.emitSnapshot(true);

    const ok = await this.mediapipe.start(facing ?? this.mediapipe.facingMode);
    if (this.disposed) return;

    this.trackingState = ok ? 'mediapipe-live' : 'mediapipe-fallback';
    if (this.action5Target && this.currentScene === 'ai') {
      this.action5Target.redraw(false, 0, ok ? 'Stop Camera' : 'Start Camera');
    }
    this.consoleDirty = true;
    this.emitSnapshot(true);
  }

  public stopCamera(): void {
    this.mediapipe.stop();
    this.aiCursorMesh.visible = false;
    this.trackingState = this.currentScene === 'ai' ? 'mediapipe-fallback' : 'simulator';
    if (this.action5Target && this.currentScene === 'ai') {
      this.action5Target.redraw(false, 0, 'Start Camera');
    }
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

  public pressButtonSimulated(buttonIndex: number): void {
    const spec = FINGER_BUTTONS[buttonIndex];
    if (!spec) return;
    this.rightHand.triggerSimulatedTap(buttonIndex);
    this.commitKeystroke(spec);
  }

  private commitKeystroke(spec: FingerButtonSpec): void {
    this.sound.playKeyPress(spec.fingerIndex, spec.segmentIndex);
    this.lastPressedId = spec.label;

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
    if (expectedChar === spec.char) {
      this.correctKeystrokes++;
    }

    this.typedText += spec.char;

    // Check if practice phrase completed cleanly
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
      this.emitSnapshot(true);
      return;
    }
    this.clearText();
    const target = PRACTICE_PHRASES[this.phraseIndex];
    this.demoQueue = target.split('');
    this.demoTimer = 0.15;
    this.demoRunning = true;
    this.emitSnapshot(true);
  }

  // ==================== WEBXR SESSION MANAGEMENT ====================

  private async checkXRSupport(): Promise<void> {
    try {
      if ('xr' in navigator && navigator.xr) {
        this.xrSupported = await navigator.xr.isSessionSupported('immersive-vr');
      }
    } catch {
      this.xrSupported = false;
    }
    this.emitSnapshot(true);
  }

  public async toggleVRSession(): Promise<void> {
    if (this.currentXRSession) {
      await this.currentXRSession.end();
      return;
    }
    if (!('xr' in navigator) || !navigator.xr) return;

    try {
      const session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking', 'layers'],
      });
      this.currentXRSession = session;
      this.inXR = true;
      this.controls.enabled = false;

      // Cancel desktop loop and hand over to WebXR setAnimationLoop
      window.cancelAnimationFrame(this.frameId);
      window.clearTimeout(this.frameId);

      session.addEventListener('end', () => {
        this.currentXRSession = null;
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
      this.emitSnapshot(true);
    } catch {
      this.inXR = false;
      this.emitSnapshot(true);
    }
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

    // 1. Camera smooth transitions (desktop/mobile)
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

    // 2. Auto-Demo typing runner
    if (this.demoRunning && this.demoQueue.length > 0 && this.currentScene !== 'landing') {
      this.demoTimer -= dt;
      if (this.demoTimer <= 0) {
        const nextChar = this.demoQueue.shift()!;
        const idx = FINGER_BUTTONS.findIndex((b) => b.char === nextChar);
        if (idx >= 0) {
          this.pressButtonSimulated(idx);
        }
        this.demoTimer = 0.56;
        if (this.demoQueue.length === 0) {
          this.demoRunning = false;
          this.emitSnapshot(true);
        }
      }
    }

    // 3. Hand Tracking Update (Native WebXR vs MediaPipe AI vs Procedural Simulator)
    const activeTappingPoints: THREE.Vector3[] = [];
    let rightHandLive = false;
    let leftHandLive = false;
    let aiPointerNdc: THREE.Vector2 | null = null;
    let aiPinchTrigger = false;

    // A) Native WebXR Hand Tracking (Quest 3 / WebXR Hand Input API)
    if (this.inXR && xrFrame && (this.currentScene === 'native' || this.currentScene === 'landing')) {
      const xrResult = this.readWebXRHands(xrFrame);
      rightHandLive = xrResult.hasRight;
      leftHandLive = xrResult.hasLeft;

      if (rightHandLive) {
        this.rightHand.updateFromJointPositions(this.xrRightJointBuf, dt);
        activeTappingPoints.push(this.rightHand.thumbTipWorld);
        this.trackingState = 'webxr-hand';
      }
      if (leftHandLive) {
        this.leftHand.updateFromJointPositions(this.xrLeftJointBuf);
        activeTappingPoints.push(this.leftHand.indexTipWorld);
      } else {
        this.leftHand.hide();
      }

      // Allow Native Hand Tracking poke & pinch selection on Landing cards & 3D console buttons!
      this.processNativeXRHandUISelection(xrResult, nowMs);
    }

    // B) MediaPipe AI Vision Hand Tracking (Version 2 AI OR Landing AI Pointer)
    if (!rightHandLive && this.mediapipe.isRunning) {
      const activeCam = this.inXR ? this.renderer.xr.getCamera() : this.camera;
      const mp = this.mediapipe.update(activeCam, dt);
      if (mp) {
        aiPointerNdc = mp.aiPointerNdc;
        aiPinchTrigger = mp.aiPinchJustTriggered;

        if (this.currentScene === 'ai') {
          if (mp.hasRightHand) {
            rightHandLive = true;
            this.rightHand.updateFromJointPositions(mp.rightJointsWorld, dt);
            activeTappingPoints.push(this.rightHand.thumbTipWorld);
            this.trackingState = 'mediapipe-live';
          }
          if (mp.hasLeftHand) {
            leftHandLive = true;
            this.leftHand.updateFromJointPositions(mp.leftJointsWorld);
            activeTappingPoints.push(this.leftHand.indexTipWorld);
          } else {
            this.leftHand.hide();
          }
        }
      }
    }

    // C) Procedural 3D Hand Simulator fallback (when live hand isn't currently visible)
    if (!rightHandLive) {
      this.rightHand.updateSimulatedPose(elapsed, dt);
      this.leftHand.hide();
      if (this.currentScene === 'native') {
        this.trackingState = this.inXR ? 'webxr-controller' : 'simulator';
      } else if (this.currentScene === 'ai' && !this.mediapipe.isRunning && !this.mediapipe.isLoading) {
        this.trackingState = 'mediapipe-fallback';
      }
    }

    // 4. Evaluate physical fingertip-to-phalanx taps when live hand is active in Workspace
    if (rightHandLive && this.currentScene !== 'landing' && activeTappingPoints.length > 0) {
      const prox = this.rightHand.evaluateTaps(
        activeTappingPoints,
        this.tapThresholdMm / 1000,
        nowMs,
        (spec) => {
          this.commitKeystroke(spec);
        },
      );
      if (
        prox.closestId !== this.closestButtonId ||
        prox.closestDistanceMm !== this.closestDistanceMm
      ) {
        this.closestButtonId = prox.closestId;
        this.closestDistanceMm = prox.closestDistanceMm;
        this.consoleDirty = true;
      }
    } else if (this.closestButtonId !== null) {
      this.closestButtonId = null;
      this.closestDistanceMm = null;
      this.consoleDirty = true;
    }

    // 5. Evaluate 3D Spatial UI Interactions (Gaze Dwell, Controllers, AI Pointer, Mouse Hover)
    this.updateSpatialUIInteractions(dt, aiPointerNdc, aiPinchTrigger);

    // 6. Redraw 3D Typing Terminal texture if dirty (throttled to ~20Hz max)
    if (
      this.currentScene !== 'landing' &&
      this.consoleDirty &&
      nowMs - this.lastConsoleRedrawTime > 50
    ) {
      this.consoleDisplay.redraw(
        this.currentScene,
        this.trackingState,
        this.getTypingMetrics(),
        this.tapThresholdMm,
      );
      this.consoleDirty = false;
      this.lastConsoleRedrawTime = nowMs;
    }

    // Periodic UI snapshot update (for live WPM & proximity readout)
    if (nowMs - this.lastSnapshotTime > 220) {
      this.emitSnapshot(false);
      this.lastSnapshotTime = nowMs;
    }

    // 7. Render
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

      // 1. Direct index-tip poke check against spatial buttons / landing cards
      for (const t of targets) {
        t.mesh.getWorldPosition(_tempVec);
        const dist = indexTip.distanceTo(_tempVec);
        const pokeRadius = t.sceneScope === 'landing' ? 0.24 : 0.085;
        if (dist < pokeRadius) {
          this.xrPokeCooldownUntil = nowMs + 650;
          this.sound.playSelect();
          t.onActivate();
          return;
        }
      }

      // 2. Thumb-Index pinch raycast from wrist -> index tip (works from a distance on Landing Page!)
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
        const keyHits = this.raycaster.intersectObjects(this.rightHand.hitProxies, false);
        this.renderer.domElement.style.cursor = keyHits.length > 0 ? 'pointer' : 'grab';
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

    // 3. AI Model Hand Pointer Selection (Landing Page & Workspace 3D buttons!)
    if (aiPointerNdc && (this.currentScene === 'landing' || this.currentScene === 'ai')) {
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

    // 4. Gaze Dwell Selection (Always active in VR, and toggleable on desktop/mobile!)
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
        const overrideLabel =
          t === this.action5Target && this.currentScene === 'ai'
            ? this.mediapipe.isRunning
              ? 'Stop Camera'
              : 'Start Camera'
            : undefined;
        t.redraw(isHovered, targetProgress, overrideLabel);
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
      trackingState: this.trackingState,
      gazeEnabled: this.gazeEnabled,
      audioEnabled: this.sound.enabled,
      tapThresholdMm: this.tapThresholdMm,
      cameraActive: this.mediapipe.isRunning,
      cameraFacing: this.mediapipe.facingMode,
      mirrorAIHand: this.mediapipe.mirrorX,
      aiError: this.mediapipe.error,
      aiLandingPointer: this.aiLandingPointer,
      demoRunning: this.demoRunning,
      cameraPreset: this.cameraPreset,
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
