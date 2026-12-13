import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { XR_JOINT_FOR_LANDMARK, parseMMPoseKeypoints } from './gestureEngine';
import type { HandSide, Landmark3D } from './types';

export interface MultiHandFrame {
  right: Landmark3D[] | null;
  left: Landmark3D[] | null;
  source: 'mediapipe' | 'openxr' | 'mmpose';
}

/**
 * Real MediaPipe HandLandmarker live webcam tracker.
 * Runs in browser using @mediapipe/tasks-vision with GPU->CPU fallback.
 */
export class MediaPipeHandTracker {
  private landmarker: HandLandmarker | null = null;
  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private lastVideoTime = -1;
  private loading = false;
  active = false;
  facingMode: 'user' | 'environment' = 'user';
  error: string | null = null;

  async start(videoEl: HTMLVideoElement, facingMode: 'user' | 'environment' = 'user'): Promise<MediaStream> {
    if (this.loading) throw new Error('Tracker is already starting.');
    this.loading = true;
    this.error = null;
    this.facingMode = facingMode;

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access requires HTTPS or localhost.');
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch {
        // Automatic fallback to opposite/default camera if rear/front is unavailable
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      }

      this.stream = stream;
      this.video = videoEl;
      videoEl.srcObject = stream;
      videoEl.playsInline = true;
      videoEl.muted = true;
      await videoEl.play();

      if (!this.landmarker) {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm',
        );
        const modelAssetPath =
          'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

        // On Android / Meta Quest browsers, CPU (XNNPACK SIMD) avoids dual-WebGL2 context conflict with Three.js
        const isAndroidOrQuest = /Android|OculusBrowser|Quest/i.test(navigator.userAgent);
        const delegates: Array<'GPU' | 'CPU'> = isAndroidOrQuest ? ['CPU', 'GPU'] : ['GPU', 'CPU'];

        let lastErr: unknown = null;
        for (const delegate of delegates) {
          try {
            this.landmarker = await HandLandmarker.createFromOptions(vision, {
              baseOptions: { modelAssetPath, delegate },
              runningMode: 'VIDEO',
              numHands: 2,
              minHandDetectionConfidence: 0.55,
              minHandPresenceConfidence: 0.55,
              minTrackingConfidence: 0.55,
            });
            lastErr = null;
            break;
          } catch (err) {
            lastErr = err;
          }
        }
        if (!this.landmarker && lastErr) throw lastErr;
      }

      this.active = true;
      return stream;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start camera hand tracking.';
      this.error = msg;
      this.stop();
      throw new Error(msg);
    } finally {
      this.loading = false;
    }
  }

  detect(mirror = true): MultiHandFrame | null {
    if (!this.active || !this.landmarker || !this.video) return null;
    if (this.video.readyState < 2) return null;
    if (this.video.currentTime === this.lastVideoTime) return null;
    this.lastVideoTime = this.video.currentTime;

    const result = this.landmarker.detectForVideo(this.video, performance.now());
    let right: Landmark3D[] | null = null;
    let left: Landmark3D[] | null = null;

    const worldLists = result.worldLandmarks || [];
    const normLists = result.landmarks || [];
    const handedness = result.handednesses || [];

    for (let i = 0; i < worldLists.length; i++) {
      const world = worldLists[i];
      const norm = normLists[i];
      if (!world || world.length < 21 || !norm || norm.length < 21) continue;

      const rawLabel = handedness[i]?.[0]?.categoryName?.toLowerCase() ?? 'right';
      const side: HandSide = mirror
        ? rawLabel === 'left'
          ? 'right'
          : 'left'
        : rawLabel === 'left'
          ? 'left'
          : 'right';

      // Anchor metric world landmarks relative to camera center using normalized wrist
      const wrist2D = norm[0];
      const anchorX = ((mirror ? 1 - wrist2D.x : wrist2D.x) - 0.5) * 0.42;
      const anchorY = (0.5 - wrist2D.y) * 0.30;
      const w0 = world[0];

      const pts: Landmark3D[] = world.map((p) => ({
        x: (mirror ? -(p.x - w0.x) : p.x - w0.x) + anchorX,
        y: -(p.y - w0.y) + anchorY,
        z: -(p.z - w0.z),
      }));

      if (side === 'right') right = pts;
      else left = pts;
    }

    return { right, left, source: 'mediapipe' };
  }

  stop(): void {
    this.active = false;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
      this.video = null;
    }
  }

  dispose(): void {
    this.stop();
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
  }
}

/**
 * Extracts canonical 21-landmark hands from an active WebXR / OpenXR XRFrame
 * using the WebXR Hand Input API (Meta Quest, Vision Pro, OpenXR runtimes).
 */
export function extractOpenXRHands(
  xrFrame: XRFrame | null,
  refSpace: XRReferenceSpace | null,
): MultiHandFrame | null {
  if (!xrFrame || !refSpace || !xrFrame.session) return null;
  let right: Landmark3D[] | null = null;
  let left: Landmark3D[] | null = null;

  for (const source of xrFrame.session.inputSources) {
    const hand = (source as XRInputSource & { hand?: Map<string, XRJointSpace> }).hand;
    if (!hand) continue;
    const pts: Landmark3D[] = [];
    let valid = true;
    for (const jointName of XR_JOINT_FOR_LANDMARK) {
      const jointSpace = hand.get(jointName);
      if (!jointSpace || !xrFrame.getJointPose) {
        valid = false;
        break;
      }
      const pose = xrFrame.getJointPose(jointSpace, refSpace);
      if (!pose) {
        valid = false;
        break;
      }
      const p = pose.transform.position;
      pts.push({ x: p.x, y: p.y, z: p.z });
    }
    if (valid && pts.length === 21) {
      if (source.handedness === 'left') left = pts;
      else right = pts;
    }
  }

  if (!right && !left) return null;
  return { right, left, source: 'openxr' };
}

/**
 * Pluggable MMPose / External Python WebSocket Bridge.
 * Accepts JSON messages: { hand?: "right"|"left", keypoints: [[x,y,z], ...] }
 * or { right: [...], left: [...] } from MMPose RTMPose-Hand / MediaPipe Python servers.
 */
export class MMPoseBridge {
  private ws: WebSocket | null = null;
  latestFrame: MultiHandFrame | null = null;
  connected = false;
  url = 'ws://localhost:8765';
  lastMessageAt = 0;

  connect(url: string, onStatusChange?: (connected: boolean, err?: string) => void): void {
    this.disconnect();
    this.url = url;
    try {
      const ws = new WebSocket(url);
      this.ws = ws;
      ws.onopen = () => {
        this.connected = true;
        onStatusChange?.(true);
      };
      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(String(ev.data));
          this.ingestPayload(data);
        } catch {
          // Ignore malformed frame
        }
      };
      ws.onerror = () => {
        this.connected = false;
        onStatusChange?.(false, 'Unable to reach MMPose WebSocket server.');
      };
      ws.onclose = () => {
        this.connected = false;
        onStatusChange?.(false);
      };
    } catch (err) {
      this.connected = false;
      onStatusChange?.(false, err instanceof Error ? err.message : 'Invalid WebSocket URL.');
    }
  }

  ingestPayload(data: unknown): boolean {
    if (!data || typeof data !== 'object') return false;
    const obj = data as Record<string, unknown>;
    let right: Landmark3D[] | null = null;
    let left: Landmark3D[] | null = null;

    if (Array.isArray(obj.keypoints)) {
      const parsed = parseMMPoseKeypoints(obj.keypoints as number[][]);
      if (parsed) {
        if (obj.hand === 'left') left = parsed;
        else right = parsed;
      }
    }
    if (Array.isArray(obj.right)) {
      right = parseMMPoseKeypoints(obj.right as number[][]);
    }
    if (Array.isArray(obj.left)) {
      left = parseMMPoseKeypoints(obj.left as number[][]);
    }
    if (right || left) {
      this.latestFrame = { right, left, source: 'mmpose' };
      this.lastMessageAt = performance.now();
      return true;
    }
    return false;
  }

  disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
  }
}
