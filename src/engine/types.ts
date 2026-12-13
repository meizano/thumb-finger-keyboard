export type StackRuntime = 'three' | 'aframe' | 'mindar' | 'arjs';

export type KeyboardLayoutMode = 'one-hand-t9' | 'two-hand-direct';

export type TrackerBackend = 'simulator' | 'mediapipe' | 'openxr' | 'mmpose';

export type HandSide = 'right' | 'left';

export type LeftLayerMode = 'rst' | 'uvw' | 'xyz';

export type CameraPreset = 'ergonomic' | 'palmar' | 'ar-desk';

export type CaseMode = 'abc' | 'Abc' | 'ABC' | '123';

export type FingerName = 'index' | 'middle' | 'ring' | 'little';

export type SegmentName = 'distal' | 'intermediate' | 'proximal';

export interface Landmark3D {
  x: number;
  y: number;
  z: number;
}

export interface GestureEvent {
  type: 'press' | 'release' | 'longpress';
  seg: number;
  long?: boolean;
  hand?: HandSide;
}

export interface HandPoseAngles {
  pitchDeg: number;
  yawDeg: number;
  rollDeg: number;
}

export interface HandOrientation {
  pitchDeg: number;
  yawDeg: number;
  rollDeg: number;
  palmUp: boolean;
}

export interface HandFeatures {
  scale: number;
  d: number[];
  best: number;
  bestDist: number;
  local: [number, number, number];
  extended: boolean[];
  orientation: HandOrientation;
}

export interface EngineOptions {
  touchThreshold: number;
  releaseThreshold: number;
  stableFrames: number;
  openFrames: number;
  requireOpenPalm: boolean;
  requirePalmUp: boolean;
  longPressMs: number;
  useClassifier: boolean;
  minConfidence: number;
  cooldownMs: number;
}

export interface PhalanxButtonSpec {
  id: string;
  segIndex: number; // 0..11 within the hand
  hand: HandSide;
  finger: FingerName;
  fingerIndex: number; // 0=index, 1=middle, 2=ring, 3=little
  segment: SegmentName;
  segmentIndex: number; // 0=distal, 1=intermediate, 2=proximal
  mpLandmarkA: number;
  mpLandmarkB: number;
  xrJointA: string;
  xrJointB: string;
  accentColor: string;
  accentHex: number;
  // Direct two-hand fields
  directLabel?: string;
  directChar?: string;
  uvwLabel?: string;
  uvwChar?: string;
  xyzLabel?: string;
  xyzChar?: string;
  subHint?: string;
  action?: 'char' | 'space' | 'backspace' | 'toggle-rst' | 'toggle-uvw' | 'toggle-xyz';
}

export interface TypingMetrics {
  wpm: number;
  cpm: number;
  ter: number;
  kspc: number;
  accuracy: number;
  totalKeystrokes: number;
  backspaces: number;
  elapsedSec: number;
  uncorrectedErrors: number;
}

export interface MenuItemSpec {
  id: string;
  shortLabel: string;
  label: string;
}

export interface TrackerTelemetry {
  backend: TrackerBackend;
  handDetected: boolean;
  armed: boolean;
  activeSeg: number;
  hoverSeg: number;
  closestDistNorm: number | null;
  confidence: number;
  fps: number;
  palmUp: boolean;
  sourceNote: string;
}

export interface CalibrationDataset {
  version: 1;
  createdAt: string;
  k: number;
  sampleCount: number;
  classes: number[];
  X: number[][];
  y: number[];
}
