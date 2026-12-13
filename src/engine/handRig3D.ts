import * as THREE from 'three';
import {
  FINGERS,
  HAND_BONE_CONNECTIONS,
  PHALANX_PALMAR_OFFSET,
} from './gestureEngine';
import { getKeycapTexture } from './textures';
import type { HandSide, Landmark3D, PhalanxButtonSpec } from './types';

// Reusable scratch math objects (zero GC in render loop)
const _vA = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _boneDir = new THREE.Vector3();
const _palmNormal = new THREE.Vector3();
const _vIdx = new THREE.Vector3();
const _vPnk = new THREE.Vector3();
const _segX = new THREE.Vector3();
const _segZ = new THREE.Vector3();
const _orthoNormal = new THREE.Vector3();
const _basisMat = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _upY = new THREE.Vector3(0, 1, 0);
const _palmCenter = new THREE.Vector3();
const _palmAxisY = new THREE.Vector3();
const _palmAxisX = new THREE.Vector3();

export interface KeycapVisualState {
  label: string;
  sublabel: string;
  state: 'idle' | 'hover' | 'pressed' | 'active-layer';
}

interface PhalanxKeycapNode {
  spec: PhalanxButtonSpec;
  group: THREE.Group;
  housing: THREE.Mesh;
  face: THREE.Mesh;
  faceMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  hitMesh: THREE.Mesh;
  pressDepth: number;
  lastKey: string;
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

/**
 * Articulated composite 3D hand rig (palm chassis + sEMG wrist band + 20 articulated bones +
 * 21 joint rings + glowing thumb tip contact beacon + 12 palmar phalanx keycaps).
 */
export class PhalanxHandRig3D {
  readonly side: HandSide;
  readonly root = new THREE.Group();
  readonly hitMeshes: THREE.Mesh[] = [];

  private readonly joints: THREE.Mesh[] = [];
  private readonly bones: THREE.Mesh[] = [];
  private readonly palmGroup = new THREE.Group();
  private readonly wristCuffGroup = new THREE.Group();
  private readonly thumbBeacon: THREE.Group;
  private readonly thumbRingMat: THREE.MeshStandardMaterial;
  private readonly keycaps: PhalanxKeycapNode[] = [];
  private readonly maxAnisotropy: number;
  private readonly landmarks3D: THREE.Vector3[] = Array.from({ length: 21 }, () => new THREE.Vector3());
  private initialized = false;

  constructor(side: HandSide, specs: ReadonlyArray<PhalanxButtonSpec>, maxAnisotropy = 4) {
    this.side = side;
    this.maxAnisotropy = maxAnisotropy;
    this.root.name = `hand-rig-${side}`;

    // Shared PBR materials (distinct roughness/metalness contrast across parts)
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.58,
      metalness: 0.22,
    });
    const jointMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.24,
      metalness: 0.78,
    });
    const palmMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.68,
      metalness: 0.18,
    });
    const cuffMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.26,
      metalness: 0.76,
    });
    const sensorPodMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.28,
      metalness: 0.35,
      emissive: 0xb45309,
      emissiveIntensity: 0.55,
    });

    // 1. Sculpted beveled palm chassis (ExtrudeGeometry)
    const palmShape = createRoundedRectShape(0.068, 0.078, 0.015);
    const palmGeo = new THREE.ExtrudeGeometry(palmShape, {
      depth: 0.015,
      bevelEnabled: true,
      bevelThickness: 0.0035,
      bevelSize: 0.0035,
      bevelSegments: 2,
    });
    palmGeo.center();
    const palmMesh = new THREE.Mesh(palmGeo, palmMat);
    palmMesh.castShadow = true;
    palmMesh.receiveShadow = true;
    this.palmGroup.add(palmMesh);
    this.root.add(this.palmGroup);

    // 2. Wearable sEMG sensor wrist cuff (connects visually to thesis hardware)
    const cuffGeo = new THREE.CylinderGeometry(0.029, 0.031, 0.026, 20);
    const cuffMesh = new THREE.Mesh(cuffGeo, cuffMat);
    cuffMesh.castShadow = true;
    this.wristCuffGroup.add(cuffMesh);

    // 3 compact sEMG electrode pods around the wrist band
    const podGeo = new THREE.BoxGeometry(0.012, 0.018, 0.008);
    for (let i = 0; i < 3; i++) {
      const ang = (i - 1) * 0.72;
      const pod = new THREE.Mesh(podGeo, sensorPodMat);
      pod.position.set(Math.sin(ang) * 0.031, 0, Math.cos(ang) * 0.031);
      pod.rotation.y = ang;
      this.wristCuffGroup.add(pod);
    }
    this.root.add(this.wristCuffGroup);

    // 3. 21 articulated joints (spheres with precision titanium sheen; thumb joints #1-#3 translucent so keys stay unobstructed)
    const thumbJointMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.32,
      metalness: 0.45,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    const thumbBoneMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.52,
      metalness: 0.2,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const jointGeo = new THREE.SphereGeometry(1, 14, 12);
    for (let i = 0; i < 21; i++) {
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      const isThumbBody = i === 1 || i === 2 || i === 3;
      const r = i === 0 ? 0.012 : isTip ? 0.0072 : 0.0085;
      const mesh = new THREE.Mesh(jointGeo, isThumbBody ? thumbJointMat : jointMat);
      mesh.scale.setScalar(r);
      mesh.castShadow = !isThumbBody;
      this.joints.push(mesh);
      this.root.add(mesh);
    }

    // 4. 20 bone segments (thumb bones [0,1..3,4] translucent so thumb never hides letter keycaps)
    const boneGeo = new THREE.CylinderGeometry(0.0068, 0.0082, 1, 12);
    for (let i = 0; i < HAND_BONE_CONNECTIONS.length; i++) {
      const isThumbBone = i < 4;
      const mesh = new THREE.Mesh(boneGeo, isThumbBone ? thumbBoneMat : boneMat);
      mesh.castShadow = !isThumbBone;
      mesh.receiveShadow = !isThumbBone;
      this.bones.push(mesh);
      this.root.add(mesh);
    }

    // 5. Glowing thumb-tip contact beacon (accent detail)
    this.thumbBeacon = new THREE.Group();
    const beaconTipGeo = new THREE.SphereGeometry(0.0088, 16, 14);
    const beaconTipMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.6,
      roughness: 0.2,
      metalness: 0.3,
    });
    this.thumbBeacon.add(new THREE.Mesh(beaconTipGeo, beaconTipMat));

    const ringGeo = new THREE.TorusGeometry(0.0125, 0.0018, 10, 24);
    this.thumbRingMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.6,
      transparent: true,
      opacity: 0.85,
    });
    const ringMesh = new THREE.Mesh(ringGeo, this.thumbRingMat);
    this.thumbBeacon.add(ringMesh);
    this.root.add(this.thumbBeacon);

    // 6. 12 Slim Inner-Palmar Phalanx Keycaps (strictly narrower than finger width, flush on inner face)
    const housingShape = createRoundedRectShape(0.0138, 0.0166, 0.0026);
    const housingGeo = new THREE.ExtrudeGeometry(housingShape, {
      depth: 0.0012,
      bevelEnabled: true,
      bevelThickness: 0.0004,
      bevelSize: 0.0004,
      bevelSegments: 2,
    });
    housingGeo.center();
    const faceGeo = new THREE.PlaneGeometry(0.0124, 0.0152);
    const hitGeo = new THREE.BoxGeometry(0.0175, 0.0195, 0.012);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    for (const spec of specs) {
      const group = new THREE.Group();

      const rimMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.36,
        metalness: 0.55,
        emissive: spec.accentHex,
        emissiveIntensity: 0.12,
      });
      const housing = new THREE.Mesh(housingGeo, rimMat);
      housing.castShadow = false;
      group.add(housing);

      const initialTex = getKeycapTexture({
        label: `P${spec.segIndex + 1}`,
        sublabel: '',
        accentColor: spec.accentColor,
        state: 'idle',
        maxAnisotropy: this.maxAnisotropy,
      });
      const faceMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: initialTex,
        roughness: 0.42,
        metalness: 0.06,
        side: THREE.FrontSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const face = new THREE.Mesh(faceGeo, faceMat);
      face.position.z = 0.0011;
      group.add(face);

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.userData = { hand: this.side, segIndex: spec.segIndex, spec };
      group.add(hitMesh);
      this.hitMeshes.push(hitMesh);

      this.root.add(group);
      this.keycaps.push({
        spec,
        group,
        housing,
        face,
        faceMat,
        rimMat,
        hitMesh,
        pressDepth: 0,
        lastKey: '',
      });
    }
  }

  /**
   * Updates all 21 joints, 20 bones, sculpted palm, sEMG wrist cuff, and 12 palmar keycaps
   * using smooth exponential damping so live camera / simulated motion feels silky and weighty.
   */
  updateFromLandmarks(
    rawLandmarks: ReadonlyArray<Landmark3D>,
    visualStates: ReadonlyArray<KeycapVisualState>,
    dt: number,
    showKeys = true,
  ): void {
    const dampAlpha = this.initialized ? 1 - Math.exp(-22 * Math.max(dt, 0.001)) : 1;
    this.initialized = true;

    for (let i = 0; i < 21; i++) {
      const src = rawLandmarks[i];
      this.landmarks3D[i].lerp(_vA.set(src.x, src.y, src.z || 0), dampAlpha);
      this.joints[i].position.copy(this.landmarks3D[i]);
    }

    // Update bone cylinders
    for (let i = 0; i < HAND_BONE_CONNECTIONS.length; i++) {
      const [aIdx, bIdx] = HAND_BONE_CONNECTIONS[i];
      const pA = this.landmarks3D[aIdx];
      const pB = this.landmarks3D[bIdx];
      const len = pA.distanceTo(pB);
      const bone = this.bones[i];
      if (len > 1e-4) {
        bone.visible = true;
        bone.position.copy(pA).add(pB).multiplyScalar(0.5);
        _boneDir.copy(pB).sub(pA).normalize();
        bone.quaternion.setFromUnitVectors(_upY, _boneDir);
        bone.scale.set(1, len, 1);
      } else {
        bone.visible = false;
      }
    }

    // Compute true anatomical palmar normal (180° inverted from prior sign):
    // Right hand palm facing +Z has index on +X and pinky on -X -> vIdx x vPnk = +Z.
    // Left hand palm facing +Z has index on -X and pinky on +X -> vPnk x vIdx = +Z.
    const p0 = this.landmarks3D[0];
    const p5 = this.landmarks3D[5];
    const p9 = this.landmarks3D[9];
    const p17 = this.landmarks3D[17];
    _vIdx.copy(p5).sub(p0);
    _vPnk.copy(p17).sub(p0);
    if (this.side === 'right') {
      _palmNormal.crossVectors(_vIdx, _vPnk).normalize();
    } else {
      _palmNormal.crossVectors(_vPnk, _vIdx).normalize();
    }
    if (_palmNormal.lengthSq() < 0.01) _palmNormal.set(0, 0, 1);

    // Position sculpted palm chassis & sEMG wrist cuff at true anatomical palm center
    _palmCenter
      .copy(p5)
      .add(p9)
      .add(p17)
      .multiplyScalar(1 / 6)
      .addScaledVector(p0, 0.5);
    _palmAxisY.copy(p9).sub(p0).normalize();
    _palmAxisX.crossVectors(_palmAxisY, _palmNormal).normalize();
    _orthoNormal.crossVectors(_palmAxisX, _palmAxisY).normalize();
    _basisMat.makeBasis(_palmAxisX, _palmAxisY, _orthoNormal);
    _quat.setFromRotationMatrix(_basisMat);

    this.palmGroup.position.copy(_palmCenter).addScaledVector(_orthoNormal, -0.002);
    this.palmGroup.quaternion.copy(_quat);
    const handSpan = (p0.distanceTo(p9) + p5.distanceTo(p17)) * 0.5;
    const scaleFactor = THREE.MathUtils.clamp(handSpan / 0.0856, 0.72, 1.32);
    this.palmGroup.scale.setScalar(scaleFactor);

    // Wrist sEMG cuff positioned slightly below wrist landmark
    this.wristCuffGroup.position.copy(p0).addScaledVector(_palmAxisY, -0.020 * scaleFactor);
    this.wristCuffGroup.quaternion.copy(_quat);
    this.wristCuffGroup.scale.setScalar(scaleFactor);

    // Thumb tip glowing beacon
    this.thumbBeacon.position.copy(this.landmarks3D[4]);
    this.thumbBeacon.quaternion.copy(_quat);

    // Update all 12 inner-palmar finger keycaps:
    // Lock xAxis to the palm's knuckle hinge axis so each pad stays strictly flush on the
    // inner (palmar) surface of its finger segment and NEVER wraps or flips to the dorsal/top side.
    let anyPressed = false;
    for (let i = 0; i < this.keycaps.length; i++) {
      const node = this.keycaps[i];
      const vis = visualStates[i];
      node.group.visible = showKeys;
      if (!showKeys) continue;

      const f = Math.floor(node.spec.segIndex / 3);
      const segPart = node.spec.segIndex % 3;
      const [mcp, pip, dip, tip] = FINGERS[f];
      const idxA = segPart === 0 ? dip : segPart === 1 ? pip : mcp;
      const idxB = segPart === 0 ? tip : segPart === 1 ? dip : pip;
      const a = this.landmarks3D[idxA];
      const b = this.landmarks3D[idxB];

      _mid.copy(a).add(b).multiplyScalar(0.5);
      const segLen = a.distanceTo(b);
      _boneDir.copy(b).sub(a);
      if (_boneDir.lengthSq() > 1e-8) {
        _boneDir.normalize();
      } else {
        _boneDir.copy(_palmAxisY);
      }

      // Project knuckle hinge axis orthogonal to finger bone -> guarantees inner-palmar normal
      const proj = _palmAxisX.dot(_boneDir);
      _segX.copy(_palmAxisX).addScaledVector(_boneDir, -proj);
      if (_segX.lengthSq() > 1e-6) {
        _segX.normalize();
      } else {
        _segX.copy(_palmAxisX);
      }
      _segZ.crossVectors(_segX, _boneDir).normalize();

      const targetPress = vis?.state === 'pressed' ? 1 : 0;
      if (targetPress) anyPressed = true;
      node.pressDepth = THREE.MathUtils.damp(node.pressDepth, targetPress, 24, Math.max(dt, 0.001));

      // Place flush on the inner palmar side of the finger cylinder
      const surfaceOffset = (PHALANX_PALMAR_OFFSET - node.pressDepth * 0.0016) * scaleFactor;
      node.group.position.copy(_mid).addScaledVector(_segZ, surfaceOffset);

      _basisMat.makeBasis(_segX, _boneDir, _segZ);
      node.group.quaternion.setFromRotationMatrix(_basisMat);

      // Fit height cleanly between the finger joints without protruding around the finger width
      const fitY = THREE.MathUtils.clamp((segLen * 0.80) / 0.0166, 0.78, 1.14);
      node.group.scale.set(scaleFactor, fitY, scaleFactor);

      // Update cached CanvasTexture only when label/state actually changes
      if (vis) {
        const texKey = `${vis.label}|${vis.sublabel}|${vis.state}`;
        if (texKey !== node.lastKey) {
          node.lastKey = texKey;
          node.faceMat.map = getKeycapTexture({
            label: vis.label,
            sublabel: vis.sublabel,
            accentColor: node.spec.accentColor,
            state: vis.state,
            maxAnisotropy: this.maxAnisotropy,
          });
          node.faceMat.needsUpdate = true;
          node.rimMat.emissiveIntensity =
            vis.state === 'pressed' ? 0.95 : vis.state === 'hover' ? 0.45 : vis.state === 'active-layer' ? 0.35 : 0.12;
        }
      }
    }

    this.thumbRingMat.emissiveIntensity = anyPressed ? 1.6 : 0.75;
    this.thumbBeacon.scale.setScalar(anyPressed ? 1.18 : 1.0);
  }

  dispose(): void {
    this.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });
  }
}
