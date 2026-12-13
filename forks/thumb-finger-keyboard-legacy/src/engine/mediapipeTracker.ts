import * as THREE from 'three';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type { HandDetector } from '@tensorflow-models/hand-pose-detection';
import { AIEnginePreference, HAND_BONE_CONNECTIONS } from '../data/keyboardLayout';

export interface MediaPipeFrameResult {
  hasRightHand: boolean;
  hasLeftHand: boolean;
  rightJointsWorld: THREE.Vector3[];
  leftJointsWorld: THREE.Vector3[];
  /** Normalized cursor [-1, 1] for selecting VR Landing cards & console buttons via AI hand tracking */
  aiPointerNdc: THREE.Vector2 | null;
  aiPinching: boolean;
  aiPinchJustTriggered: boolean;
}

interface UnifiedHandSample {
  /** Normalized [0..1] 2D landmarks in image space */
  norm: Array<{ x: number; y: number; z: number }>;
  /** Metric 3D landmarks in meters relative to hand center/wrist */
  world: Array<{ x: number; y: number; z: number }>;
  /** Raw handedness reported by model ('left' | 'right') */
  handedness: string;
}

const LOCAL_WASM_PATH = `${(import.meta.env.BASE_URL || "/").replace(/\/$/, "")}/mediapipe-wasm`;
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

// Reusable scratchpad vectors
const _camPos = new THREE.Vector3();
const _camQuat = new THREE.Quaternion();
const _localPt = new THREE.Vector3();
const _targetPt = new THREE.Vector3();

function isAndroidBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent);
}

function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

/**
 * Dual-Engine AI Hand Tracker built for Android Chrome (Samsung S25 Edge), Desktop PC, and VR:
 * 1. MediaPipe Tasks Vision (local exact-version WASM + Android-safe CPU/XNNPACK delegate + DOM-mounted video)
 * 2. TensorFlow.js HandPose (`@tensorflow-models/hand-pose-detection`, `runtime: 'tfjs'`) pure-JS/WebGL fallback
 *    with zero MediaPipe WASM dependency!
 */
export class MediaPipeHandTracker {
  private mpLandmarker: HandLandmarker | null = null;
  private tfDetector: HandDetector | null = null;
  private activeEngine: 'mediapipe' | 'tfjs' | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private previewCanvas: HTMLCanvasElement | null = null;
  private onStreamChange: ((stream: MediaStream | null) => void) | null = null;

  public enginePreference: AIEnginePreference = 'auto';
  public activeBackendLabel: string | null = null;
  public isRunning = false;
  public isLoading = false;
  public error: string | null = null;
  public facingMode: 'user' | 'environment' = 'user';
  public mirrorX = true;

  private lastVideoTime = -1;
  private lastTimestampMs = 0;
  private wasPinching = false;
  private hasRightHistory = false;
  private hasLeftHistory = false;

  // Async TF.js background inference state (non-blocking so Three.js stays 60fps)
  private tfInferenceBusy = false;
  private latestTfSamples: UnifiedHandSample[] = [];
  private tfSampleSeq = 0;
  private lastConsumedTfSeq = -1;
  private runToken = 0;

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

  public setStreamListener(cb: ((stream: MediaStream | null) => void) | null): void {
    this.onStreamChange = cb;
    cb?.(this.stream);
  }

  public getStream(): MediaStream | null {
    return this.stream;
  }

  private async waitForVideoReady(video: HTMLVideoElement): Promise<void> {
    if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
      return;
    }
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        cleanup();
        if (video.videoWidth > 0) resolve();
        else reject(new Error('Camera video stream timed out before delivering frames.'));
      }, 6000);

      const onReady = () => {
        if (video.videoWidth > 0 && video.videoHeight > 0) {
          cleanup();
          resolve();
        }
      };

      const cleanup = () => {
        window.clearTimeout(timeout);
        video.removeEventListener('loadeddata', onReady);
        video.removeEventListener('loadedmetadata', onReady);
        video.removeEventListener('canplay', onReady);
      };

      video.addEventListener('loadeddata', onReady);
      video.addEventListener('loadedmetadata', onReady);
      video.addEventListener('canplay', onReady);
    });
  }

  private async initMediaPipe(): Promise<string> {
    if (this.mpLandmarker) {
      return this.activeBackendLabel ?? 'MediaPipe WASM';
    }

    const vision = await FilesetResolver.forVisionTasks(LOCAL_WASM_PATH);

    // On Android Chrome, TFLite GPU delegate frequently conflicts with Three.js's WebGL2 context.
    // Default to XNNPACK CPU WASM on Android (fast on Snapdragon 8 Elite / S25 Edge & 100% stable!).
    const delegates: Array<'GPU' | 'CPU'> = isAndroidBrowser() ? ['CPU'] : ['GPU', 'CPU'];

    let lastErr: unknown = null;
    for (const delegate of delegates) {
      try {
        this.mpLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate,
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.48,
          minHandPresenceConfidence: 0.48,
          minTrackingConfidence: 0.48,
        });
        return `MediaPipe ${delegate}`;
      } catch (err) {
        lastErr = err;
      }
    }

    throw lastErr ?? new Error('MediaPipe HandLandmarker failed to initialize.');
  }

  private async initTensorFlowJs(): Promise<string> {
    if (this.tfDetector) {
      return this.activeBackendLabel ?? 'TF.js HandPose';
    }

    const tf = await import('@tensorflow/tfjs');
    const handPoseDetection = await import('@tensorflow-models/hand-pose-detection');

    // Initialize WebGL backend cleanly, falling back to CPU if WebGL is constrained
    try {
      await tf.setBackend('webgl');
      await tf.ready();
    } catch {
      await tf.setBackend('cpu');
      await tf.ready();
    }

    const backend = tf.getBackend().toUpperCase();
    this.tfDetector = await handPoseDetection.createDetector(
      handPoseDetection.SupportedModels.MediaPipeHands,
      {
        runtime: 'tfjs',
        modelType: isMobileBrowser() ? 'lite' : 'full',
        maxHands: 2,
      },
    );

    return `TF.js ${backend}`;
  }

  public async start(facing: 'user' | 'environment' = this.facingMode): Promise<boolean> {
    this.stop();
    const myToken = ++this.runToken;
    this.facingMode = facing;
    this.mirrorX = facing === 'user';
    this.isLoading = true;
    this.error = null;
    this.activeBackendLabel = null;

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access requires HTTPS and browser camera permissions.');
      }

      const mobile = isMobileBrowser();
      const idealW = mobile ? 480 : 640;
      const idealH = mobile ? 360 : 480;

      // 1. Open camera: when Rear ('environment') is requested, try exact rear camera first
      //    and automatically fall back to Front ('user') camera if no rear camera is available!
      let stream: MediaStream;
      let resolvedFacing: 'user' | 'environment' = facing;

      if (facing === 'environment') {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              facingMode: { exact: 'environment' },
              width: { ideal: idealW },
              height: { ideal: idealH },
              frameRate: { ideal: 30 },
            },
          });
          resolvedFacing = 'environment';
        } catch {
          // Rear camera unavailable (e.g., laptop webcam or front-only device) -> fall back to front camera
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: false,
              video: {
                facingMode: { ideal: 'user' },
                width: { ideal: idealW },
                height: { ideal: idealH },
                frameRate: { ideal: 30 },
              },
            });
          } catch {
            stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
          }
          resolvedFacing = 'user';
        }
      } else {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              facingMode: { ideal: 'user' },
              width: { ideal: idealW },
              height: { ideal: idealH },
              frameRate: { ideal: 30 },
            },
          });
          resolvedFacing = 'user';
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
          resolvedFacing = 'user';
        }
      }

      if (myToken !== this.runToken) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }

      // Sync actual facingMode reported by the hardware track if available
      const trackFacing = stream.getVideoTracks()[0]?.getSettings?.().facingMode;
      if (trackFacing === 'environment' || trackFacing === 'user') {
        resolvedFacing = trackFacing;
      }
      this.facingMode = resolvedFacing;
      this.mirrorX = resolvedFacing === 'user';
      this.stream = stream;
      this.onStreamChange?.(stream);

      // 2. Mount hidden video element INTO THE DOM so Android Chrome never pauses hardware decoding!
      const video = document.createElement('video');
      video.srcObject = stream;
      video.playsInline = true;
      video.muted = true;
      video.autoplay = true;
      video.setAttribute('playsinline', 'true');
      video.setAttribute('webkit-playsinline', 'true');
      video.setAttribute('muted', 'true');
      video.setAttribute('autoplay', 'true');
      video.style.position = 'fixed';
      video.style.top = '0';
      video.style.left = '0';
      video.style.width = '2px';
      video.style.height = '2px';
      video.style.opacity = '0.001';
      video.style.pointerEvents = 'none';
      video.style.zIndex = '-1';
      document.body.appendChild(video);
      this.videoEl = video;

      await video.play();
      await this.waitForVideoReady(video);
      if (myToken !== this.runToken) return false;

      // 3. Initialize chosen AI engine (with automatic MediaPipe <-> TF.js failover in 'auto' mode!)
      if (this.enginePreference === 'tfjs') {
        this.activeBackendLabel = await this.initTensorFlowJs();
        this.activeEngine = 'tfjs';
      } else if (this.enginePreference === 'mediapipe') {
        this.activeBackendLabel = await this.initMediaPipe();
        this.activeEngine = 'mediapipe';
      } else {
        // Auto mode: try local exact-version MediaPipe first, fall back cleanly to pure TensorFlow.js
        try {
          this.activeBackendLabel = await this.initMediaPipe();
          this.activeEngine = 'mediapipe';
        } catch {
          this.activeBackendLabel = await this.initTensorFlowJs();
          this.activeEngine = 'tfjs';
        }
      }

      if (myToken !== this.runToken) return false;

      this.isRunning = true;
      this.isLoading = false;
      this.hasRightHistory = false;
      this.hasLeftHistory = false;
      this.lastTimestampMs = 0;
      this.latestTfSamples = [];
      this.lastConsumedTfSeq = -1;
      return true;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to initialize camera or AI hand tracking engine.';
      this.error = msg;
      this.stopStreamOnly();
      this.isLoading = false;
      this.isRunning = false;
      this.activeEngine = null;
      this.activeBackendLabel = null;
      return false;
    }
  }

  private stopStreamOnly(): void {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
      this.onStreamChange?.(null);
    }
    if (this.videoEl) {
      this.videoEl.pause();
      this.videoEl.srcObject = null;
      if (this.videoEl.parentNode) {
        this.videoEl.parentNode.removeChild(this.videoEl);
      }
      this.videoEl = null;
    }
  }

  public stop(): void {
    this.runToken++;
    this.stopStreamOnly();
    this.isRunning = false;
    this.isLoading = false;
    this.lastVideoTime = -1;
    this.wasPinching = false;
    this.hasRightHistory = false;
    this.hasLeftHistory = false;
    this.tfInferenceBusy = false;
    this.latestTfSamples = [];
    this.activeBackendLabel = null;
  }

  private kickTfJsInference(video: HTMLVideoElement, token: number): void {
    if (this.tfInferenceBusy || !this.tfDetector) return;
    this.tfInferenceBusy = true;

    const vw = video.videoWidth || 480;
    const vh = video.videoHeight || 360;

    this.tfDetector
      .estimateHands(video, { flipHorizontal: false })
      .then((hands) => {
        if (token !== this.runToken || !this.isRunning) return;
        const samples: UnifiedHandSample[] = [];
        for (const h of hands) {
          if (!h.keypoints || h.keypoints.length < 21) continue;
          const norm = h.keypoints.map((kp) => ({
            x: kp.x / vw,
            y: kp.y / vh,
            z: (kp.z ?? 0) / vw,
          }));
          const world =
            h.keypoints3D && h.keypoints3D.length >= 21
              ? h.keypoints3D.map((kp) => ({
                  x: kp.x,
                  y: kp.y,
                  z: kp.z ?? 0,
                }))
              : norm.map((kp) => ({
                  x: (kp.x - norm[0].x) * 0.24,
                  y: (kp.y - norm[0].y) * 0.24,
                  z: (kp.z - norm[0].z) * 0.24,
                }));

          samples.push({
            norm,
            world,
            handedness: (h.handedness ?? 'Right').toLowerCase(),
          });
        }
        this.latestTfSamples = samples;
        this.tfSampleSeq++;
        this.drawPreview(samples);
      })
      .catch(() => {
        // Swallow single-frame inference hiccup on mobile
      })
      .finally(() => {
        this.tfInferenceBusy = false;
      });
  }

  /**
   * Runs one AI hand inference step (MediaPipe or TensorFlow.js) and transforms
   * BOTH right & left 3D landmarks ergonomically in front of the active Three.js camera.
   */
  public update(camera: THREE.Camera, dt: number): MediaPipeFrameResult | null {
    if (!this.isRunning || !this.videoEl || !this.activeEngine) return null;
    if (
      this.videoEl.readyState < 2 ||
      this.videoEl.videoWidth === 0 ||
      this.videoEl.videoHeight === 0
    ) {
      return null;
    }

    let samples: UnifiedHandSample[] | null = null;

    if (this.activeEngine === 'mediapipe' && this.mpLandmarker) {
      if (this.videoEl.currentTime !== this.lastVideoTime) {
        this.lastVideoTime = this.videoEl.currentTime;
        // MediaPipe requires strictly monotonically increasing timestamps!
        const rawNow = performance.now();
        const ts = rawNow > this.lastTimestampMs ? rawNow : this.lastTimestampMs + 1;
        this.lastTimestampMs = ts;

        try {
          const result = this.mpLandmarker.detectForVideo(this.videoEl, ts);
          samples = [];
          for (let i = 0; i < result.landmarks.length; i++) {
            const norm = result.landmarks[i];
            const world = result.worldLandmarks[i];
            if (!norm || !world || norm.length < 21 || world.length < 21) continue;
            samples.push({
              norm: norm.map((p) => ({ x: p.x, y: p.y, z: p.z ?? 0 })),
              world: world.map((p) => ({ x: p.x, y: p.y, z: p.z ?? 0 })),
              handedness: (result.handedness[i]?.[0]?.categoryName ?? 'Right').toLowerCase(),
            });
          }
          this.drawPreview(samples);
        } catch (err) {
          // If MediaPipe crashes mid-stream on Android Chrome, transparently fail over to TF.js!
          if (this.enginePreference === 'auto' && !this.isLoading) {
            this.error = null;
            this.activeEngine = null;
            this.initTensorFlowJs()
              .then((label) => {
                this.activeBackendLabel = label;
                this.activeEngine = 'tfjs';
              })
              .catch(() => {
                this.error =
                  err instanceof Error ? err.message : 'MediaPipe runtime error on this device.';
              });
          }
          return null;
        }
      }
    } else if (this.activeEngine === 'tfjs' && this.tfDetector) {
      this.kickTfJsInference(this.videoEl, this.runToken);
      if (this.tfSampleSeq !== this.lastConsumedTfSeq) {
        this.lastConsumedTfSeq = this.tfSampleSeq;
        samples = this.latestTfSamples;
      }
    }

    if (!samples) return null;

    const handsCount = samples.length;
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

    for (let h = 0; h < handsCount; h++) {
      const label = samples[h].handedness;
      const isPhysicalRight = this.mirrorX ? label === 'left' : label === 'right';
      if (isPhysicalRight && rightIndex === -1) {
        rightIndex = h;
      } else if (!isPhysicalRight && leftIndex === -1) {
        leftIndex = h;
      }
    }

    if (handsCount === 2 && (rightIndex === -1 || leftIndex === -1)) {
      if (rightIndex === -1) rightIndex = leftIndex === 0 ? 1 : 0;
      if (leftIndex === -1) leftIndex = rightIndex === 0 ? 1 : 0;
    }

    const smoothLambda = 18;
    const safeDt = Math.min(dt, 0.05);

    const projectHandToCameraSpace = (
      sample: UnifiedHandSample,
      targetJoints: THREE.Vector3[],
      hasHistory: boolean,
    ) => {
      const wristNorm = sample.norm[0];
      const xMirrorSign = this.mirrorX ? -1 : 1;
      const anchorX = (wristNorm.x - 0.5) * 0.58 * xMirrorSign;
      const anchorY = (0.5 - wristNorm.y) * 0.42 - 0.08;
      const anchorZ = -0.45 + (wristNorm.z ?? 0) * 0.25;

      const w0 = sample.world[0];
      for (let i = 0; i < 21; i++) {
        const wi = sample.world[i];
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
      projectHandToCameraSpace(samples[rightIndex], this.rightJoints, this.hasRightHistory);
      this.hasRightHistory = true;
    }
    if (hasLeftHand) {
      projectHandToCameraSpace(samples[leftIndex], this.leftJoints, this.hasLeftHistory);
      this.hasLeftHistory = true;
    }

    // AI pointer + pinch detection
    const primarySample = samples[rightIndex >= 0 ? rightIndex : leftIndex >= 0 ? leftIndex : 0];
    let aiPinching = false;
    let aiPinchJustTriggered = false;

    if (primarySample && primarySample.norm.length >= 9) {
      const tip = primarySample.norm[8];
      const xSign = this.mirrorX ? -1 : 1;
      this.aiPointerNdc.set(
        THREE.MathUtils.clamp((tip.x - 0.5) * 2 * xSign, -1, 1),
        THREE.MathUtils.clamp((0.5 - tip.y) * 2, -1, 1),
      );

      const t = primarySample.world[4];
      const idx = primarySample.world[8];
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
      aiPointerNdc: primarySample ? this.aiPointerNdc : null,
      aiPinching,
      aiPinchJustTriggered,
    };
  }

  private drawPreview(samples: UnifiedHandSample[]): void {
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

    for (let hi = 0; hi < samples.length; hi++) {
      const lm = samples[hi].norm;
      ctx.strokeStyle = hi === 0 ? '#F59E0B' : '#38BDF8';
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
    if (this.mpLandmarker) {
      this.mpLandmarker.close();
      this.mpLandmarker = null;
    }
    if (this.tfDetector) {
      this.tfDetector.dispose();
      this.tfDetector = null;
    }
  }
}
