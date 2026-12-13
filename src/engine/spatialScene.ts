import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PhalanxHandRig3D, type KeycapVisualState } from './handRig3D';
import { synthesizeHandLandmarks } from './gestureEngine';
import { LEFT_PHALANX_SPECS, RIGHT_PHALANX_SPECS } from './keyboardEngine';
import {
  createContactShadowTexture,
  createHiroMarkerTexture,
  createMindARTargetTexture,
  createStudioFloorTexture,
  disposeKeycapTextureCache,
} from './textures';
import { XRConsole3D, type XRConsoleAction, type XRConsoleDisplayState } from './xrConsole3D';
import type {
  CameraPreset,
  HandPoseAngles,
  HandSide,
  KeyboardLayoutMode,
  Landmark3D,
  StackRuntime,
} from './types';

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

export interface SpatialSceneCallbacks {
  onPhalanxTap: (hand: HandSide, segIndex: number) => void;
  onPhalanxHover: (hand: HandSide | null, segIndex: number) => void;
  onFrameTick: (dt: number, now: number, xrFrame?: XRFrame) => void;
  onXRConsoleAction?: (action: XRConsoleAction) => void;
  onXREnd?: () => void;
}

export interface SpatialSceneStateInput {
  stack: StackRuntime;
  layoutMode: KeyboardLayoutMode;
  mrPassthrough: boolean;
  rightVisuals: KeycapVisualState[];
  leftVisuals: KeycapVisualState[];
  rightLandmarks: Landmark3D[] | null;
  leftLandmarks: Landmark3D[] | null;
  simTargetHand: HandSide;
  simTargetSeg: number;
  simTouchAmount: number;
  simPose: HandPoseAngles;
  showKeysRight: boolean;
  showKeysLeft: boolean;
  gazeEnabled?: boolean;
  xrConsoleState?: XRConsoleDisplayState;
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  ergonomic: { pos: [0.015, 0.115, 0.50], target: [0.0, 0.10, 0.0] },
  palmar: { pos: [0.0, 0.115, 0.36], target: [0.0, 0.11, 0.01] },
  'ar-desk': { pos: [0.11, 0.22, 0.58], target: [0.0, 0.085, 0.0] },
};

/**
 * Production Three.js Spatial Scene Manager supporting:
 * - Three.js + OpenXR/WebXR Studio & MR Passthrough
 * - A-Frame spatial anchor backdrop
 * - MindAR NFT optical target card anchor
 * - AR.js Hiro fiducial marker anchor with RGB axes
 * Strictly implements software-WebGL detection & afterDraw() pacing.
 */
export class SpatialSceneController {
  readonly isSoftwareGl: boolean;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;

  private readonly container: HTMLElement;
  private readonly callbacks: SpatialSceneCallbacks;
  private readonly rightRig: PhalanxHandRig3D;
  private readonly leftRig: PhalanxHandRig3D;
  private readonly studioGroup = new THREE.Group();
  private readonly mindarGroup = new THREE.Group();
  private readonly arjsGroup = new THREE.Group();
  private readonly aframeGridGroup = new THREE.Group();
  private readonly contactShadow: THREE.Mesh;
  private readonly xrConsole: XRConsole3D;
  private readonly gazeReticle: THREE.Mesh;
  private readonly gazeFillMesh: THREE.Mesh;
  private readonly xrControllers: THREE.XRTargetRaySpace[] = [];
  private readonly tempMatrix = new THREE.Matrix4();

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNDC = new THREE.Vector2();
  private readonly desiredCamPos = new THREE.Vector3(...CAMERA_PRESETS.ergonomic.pos);
  private readonly desiredCamTarget = new THREE.Vector3(...CAMERA_PRESETS.ergonomic.target);
  private transitioningCam = false;

  private stateRef: SpatialSceneStateInput;
  private frameId = 0;
  private disposed = false;
  private lastTickTime = performance.now();
  private lastHoverRaycast = 0;
  private hoveredHand: HandSide | null = null;
  private hoveredSeg = -1;
  private gazeTargetKey: string | null = null;
  private gazeDwellSec = 0;
  private gazeFired = false;
  private xrSession: XRSession | null = null;

  constructor(
    container: HTMLElement,
    initialState: SpatialSceneStateInput,
    callbacks: SpatialSceneCallbacks,
  ) {
    this.container = container;
    this.stateRef = initialState;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0f17);
    this.scene.fog = new THREE.FogExp2(0x0b0f17, 0.65);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.01, 20);
    this.camera.position.set(...CAMERA_PRESETS.ergonomic.pos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.xr.enabled = true;

    container.appendChild(this.renderer.domElement);

    // Mandatory procedural Studio RoomEnvironment for PBR reflections on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Balanced 3-point warm/cool studio lighting rig
    const hemi = new THREE.HemisphereLight(0xe2e8f0, 0x1e293b, 1.15);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.1);
    keyLight.position.set(0.55, 0.95, 1.05);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.2;
    keyLight.shadow.camera.far = 3.5;
    keyLight.shadow.camera.left = -0.5;
    keyLight.shadow.camera.right = 0.5;
    keyLight.shadow.camera.top = 0.5;
    keyLight.shadow.camera.bottom = -0.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.015;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
    rimLight.position.set(-0.65, 0.45, -0.75);
    this.scene.add(rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // Studio floor + pedestal grounding
    const floorTex = createStudioFloorTexture(maxAniso);
    const floorGeo = new THREE.PlaneGeometry(4.5, 4.5);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: floorTex,
      roughness: 0.85,
      metalness: 0.1,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.06;
    floorMesh.receiveShadow = true;
    this.studioGroup.add(floorMesh);

    // Subtle circular optical reference ring on desk floor (offset Y to avoid Z-fighting)
    const deskRingGeo = new THREE.RingGeometry(0.16, 0.164, 64);
    const deskRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    });
    const deskRing = new THREE.Mesh(deskRingGeo, deskRingMat);
    deskRing.rotation.x = -Math.PI / 2;
    deskRing.position.y = -0.056;
    this.studioGroup.add(deskRing);
    this.scene.add(this.studioGroup);

    // Soft radial contact shadow beneath hand rig
    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.CircleGeometry(0.14, 32);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.48,
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.set(0, -0.052, 0);
    this.scene.add(this.contactShadow);

    // MindAR optical NFT image-target anchor card
    const mindarTex = createMindARTargetTexture(maxAniso);
    const mindarCardGeo = new THREE.BoxGeometry(0.24, 0.004, 0.24);
    const mindarCardMat = [
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 }),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 }),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: mindarTex, roughness: 0.35 }),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 }),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 }),
    ];
    const mindarCard = new THREE.Mesh(mindarCardGeo, mindarCardMat);
    mindarCard.position.set(0, -0.048, -0.01);
    mindarCard.receiveShadow = true;
    this.mindarGroup.add(mindarCard);

    // Floating holographic corner brackets above MindAR card
    const cornerBracketMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.65 });
    const postGeo = new THREE.CylinderGeometry(0.0012, 0.0012, 0.05, 8);
    for (const [cx, cz] of [[-0.11, -0.12], [0.11, -0.12], [-0.11, 0.10], [0.11, 0.10]]) {
      const post = new THREE.Mesh(postGeo, cornerBracketMat);
      post.position.set(cx, -0.02, cz);
      this.mindarGroup.add(post);
    }
    this.mindarGroup.visible = false;
    this.scene.add(this.mindarGroup);

    // AR.js Hiro Fiducial Marker card + 3D RGB coordinate axes
    const hiroTex = createHiroMarkerTexture(maxAniso);
    const hiroCardGeo = new THREE.BoxGeometry(0.22, 0.004, 0.22);
    const hiroCardMat = [
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 }),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 }),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: hiroTex, roughness: 0.4 }),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.6 }),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 }),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 }),
    ];
    const hiroCard = new THREE.Mesh(hiroCardGeo, hiroCardMat);
    hiroCard.position.set(0, -0.048, -0.01);
    hiroCard.receiveShadow = true;
    this.arjsGroup.add(hiroCard);

    const axes = new THREE.AxesHelper(0.09);
    axes.position.set(-0.085, -0.044, 0.075);
    this.arjsGroup.add(axes);
    this.arjsGroup.visible = false;
    this.scene.add(this.arjsGroup);

    // A-Frame WebXR spatial entity stage plinth (wireframe entity volume + floor reticle)
    const aframeWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(0.36, 0.26, 0.18)),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.32 }),
    );
    aframeWire.position.set(0, 0.095, 0);
    this.aframeGridGroup.add(aframeWire);
    this.aframeGridGroup.visible = false;
    this.scene.add(this.aframeGridGroup);

    // Composite 3D Hand Rigs (Right primary + Left for Two-Hand Direct mode)
    this.rightRig = new PhalanxHandRig3D('right', RIGHT_PHALANX_SPECS, maxAniso);
    this.leftRig = new PhalanxHandRig3D('left', LEFT_PHALANX_SPECS, maxAniso);
    this.scene.add(this.rightRig.root);
    this.scene.add(this.leftRig.root);

    // Floating 3D Spatial Typing Console for immersive WebXR (Meta Quest 2 & 3 VR/MR)
    this.xrConsole = new XRConsole3D(maxAniso);
    this.scene.add(this.xrConsole.group);

    // Center Gaze Dwell Reticle (active inside VR/MR or when Gaze mode is enabled)
    const reticleGeo = new THREE.RingGeometry(0.0055, 0.0085, 24);
    const reticleMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.78,
      depthTest: false,
    });
    this.gazeReticle = new THREE.Mesh(reticleGeo, reticleMat);
    this.gazeReticle.position.set(0, 0, -0.45);
    this.gazeReticle.visible = false;

    const fillGeo = new THREE.CircleGeometry(0.0052, 24);
    const fillMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
    });
    this.gazeFillMesh = new THREE.Mesh(fillGeo, fillMat);
    this.gazeFillMesh.scale.setScalar(0.001);
    this.gazeReticle.add(this.gazeFillMesh);
    this.camera.add(this.gazeReticle);
    this.scene.add(this.camera);

    // WebXR Controller Laser Pointers (Controller 0 & 1) for Meta Quest trigger selection
    const laserGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -2.0),
    ]);
    const laserMat = new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.7 });
    for (let idx = 0; idx < 2; idx++) {
      const ctrl = this.renderer.xr.getController(idx);
      ctrl.add(new THREE.Line(laserGeo, laserMat));
      ctrl.addEventListener('selectstart', () => this.handleXRControllerSelect(ctrl));
      this.scene.add(ctrl);
      this.xrControllers.push(ctrl);
    }

    // OrbitControls (disable damping on software WebGL for responsive frame pacing)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...CAMERA_PRESETS.ergonomic.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 0.18;
    this.controls.maxDistance = 1.15;
    this.controls.maxPolarAngle = Math.PI * 0.72;
    this.controls.addEventListener('start', () => {
      this.transitioningCam = false;
    });

    // Pointer interaction for direct clicking & hovering 3D phalanx keycaps
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('resize', this.onResize);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.applySceneVisualConfig();
    this.renderStep(performance.now());
    this.startLoop();
  }

  updateState(next: SpatialSceneStateInput): void {
    const prevStack = this.stateRef.stack;
    const prevMr = this.stateRef.mrPassthrough;
    const prevLayout = this.stateRef.layoutMode;
    this.stateRef = next;

    if (prevStack !== next.stack || prevMr !== next.mrPassthrough) {
      this.applySceneVisualConfig();
    }
    if (prevLayout !== next.layoutMode) {
      this.setCameraPreset(next.layoutMode === 'two-hand-direct' ? 'ar-desk' : 'ergonomic');
    }
  }

  setCameraPreset(preset: CameraPreset): void {
    const def = CAMERA_PRESETS[preset];
    this.desiredCamPos.set(...def.pos);
    this.desiredCamTarget.set(...def.target);
    if (this.stateRef.layoutMode === 'two-hand-direct') {
      this.desiredCamPos.z = Math.max(this.desiredCamPos.z, 0.62);
    }
    this.transitioningCam = true;
  }

  private applySceneVisualConfig(): void {
    const { stack, mrPassthrough } = this.stateRef;
    const transparentBackdrop = mrPassthrough || stack === 'mindar' || stack === 'arjs';

    if (mrPassthrough) {
      this.scene.background = null;
      this.scene.fog = null;
      this.renderer.setClearColor(0x000000, 0);
      this.studioGroup.visible = false;
      this.contactShadow.visible = false;
    } else {
      const bgHex = stack === 'aframe' ? 0x0d1322 : 0x0b0f17;
      this.scene.background = new THREE.Color(bgHex);
      this.scene.fog = new THREE.FogExp2(bgHex, 0.65);
      this.renderer.setClearColor(bgHex, 1);
      this.studioGroup.visible = true;
      this.contactShadow.visible = !transparentBackdrop;
    }

    this.mindarGroup.visible = stack === 'mindar';
    this.arjsGroup.visible = stack === 'arjs';
    this.aframeGridGroup.visible = stack === 'aframe';
  }

  async enterXR(mode: 'immersive-ar' | 'immersive-vr'): Promise<void> {
    const navXR = (navigator as Navigator & { xr?: XRSystem }).xr;
    if (!navXR) throw new Error('WebXR is not supported in this browser.');
    const session = await navXR.requestSession(mode, {
      optionalFeatures: ['hand-tracking', 'local-floor', 'bounded-floor'],
    });
    this.xrSession = session;
    session.addEventListener('end', () => {
      this.xrSession = null;
      this.xrConsole.group.visible = false;
      this.applySceneVisualConfig();
      this.renderer.setAnimationLoop(null);
      this.callbacks.onXREnd?.();
      this.startLoop();
    });

    if (mode === 'immersive-ar') {
      this.scene.background = null;
      this.scene.fog = null;
      this.renderer.setClearAlpha(0);
      this.studioGroup.visible = false;
    }

    this.xrConsole.group.visible = true;
    await this.renderer.xr.setSession(session);
    this.cancelScheduledFrame();
    this.renderer.setAnimationLoop((time, xrFrame) => {
      this.renderStep(time, xrFrame);
    });
  }

  async exitXR(): Promise<void> {
    if (this.xrSession) {
      await this.xrSession.end();
      this.xrSession = null;
    }
  }

  getXRFrameContext(): { refSpace: XRReferenceSpace | null } {
    return { refSpace: this.renderer.xr.getReferenceSpace() };
  }

  private getInteractables(): THREE.Mesh[] {
    const meshes: THREE.Mesh[] =
      this.stateRef.layoutMode === 'two-hand-direct'
        ? [...this.rightRig.hitMeshes, ...this.leftRig.hitMeshes]
        : [...this.rightRig.hitMeshes];
    if (this.xrConsole.group.visible) {
      meshes.push(...this.xrConsole.hitMeshes);
    }
    return meshes;
  }

  private handleXRControllerSelect(ctrl: THREE.XRTargetRaySpace): void {
    this.tempMatrix.identity().extractRotation(ctrl.matrixWorld);
    this.raycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
    this.raycaster.ray.direction.set(0, 0, -1).applyMatrix4(this.tempMatrix);
    const hits = this.raycaster.intersectObjects(this.getInteractables(), false);
    if (hits.length > 0) {
      const ud = hits[0].object.userData as {
        hand?: HandSide;
        segIndex?: number;
        xrAction?: XRConsoleAction;
      };
      if (ud.xrAction) {
        this.callbacks.onXRConsoleAction?.(ud.xrAction);
      } else if (ud.hand && typeof ud.segIndex === 'number') {
        this.callbacks.onPhalanxTap(ud.hand, ud.segIndex);
      }
    }
  }

  private raycastPointer(ev: PointerEvent): { hand: HandSide; segIndex: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.getInteractables(), false);
    if (hits.length > 0) {
      const ud = hits[0].object.userData as { hand?: HandSide; segIndex?: number };
      if (ud.hand && typeof ud.segIndex === 'number') {
        return { hand: ud.hand, segIndex: ud.segIndex };
      }
    }
    return null;
  }

  private onPointerMove = (ev: PointerEvent): void => {
    const now = performance.now();
    if (now - this.lastHoverRaycast < 45) return;
    this.lastHoverRaycast = now;
    const hit = this.raycastPointer(ev);
    const nextHand = hit ? hit.hand : null;
    const nextSeg = hit ? hit.segIndex : -1;
    if (nextHand !== this.hoveredHand || nextSeg !== this.hoveredSeg) {
      this.hoveredHand = nextHand;
      this.hoveredSeg = nextSeg;
      this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      this.callbacks.onPhalanxHover(nextHand, nextSeg);
    }
  };

  private onPointerDown = (ev: PointerEvent): void => {
    if (ev.button !== 0) return;
    const hit = this.raycastPointer(ev);
    if (hit) {
      this.callbacks.onPhalanxTap(hit.hand, hit.segIndex);
    }
  };

  private onResize = (): void => {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (!this.disposed && !this.xrSession) {
      this.renderer.render(this.scene, this.camera);
    }
  };

  private cancelScheduledFrame(): void {
    if (this.frameId) {
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
      this.frameId = 0;
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(() => {
        if (!this.disposed) this.frameId = requestAnimationFrame(cb);
      }, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    let polls = 0;
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      polls++;
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED && polls < 40) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(() => {
          if (!this.disposed) this.frameId = requestAnimationFrame(cb);
        }, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed || this.xrSession) return;
      this.renderStep(performance.now());
      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  private renderStep(now: number, xrFrame?: XRFrame): void {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTickTime) / 1000));
    this.lastTickTime = now;

    this.callbacks.onFrameTick(dt, now, xrFrame);

    // Smooth camera preset transition
    if (this.transitioningCam && !this.xrSession) {
      const alpha = 1 - Math.exp(-8 * dt);
      this.camera.position.lerp(this.desiredCamPos, alpha);
      this.controls.target.lerp(this.desiredCamTarget, alpha);
      if (this.camera.position.distanceTo(this.desiredCamPos) < 0.003) {
        this.transitioningCam = false;
      }
    }
    if (!this.xrSession) {
      this.controls.update();
    }

    const s = this.stateRef;
    const isTwoHand = s.layoutMode === 'two-hand-direct';

    // Update 3D XR Spatial Console display when inside WebXR
    if (this.xrConsole.group.visible && s.xrConsoleState) {
      this.xrConsole.updateDisplay(s.xrConsoleState);
    }

    // Center Gaze Dwell interaction (active inside WebXR or when Gaze mode is toggled on)
    const gazeActive = Boolean(this.xrSession || s.gazeEnabled);
    this.gazeReticle.visible = gazeActive;
    if (gazeActive) {
      this.pointerNDC.set(0, 0);
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      const hits = this.raycaster.intersectObjects(this.getInteractables(), false);
      if (hits.length > 0) {
        const ud = hits[0].object.userData as {
          hand?: HandSide;
          segIndex?: number;
          xrAction?: XRConsoleAction;
        };
        const key = ud.xrAction ? `act:${ud.xrAction}` : ud.hand ? `key:${ud.hand}:${ud.segIndex}` : null;
        this.xrConsole.setHoveredAction(ud.xrAction ?? null);
        if (key && key === this.gazeTargetKey) {
          this.gazeDwellSec += dt;
          const pct = Math.min(1, this.gazeDwellSec / 1.15);
          this.gazeFillMesh.scale.setScalar(Math.max(0.001, pct));
          if (pct >= 1 && !this.gazeFired) {
            this.gazeFired = true;
            if (ud.xrAction) {
              this.callbacks.onXRConsoleAction?.(ud.xrAction);
            } else if (ud.hand && typeof ud.segIndex === 'number') {
              this.callbacks.onPhalanxTap(ud.hand, ud.segIndex);
            }
          }
        } else {
          this.gazeTargetKey = key;
          this.gazeDwellSec = 0;
          this.gazeFired = false;
          this.gazeFillMesh.scale.setScalar(0.001);
        }
      } else {
        this.gazeTargetKey = null;
        this.gazeDwellSec = 0;
        this.gazeFired = false;
        this.gazeFillMesh.scale.setScalar(0.001);
        this.xrConsole.setHoveredAction(null);
      }
    }

    // Right hand landmarks (live tracked at true world origin 0,0,0 or anatomically simulated)
    const rightLm =
      s.rightLandmarks ??
      synthesizeHandLandmarks(
        'right',
        s.simTargetHand === 'right' ? s.simTargetSeg : -1,
        s.simTargetHand === 'right' ? s.simTouchAmount : 0,
        s.simPose,
      );
    this.rightRig.root.position.set(s.rightLandmarks ? 0.0 : isTwoHand ? 0.125 : 0.0, 0.0, 0.0);
    this.rightRig.root.visible = true;
    this.rightRig.updateFromLandmarks(rightLm, s.rightVisuals, dt, s.showKeysRight);

    // Left hand (shown in Two-Hand Direct mode or whenever live left hand is tracked)
    if (isTwoHand || s.leftLandmarks) {
      const leftLm =
        s.leftLandmarks ??
        synthesizeHandLandmarks(
          'left',
          s.simTargetHand === 'left' ? s.simTargetSeg : -1,
          s.simTargetHand === 'left' ? s.simTouchAmount : 0,
          s.simPose,
        );
      this.leftRig.root.position.set(s.leftLandmarks ? 0.0 : -0.125, 0.0, 0.0);
      this.leftRig.root.visible = true;
      this.leftRig.updateFromLandmarks(leftLm, s.leftVisuals, dt, s.showKeysLeft);
    } else {
      this.leftRig.root.visible = false;
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.disposed = true;
    this.cancelScheduledFrame();
    this.renderer.setAnimationLoop(null);
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('resize', this.onResize);
    this.controls.dispose();
    this.rightRig.dispose();
    this.leftRig.dispose();
    this.xrConsole.dispose();
    disposeKeycapTextureCache();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
