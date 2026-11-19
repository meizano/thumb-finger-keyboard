import * as THREE from 'three';
import { FilesetResolver, HandLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';
import { HAND_BONE_CONNECTIONS } from '../data/keyboardLayout';

export interface MediaPipeFrameResult {
  hasRightHand: boolean;
  hasLeftHand: boolean;
  rightJointsWorld: THREE.Vector3[];
  leftJointsWorld: THREE.Vector3[];
  /** Normalized cursor [-1, 1] for selecting VR Landing cards via AI hand tracking */
  aiPointerNdc: THREE.Vector2 | null;
  aiPinching: boolean;
  aiPinchJustTriggered: boolean;
}

const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

// Reusable scratchpad vectors
const _camPos = new THREE.Vector3();
const _camQuat = new THREE.Quaternion();
const _localPt = new THREE.Vector3();
const _targetPt = new THREE.Vector3();

export class MediaPipeHandTracker {
  private landmarker: HandLandmarker | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private previewCanvas: HTMLCanvasElement | null = null;

  public isRunning = false;
  public isLoading = false;
  public error: string | null = null;
  public facingMode: 'user' | 'environment' = 'user';
  public mirrorX = true;

  private lastVideoTime = -1;
  private wasPinching = false;
  private hasRightHistory = false;
  private hasLeftHistory = false;

  private readonly rightJoints: THREE.Vector3[] = Array.from(
    { length: 21 },
    () => new THREE.Vector3(),
  );
  private readonly leftJoints: THREE.Vector3[] = Array.from(
    { length: 21 },
    () => new THREE.Vector3(),
  );
  private readonly aiPointerNdc = new THREE.Vector2();

  public setPreviewCanvas(canvas: HTMLCanvasElement | null): void {
    this.previewCanvas = canvas;
  }

  public async start(facing: 'user' | 'environment' = this.facingMode): Promise<boolean> {
    this.stop();
    this.facingMode = facing;
    this.mirrorX = facing === 'user';
    this.isLoading = true;
    this.error = null;

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access is unavailable in this browser environment.');
      }

      // 1. Request camera stream first so user gets immediate prompt
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
      });
      this.stream = stream;

      const video = document.createElement('video');
      video.srcObject = stream;
      video.playsInline = true;
      video.muted = true;
      await video.play();
      this.videoEl = video;

      // 2. Load MediaPipe HandLandmarker model (cached after first load)
      if (!this.landmarker) {
        const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      }

      this.isRunning = true;
      this.isLoading = false;
      this.hasRightHistory = false;
      this.hasLeftHistory = false;
      return true;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to initialize camera or MediaPipe HandLandmarker.';
      this.error = msg;
      this.stopStreamOnly();
      this.isLoading = false;
      this.isRunning = false;
      return false;
    }
  }

  private stopStreamOnly(): void {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
      this.videoEl = null;
    }
  }

  public stop(): void {
    this.stopStreamOnly();
    this.isRunning = false;
    this.isLoading = false;
    this.lastVideoTime = -1;
    this.wasPinching = false;
    this.hasRightHistory = false;
    this.hasLeftHistory = false;
  }

  /**
   * Runs one MediaPipe inference step on the latest video frame and transforms
   * 3D world landmarks ergonomically in front of the active Three.js camera.
   */
  public update(camera: THREE.Camera, dt: number): MediaPipeFrameResult | null {
    if (!this.isRunning || !this.landmarker || !this.videoEl) return null;
    if (this.videoEl.readyState < 2) return null;

    const nowMs = performance.now();
    let result: ReturnType<HandLandmarker['detectForVideo']> | null = null;

    if (this.videoEl.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = this.videoEl.currentTime;
      try {
        result = this.landmarker.detectForVideo(this.videoEl, nowMs);
      } catch {
        return null;
      }
      this.drawPreview(result?.landmarks ?? []);
    }

    if (!result) return null;

    const handsCount = result.landmarks.length;
    if (handsCount === 0) {
      this.wasPinching = false;
      return {
        hasRightHand: false,
        hasLeftHand: false,
        rightJointsWorld: this.rightJoints,
        leftJointsWorld: this.leftJoints,
        aiPointerNdc: null,
        aiPinching: false,
        aiPinchJustTriggered: false,
      };
    }

    camera.getWorldPosition(_camPos);
    camera.getWorldQuaternion(_camQuat);

    let rightIndex = -1;
    let leftIndex = -1;

    // Identify right vs left hand. If only 1 hand is visible, map it to the Right Hand keyboard
    // so users can immediately type regardless of webcam mirroring!
    if (handsCount === 1) {
      rightIndex = 0;
    } else {
      for (let h = 0; h < handsCount; h++) {
        const label = result.handedness[h]?.[0]?.categoryName?.toLowerCase() ?? '';
        // Front camera is mirrored, so MediaPipe "Left" often corresponds to user's physical Right hand
        const isRight = this.mirrorX ? label === 'left' : label === 'right';
        if (isRight && rightIndex === -1) rightIndex = h;
        else if (leftIndex === -1) leftIndex = h;
      }
      if (rightIndex === -1) rightIndex = 0;
      if (leftIndex === -1 && handsCount > 1) leftIndex = rightIndex === 0 ? 1 : 0;
    }

    const smoothLambda = 18;
    const safeDt = Math.min(dt, 0.05);

    const projectHandToCameraSpace = (
      handIdx: number,
      targetJoints: THREE.Vector3[],
      hasHistory: boolean,
    ) => {
      const norm = result!.landmarks[handIdx];
      const world = result!.worldLandmarks[handIdx];
      if (!norm || !world || norm.length < 21 || world.length < 21) return;

      // Anchor wrist in camera-local space based on 2D screen position (comfortable 44cm reach)
      const wristNorm = norm[0];
      const xMirrorSign = this.mirrorX ? -1 : 1;
      const anchorX = (wristNorm.x - 0.5) * 0.56 * xMirrorSign;
      const anchorY = (0.5 - wristNorm.y) * 0.42 - 0.08;
      const anchorZ = -0.44 + (wristNorm.z ?? 0) * 0.25;

      const w0 = world[0];
      for (let i = 0; i < 21; i++) {
        const wi = world[i];
        // MediaPipe worldLandmarks: +x right, +y down, +z away from camera (meters)
        const dx = (wi.x - w0.x) * xMirrorSign;
        const dy = -(wi.y - w0.y);
        const dz = -(wi.z - w0.z);

        _localPt.set(anchorX + dx, anchorY + dy, anchorZ + dz);
        _targetPt.copy(_localPt).applyQuaternion(_camQuat).add(_camPos);

        if (!hasHistory) {
          targetJoints[i].copy(_targetPt);
        } else {
          targetJoints[i].x = THREE.MathUtils.damp(targetJoints[i].x, _targetPt.x, smoothLambda, safeDt);
          targetJoints[i].y = THREE.MathUtils.damp(targetJoints[i].y, _targetPt.y, smoothLambda, safeDt);
          targetJoints[i].z = THREE.MathUtils.damp(targetJoints[i].z, _targetPt.z, smoothLambda, safeDt);
        }
      }
    };

    const hasRightHand = rightIndex >= 0;
    const hasLeftHand = leftIndex >= 0;

    if (hasRightHand) {
      projectHandToCameraSpace(rightIndex, this.rightJoints, this.hasRightHistory);
      this.hasRightHistory = true;
    }
    if (hasLeftHand) {
      projectHandToCameraSpace(leftIndex, this.leftJoints, this.hasLeftHistory);
      this.hasLeftHistory = true;
    }

    // AI pointer + pinch detection (for Landing Page AI selection!)
    const primaryIdx = rightIndex >= 0 ? rightIndex : 0;
    const primaryNorm = result.landmarks[primaryIdx];
    const primaryWorld = result.worldLandmarks[primaryIdx];
    let aiPinching = false;
    let aiPinchJustTriggered = false;

    if (primaryNorm && primaryWorld && primaryNorm.length >= 9) {
      const tip = primaryNorm[8];
      const xSign = this.mirrorX ? -1 : 1;
      this.aiPointerNdc.set(
        THREE.MathUtils.clamp((tip.x - 0.5) * 2 * xSign, -1, 1),
        THREE.MathUtils.clamp((0.5 - tip.y) * 2, -1, 1),
      );

      // Metric pinch distance between thumb tip (4) and index tip (8)
      const t = primaryWorld[4];
      const idx = primaryWorld[8];
      const pinchDist = Math.hypot(t.x - idx.x, t.y - idx.y, t.z - idx.z);
      aiPinching = pinchDist < 0.032;
      if (aiPinching && !this.wasPinching) {
        aiPinchJustTriggered = true;
      }
      this.wasPinching = aiPinching;
    }

    return {
      hasRightHand,
      hasLeftHand,
      rightJointsWorld: this.rightJoints,
      leftJointsWorld: this.leftJoints,
      aiPointerNdc: primaryNorm ? this.aiPointerNdc : null,
      aiPinching,
      aiPinchJustTriggered,
    };
  }

  private drawPreview(hands: NormalizedLandmark[][]): void {
    const canvas = this.previewCanvas;
    const video = this.videoEl;
    if (!canvas || !video) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    ctx.save();
    if (this.mirrorX) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, w, h);

    // Draw tracked skeleton bones and phalanx midpoints
    for (let hi = 0; hi < hands.length; hi++) {
      const lm = hands[hi];
      ctx.strokeStyle = hi === 0 ? '#38BDF8' : '#F59E0B';
      ctx.lineWidth = 2;
      for (const [a, b] of HAND_BONE_CONNECTIONS) {
        ctx.beginPath();
        ctx.moveTo(lm[a].x * w, lm[a].y * h);
        ctx.lineTo(lm[b].x * w, lm[b].y * h);
        ctx.stroke();
      }
      for (let i = 0; i < lm.length; i++) {
        ctx.fillStyle = i === 4 ? '#F59E0B' : '#F8FAFC';
        ctx.beginPath();
        ctx.arc(lm[i].x * w, lm[i].y * h, i === 4 ? 4.5 : 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  public dispose(): void {
    this.stop();
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
  }
}
