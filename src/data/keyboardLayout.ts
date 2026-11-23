export type AppScene = 'landing' | 'native' | 'ai' | 'tfjs';

export type HandSide = 'right' | 'left';
export type LeftLayerMode = 'rst' | 'uvw' | 'xyz';

export type FingerName = 'index' | 'middle' | 'ring' | 'little';
export type SegmentName = 'distal' | 'intermediate' | 'proximal';

export type CameraPreset = 'ergonomic' | 'closeup' | 'overview' | 'console';

export type TrackingState =
  | 'simulator'
  | 'webxr-hand'
  | 'webxr-controller'
  | 'mediapipe-live'
  | 'mediapipe-loading'
  | 'mediapipe-fallback';

export type ButtonActionType = 'char' | 'toggle-rst' | 'toggle-uvw' | 'toggle-xyz';

export interface FingerButtonSpec {
  id: string;
  hand: HandSide;
  label: string;
  displayLabel: string;
  char: string;
  action: ButtonActionType;
  /** Optional alternate character when Left Hand UVW toggle is active */
  uvwLabel?: string;
  uvwChar?: string;
  /** Optional alternate character when Left Hand XYZ toggle is active */
  xyzLabel?: string;
  xyzChar?: string;
  /** Subtle micro-hint shown on keycap */
  subHint?: string;
  finger: FingerName;
  fingerLabel: string;
  fingerIndex: number; // 0 = index, 1 = middle, 2 = ring, 3 = little
  segment: SegmentName;
  segmentLabel: string;
  segmentIndex: number; // 0 = distal (tip), 1 = intermediate, 2 = proximal (base)
  xrJointA: string;
  xrJointB: string;
  mpLandmarkA: number;
  mpLandmarkB: number;
  accentColor: string;
  accentHex: number;
}

/**
 * Right Hand 12-button phalanx layout:
 * Index (A, B, C) -> Middle (D, E, F) -> Ring (G, H, I) -> Little (J, K, Space)
 */
export const RIGHT_HAND_BUTTONS: FingerButtonSpec[] = [
  // Index finger
  {
    id: 'A',
    hand: 'right',
    label: 'A',
    displayLabel: 'A',
    char: 'A',
    action: 'char',
    finger: 'index',
    fingerLabel: 'Index',
    fingerIndex: 0,
    segment: 'distal',
    segmentLabel: 'Distal (Tip)',
    segmentIndex: 0,
    xrJointA: 'index-finger-phalanx-distal',
    xrJointB: 'index-finger-tip',
    mpLandmarkA: 7,
    mpLandmarkB: 8,
    accentColor: '#F59E0B',
    accentHex: 0xf59e0b,
  },
  {
    id: 'B',
    hand: 'right',
    label: 'B',
    displayLabel: 'B',
    char: 'B',
    action: 'char',
    finger: 'index',
    fingerLabel: 'Index',
    fingerIndex: 0,
    segment: 'intermediate',
    segmentLabel: 'Intermediate',
    segmentIndex: 1,
    xrJointA: 'index-finger-phalanx-intermediate',
    xrJointB: 'index-finger-phalanx-distal',
    mpLandmarkA: 6,
    mpLandmarkB: 7,
    accentColor: '#F59E0B',
    accentHex: 0xf59e0b,
  },
  {
    id: 'C',
    hand: 'right',
    label: 'C',
    displayLabel: 'C',
    char: 'C',
    action: 'char',
    finger: 'index',
    fingerLabel: 'Index',
    fingerIndex: 0,
    segment: 'proximal',
    segmentLabel: 'Proximal (Base)',
    segmentIndex: 2,
    xrJointA: 'index-finger-phalanx-proximal',
    xrJointB: 'index-finger-phalanx-intermediate',
    mpLandmarkA: 5,
    mpLandmarkB: 6,
    accentColor: '#F59E0B',
    accentHex: 0xf59e0b,
  },

  // Middle finger
  {
    id: 'D',
    hand: 'right',
    label: 'D',
    displayLabel: 'D',
    char: 'D',
    action: 'char',
    finger: 'middle',
    fingerLabel: 'Middle',
    fingerIndex: 1,
    segment: 'distal',
    segmentLabel: 'Distal (Tip)',
    segmentIndex: 0,
    xrJointA: 'middle-finger-phalanx-distal',
    xrJointB: 'middle-finger-tip',
    mpLandmarkA: 11,
    mpLandmarkB: 12,
    accentColor: '#38BDF8',
    accentHex: 0x38bdf8,
  },
  {
    id: 'E',
    hand: 'right',
    label: 'E',
    displayLabel: 'E',
    char: 'E',
    action: 'char',
    finger: 'middle',
    fingerLabel: 'Middle',
    fingerIndex: 1,
    segment: 'intermediate',
    segmentLabel: 'Intermediate',
    segmentIndex: 1,
    xrJointA: 'middle-finger-phalanx-intermediate',
    xrJointB: 'middle-finger-phalanx-distal',
    mpLandmarkA: 10,
    mpLandmarkB: 11,
    accentColor: '#38BDF8',
    accentHex: 0x38bdf8,
  },
  {
    id: 'F',
    hand: 'right',
    label: 'F',
    displayLabel: 'F',
    char: 'F',
    action: 'char',
    finger: 'middle',
    fingerLabel: 'Middle',
    fingerIndex: 1,
    segment: 'proximal',
    segmentLabel: 'Proximal (Base)',
    segmentIndex: 2,
    xrJointA: 'middle-finger-phalanx-proximal',
    xrJointB: 'middle-finger-phalanx-intermediate',
    mpLandmarkA: 9,
    mpLandmarkB: 10,
    accentColor: '#38BDF8',
    accentHex: 0x38bdf8,
  },

  // Ring finger
  {
    id: 'G',
    hand: 'right',
    label: 'G',
    displayLabel: 'G',
    char: 'G',
    action: 'char',
    finger: 'ring',
    fingerLabel: 'Ring',
    fingerIndex: 2,
    segment: 'distal',
    segmentLabel: 'Distal (Tip)',
    segmentIndex: 0,
    xrJointA: 'ring-finger-phalanx-distal',
    xrJointB: 'ring-finger-tip',
    mpLandmarkA: 15,
    mpLandmarkB: 16,
    accentColor: '#10B981',
    accentHex: 0x10b981,
  },
  {
    id: 'H',
    hand: 'right',
    label: 'H',
    displayLabel: 'H',
    char: 'H',
    action: 'char',
    finger: 'ring',
    fingerLabel: 'Ring',
    fingerIndex: 2,
    segment: 'intermediate',
    segmentLabel: 'Intermediate',
    segmentIndex: 1,
    xrJointA: 'ring-finger-phalanx-intermediate',
    xrJointB: 'ring-finger-phalanx-distal',
    mpLandmarkA: 14,
    mpLandmarkB: 15,
    accentColor: '#10B981',
    accentHex: 0x10b981,
  },
  {
    id: 'I',
    hand: 'right',
    label: 'I',
    displayLabel: 'I',
    char: 'I',
    action: 'char',
    finger: 'ring',
    fingerLabel: 'Ring',
    fingerIndex: 2,
    segment: 'proximal',
    segmentLabel: 'Proximal (Base)',
    segmentIndex: 2,
    xrJointA: 'ring-finger-phalanx-proximal',
    xrJointB: 'ring-finger-phalanx-intermediate',
    mpLandmarkA: 13,
    mpLandmarkB: 14,
    accentColor: '#10B981',
    accentHex: 0x10b981,
  },

  // Little finger
  {
    id: 'J',
    hand: 'right',
    label: 'J',
    displayLabel: 'J',
    char: 'J',
    action: 'char',
    finger: 'little',
    fingerLabel: 'Little',
    fingerIndex: 3,
    segment: 'distal',
    segmentLabel: 'Distal (Tip)',
    segmentIndex: 0,
    xrJointA: 'pinky-finger-phalanx-distal',
    xrJointB: 'pinky-finger-tip',
    mpLandmarkA: 19,
    mpLandmarkB: 20,
    accentColor: '#F472B6',
    accentHex: 0xf472b6,
  },
  {
    id: 'K',
    hand: 'right',
    label: 'K',
    displayLabel: 'K',
    char: 'K',
    action: 'char',
    finger: 'little',
    fingerLabel: 'Little',
    fingerIndex: 3,
    segment: 'intermediate',
    segmentLabel: 'Intermediate',
    segmentIndex: 1,
    xrJointA: 'pinky-finger-phalanx-intermediate',
    xrJointB: 'pinky-finger-phalanx-distal',
    mpLandmarkA: 18,
    mpLandmarkB: 19,
    accentColor: '#F472B6',
    accentHex: 0xf472b6,
  },
  {
    id: 'SPACE',
    hand: 'right',
    label: 'Space',
    displayLabel: 'SPC',
    char: ' ',
    action: 'char',
    finger: 'little',
    fingerLabel: 'Little',
    fingerIndex: 3,
    segment: 'proximal',
    segmentLabel: 'Proximal (Base)',
    segmentIndex: 2,
    xrJointA: 'pinky-finger-phalanx-proximal',
    xrJointB: 'pinky-finger-phalanx-intermediate',
    mpLandmarkA: 17,
    mpLandmarkB: 18,
    accentColor: '#F472B6',
    accentHex: 0xf472b6,
  },
];

/**
 * Left Hand 12-button phalanx layout:
 * Index (L, M, N) -> Middle (O, P, Q) -> Ring (R/U/X, S/V/Y, T/W/Z)
 * Little: Distal = RST toggle, Intermediate = UVW toggle, Proximal = XYZ toggle
 */
export const LEFT_HAND_BUTTONS: FingerButtonSpec[] = [
  // Index finger (L, M, N)
  {
    id: 'L',
    hand: 'left',
    label: 'L',
    displayLabel: 'L',
    char: 'L',
    action: 'char',
    finger: 'index',
    fingerLabel: 'Index',
    fingerIndex: 0,
    segment: 'distal',
    segmentLabel: 'Distal (Tip)',
    segmentIndex: 0,
    xrJointA: 'index-finger-phalanx-distal',
    xrJointB: 'index-finger-tip',
    mpLandmarkA: 7,
    mpLandmarkB: 8,
    accentColor: '#F59E0B',
    accentHex: 0xf59e0b,
  },
  {
    id: 'M',
    hand: 'left',
    label: 'M',
    displayLabel: 'M',
    char: 'M',
    action: 'char',
    finger: 'index',
    fingerLabel: 'Index',
    fingerIndex: 0,
    segment: 'intermediate',
    segmentLabel: 'Intermediate',
    segmentIndex: 1,
    xrJointA: 'index-finger-phalanx-intermediate',
    xrJointB: 'index-finger-phalanx-distal',
    mpLandmarkA: 6,
    mpLandmarkB: 7,
    accentColor: '#F59E0B',
    accentHex: 0xf59e0b,
  },
  {
    id: 'N',
    hand: 'left',
    label: 'N',
    displayLabel: 'N',
    char: 'N',
    action: 'char',
    finger: 'index',
    fingerLabel: 'Index',
    fingerIndex: 0,
    segment: 'proximal',
    segmentLabel: 'Proximal (Base)',
    segmentIndex: 2,
    xrJointA: 'index-finger-phalanx-proximal',
    xrJointB: 'index-finger-phalanx-intermediate',
    mpLandmarkA: 5,
    mpLandmarkB: 6,
    accentColor: '#F59E0B',
    accentHex: 0xf59e0b,
  },

  // Middle finger
  {
    id: 'O',
    hand: 'left',
    label: 'O',
    displayLabel: 'O',
    char: 'O',
    action: 'char',
    finger: 'middle',
    fingerLabel: 'Middle',
    fingerIndex: 1,
    segment: 'distal',
    segmentLabel: 'Distal (Tip)',
    segmentIndex: 0,
    xrJointA: 'middle-finger-phalanx-distal',
    xrJointB: 'middle-finger-tip',
    mpLandmarkA: 11,
    mpLandmarkB: 12,
    accentColor: '#38BDF8',
    accentHex: 0x38bdf8,
  },
  {
    id: 'P',
    hand: 'left',
    label: 'P',
    displayLabel: 'P',
    char: 'P',
    action: 'char',
    finger: 'middle',
    fingerLabel: 'Middle',
    fingerIndex: 1,
    segment: 'intermediate',
    segmentLabel: 'Intermediate',
    segmentIndex: 1,
    xrJointA: 'middle-finger-phalanx-intermediate',
    xrJointB: 'middle-finger-phalanx-distal',
    mpLandmarkA: 10,
    mpLandmarkB: 11,
    accentColor: '#38BDF8',
    accentHex: 0x38bdf8,
  },
  {
    id: 'Q',
    hand: 'left',
    label: 'Q',
    displayLabel: 'Q',
    char: 'Q',
    action: 'char',
    finger: 'middle',
    fingerLabel: 'Middle',
    fingerIndex: 1,
    segment: 'proximal',
    segmentLabel: 'Proximal (Base)',
    segmentIndex: 2,
    xrJointA: 'middle-finger-phalanx-proximal',
    xrJointB: 'middle-finger-phalanx-intermediate',
    mpLandmarkA: 9,
    mpLandmarkB: 10,
    accentColor: '#38BDF8',
    accentHex: 0x38bdf8,
  },

  // Ring finger (remaps dynamically to R/S/T, U/V/W, or X/Y/Z via Little finger toggles!)
  {
    id: 'R',
    hand: 'left',
    label: 'R',
    displayLabel: 'R',
    char: 'R',
    action: 'char',
    uvwLabel: 'U',
    uvwChar: 'U',
    xyzLabel: 'X',
    xyzChar: 'X',
    subHint: 'U·X',
    finger: 'ring',
    fingerLabel: 'Ring',
    fingerIndex: 2,
    segment: 'distal',
    segmentLabel: 'Distal (Tip)',
    segmentIndex: 0,
    xrJointA: 'ring-finger-phalanx-distal',
    xrJointB: 'ring-finger-tip',
    mpLandmarkA: 15,
    mpLandmarkB: 16,
    accentColor: '#10B981',
    accentHex: 0x10b981,
  },
  {
    id: 'S',
    hand: 'left',
    label: 'S',
    displayLabel: 'S',
    char: 'S',
    action: 'char',
    uvwLabel: 'V',
    uvwChar: 'V',
    xyzLabel: 'Y',
    xyzChar: 'Y',
    subHint: 'V·Y',
    finger: 'ring',
    fingerLabel: 'Ring',
    fingerIndex: 2,
    segment: 'intermediate',
    segmentLabel: 'Intermediate',
    segmentIndex: 1,
    xrJointA: 'ring-finger-phalanx-intermediate',
    xrJointB: 'ring-finger-phalanx-distal',
    mpLandmarkA: 14,
    mpLandmarkB: 15,
    accentColor: '#10B981',
    accentHex: 0x10b981,
  },
  {
    id: 'T',
    hand: 'left',
    label: 'T',
    displayLabel: 'T',
    char: 'T',
    action: 'char',
    uvwLabel: 'W',
    uvwChar: 'W',
    xyzLabel: 'Z',
    xyzChar: 'Z',
    subHint: 'W·Z',
    finger: 'ring',
    fingerLabel: 'Ring',
    fingerIndex: 2,
    segment: 'proximal',
    segmentLabel: 'Proximal (Base)',
    segmentIndex: 2,
    xrJointA: 'ring-finger-phalanx-proximal',
    xrJointB: 'ring-finger-phalanx-intermediate',
    mpLandmarkA: 13,
    mpLandmarkB: 14,
    accentColor: '#10B981',
    accentHex: 0x10b981,
  },

  // Little finger: RST toggle (distal), UVW toggle (intermediate), XYZ toggle (proximal)
  {
    id: 'RST',
    hand: 'left',
    label: 'RST',
    displayLabel: 'RST',
    char: '',
    action: 'toggle-rst',
    finger: 'little',
    fingerLabel: 'Little',
    fingerIndex: 3,
    segment: 'distal',
    segmentLabel: 'Distal (Tip)',
    segmentIndex: 0,
    xrJointA: 'pinky-finger-phalanx-distal',
    xrJointB: 'pinky-finger-tip',
    mpLandmarkA: 19,
    mpLandmarkB: 20,
    accentColor: '#10B981',
    accentHex: 0x10b981,
  },
  {
    id: 'UVW',
    hand: 'left',
    label: 'UVW',
    displayLabel: 'UVW',
    char: '',
    action: 'toggle-uvw',
    finger: 'little',
    fingerLabel: 'Little',
    fingerIndex: 3,
    segment: 'intermediate',
    segmentLabel: 'Intermediate',
    segmentIndex: 1,
    xrJointA: 'pinky-finger-phalanx-intermediate',
    xrJointB: 'pinky-finger-phalanx-distal',
    mpLandmarkA: 18,
    mpLandmarkB: 19,
    accentColor: '#A78BFA',
    accentHex: 0xa78bfa,
  },
  {
    id: 'XYZ',
    hand: 'left',
    label: 'XYZ',
    displayLabel: 'XYZ',
    char: '',
    action: 'toggle-xyz',
    finger: 'little',
    fingerLabel: 'Little',
    fingerIndex: 3,
    segment: 'proximal',
    segmentLabel: 'Proximal (Base)',
    segmentIndex: 2,
    xrJointA: 'pinky-finger-phalanx-proximal',
    xrJointB: 'pinky-finger-phalanx-intermediate',
    mpLandmarkA: 17,
    mpLandmarkB: 18,
    accentColor: '#FB7185',
    accentHex: 0xfb7185,
  },
];

// Keep backwards-compatible alias for right hand buttons
export const FINGER_BUTTONS = RIGHT_HAND_BUTTONS;

export function resolveButtonOutput(
  spec: FingerButtonSpec,
  leftLayer: LeftLayerMode,
): { label: string; char: string } {
  if (spec.hand === 'left') {
    if (leftLayer === 'uvw' && spec.uvwChar && spec.uvwLabel) {
      return { label: spec.uvwLabel, char: spec.uvwChar };
    }
    if (leftLayer === 'xyz' && spec.xyzChar && spec.xyzLabel) {
      return { label: spec.xyzLabel, char: spec.xyzChar };
    }
  }
  return { label: spec.label, char: spec.char };
}

/**
 * Standard 21-landmark hand bone connections (matching MediaPipe HandLandmarker topology).
 */
export const HAND_BONE_CONNECTIONS: ReadonlyArray<[number, number]> = [
  // Thumb
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  // Index
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  // Middle
  [0, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  // Ring
  [0, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  // Little
  [0, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  // Palm knuckle ridge
  [5, 9],
  [9, 13],
  [13, 17],
];

/**
 * Mapping from our canonical 21-landmark array index -> WebXR XRHandJoint string.
 */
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

/**
 * Full-alphabet two-hand practice phrases covering A-Z, Space, and Left Ring RST/UVW/XYZ toggles.
 */
export const PRACTICE_PHRASES: ReadonlyArray<string> = [
  'HELLO WORLD',
  'MIXED REALITY',
  'QUEST VR TYPING',
  'TENSORFLOW HANDPOSE',
  'THE QUICK BROWN FOX',
  'LAZY DOGS JUMP',
  'PHALANX KEYBOARD',
  'WAVE YOUR HANDS',
];

export interface TypingMetrics {
  typedText: string;
  targetPhrase: string;
  phraseIndex: number;
  wpm: number;
  accuracy: number;
  totalKeystrokes: number;
  lastPressedId: string | null;
  closestButtonId: string | null;
  closestDistanceMm: number | null;
}

export type AIEnginePreference = 'auto' | 'mediapipe' | 'tfjs';

export interface ElevationSettings {
  /** Only show buttons & allow typing when palm faces up (+Y) */
  requirePalmUp: boolean;
  /** X-axis pitch elevation bounds in degrees (0° = horizontal, + = up, - = down) */
  pitchMinDeg: number;
  pitchMaxDeg: number;
  /** Y-axis yaw heading bounds in degrees (0° = straight ahead) */
  yawMinDeg: number;
  yawMaxDeg: number;
  /** Z-axis roll tilt bounds in degrees (0° = flat palm up, ±180° = palm down) */
  rollMinDeg: number;
  rollMaxDeg: number;
}

export const DEFAULT_ELEVATION_SETTINGS: ElevationSettings = {
  requirePalmUp: true,
  pitchMinDeg: -45,
  pitchMaxDeg: 45,
  yawMinDeg: -45,
  yawMaxDeg: 45,
  rollMinDeg: -45,
  rollMaxDeg: 45,
};

export interface SimulatorPoseAngles {
  /** X-axis elevation in degrees (0° = horizontal palm-up) */
  pitchDeg: number;
  /** Y-axis heading in degrees */
  yawDeg: number;
  /** Z-axis roll in degrees (0° = palm up, 180° = palm down) */
  rollDeg: number;
}

export const DEFAULT_SIM_POSE_ANGLES: SimulatorPoseAngles = {
  pitchDeg: 18,
  yawDeg: 0,
  rollDeg: 0,
};

export interface HandOrientationStatus {
  pitchDeg: number;
  yawDeg: number;
  rollDeg: number;
  palmUp: boolean;
  keysVisible: boolean;
}

export interface SceneSnapshot {
  scene: AppScene;
  inXR: boolean;
  xrSupported: boolean;
  arSupported: boolean;
  mixedReality: boolean;
  leftLayer: LeftLayerMode;
  trackingState: TrackingState;
  gazeEnabled: boolean;
  audioEnabled: boolean;
  tapThresholdMm: number;
  cameraActive: boolean;
  cameraFacing: 'user' | 'environment';
  mirrorAIHand: boolean;
  aiEnginePreference: AIEnginePreference;
  aiBackendActive: string | null;
  aiError: string | null;
  aiLandingPointer: boolean;
  demoRunning: boolean;
  cameraPreset: CameraPreset;
  elevationSettings: ElevationSettings;
  simPoseAngles: SimulatorPoseAngles;
  rightOrientation: HandOrientationStatus;
  leftOrientation: HandOrientationStatus;
  typing: TypingMetrics;
}
