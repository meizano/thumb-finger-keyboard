import type {
  CalibrationDataset,
  EngineOptions,
  GestureEvent,
  HandFeatures,
  HandOrientation,
  HandPoseAngles,
  HandSide,
  Landmark3D,
} from './types';

export const NUM_SEGS = 12;
export const OPEN_CLASS = 12;

export const LM = {
  WRIST: 0,
  THUMB_CMC: 1,
  THUMB_MCP: 2,
  THUMB_IP: 3,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_PIP: 6,
  INDEX_DIP: 7,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_DIP: 11,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_PIP: 14,
  RING_DIP: 15,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_PIP: 18,
  PINKY_DIP: 19,
  PINKY_TIP: 20,
} as const;

export const FINGERS: ReadonlyArray<[number, number, number, number]> = [
  [LM.INDEX_MCP, LM.INDEX_PIP, LM.INDEX_DIP, LM.INDEX_TIP],
  [LM.MIDDLE_MCP, LM.MIDDLE_PIP, LM.MIDDLE_DIP, LM.MIDDLE_TIP],
  [LM.RING_MCP, LM.RING_PIP, LM.RING_DIP, LM.RING_TIP],
  [LM.PINKY_MCP, LM.PINKY_PIP, LM.PINKY_DIP, LM.PINKY_TIP],
];

export const HAND_BONE_CONNECTIONS: ReadonlyArray<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17],
];

export const XR_JOINT_FOR_LANDMARK: ReadonlyArray<string> = [
  'wrist',
  'thumb-metacarpal',
  'thumb-phalanx-proximal',
  'thumb-phalanx-distal',
  'thumb-tip',
  'index-finger-phalanx-proximal',
  'index-finger-phalanx-intermediate',
  'index-finger-phalanx-distal',
  'index-finger-tip',
  'middle-finger-phalanx-proximal',
  'middle-finger-phalanx-intermediate',
  'middle-finger-phalanx-distal',
  'middle-finger-tip',
  'ring-finger-phalanx-proximal',
  'ring-finger-phalanx-intermediate',
  'ring-finger-phalanx-distal',
  'ring-finger-tip',
  'pinky-finger-phalanx-proximal',
  'pinky-finger-phalanx-intermediate',
  'pinky-finger-phalanx-distal',
  'pinky-finger-tip',
];

export const SEGMENT_NAMES = [
  'P1', 'P2', 'P3',
  'P4', 'P5', 'P6',
  'P7', 'P8', 'P9',
  'P10', 'P11', 'P12',
] as const;

export const PHALANX_PALMAR_OFFSET = 0.0078;

export const DEFAULT_ENGINE_OPTIONS: EngineOptions = {
  touchThreshold: 0.24,
  releaseThreshold: 0.36,
  stableFrames: 3,
  openFrames: 2,
  requireOpenPalm: true,
  requirePalmUp: false,
  longPressMs: 650,
  useClassifier: false,
  minConfidence: 0.6,
  cooldownMs: 180,
};

export interface PhalanxPalmarPose {
  center: Landmark3D;
  position: Landmark3D;
  xAxis: Landmark3D;
  yAxis: Landmark3D;
  normal: Landmark3D;
}

/**
 * Returns the [proximalEnd, distalEnd] landmarks for segment s (0..11).
 * s = fingerIndex * 3 + segIndex (0=distal/tip, 1=intermediate/mid, 2=proximal/base).
 */
export function segmentEndpoints(lm: ReadonlyArray<Landmark3D>, s: number): [Landmark3D, Landmark3D] {
  const f = Math.floor(s / 3);
  const [mcp, pip, dip, tip] = FINGERS[f];
  switch (s % 3) {
    case 0:
      return [lm[dip], lm[tip]];
    case 1:
      return [lm[pip], lm[dip]];
    default:
      return [lm[mcp], lm[pip]];
  }
}

export function segmentCenter(lm: ReadonlyArray<Landmark3D>, s: number): Landmark3D {
  const [a, b] = segmentEndpoints(lm, s);
  return {
    x: (a.x + b.x) * 0.5,
    y: (a.y + b.y) * 0.5,
    z: ((a.z || 0) + (b.z || 0)) * 0.5,
  };
}

const sub = (a: Landmark3D, b: Landmark3D): Landmark3D => ({
  x: a.x - b.x,
  y: a.y - b.y,
  z: (a.z || 0) - (b.z || 0),
});
const dot = (a: Landmark3D, b: Landmark3D): number => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Landmark3D, b: Landmark3D): Landmark3D => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const vecLen = (a: Landmark3D): number => Math.sqrt(dot(a, a));
export const dist3 = (a: Landmark3D, b: Landmark3D): number => vecLen(sub(a, b));
const norm = (a: Landmark3D): Landmark3D => {
  const l = vecLen(a) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};

export function pointSegmentDistance(p: Landmark3D, a: Landmark3D, b: Landmark3D): number {
  const ab = sub(b, a);
  const ap = sub(p, a);
  const d = dot(ab, ab);
  const t = d > 0 ? Math.max(0, Math.min(1, dot(ap, ab) / d)) : 0;
  return dist3(p, {
    x: a.x + ab.x * t,
    y: a.y + ab.y * t,
    z: (a.z || 0) + ab.z * t,
  });
}

export function handScale(lm: ReadonlyArray<Landmark3D>): number {
  return (dist3(lm[0], lm[9]) + dist3(lm[5], lm[17])) * 0.5 || 1;
}

export function fingerExtended(lm: ReadonlyArray<Landmark3D>, fingerIndex: number): boolean {
  const [mcp, pip, , tip] = FINGERS[fingerIndex];
  const w = lm[0];
  return dist3(lm[tip], w) > dist3(lm[pip], w) * 1.1 && dist3(lm[tip], w) > dist3(lm[mcp], w) * 1.25;
}

export function computeHandOrientation(lm: ReadonlyArray<Landmark3D>, side: HandSide = 'right'): HandOrientation {
  const vIndex = sub(lm[5], lm[0]);
  const vPinky = sub(lm[17], lm[0]);
  const palmNormal = side === 'right' ? norm(cross(vIndex, vPinky)) : norm(cross(vPinky, vIndex));
  const yAxis = norm(sub(lm[9], lm[0]));
  const pitchDeg = Math.round((Math.asin(Math.max(-1, Math.min(1, yAxis.y))) * 180) / Math.PI);
  const yawDeg = Math.round((Math.atan2(yAxis.x, Math.abs(yAxis.z) + 1e-4) * 180) / Math.PI);
  const rollDeg = Math.round((Math.atan2(palmNormal.x, palmNormal.z + 1e-4) * 180) / Math.PI);
  // Palmar face pointing toward viewer (+Z) or upward (+Y)
  const palmUp = palmNormal.z > 0.15 || palmNormal.y > 0.35;
  return { pitchDeg, yawDeg, rollDeg, palmUp };
}

/**
 * Computes the inner-palmar pose for finger phalanx segment s (0..11) using the
 * 180°-inverted anatomical palmar normal (vIdx x vPnk for right, vPnk x vIdx for left).
 * Locks button xAxis to the knuckle hinge axis so buttons stay flush on the inner side
 * and never gimbal-flip to the opposite/dorsal side.
 */
export function phalanxPalmarPose(
  lm: ReadonlyArray<Landmark3D>,
  s: number,
  side: HandSide = 'right',
): PhalanxPalmarPose {
  const p0 = lm[0];
  const p5 = lm[5];
  const p9 = lm[9];
  const p17 = lm[17];

  const vIdx = sub(p5, p0);
  const vPnk = sub(p17, p0);
  const rawPalmNormal = side === 'right' ? cross(vIdx, vPnk) : cross(vPnk, vIdx);
  const palmNormal = vecLen(rawPalmNormal) > 1e-5 ? norm(rawPalmNormal) : { x: 0, y: 0, z: 1 };
  const palmAxisY = norm(sub(p9, p0));
  const palmAxisX = norm(cross(palmAxisY, palmNormal));

  const [pA, pB] = segmentEndpoints(lm, s);
  const center: Landmark3D = {
    x: (pA.x + pB.x) * 0.5,
    y: (pA.y + pB.y) * 0.5,
    z: ((pA.z || 0) + (pB.z || 0)) * 0.5,
  };
  const segVec = sub(pB, pA);
  const yAxis = vecLen(segVec) > 1e-5 ? norm(segVec) : palmAxisY;

  // Project knuckle hinge axis orthogonal to the finger bone so flexing the finger
  // smoothly keeps the keycap on the inner face with zero gimbal-flip to the top/dorsal side.
  const proj = dot(palmAxisX, yAxis);
  const rawX: Landmark3D = {
    x: palmAxisX.x - yAxis.x * proj,
    y: palmAxisX.y - yAxis.y * proj,
    z: palmAxisX.z - yAxis.z * proj,
  };
  const xAxis = vecLen(rawX) > 1e-5 ? norm(rawX) : palmAxisX;
  const normal = norm(cross(xAxis, yAxis));

  const position: Landmark3D = {
    x: center.x + normal.x * PHALANX_PALMAR_OFFSET,
    y: center.y + normal.y * PHALANX_PALMAR_OFFSET,
    z: center.z + normal.z * PHALANX_PALMAR_OFFSET,
  };

  return { center, position, xAxis, yAxis, normal };
}

export function computeFeatures(
  lm: ReadonlyArray<Landmark3D>,
  side: HandSide = 'right',
  extraTapperTip?: Landmark3D | null,
): HandFeatures {
  const scale = handScale(lm);
  const thumb = lm[LM.THUMB_TIP];
  const d = new Array<number>(NUM_SEGS);
  for (let s = 0; s < NUM_SEGS; s++) {
    const [a, b] = segmentEndpoints(lm, s);
    let dist = pointSegmentDistance(thumb, a, b) / scale;
    if (extraTapperTip) {
      const crossDist = pointSegmentDistance(extraTapperTip, a, b) / scale;
      if (crossDist < dist) dist = crossDist;
    }
    d[s] = dist;
  }
  let best = 0;
  for (let s = 1; s < NUM_SEGS; s++) {
    if (d[s] < d[best]) best = s;
  }

  const o = lm[0];
  const yAxis = norm(sub(lm[9], o));
  const across = sub(lm[17], lm[5]);
  const zAxis = norm(cross(across, yAxis));
  const xAxis = cross(yAxis, zAxis);
  const t = sub(thumb, o);
  const local: [number, number, number] = [
    dot(t, xAxis) / scale,
    dot(t, yAxis) / scale,
    dot(t, zAxis) / scale,
  ];
  const extended = [0, 1, 2, 3].map((f) => fingerExtended(lm, f));
  const orientation = computeHandOrientation(lm, side);
  return { scale, d, best, bestDist: d[best], local, extended, orientation };
}

export function featureVector(f: HandFeatures): number[] {
  return [...f.d, f.local[0] * 0.5, f.local[1] * 0.5, f.local[2] * 0.5];
}

/**
 * Inverse-distance weighted k-NN classifier (13 classes: 0..11 = P1..P12, 12 = Open Palm).
 * Mirrors the per-user ML calibration pipeline from thumb-finger-typing.
 */
export class KNNClassifier {
  k: number;
  X: number[][] = [];
  y: number[] = [];

  constructor(k = 7) {
    this.k = k;
  }

  get size(): number {
    return this.X.length;
  }

  clear(): void {
    this.X = [];
    this.y = [];
  }

  add(x: number[], label: number): void {
    this.X.push(x);
    this.y.push(label);
  }

  classes(): number[] {
    return [...new Set(this.y)].sort((a, b) => a - b);
  }

  predict(x: number[]): { label: number; confidence: number } {
    if (!this.X.length) return { label: -1, confidence: 0 };
    const k = Math.min(this.k, this.X.length);
    const best: Array<[number, number]> = [];
    for (let i = 0; i < this.X.length; i++) {
      const xi = this.X[i];
      let sumSq = 0;
      for (let j = 0; j < xi.length; j++) {
        const diff = xi[j] - x[j];
        sumSq += diff * diff;
      }
      if (best.length < k || sumSq < best[best.length - 1][0]) {
        best.push([sumSq, this.y[i]]);
        best.sort((a, b) => a[0] - b[0]);
        if (best.length > k) best.pop();
      }
    }
    const votes = new Map<number, number>();
    for (const [sumSq, lbl] of best) {
      votes.set(lbl, (votes.get(lbl) || 0) + 1 / (Math.sqrt(sumSq) + 1e-3));
    }
    let label = -1;
    let top = -1;
    let total = 0;
    for (const [lbl, v] of votes) {
      total += v;
      if (v > top) {
        top = v;
        label = lbl;
      }
    }
    return { label, confidence: total > 0 ? top / total : 0 };
  }

  toDataset(): CalibrationDataset {
    return {
      version: 1,
      createdAt: new Date().toISOString(),
      k: this.k,
      sampleCount: this.X.length,
      classes: this.classes(),
      X: this.X,
      y: this.y,
    };
  }

  loadDataset(ds: Partial<CalibrationDataset>): void {
    this.k = typeof ds.k === 'number' && ds.k > 0 ? ds.k : 7;
    this.X = Array.isArray(ds.X) ? ds.X : [];
    this.y = Array.isArray(ds.y) ? ds.y : [];
  }
}

export interface EngineFrameSnapshot {
  hand: boolean;
  armed: boolean;
  pressed: number;
  hover: number;
  raw: number;
  confidence: number;
  open: boolean;
  features?: HandFeatures;
}

/**
 * Stateful thumb-to-finger gesture detector combining:
 * - Open-palm arming & temporal stability (thumb-finger-typing)
 * - Hysteresis release & cooldown debounce (thumb-finger-keyboard)
 */
export class ThumbTypeEngine {
  opts: EngineOptions;
  knn: KNNClassifier;
  armed = true;
  pressed = -1;
  pressStart = 0;
  longFired = false;
  candidate = -1;
  candidateFrames = 0;
  openCount = 0;
  lastFireAt = new Array<number>(NUM_SEGS).fill(-Infinity);
  last: EngineFrameSnapshot = {
    hand: false,
    armed: true,
    pressed: -1,
    hover: -1,
    raw: -1,
    confidence: 0,
    open: false,
  };

  constructor(opts: Partial<EngineOptions> = {}) {
    this.opts = { ...DEFAULT_ENGINE_OPTIONS, ...opts };
    this.knn = new KNNClassifier(7);
    this.reset();
  }

  updateOptions(patch: Partial<EngineOptions>): void {
    this.opts = { ...this.opts, ...patch };
  }

  reset(): void {
    this.armed = true;
    this.pressed = -1;
    this.pressStart = 0;
    this.longFired = false;
    this.candidate = -1;
    this.candidateFrames = 0;
    this.openCount = 0;
    this.lastFireAt.fill(-Infinity);
    this.last = {
      hand: false,
      armed: this.armed,
      pressed: -1,
      hover: -1,
      raw: -1,
      confidence: 0,
      open: false,
    };
  }

  classify(f: HandFeatures): { raw: number; hover: number; confidence: number } {
    const o = this.opts;
    const fingersOpen = f.extended.filter(Boolean).length;
    if (o.useClassifier && this.knn.size > 0) {
      const { label, confidence } = this.knn.predict(featureVector(f));
      if (label === OPEN_CLASS) return { raw: OPEN_CLASS, hover: f.best, confidence };
      if (label >= 0 && label < NUM_SEGS && confidence >= o.minConfidence) {
        return { raw: label, hover: label, confidence };
      }
      return { raw: -1, hover: f.best, confidence };
    }
    if (f.bestDist <= o.touchThreshold) return { raw: f.best, hover: f.best, confidence: 1 };
    if (f.bestDist >= o.releaseThreshold && fingersOpen >= 3) {
      return { raw: OPEN_CLASS, hover: f.best, confidence: 1 };
    }
    return { raw: -1, hover: f.best, confidence: 1 };
  }

  update(
    landmarks: ReadonlyArray<Landmark3D> | null,
    now = performance.now(),
    side: HandSide = 'right',
    extraTapperTip?: Landmark3D | null,
  ): GestureEvent[] {
    const events: GestureEvent[] = [];
    if (!landmarks || landmarks.length < 21) {
      if (this.pressed >= 0) {
        events.push({ type: 'release', seg: this.pressed, long: this.longFired, hand: side });
      }
      const nextArmed = !this.opts.requireOpenPalm;
      this.reset();
      this.armed = nextArmed;
      this.last = {
        hand: false,
        armed: this.armed,
        pressed: -1,
        hover: -1,
        raw: -1,
        confidence: 0,
        open: false,
      };
      return events;
    }

    const f = computeFeatures(landmarks, side, extraTapperTip);
    const c = this.classify(f);
    const o = this.opts;

    if (o.requirePalmUp && !f.orientation.palmUp) {
      if (this.pressed >= 0) {
        events.push({ type: 'release', seg: this.pressed, long: this.longFired, hand: side });
        this.pressed = -1;
        this.longFired = false;
      }
      this.last = {
        hand: true,
        features: f,
        raw: -1,
        hover: -1,
        confidence: c.confidence,
        armed: false,
        pressed: -1,
        open: false,
      };
      return events;
    }

    // Held key release or long-press check
    if (this.pressed >= 0) {
      const stillTouching = o.useClassifier
        ? c.raw === this.pressed || (c.raw === -1 && f.d[this.pressed] < o.releaseThreshold)
        : f.d[this.pressed] < o.releaseThreshold;
      if (!stillTouching) {
        events.push({ type: 'release', seg: this.pressed, long: this.longFired, hand: side });
        this.pressed = -1;
        this.longFired = false;
      } else if (!this.longFired && now - this.pressStart >= o.longPressMs) {
        this.longFired = true;
        events.push({ type: 'longpress', seg: this.pressed, hand: side });
      }
    }

    // Re-arming via open palm (or thumb retreat if requireOpenPalm=false)
    if (c.raw === OPEN_CLASS || (!o.requireOpenPalm && f.bestDist >= o.releaseThreshold)) {
      this.openCount++;
      if (this.openCount >= o.openFrames && this.pressed < 0) {
        this.armed = true;
      }
    } else {
      this.openCount = 0;
    }

    // Press detection with temporal stability + cooldown
    if (c.raw >= 0 && c.raw < NUM_SEGS) {
      if (c.raw === this.candidate) {
        this.candidateFrames++;
      } else {
        this.candidate = c.raw;
        this.candidateFrames = 1;
      }
      const cooldownOk = now - this.lastFireAt[c.raw] >= o.cooldownMs;
      if (this.armed && this.pressed < 0 && this.candidateFrames >= o.stableFrames && cooldownOk) {
        this.pressed = c.raw;
        this.pressStart = now;
        this.longFired = false;
        this.armed = false;
        this.lastFireAt[c.raw] = now;
        events.push({ type: 'press', seg: c.raw, hand: side });
      }
    } else {
      this.candidate = -1;
      this.candidateFrames = 0;
    }

    this.last = {
      hand: true,
      features: f,
      raw: c.raw,
      hover: c.hover,
      confidence: c.confidence,
      armed: this.armed,
      pressed: this.pressed,
      open: c.raw === OPEN_CLASS,
    };
    return events;
  }
}

/**
 * Maps physical keyboard & thesis sEMG BLE HID keys to segments 0..11 (P1..P12).
 * Contract from semg-device: P1-P9 -> 1-9, P10 -> Q (*), P11 -> 0, P12 -> W (#).
 */
export function hidKeyToSegment(key: string): number {
  if (key >= '1' && key <= '9') return Number(key) - 1;
  const lower = key.toLowerCase();
  if (lower === 'q' || key === '*') return 9;  // P10
  if (key === '0') return 10;                  // P11
  if (lower === 'w' || key === '#') return 11; // P12
  return -1;
}

/**
 * Converts external MMPose 21-keypoint hand arrays (pixel or metric coordinates)
 * into canonical Landmark3D[21] format.
 */
export function parseMMPoseKeypoints(
  raw: ReadonlyArray<ReadonlyArray<number>> | ReadonlyArray<Landmark3D>,
): Landmark3D[] | null {
  if (!Array.isArray(raw) || raw.length < 21) return null;
  const pts: Landmark3D[] = [];
  for (let i = 0; i < 21; i++) {
    const item = raw[i];
    if (Array.isArray(item)) {
      pts.push({
        x: Number(item[0]) || 0,
        y: Number(item[1]) || 0,
        z: Number(item[2]) || 0,
      });
    } else if (item && typeof item === 'object') {
      const obj = item as Landmark3D;
      pts.push({ x: Number(obj.x) || 0, y: Number(obj.y) || 0, z: Number(obj.z) || 0 });
    } else {
      return null;
    }
  }
  // If pixel-scale coordinates (> 2.0 magnitude), normalize around wrist to metric ~0.18m hand size
  const rawScale = (dist3(pts[0], pts[9]) + dist3(pts[5], pts[17])) * 0.5;
  if (rawScale > 1.5) {
    const targetScale = 0.088;
    const factor = targetScale / rawScale;
    const w = pts[0];
    return pts.map((p) => ({
      x: (p.x - w.x) * factor,
      y: -(p.y - w.y) * factor, // image-space Y down -> 3D Y up
      z: (p.z - w.z) * factor,
    }));
  }
  return pts;
}

/**
 * Generates an anatomically proportioned 21-landmark 3D hand in meters (palm facing +Z),
 * optionally animating the thumb tip toward a target phalanx segment (0..11).
 * For right hand viewed from palm side (+Z): thumb & index are on the right (+X), pinky on the left (-X).
 * For left hand viewed from palm side (+Z): thumb & index are on the left (-X), pinky on the right (+X).
 */
export function synthesizeHandLandmarks(
  side: HandSide = 'right',
  targetSeg = -1,
  touchAmount = 0,
  pose: HandPoseAngles = { pitchDeg: 0, yawDeg: 0, rollDeg: 0 },
  jitter = 0,
): Landmark3D[] {
  const s = side === 'right' ? -1 : 1;
  // Base open-palm coordinates (meters, origin at wrist)
  const lm: Landmark3D[] = [
    // 0: Wrist
    { x: 0, y: 0, z: 0 },
    // 1..4: Thumb (anatomically anchored on radial side edge of palm so keypad stays unobstructed)
    { x: -0.042 * s, y: 0.016, z: 0.001 },
    { x: -0.062 * s, y: 0.046, z: 0.008 },
    { x: -0.078 * s, y: 0.076, z: 0.016 },
    { x: -0.090 * s, y: 0.102, z: 0.024 },
    // 5..8: Index finger (P1=distal, P2=mid, P3=proximal)
    { x: -0.032 * s, y: 0.092, z: 0.002 },
    { x: -0.035 * s, y: 0.130, z: 0.003 },
    { x: -0.036 * s, y: 0.156, z: 0.005 },
    { x: -0.037 * s, y: 0.178, z: 0.007 },
    // 9..12: Middle finger (P4=distal, P5=mid, P6=proximal)
    { x: -0.009 * s, y: 0.096, z: 0.000 },
    { x: -0.009 * s, y: 0.138, z: 0.001 },
    { x: -0.009 * s, y: 0.168, z: 0.003 },
    { x: -0.009 * s, y: 0.192, z: 0.005 },
    // 13..16: Ring finger (P7=distal, P8=mid, P9=proximal)
    { x: 0.015 * s, y: 0.092, z: 0.001 },
    { x: 0.017 * s, y: 0.132, z: 0.002 },
    { x: 0.018 * s, y: 0.159, z: 0.004 },
    { x: 0.019 * s, y: 0.181, z: 0.006 },
    // 17..20: Little finger (P10=distal, P11=mid, P12=proximal)
    { x: 0.036 * s, y: 0.083, z: 0.003 },
    { x: 0.041 * s, y: 0.114, z: 0.005 },
    { x: 0.044 * s, y: 0.136, z: 0.007 },
    { x: 0.046 * s, y: 0.155, z: 0.009 },
  ];

  // Animate thumb kinematics toward the inner palmar face of the target finger phalanx
  const t = Math.max(0, Math.min(1, touchAmount));
  if (targetSeg >= 0 && targetSeg < NUM_SEGS && t > 0) {
    const targetPose = phalanxPalmarPose(lm, targetSeg, side);
    const tipTarget: Landmark3D = {
      x: targetPose.position.x + targetPose.normal.x * 0.003,
      y: targetPose.position.y + targetPose.normal.y * 0.003,
      z: targetPose.position.z + targetPose.normal.z * 0.003,
    };
    // Smoothly articulate thumb MCP, IP, and TIP along a natural palmar opposition arc
    const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
    lm[4] = {
      x: lerp(lm[4].x, tipTarget.x, t),
      y: lerp(lm[4].y, tipTarget.y, t),
      z: lerp(lm[4].z, tipTarget.z, t) + Math.sin(t * Math.PI) * 0.015,
    };
    lm[3] = {
      x: lerp(lm[3].x, lerp(lm[1].x, tipTarget.x, 0.7), t),
      y: lerp(lm[3].y, lerp(lm[1].y, tipTarget.y, 0.72), t),
      z: lerp(lm[3].z, tipTarget.z + 0.017, t),
    };
    lm[2] = {
      x: lerp(lm[2].x, lerp(lm[1].x, tipTarget.x, 0.35), t),
      y: lerp(lm[2].y, lerp(lm[1].y, tipTarget.y, 0.4), t),
      z: lerp(lm[2].z, 0.025, t),
    };
  }

  // Optional subtle Gaussian-like deterministic jitter for synthetic calibration diversity
  if (jitter > 0) {
    for (let i = 1; i < 21; i++) {
      lm[i].x += (Math.random() - 0.5) * jitter;
      lm[i].y += (Math.random() - 0.5) * jitter;
      lm[i].z += (Math.random() - 0.5) * jitter;
    }
  }

  // Apply pitch/yaw/roll pose rotation around palm center
  if (pose.pitchDeg !== 0 || pose.yawDeg !== 0 || pose.rollDeg !== 0) {
    const rx = (pose.pitchDeg * Math.PI) / 180;
    const ry = (pose.yawDeg * Math.PI) / 180;
    const rz = (pose.rollDeg * Math.PI) / 180;
    const cx = Math.cos(rx), sx = Math.sin(rx);
    const cy = Math.cos(ry), sy = Math.sin(ry);
    const cz = Math.cos(rz), sz = Math.sin(rz);
    const pivotY = 0.095;
    for (let i = 0; i < lm.length; i++) {
      let x = lm[i].x;
      let y = lm[i].y - pivotY;
      let z = lm[i].z;
      // Rotate X (pitch)
      let y1 = y * cx - z * sx;
      let z1 = y * sx + z * cx;
      y = y1; z = z1;
      // Rotate Y (yaw)
      let x2 = x * cy + z * sy;
      let z2 = -x * sy + z * cy;
      x = x2; z = z2;
      // Rotate Z (roll)
      let x3 = x * cz - y * sz;
      let y3 = x * sz + y * cz;
      lm[i] = { x: x3, y: y3 + pivotY, z };
    }
  }

  return lm;
}
