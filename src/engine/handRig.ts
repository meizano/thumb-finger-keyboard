import * as THREE from 'three';
import {
  FINGER_BUTTONS,
  FingerButtonSpec,
  HAND_BONE_CONNECTIONS,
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
const _up = new THREE.Vector3(0, 1, 0);
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();

/**
 * Anatomically proportioned resting right hand in local meters (origin = wrist).
 * Oriented so the palm faces +Z (toward the user) and fingers extend upward (+Y),
 * thumb on the left (-X from palm view) — natural ergonomic viewing/typing posture.
 */
const BASE_RIGHT_HAND_LOCAL: ReadonlyArray<[number, number, number]> = [
  // 0: Wrist
  [0.0, 0.0, 0.0],
  // 1-4: Thumb (CMC, MCP, IP, Tip) - naturally poised slightly forward (+Z) ready to tap
  [-0.036, 0.028, 0.014],
  [-0.064, 0.062, 0.028],
  [-0.072, 0.098, 0.044],
  [-0.056, 0.128, 0.056],
  // 5-8: Index finger (MCP, PIP, DIP, Tip)
  [-0.032, 0.092, 0.0],
  [-0.036, 0.138, 0.006],
  [-0.038, 0.168, 0.014],
  [-0.039, 0.192, 0.021],
  // 9-12: Middle finger (MCP, PIP, DIP, Tip)
  [-0.008, 0.098, -0.002],
  [-0.009, 0.148, 0.005],
  [-0.01, 0.181, 0.014],
  [-0.01, 0.207, 0.022],
  // 13-16: Ring finger (MCP, PIP, DIP, Tip)
  [0.017, 0.093, -0.002],
  [0.019, 0.139, 0.005],
  [0.02, 0.17, 0.014],
  [0.021, 0.194, 0.021],
  // 17-20: Little finger (MCP, PIP, DIP, Tip)
  [0.04, 0.082, 0.001],
  [0.045, 0.118, 0.008],
  [0.048, 0.144, 0.016],
  [0.05, 0.166, 0.023],
];

export interface PhalanxButtonNode {
  spec: FingerButtonSpec;
  group: THREE.Group;
  plungerMesh: THREE.Mesh;
  bezelMesh: THREE.Mesh;
  ringMat: THREE.MeshStandardMaterial;
  hitProxy: THREE.Mesh;
  worldPosition: THREE.Vector3;
  pressDepth: number;
  targetPressDepth: number;
  proximityGlow: number;
  isPressed: boolean;
  lastPressTime: number;
}

export class RightHandKeyboardRig {
  public readonly root = new THREE.Group();
  public readonly buttons: PhalanxButtonNode[] = [];
  public readonly hitProxies: THREE.Object3D[] = [];
  public readonly thumbTipWorld = new THREE.Vector3();

  private readonly jointPositions: THREE.Vector3[] = [];
  private readonly simJoints: THREE.Vector3[] = [];
  private readonly jointMeshes: THREE.Mesh[] = [];
  private readonly boneMeshes: THREE.Mesh[] = [];
  private readonly palmGroup = new THREE.Group();
  private readonly wristCollar: THREE.Group;
  private readonly thumbHaloMesh: THREE.Mesh;
  private readonly thumbTipCore: THREE.Mesh;

  // Simulated thumb tap animation state
  private simTapButtonIndex: number | null = null;
  private simTapElapsed = 0;
  private readonly simTapDuration = 0.34;
  private readonly simThumbRest = new THREE.Vector3();
  private readonly simThumbTarget = new THREE.Vector3();
  private readonly simCurrentThumb = new THREE.Vector3();

  // Base world anchor for simulator mode
  public readonly simAnchorPosition = new THREE.Vector3(0.05, 1.12, -0.46);
  public readonly simAnchorEuler = new THREE.Euler(-0.22, -0.18, 0.06);
  private readonly simAnchorQuat = new THREE.Quaternion();

  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(maxAnisotropy: number) {
    this.root.name = 'RightHandKeyboardRig';
    this.simAnchorQuat.setFromEuler(this.simAnchorEuler);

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
      color: 0xd97706,
      metalness: 0.88,
      roughness: 0.22,
    });
    const bezelMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.76,
      roughness: 0.28,
    });
    const thumbCoreMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      metalness: 0.4,
      roughness: 0.25,
    });
    const thumbHaloMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.35,
      metalness: 0.6,
      roughness: 0.2,
      transparent: true,
      opacity: 0.82,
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
    );

    // 1. Joint spheres (21 anatomical landmarks)
    const jointGeo = new THREE.SphereGeometry(0.0085, 16, 12);
    this.disposables.push(jointGeo);

    for (let i = 0; i < 21; i++) {
      const p = BASE_RIGHT_HAND_LOCAL[i];
      this.jointPositions.push(new THREE.Vector3(p[0], p[1], p[2]));
      this.simJoints.push(new THREE.Vector3(p[0], p[1], p[2]));

      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      const isWrist = i === 0;
      const mesh = new THREE.Mesh(jointGeo, i === 4 ? thumbCoreMat : jointMetalMat);
      const radiusScale = isWrist ? 1.55 : isTip ? 0.92 : i === 5 || i === 9 || i === 13 || i === 17 ? 1.12 : 0.96;
      mesh.scale.setScalar(radiusScale);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.jointMeshes.push(mesh);
      this.root.add(mesh);
    }

    // Thumb tip stylus core + tactile proximity ring halo
    this.thumbTipCore = this.jointMeshes[4];
    const haloGeo = new THREE.TorusGeometry(0.0125, 0.0018, 12, 28);
    this.disposables.push(haloGeo);
    this.thumbHaloMesh = new THREE.Mesh(haloGeo, thumbHaloMat);
    this.root.add(this.thumbHaloMesh);

    // 2. Bone segment sleeves (23 connections)
    const boneGeo = new THREE.CylinderGeometry(0.0068, 0.0076, 1.0, 12);
    this.disposables.push(boneGeo);

    for (let i = 0; i < HAND_BONE_CONNECTIONS.length; i++) {
      const mesh = new THREE.Mesh(boneGeo, boneMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.boneMeshes.push(mesh);
      this.root.add(mesh);
    }

    // 3. Sculpted composite metacarpal palm plate (ExtrudeGeometry with bevel)
    const palmShape = new THREE.Shape();
    palmShape.moveTo(-0.028, 0.008);
    palmShape.lineTo(0.028, 0.008);
    palmShape.quadraticCurveTo(0.044, 0.036, 0.041, 0.078);
    palmShape.lineTo(-0.034, 0.088);
    palmShape.quadraticCurveTo(-0.042, 0.046, -0.028, 0.008);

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
    inlayMesh.position.set(0.003, 0.048, 0.0075);

    this.palmGroup.add(palmMesh, inlayMesh);
    this.root.add(this.palmGroup);
    this.disposables.push(palmGeo, inlayGeo);

    // 4. Wrist precision cuff collar (composite metallic ring + chassis sleeve)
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

    FINGER_BUTTONS.forEach((spec, idx) => {
      const btnGroup = new THREE.Group();
      btnGroup.name = `PhalanxButton_${spec.id}`;

      const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
      bezelMesh.castShadow = true;

      const capTex = createKeycapTexture(spec.displayLabel, spec.accentColor, maxAnisotropy);
      const sidePlungerMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.45,
        roughness: 0.42,
      });
      const topPlungerMat = new THREE.MeshStandardMaterial({
        map: capTex,
        metalness: 0.15,
        roughness: 0.36,
        emissive: new THREE.Color(spec.accentHex),
        emissiveIntensity: 0.06,
      });
      this.disposables.push(capTex, sidePlungerMat, topPlungerMat);

      // BoxGeometry material order: +x, -x, +y, -y, +z (front face), -z
      const plungerMesh = new THREE.Mesh(plungerGeo, [
        sidePlungerMat,
        sidePlungerMat,
        sidePlungerMat,
        sidePlungerMat,
        topPlungerMat,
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
        hitProxy,
        worldPosition: new THREE.Vector3(),
        pressDepth: 0,
        targetPressDepth: 0,
        proximityGlow: 0,
        isPressed: false,
        lastPressTime: 0,
      });
    });

    // Initialize default simulated pose
    this.updateSimulatedPose(0, 0.016);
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

  /**
   * Generates a lifelike resting + animated right-hand pose in world coordinates
   * when live WebXR/MediaPipe tracking isn't feeding joints.
   */
  public updateSimulatedPose(elapsedTime: number, dt: number): void {
    this.simAnchorQuat.setFromEuler(this.simAnchorEuler);
    const breathY = Math.sin(elapsedTime * 1.4) * 0.0045;
    const swayZ = Math.cos(elapsedTime * 0.9) * 0.003;

    for (let i = 0; i < 21; i++) {
      const base = BASE_RIGHT_HAND_LOCAL[i];
      _v1.set(base[0], base[1], base[2]);

      // Gentle finger micro-life sway
      if (i >= 5) {
        const fingerIdx = Math.floor((i - 5) / 4);
        const segIdx = (i - 5) % 4;
        _v1.z += Math.sin(elapsedTime * 1.6 + fingerIdx * 0.7) * 0.0012 * segIdx;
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
      const spec = FINGER_BUTTONS[this.simTapButtonIndex];

      // Compute exact live midpoint of the target segment in world space
      _vA.copy(this.simJoints[spec.mpLandmarkA]);
      _vB.copy(this.simJoints[spec.mpLandmarkB]);
      this.simThumbTarget.addVectors(_vA, _vB).multiplyScalar(0.5);

      // Offset slightly toward palm normal
      _v1.subVectors(this.simJoints[5], this.simJoints[0]);
      _v2.subVectors(this.simJoints[17], this.simJoints[0]);
      _vPalmNormal.crossVectors(_v2, _v1).normalize();
      this.simThumbTarget.addScaledVector(_vPalmNormal, 0.015);

      // Smooth bell curve (reach in first 45%, contact hold 15%, smooth return 40%)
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
      // Slight arc forward so thumb doesn't pass through palm
      this.simCurrentThumb.addScaledVector(_vPalmNormal, Math.sin(reach * Math.PI) * 0.018);

      // Pull thumb IP joint (3) and MCP joint (2) naturally along with thumb tip (4)
      this.simJoints[4].copy(this.simCurrentThumb);
      this.simJoints[3].lerp(this.simCurrentThumb, reach * 0.48);
      this.simJoints[2].lerp(this.simJoints[3], reach * 0.25);

      if (t >= 1) {
        this.simTapButtonIndex = null;
      }
    }

    this.updateFromJointPositions(this.simJoints, dt);
  }

  /**
   * Core kinematics update: takes 21 world-space right-hand landmark positions
   * (from WebXR XRHand, MediaPipe HandLandmarker, or Simulator) and aligns
   * every bone, palm plate, thumb stylus, and all 12 phalanx buttons accurately.
   */
  public updateFromJointPositions(joints: ReadonlyArray<THREE.Vector3>, dt: number): void {
    if (joints.length < 21) return;

    for (let i = 0; i < 21; i++) {
      this.jointPositions[i].copy(joints[i]);
      this.jointMeshes[i].position.copy(joints[i]);
    }

    // Compute hand coordinate basis from wrist (0), index MCP (5), pinky MCP (17)
    _v1.subVectors(joints[5], joints[0]); // wrist -> index base
    _v2.subVectors(joints[17], joints[0]); // wrist -> pinky base
    // For right hand: (wrist->pinky) x (wrist->index) points outward from the palmar (inner) face!
    _vPalmNormal.crossVectors(_v2, _v1);
    if (_vPalmNormal.lengthSq() < 1e-8) {
      _vPalmNormal.set(0, 0, 1);
    } else {
      _vPalmNormal.normalize();
    }

    // Orient thumb stylus halo to face palm normal
    this.thumbTipWorld.copy(joints[4]);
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
    _vBoneDir.subVectors(joints[9], joints[0]).normalize(); // +Y axis along middle metacarpal
    _vSide.crossVectors(_vBoneDir, _vPalmNormal).normalize(); // +X axis toward pinky
    _vOrthoNormal.crossVectors(_vSide, _vBoneDir).normalize(); // +Z axis palmar normal
    _mat4.makeBasis(_vSide, _vBoneDir, _vOrthoNormal);

    this.palmGroup.position.copy(joints[0]);
    this.palmGroup.quaternion.setFromRotationMatrix(_mat4);
    this.palmGroup.scale.setScalar(handScale);

    this.wristCollar.position.copy(joints[0]);
    this.wristCollar.quaternion.copy(this.palmGroup.quaternion);
    this.wristCollar.scale.setScalar(handScale);

    // Position & orient all 12 phalanx buttons at the EXACT segment midpoints!
    const safeDt = Math.min(dt, 0.05);
    for (let i = 0; i < this.buttons.length; i++) {
      const btn = this.buttons[i];
      const { mpLandmarkA, mpLandmarkB } = btn.spec;

      _vA.copy(joints[mpLandmarkA]);
      _vB.copy(joints[mpLandmarkB]);
      const segLen = _vA.distanceTo(_vB);

      // Midpoint between joint A and joint B
      _vMid.addVectors(_vA, _vB).multiplyScalar(0.5);

      // Compute orthogonal basis aligned with the bone (+Y along finger toward tip, +Z facing palm normal)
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

      // Offset slightly onto the palmar surface (+9mm) so thumb taps cleanly without clipping bone
      btn.group.position.copy(_vMid).addScaledVector(_vOrthoNormal, 0.009 * handScale);
      btn.group.quaternion.setFromRotationMatrix(_mat4);

      // Scale keycap proportionally to actual finger segment length so keys stay neat and non-overlapping
      const keyScale = THREE.MathUtils.clamp((segLen / 0.028) * 0.92, 0.62, 1.15);
      btn.group.scale.setScalar(keyScale);

      // Store exact world contact surface position for distance/tap detection
      btn.worldPosition.copy(btn.group.position).addScaledVector(_vOrthoNormal, 0.006 * keyScale);

      // Smooth spring-damped button plunger animation & glow decay
      btn.pressDepth = THREE.MathUtils.damp(btn.pressDepth, btn.targetPressDepth, 22, safeDt);
      btn.targetPressDepth = THREE.MathUtils.damp(btn.targetPressDepth, 0, 10, safeDt);
      btn.plungerMesh.position.z = 0.0048 - btn.pressDepth * 0.0028;

      const topMat = (btn.plungerMesh.material as THREE.MeshStandardMaterial[])[4];
      const glowTarget = Math.max(btn.proximityGlow, btn.pressDepth);
      topMat.emissiveIntensity = 0.06 + glowTarget * 0.72;
      btn.ringMat.emissiveIntensity = 0.2 + glowTarget * 1.1;
      btn.ringMat.opacity = 0.35 + glowTarget * 0.65;
    }
  }

  /**
   * Evaluates distances from active tapping fingertips (right thumb tip, and optional left index tip)
   * to all 12 phalanx buttons with configurable threshold, hysteresis release, and debounce.
   */
  public evaluateTaps(
    tappingPoints: ReadonlyArray<THREE.Vector3>,
    thresholdMeters: number,
    nowMs: number,
    onButtonPress: (spec: FingerButtonSpec, buttonIndex: number) => void,
  ): { closestId: string | null; closestDistanceMm: number | null } {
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

      // Smooth proximity illumination
      btn.proximityGlow = THREE.MathUtils.clamp(
        1 - (minDist - thresholdMeters) / (proximityRange - thresholdMeters),
        0,
        1,
      );

      // Release hysteresis
      if (btn.isPressed && minDist > releaseMeters) {
        btn.isPressed = false;
      }

      // Track closest unpressed button below activation threshold
      if (!btn.isPressed && minDist < thresholdMeters && minDist < candidateDist) {
        candidateDist = minDist;
        candidateIdx = i;
      }
    }

    // Only trigger the single closest button to avoid accidental adjacent-segment double taps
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

  public flashButton(buttonIndex: number): void {
    const btn = this.buttons[buttonIndex];
    if (btn) {
      btn.targetPressDepth = 1.0;
    }
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}

/**
 * Lightweight articulated Left Hand visualization for two-handed tapping or VR menu poking.
 */
export class LeftPointerHandRig {
  public readonly root = new THREE.Group();
  public readonly indexTipWorld = new THREE.Vector3();
  private readonly jointMeshes: THREE.Mesh[] = [];
  private readonly boneMeshes: THREE.Mesh[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    this.root.name = 'LeftPointerHandRig';
    this.root.visible = false;

    const jointGeo = new THREE.SphereGeometry(0.0075, 12, 10);
    const boneGeo = new THREE.CylinderGeometry(0.0058, 0.0064, 1, 10);
    const jointMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.72,
      roughness: 0.3,
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.55,
      metalness: 0.4,
      roughness: 0.25,
    });
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.3,
      roughness: 0.6,
    });

    this.disposables.push(jointGeo, boneGeo, jointMat, tipMat, boneMat);

    for (let i = 0; i < 21; i++) {
      const m = new THREE.Mesh(jointGeo, i === 8 ? tipMat : jointMat);
      this.jointMeshes.push(m);
      this.root.add(m);
    }

    for (let i = 0; i < HAND_BONE_CONNECTIONS.length; i++) {
      const m = new THREE.Mesh(boneGeo, boneMat);
      this.boneMeshes.push(m);
      this.root.add(m);
    }
  }

  public updateFromJointPositions(joints: ReadonlyArray<THREE.Vector3>): void {
    if (joints.length < 21) return;
    this.root.visible = true;
    for (let i = 0; i < 21; i++) {
      this.jointMeshes[i].position.copy(joints[i]);
    }
    this.indexTipWorld.copy(joints[8]);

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
        mesh.scale.set(0.85, dist, 0.85);
      } else {
        mesh.visible = false;
      }
    }
  }

  public hide(): void {
    this.root.visible = false;
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
