import * as THREE from 'three';
import {
  DEFAULT_ELEVATION_SETTINGS,
  DEFAULT_SIM_POSE_ANGLES,
  ElevationSettings,
  FingerButtonSpec,
  HAND_BONE_CONNECTIONS,
  HandOrientationStatus,
  HandSide,
  LEFT_HAND_BUTTONS,
  LeftLayerMode,
  RIGHT_HAND_BUTTONS,
  SimulatorPoseAngles,
} from '../data/keyboardLayout';
import { createKeycapTexture } from './textures';

// Reusable zero-GC math scratchpad
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _vBoneDir = new THREE.Vector3();
const _vPalmNormal = new THREE.Vector3();
const _vSide = new THREE.Vector3();
const _vOrthoNormal = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _vFingerDir = new THREE.Vector3();
const _vRightFlat = new THREE.Vector3();
const _vIdealUp = new THREE.Vector3();
const _vHandXZ = new THREE.Vector3();
const _vFwdXZ = new THREE.Vector3();
const _vRightXZ = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _axisX = new THREE.Vector3(1, 0, 0);
const _axisY = new THREE.Vector3(0, 1, 0);
const _axisZ = new THREE.Vector3(0, 0, 1);
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _qBasePalmUp = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(1, 0, 0),
  -Math.PI / 2,
);
const _qYaw = new THREE.Quaternion();
const _qPitch = new THREE.Quaternion();
const _qRoll = new THREE.Quaternion();
const RAD2DEG = 180 / Math.PI;
const DEG2RAD = Math.PI / 180;

/**
 * Anatomically proportioned resting RIGHT hand in local meters (origin = wrist).
 * Palm faces +Z (toward user's face / camera), fingers extend upward (+Y).
 * For the RIGHT hand facing you, the thumb is on the RIGHT side (+X) and little finger on the LEFT (-X).
 * For the LEFT hand (xMirror = -1), the thumb is on the LEFT side (-X) and little finger on the RIGHT (+X).
 */
const BASE_RIGHT_HAND_LOCAL: ReadonlyArray<[number, number, number]> = [
  // 0: Wrist
  [0.0, 0.0, 0.0],
  // 1-4: Thumb (CMC, MCP, IP, Tip) — RIGHT side (+X) for Right Hand
  [0.036, 0.028, 0.014],
  [0.064, 0.062, 0.028],
  [0.072, 0.098, 0.044],
  [0.056, 0.128, 0.056],
  // 5-8: Index finger (MCP, PIP, DIP, Tip)
  [0.032, 0.092, 0.0],
  [0.036, 0.138, 0.006],
  [0.038, 0.168, 0.014],
  [0.039, 0.192, 0.021],
  // 9-12: Middle finger (MCP, PIP, DIP, Tip)
  [0.008, 0.098, -0.002],
  [0.009, 0.148, 0.005],
  [0.01, 0.181, 0.014],
  [0.01, 0.207, 0.022],
  // 13-16: Ring finger (MCP, PIP, DIP, Tip)
  [-0.017, 0.093, -0.002],
  [-0.019, 0.139, 0.005],
  [-0.02, 0.17, 0.014],
  [-0.021, 0.194, 0.021],
  // 17-20: Little finger (MCP, PIP, DIP, Tip) — LEFT side (-X) for Right Hand
  [-0.04, 0.082, 0.001],
  [-0.045, 0.118, 0.008],
  [-0.048, 0.144, 0.016],
  [-0.05, 0.166, 0.023],
];

export interface PhalanxButtonNode {
  spec: FingerButtonSpec;
  group: THREE.Group;
  plungerMesh: THREE.Mesh;
  bezelMesh: THREE.Mesh;
  ringMat: THREE.MeshStandardMaterial;
  topFaceMat: THREE.MeshStandardMaterial;
  hitProxy: THREE.Mesh;
  worldPosition: THREE.Vector3;
  pressDepth: number;
  targetPressDepth: number;
  proximityGlow: number;
  isPressed: boolean;
  lastPressTime: number;
  /** Pre-cached textures for zero-allocation dynamic Left Hand layer switching */
  baseTex: THREE.CanvasTexture;
  uvwTex?: THREE.CanvasTexture;
  xyzTex?: THREE.CanvasTexture;
  activeToggleTex?: THREE.CanvasTexture;
}

export class PhalanxHandKeyboardRig {
  public readonly handedness: HandSide;
  public readonly root = new THREE.Group();
  public readonly buttons: PhalanxButtonNode[] = [];
  public readonly hitProxies: THREE.Object3D[] = [];
  public readonly thumbTipWorld = new THREE.Vector3();
  public readonly indexTipWorld = new THREE.Vector3();

  private readonly buttonSpecs: FingerButtonSpec[];
  private readonly xMirror: number; // +1 for right hand, -1 for left hand
  private activeLeftLayer: LeftLayerMode = 'rst';

  private readonly jointPositions: THREE.Vector3[] = [];
  private readonly simJoints: THREE.Vector3[] = [];
  private readonly jointMeshes: THREE.Mesh[] = [];
  private readonly boneMeshes: THREE.Mesh[] = [];
  private readonly palmGroup = new THREE.Group();
  private readonly wristCollar: THREE.Group;
  private readonly thumbHaloMesh: THREE.Mesh;

  // Simulated thumb tap animation state
  private simTapButtonIndex: number | null = null;
  private simTapElapsed = 0;
  private readonly simTapDuration = 0.34;
  private readonly simThumbRest = new THREE.Vector3();
  private readonly simThumbTarget = new THREE.Vector3();
  private readonly simCurrentThumb = new THREE.Vector3();

  // Base world anchor and 3-axis simulator pose (0° = horizontal palm facing UP)
  public readonly simAnchorPosition: THREE.Vector3;
  public readonly simPoseAngles: SimulatorPoseAngles = { ...DEFAULT_SIM_POSE_ANGLES };
  private readonly simAnchorQuat = new THREE.Quaternion();

  // Live palm-up & 3-axis elevation gating state
  public keysVisible = true;
  public readonly orientationStatus: HandOrientationStatus = {
    pitchDeg: DEFAULT_SIM_POSE_ANGLES.pitchDeg,
    yawDeg: 0,
    rollDeg: 0,
    palmUp: true,
    keysVisible: true,
  };

  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(handedness: HandSide, maxAnisotropy: number) {
    this.handedness = handedness;
    this.xMirror = handedness === 'right' ? 1 : -1;
    this.buttonSpecs = handedness === 'right' ? RIGHT_HAND_BUTTONS : LEFT_HAND_BUTTONS;
    this.root.name = handedness === 'right' ? 'RightHandKeyboardRig' : 'LeftHandKeyboardRig';

    this.simAnchorPosition =
      handedness === 'right'
        ? new THREE.Vector3(0.145, 1.09, -0.34)
        : new THREE.Vector3(-0.145, 1.09, -0.34);
    this.rebuildSimAnchorQuat();

    const cuffAccentHex = handedness === 'right' ? 0xd97706 : 0x0284c7;
    const thumbAccentHex = handedness === 'right' ? 0xf59e0b : 0x38bdf8;
    const thumbHaloHex = handedness === 'right' ? 0xfbbf24 : 0x7dd3fc;

    // Materials (varied roughness/metalness for crisp studio PBR separation)
    const jointMetalMat = new THREE.MeshStandardMaterial({
      color: 0xb8c5d6,
      metalness: 0.82,
      roughness: 0.24,
    });
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.28,
      roughness: 0.56,
    });
    const palmShellMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.35,
      roughness: 0.48,
    });
    const palmInlayMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.12,
      roughness: 0.78,
    });
    const cuffMetalMat = new THREE.MeshStandardMaterial({
      color: cuffAccentHex,
      metalness: 0.88,
      roughness: 0.22,
    });
    const bezelMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.76,
      roughness: 0.28,
    });
    // Opaque thumb tip stylus (landmark #4) so user always sees exact contact point
    const thumbCoreMat = new THREE.MeshStandardMaterial({
      color: thumbAccentHex,
      emissive: thumbAccentHex,
      emissiveIntensity: 0.55,
      metalness: 0.4,
      roughness: 0.25,
      transparent: false,
      opacity: 1.0,
    });
    const thumbHaloMat = new THREE.MeshStandardMaterial({
      color: thumbHaloHex,
      emissive: thumbAccentHex,
      emissiveIntensity: 0.35,
      metalness: 0.6,
      roughness: 0.2,
      transparent: false,
      opacity: 1.0,
    });
    // Semi-transparent / translucent thumb body (joints 1-3 & bones connecting thumb to palm)
    // so the thumb shaft never obstructs the letter keycaps while reaching across the hand!
    const thumbTranslucentJointMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.2,
      roughness: 0.25,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    });
    const thumbTranslucentBoneMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.15,
      roughness: 0.3,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });

    this.disposables.push(
      jointMetalMat,
      boneMat,
      palmShellMat,
      palmInlayMat,
      cuffMetalMat,
      bezelMat,
      thumbCoreMat,
      thumbHaloMat,
      thumbTranslucentJointMat,
      thumbTranslucentBoneMat,
    );

    // 1. Joint spheres (21 anatomical landmarks)
    const jointGeo = new THREE.SphereGeometry(0.0085, 16, 12);
    this.disposables.push(jointGeo);

    for (let i = 0; i < 21; i++) {
      const p = BASE_RIGHT_HAND_LOCAL[i];
      this.jointPositions.push(new THREE.Vector3(p[0] * this.xMirror, p[1], p[2]));
      this.simJoints.push(new THREE.Vector3(p[0] * this.xMirror, p[1], p[2]));

      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      const isWrist = i === 0;
      const isThumbShaftJoint = i === 1 || i === 2 || i === 3;
      const mat =
        i === 4
          ? thumbCoreMat
          : isThumbShaftJoint
            ? thumbTranslucentJointMat
            : jointMetalMat;
      const mesh = new THREE.Mesh(jointGeo, mat);
      const radiusScale = isWrist
        ? 1.55
        : isTip
          ? 0.92
          : i === 5 || i === 9 || i === 13 || i === 17
            ? 1.12
            : 0.96;
      mesh.scale.setScalar(radiusScale);
      mesh.castShadow = !isThumbShaftJoint;
      mesh.receiveShadow = !isThumbShaftJoint;
      if (isThumbShaftJoint) {
        mesh.renderOrder = 2;
      }
      this.jointMeshes.push(mesh);
      this.root.add(mesh);
    }

    // Opaque thumb tip tactile proximity halo
    const haloGeo = new THREE.TorusGeometry(0.0125, 0.0018, 12, 28);
    this.disposables.push(haloGeo);
    this.thumbHaloMesh = new THREE.Mesh(haloGeo, thumbHaloMat);
    this.root.add(this.thumbHaloMesh);

    // 2. Bone segment sleeves (23 connections; indices 0-3 are the translucent thumb segments)
    const boneGeo = new THREE.CylinderGeometry(0.0068, 0.0076, 1.0, 12);
    this.disposables.push(boneGeo);

    for (let i = 0; i < HAND_BONE_CONNECTIONS.length; i++) {
      const isThumbBone = i <= 3; // [0,1], [1,2], [2,3], [3,4]
      const mesh = new THREE.Mesh(boneGeo, isThumbBone ? thumbTranslucentBoneMat : boneMat);
      mesh.castShadow = !isThumbBone;
      mesh.receiveShadow = !isThumbBone;
      if (isThumbBone) {
        mesh.renderOrder = 2;
      }
      this.boneMeshes.push(mesh);
      this.root.add(mesh);
    }

    // 3. Sculpted composite metacarpal palm plate (ExtrudeGeometry with bevel, CCW winding for both hands)
    const xm = this.xMirror;
    const palmShape = new THREE.Shape();
    if (xm > 0) {
      // Right Hand: thumb/index on +X (right), pinky on -X (left)
      palmShape.moveTo(-0.028, 0.008);
      palmShape.lineTo(0.028, 0.008);
      palmShape.quadraticCurveTo(0.042, 0.046, 0.034, 0.088);
      palmShape.lineTo(-0.041, 0.078);
      palmShape.quadraticCurveTo(-0.044, 0.036, -0.028, 0.008);
    } else {
      // Left Hand: thumb/index on -X (left), pinky on +X (right)
      palmShape.moveTo(-0.028, 0.008);
      palmShape.lineTo(0.028, 0.008);
      palmShape.quadraticCurveTo(0.044, 0.036, 0.041, 0.078);
      palmShape.lineTo(-0.034, 0.088);
      palmShape.quadraticCurveTo(-0.042, 0.046, -0.028, 0.008);
    }

    const palmGeo = new THREE.ExtrudeGeometry(palmShape, {
      depth: 0.011,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.0025,
      bevelSegments: 3,
    });
    palmGeo.translate(0, 0, -0.0055);
    const palmMesh = new THREE.Mesh(palmGeo, palmShellMat);
    palmMesh.castShadow = true;
    palmMesh.receiveShadow = true;

    const inlayGeo = new THREE.BoxGeometry(0.05, 0.052, 0.003);
    const inlayMesh = new THREE.Mesh(inlayGeo, palmInlayMat);
    inlayMesh.position.set(-0.003 * xm, 0.048, 0.0075);

    this.palmGroup.add(palmMesh, inlayMesh);
    this.root.add(this.palmGroup);
    this.disposables.push(palmGeo, inlayGeo);

    // 4. Wrist precision cuff collar
    this.wristCollar = new THREE.Group();
    const cuffBodyGeo = new THREE.CylinderGeometry(0.024, 0.027, 0.022, 24);
    const cuffRingGeo = new THREE.TorusGeometry(0.025, 0.0024, 12, 32);
    cuffRingGeo.rotateX(Math.PI / 2);
    const cuffBody = new THREE.Mesh(cuffBodyGeo, palmShellMat);
    cuffBody.position.y = -0.013;
    const cuffRing = new THREE.Mesh(cuffRingGeo, cuffMetalMat);
    cuffRing.position.y = -0.004;
    this.wristCollar.add(cuffBody, cuffRing);
    this.root.add(this.wristCollar);
    this.disposables.push(cuffBodyGeo, cuffRingGeo);

    // 5. Twelve Ergonomic Phalanx Buttons (3-part assembly per button)
    const bezelShape = new THREE.Shape();
    const bw = 0.0175;
    const bh = 0.0185;
    const br = 0.0042;
    bezelShape.moveTo(-bw / 2 + br, -bh / 2);
    bezelShape.lineTo(bw / 2 - br, -bh / 2);
    bezelShape.quadraticCurveTo(bw / 2, -bh / 2, bw / 2, -bh / 2 + br);
    bezelShape.lineTo(bw / 2, bh / 2 - br);
    bezelShape.quadraticCurveTo(bw / 2, bh / 2, bw / 2 - br, bh / 2);
    bezelShape.lineTo(-bw / 2 + br, bh / 2);
    bezelShape.quadraticCurveTo(-bw / 2, bh / 2, -bw / 2, bh / 2 - br);
    bezelShape.lineTo(-bw / 2, -bh / 2 + br);
    bezelShape.quadraticCurveTo(-bw / 2, -bh / 2, -bw / 2 + br, -bh / 2);

    const bezelGeo = new THREE.ExtrudeGeometry(bezelShape, {
      depth: 0.0042,
      bevelEnabled: true,
      bevelThickness: 0.001,
      bevelSize: 0.0009,
      bevelSegments: 2,
    });
    const plungerGeo = new THREE.BoxGeometry(0.0155, 0.0165, 0.0046);
    const ringGeo = new THREE.RingGeometry(0.0095, 0.0114, 24);
    const hitGeo = new THREE.BoxGeometry(0.023, 0.023, 0.016);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.disposables.push(bezelGeo, plungerGeo, ringGeo, hitGeo, hitMat);

    this.buttonSpecs.forEach((spec, idx) => {
      const btnGroup = new THREE.Group();
      btnGroup.name = `PhalanxButton_${handedness}_${spec.id}`;

      const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
      bezelMesh.castShadow = true;

      // Pre-cache base + layer alternate textures
      const baseTex = createKeycapTexture(spec.displayLabel, spec.accentColor, maxAnisotropy, {
        subHint: spec.subHint,
      });
      this.disposables.push(baseTex);

      let uvwTex: THREE.CanvasTexture | undefined;
      let xyzTex: THREE.CanvasTexture | undefined;
      let activeToggleTex: THREE.CanvasTexture | undefined;

      if (spec.uvwLabel) {
        uvwTex = createKeycapTexture(spec.uvwLabel, '#A78BFA', maxAnisotropy, {
          subHint: spec.displayLabel,
        });
        this.disposables.push(uvwTex);
      }
      if (spec.xyzLabel) {
        xyzTex = createKeycapTexture(spec.xyzLabel, '#FB7185', maxAnisotropy, {
          subHint: spec.displayLabel,
        });
        this.disposables.push(xyzTex);
      }
      if (
        spec.action === 'toggle-rst' ||
        spec.action === 'toggle-uvw' ||
        spec.action === 'toggle-xyz'
      ) {
        activeToggleTex = createKeycapTexture(spec.displayLabel, spec.accentColor, maxAnisotropy, {
          isToggleActive: true,
        });
        this.disposables.push(activeToggleTex);
      }

      const sidePlungerMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.45,
        roughness: 0.42,
      });
      const startsLatched = handedness === 'left' && spec.action === 'toggle-rst';
      const topFaceMat = new THREE.MeshStandardMaterial({
        map: startsLatched && activeToggleTex ? activeToggleTex : baseTex,
        metalness: 0.15,
        roughness: 0.36,
        emissive: new THREE.Color(spec.accentHex),
        emissiveIntensity: startsLatched ? 0.45 : 0.06,
      });
      this.disposables.push(sidePlungerMat, topFaceMat);

      const plungerMesh = new THREE.Mesh(plungerGeo, [
        sidePlungerMat,
        sidePlungerMat,
        sidePlungerMat,
        sidePlungerMat,
        topFaceMat,
        sidePlungerMat,
      ]);
      plungerMesh.position.z = 0.0048;
      plungerMesh.castShadow = true;

      const ringMat = new THREE.MeshStandardMaterial({
        color: spec.accentHex,
        emissive: spec.accentHex,
        emissiveIntensity: 0.2,
        roughness: 0.3,
        metalness: 0.5,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.45,
      });
      this.disposables.push(ringMat);
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.z = 0.0076;

      const hitProxy = new THREE.Mesh(hitGeo, hitMat);
      hitProxy.position.z = 0.005;
      hitProxy.userData = {
        interactionType: 'phalanx-button',
        hand: handedness,
        buttonIndex: idx,
        buttonSpec: spec,
      };

      btnGroup.add(bezelMesh, plungerMesh, ringMesh, hitProxy);
      this.root.add(btnGroup);
      this.hitProxies.push(hitProxy);

      this.buttons.push({
        spec,
        group: btnGroup,
        plungerMesh,
        bezelMesh,
        ringMat,
        topFaceMat,
        hitProxy,
        worldPosition: new THREE.Vector3(),
        pressDepth: 0,
        targetPressDepth: 0,
        proximityGlow: 0,
        isPressed: false,
        lastPressTime: 0,
        baseTex,
        uvwTex,
        xyzTex,
        activeToggleTex,
      });
    });

    // Initialize default simulated pose
    this.updateSimulatedPose(0, 0.016);
  }

  /**
   * Updates the Left Ring keycap faces and Little toggle indicators instantly
   * when toggling RST, UVW, or XYZ layer modes.
   */
  public setLeftLayerMode(mode: LeftLayerMode): void {
    if (this.handedness !== 'left' || this.activeLeftLayer === mode) return;
    this.activeLeftLayer = mode;

    for (const btn of this.buttons) {
      if (btn.spec.action === 'toggle-rst' && btn.activeToggleTex) {
        const active = mode === 'rst';
        btn.topFaceMat.map = active ? btn.activeToggleTex : btn.baseTex;
        btn.topFaceMat.emissiveIntensity = active ? 0.5 : 0.06;
        btn.topFaceMat.needsUpdate = true;
      } else if (btn.spec.action === 'toggle-uvw' && btn.activeToggleTex) {
        const active = mode === 'uvw';
        btn.topFaceMat.map = active ? btn.activeToggleTex : btn.baseTex;
        btn.topFaceMat.emissiveIntensity = active ? 0.5 : 0.06;
        btn.topFaceMat.needsUpdate = true;
      } else if (btn.spec.action === 'toggle-xyz' && btn.activeToggleTex) {
        const active = mode === 'xyz';
        btn.topFaceMat.map = active ? btn.activeToggleTex : btn.baseTex;
        btn.topFaceMat.emissiveIntensity = active ? 0.5 : 0.06;
        btn.topFaceMat.needsUpdate = true;
      } else if (btn.uvwTex && btn.xyzTex) {
        if (mode === 'uvw') {
          btn.topFaceMat.map = btn.uvwTex;
          btn.topFaceMat.emissive.setHex(0xa78bfa);
          btn.ringMat.color.setHex(0xa78bfa);
          btn.ringMat.emissive.setHex(0xa78bfa);
        } else if (mode === 'xyz') {
          btn.topFaceMat.map = btn.xyzTex;
          btn.topFaceMat.emissive.setHex(0xfb7185);
          btn.ringMat.color.setHex(0xfb7185);
          btn.ringMat.emissive.setHex(0xfb7185);
        } else {
          btn.topFaceMat.map = btn.baseTex;
          btn.topFaceMat.emissive.setHex(btn.spec.accentHex);
          btn.ringMat.color.setHex(btn.spec.accentHex);
          btn.ringMat.emissive.setHex(btn.spec.accentHex);
        }
        btn.topFaceMat.needsUpdate = true;
      }
    }
  }

  /**
   * Triggers a realistic curved thumb-to-phalanx tap animation in simulator mode.
   */
  public triggerSimulatedTap(buttonIndex: number): void {
    const btn = this.buttons[buttonIndex];
    if (!btn) return;
    this.simTapButtonIndex = buttonIndex;
    this.simTapElapsed = 0;
    this.simThumbRest.copy(this.simJoints[4]);
    btn.targetPressDepth = 1.0;
  }

  private computePalmNormal(joints: ReadonlyArray<THREE.Vector3>, out: THREE.Vector3): THREE.Vector3 {
    _v1.subVectors(joints[5], joints[0]); // wrist -> index MCP
    _v2.subVectors(joints[17], joints[0]); // wrist -> pinky MCP
    // Anatomically true palmar normal pointing OUT of the palm (toward face/camera):
    // Right hand (thumb/index on +X, pinky on -X): (wrist->index) x (wrist->pinky) = +Z
    // Left hand  (thumb/index on -X, pinky on +X): (wrist->pinky) x (wrist->index) = +Z
    if (this.handedness === 'right') {
      out.crossVectors(_v1, _v2);
    } else {
      out.crossVectors(_v2, _v1);
    }
    if (out.lengthSq() < 1e-8) {
      out.set(0, 0, 1);
    } else {
      out.normalize();
    }
    return out;
  }

  private rebuildSimAnchorQuat(): void {
    // 0° pitch, 0° yaw, 0° roll = hand horizontal (-Z fingers), palm facing UP (+Y)
    // Add subtle ergonomic natural inward angle (+/-8°) only when yawDeg === 0 if desired, or keep exact 0°
    _qYaw.setFromAxisAngle(_axisY, -this.simPoseAngles.yawDeg * DEG2RAD);
    _qPitch.setFromAxisAngle(_axisX, this.simPoseAngles.pitchDeg * DEG2RAD);
    _qRoll.setFromAxisAngle(_axisZ, -this.simPoseAngles.rollDeg * DEG2RAD);
    this.simAnchorQuat
      .copy(_qYaw)
      .multiply(_qPitch)
      .multiply(_qRoll)
      .multiply(_qBasePalmUp);
  }

  public setSimulatorPoseAngles(angles: SimulatorPoseAngles): void {
    this.simPoseAngles.pitchDeg = angles.pitchDeg;
    this.simPoseAngles.yawDeg = angles.yawDeg;
    this.simPoseAngles.rollDeg = angles.rollDeg;
    this.rebuildSimAnchorQuat();
  }

  /**
   * Generates a lifelike resting + animated palm-up horizontal hand pose in world coordinates
   * when live WebXR/AI tracking isn't feeding joints.
   */
  public updateSimulatedPose(
    elapsedTime: number,
    dt: number,
    elevationSettings: ElevationSettings = DEFAULT_ELEVATION_SETTINGS,
    viewerForwardWorld?: THREE.Vector3,
  ): void {
    this.rebuildSimAnchorQuat();
    const phaseOffset = this.handedness === 'right' ? 0 : 1.1;
    const breathY = Math.sin(elapsedTime * 1.4 + phaseOffset) * 0.0035;
    const swayZ = Math.cos(elapsedTime * 0.9 + phaseOffset) * 0.0022;

    for (let i = 0; i < 21; i++) {
      const base = BASE_RIGHT_HAND_LOCAL[i];
      _v1.set(base[0] * this.xMirror, base[1], base[2]);

      if (i >= 5) {
        const fingerIdx = Math.floor((i - 5) / 4);
        const segIdx = (i - 5) % 4;
        _v1.z += Math.sin(elapsedTime * 1.6 + fingerIdx * 0.7 + phaseOffset) * 0.001 * segIdx;
      }

      _v1.applyQuaternion(this.simAnchorQuat);
      _v1.add(this.simAnchorPosition);
      _v1.y += breathY;
      _v1.z += swayZ;
      this.simJoints[i].copy(_v1);
    }

    // Animate thumb reaching to target phalanx button if a tap was triggered
    if (this.simTapButtonIndex !== null) {
      this.simTapElapsed += dt;
      const t = Math.min(1, this.simTapElapsed / this.simTapDuration);
      const spec = this.buttonSpecs[this.simTapButtonIndex];

      _vA.copy(this.simJoints[spec.mpLandmarkA]);
      _vB.copy(this.simJoints[spec.mpLandmarkB]);
      this.simThumbTarget.addVectors(_vA, _vB).multiplyScalar(0.5);

      this.computePalmNormal(this.simJoints, _vPalmNormal);
      this.simThumbTarget.addScaledVector(_vPalmNormal, 0.015);

      let reach = 0;
      if (t < 0.45) {
        const p = t / 0.45;
        reach = 1 - Math.pow(1 - p, 3);
      } else if (t < 0.6) {
        reach = 1;
      } else {
        const p = (t - 0.6) / 0.4;
        reach = 1 - p * p * (3 - 2 * p);
      }

      this.simCurrentThumb.lerpVectors(this.simJoints[4], this.simThumbTarget, reach);
      this.simCurrentThumb.addScaledVector(_vPalmNormal, Math.sin(reach * Math.PI) * 0.018);

      this.simJoints[4].copy(this.simCurrentThumb);
      this.simJoints[3].lerp(this.simCurrentThumb, reach * 0.48);
      this.simJoints[2].lerp(this.simJoints[3], reach * 0.25);

      if (t >= 1) {
        this.simTapButtonIndex = null;
      }
    }

    this.updateFromJointPositions(this.simJoints, dt, elevationSettings, viewerForwardWorld);
  }

  /**
   * Computes 3-axis hand elevation angles relative to horizontal palm-up (0°, 0°, 0°)
   * and hides/disables all 12 buttons whenever the palm faces down or exceeds configured limits.
   */
  private evaluateOrientationGate(
    joints: ReadonlyArray<THREE.Vector3>,
    palmNormal: THREE.Vector3,
    settings: ElevationSettings,
    viewerForwardWorld?: THREE.Vector3,
  ): boolean {
    _vFingerDir.subVectors(joints[9], joints[0]);
    if (_vFingerDir.lengthSq() < 1e-8) {
      _vFingerDir.set(0, 0, -1);
    } else {
      _vFingerDir.normalize();
    }

    // 1. Palm facing UP check (+Y component of outward palmar normal)
    const palmUp = palmNormal.y > 0.05;

    // 2. X-Axis: Pitch elevation (0° = horizontal, +45° = tilted up, -45° = tilted down)
    const pitchDeg = Math.asin(THREE.MathUtils.clamp(_vFingerDir.y, -1, 1)) * RAD2DEG;

    // 3. Y-Axis: Yaw heading in horizontal XZ plane relative to viewer forward (0° = straight ahead)
    _vHandXZ.set(_vFingerDir.x, 0, _vFingerDir.z);
    let yawDeg = 0;
    if (_vHandXZ.lengthSq() > 1e-4) {
      _vHandXZ.normalize();
      if (viewerForwardWorld) {
        _vFwdXZ.set(viewerForwardWorld.x, 0, viewerForwardWorld.z);
        if (_vFwdXZ.lengthSq() < 1e-4) _vFwdXZ.set(0, 0, -1);
        else _vFwdXZ.normalize();
      } else {
        _vFwdXZ.set(0, 0, -1);
      }
      _vRightXZ.crossVectors(_vFwdXZ, _up).normalize();
      yawDeg = Math.atan2(_vHandXZ.dot(_vRightXZ), _vHandXZ.dot(_vFwdXZ)) * RAD2DEG;
    }

    // 4. Z-Axis: Roll around finger axis (0° = palm straight up, ±180° = palm facing down)
    _vRightFlat.crossVectors(_vFingerDir, _up);
    let rollDeg = palmUp ? 0 : 180;
    if (_vRightFlat.lengthSq() > 1e-4) {
      _vRightFlat.normalize();
      _vIdealUp.crossVectors(_vRightFlat, _vFingerDir).normalize();
      rollDeg = Math.atan2(palmNormal.dot(_vRightFlat), palmNormal.dot(_vIdealUp)) * RAD2DEG;
    }

    const palmOk = !settings.requirePalmUp || palmUp;
    const pitchOk = pitchDeg >= settings.pitchMinDeg && pitchDeg <= settings.pitchMaxDeg;
    const yawOk = yawDeg >= settings.yawMinDeg && yawDeg <= settings.yawMaxDeg;
    const rollOk = rollDeg >= settings.rollMinDeg && rollDeg <= settings.rollMaxDeg;
    const visible = palmOk && pitchOk && yawOk && rollOk;

    this.orientationStatus.pitchDeg = Math.round(pitchDeg);
    this.orientationStatus.yawDeg = Math.round(yawDeg);
    this.orientationStatus.rollDeg = Math.round(rollDeg);
    this.orientationStatus.palmUp = palmUp;
    this.orientationStatus.keysVisible = visible;
    this.keysVisible = visible;

    return visible;
  }

  /**
   * Core kinematics update: takes 21 world-space landmark positions
   * and aligns every bone, palm plate, thumb stylus, and all 12 phalanx buttons accurately.
   */
  public updateFromJointPositions(
    joints: ReadonlyArray<THREE.Vector3>,
    dt: number,
    elevationSettings: ElevationSettings = DEFAULT_ELEVATION_SETTINGS,
    viewerForwardWorld?: THREE.Vector3,
  ): void {
    if (joints.length < 21) return;

    for (let i = 0; i < 21; i++) {
      this.jointPositions[i].copy(joints[i]);
      this.jointMeshes[i].position.copy(joints[i]);
    }

    this.computePalmNormal(joints, _vPalmNormal);
    const showButtons = this.evaluateOrientationGate(
      joints,
      _vPalmNormal,
      elevationSettings,
      viewerForwardWorld,
    );

    // Orient thumb stylus halo to face palm normal
    this.thumbTipWorld.copy(joints[4]);
    this.indexTipWorld.copy(joints[8]);
    this.thumbHaloMesh.position.copy(joints[4]);
    _quat.setFromUnitVectors(_up, _vPalmNormal);
    this.thumbHaloMesh.quaternion.copy(_quat);
    this.thumbHaloMesh.rotateX(Math.PI / 2);

    // Position & orient bone sleeves
    for (let i = 0; i < HAND_BONE_CONNECTIONS.length; i++) {
      const [a, b] = HAND_BONE_CONNECTIONS[i];
      _vA.copy(joints[a]);
      _vB.copy(joints[b]);
      const dist = _vA.distanceTo(_vB);
      const mesh = this.boneMeshes[i];
      if (dist > 0.001) {
        mesh.visible = true;
        _vMid.addVectors(_vA, _vB).multiplyScalar(0.5);
        mesh.position.copy(_vMid);
        _vBoneDir.subVectors(_vB, _vA).divideScalar(dist);
        mesh.quaternion.setFromUnitVectors(_up, _vBoneDir);
        const isPalmBar = i >= 20;
        const thickness = isPalmBar ? 0.65 : a === 0 ? 1.05 : 0.85;
        mesh.scale.set(thickness, dist, thickness);
      } else {
        mesh.visible = false;
      }
    }

    // Orient composite palm chassis & wrist collar
    const handSpan = joints[0].distanceTo(joints[9]);
    const handScale = THREE.MathUtils.clamp(handSpan / 0.098, 0.65, 1.45);
    _vBoneDir.subVectors(joints[9], joints[0]).normalize();
    _vSide.crossVectors(_vBoneDir, _vPalmNormal).normalize();
    _vOrthoNormal.crossVectors(_vSide, _vBoneDir).normalize();
    _mat4.makeBasis(_vSide, _vBoneDir, _vOrthoNormal);

    this.palmGroup.position.copy(joints[0]);
    this.palmGroup.quaternion.setFromRotationMatrix(_mat4);
    this.palmGroup.scale.setScalar(handScale);

    this.wristCollar.position.copy(joints[0]);
    this.wristCollar.quaternion.copy(this.palmGroup.quaternion);
    this.wristCollar.scale.setScalar(handScale);

    // Position & orient all 12 phalanx buttons at EXACT segment midpoints (hidden when palm faces down or out of elevation range!)
    const safeDt = Math.min(dt, 0.05);
    this.thumbHaloMesh.visible = showButtons;
    for (let i = 0; i < this.buttons.length; i++) {
      const btn = this.buttons[i];
      btn.group.visible = showButtons;
      if (!showButtons) {
        btn.isPressed = false;
        btn.proximityGlow = 0;
        continue;
      }
      const { mpLandmarkA, mpLandmarkB } = btn.spec;

      _vA.copy(joints[mpLandmarkA]);
      _vB.copy(joints[mpLandmarkB]);
      const segLen = _vA.distanceTo(_vB);

      // Midpoint between joint A and joint B
      _vMid.addVectors(_vA, _vB).multiplyScalar(0.5);

      if (segLen > 0.001) {
        _vBoneDir.subVectors(_vB, _vA).divideScalar(segLen);
      } else {
        _vBoneDir.set(0, 1, 0);
      }
      _vSide.crossVectors(_vBoneDir, _vPalmNormal);
      if (_vSide.lengthSq() < 1e-6) {
        _vSide.set(1, 0, 0);
      } else {
        _vSide.normalize();
      }
      _vOrthoNormal.crossVectors(_vSide, _vBoneDir).normalize();
      _mat4.makeBasis(_vSide, _vBoneDir, _vOrthoNormal);

      // Offset slightly onto the palmar surface (+9mm)
      btn.group.position.copy(_vMid).addScaledVector(_vOrthoNormal, 0.009 * handScale);
      btn.group.quaternion.setFromRotationMatrix(_mat4);

      const keyScale = THREE.MathUtils.clamp((segLen / 0.028) * 0.92, 0.62, 1.15);
      btn.group.scale.setScalar(keyScale);

      btn.worldPosition.copy(btn.group.position).addScaledVector(_vOrthoNormal, 0.006 * keyScale);

      // Smooth spring-damped button plunger animation & glow decay
      btn.pressDepth = THREE.MathUtils.damp(btn.pressDepth, btn.targetPressDepth, 22, safeDt);
      btn.targetPressDepth = THREE.MathUtils.damp(btn.targetPressDepth, 0, 10, safeDt);
      btn.plungerMesh.position.z = 0.0048 - btn.pressDepth * 0.0028;

      const isLatchedToggle =
        (btn.spec.action === 'toggle-rst' && this.activeLeftLayer === 'rst') ||
        (btn.spec.action === 'toggle-uvw' && this.activeLeftLayer === 'uvw') ||
        (btn.spec.action === 'toggle-xyz' && this.activeLeftLayer === 'xyz');
      const baseGlow = isLatchedToggle ? 0.45 : 0.06;
      const glowTarget = Math.max(btn.proximityGlow, btn.pressDepth);
      btn.topFaceMat.emissiveIntensity = baseGlow + glowTarget * 0.68;
      btn.ringMat.emissiveIntensity = (isLatchedToggle ? 0.75 : 0.2) + glowTarget * 1.1;
      btn.ringMat.opacity = (isLatchedToggle ? 0.85 : 0.35) + glowTarget * 0.65;
    }
  }

  /**
   * Evaluates distances from active tapping fingertips (same-hand thumb tip + optional opposite index tip)
   * to all 12 phalanx buttons with configurable threshold, hysteresis release, and debounce.
   */
  public evaluateTaps(
    tappingPoints: ReadonlyArray<THREE.Vector3>,
    thresholdMeters: number,
    nowMs: number,
    onButtonPress: (spec: FingerButtonSpec, buttonIndex: number) => void,
  ): { closestId: string | null; closestDistanceMm: number | null } {
    // Strictly block typing whenever palm is facing down or outside configured elevation range!
    if (!this.keysVisible) {
      return { closestId: null, closestDistanceMm: null };
    }

    const releaseMeters = thresholdMeters * 1.48;
    const proximityRange = Math.max(thresholdMeters * 2.6, 0.048);
    const debounceMs = 260;

    let globalClosestDist = Infinity;
    let globalClosestId: string | null = null;
    let candidateIdx = -1;
    let candidateDist = Infinity;

    for (let i = 0; i < this.buttons.length; i++) {
      const btn = this.buttons[i];
      let minDist = Infinity;

      for (let p = 0; p < tappingPoints.length; p++) {
        const d = tappingPoints[p].distanceTo(btn.worldPosition);
        if (d < minDist) minDist = d;
      }

      if (minDist < globalClosestDist) {
        globalClosestDist = minDist;
        globalClosestId = btn.spec.id;
      }

      btn.proximityGlow = THREE.MathUtils.clamp(
        1 - (minDist - thresholdMeters) / (proximityRange - thresholdMeters),
        0,
        1,
      );

      if (btn.isPressed && minDist > releaseMeters) {
        btn.isPressed = false;
      }

      if (!btn.isPressed && minDist < thresholdMeters && minDist < candidateDist) {
        candidateDist = minDist;
        candidateIdx = i;
      }
    }

    if (candidateIdx >= 0) {
      const btn = this.buttons[candidateIdx];
      if (nowMs - btn.lastPressTime > debounceMs) {
        btn.isPressed = true;
        btn.lastPressTime = nowMs;
        btn.targetPressDepth = 1.0;
        onButtonPress(btn.spec, candidateIdx);
      }
    }

    return {
      closestId: globalClosestDist < 0.14 ? globalClosestId : null,
      closestDistanceMm: globalClosestDist < 0.14 ? Math.round(globalClosestDist * 1000) : null,
    };
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
