export type AppScene = 'landing' | 'native' | 'ai';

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

export interface FingerButtonSpec {
  id: string;
  label: string;
  displayLabel: string;
  char: string;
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
 * Exact 12-button right-hand phalanx layout:
 * Index (A, B, C) -> Middle (D, E, F) -> Ring (G, H, I) -> Little (J, K, Space)
 * Each button sits at the exact 3D midpoint between the two specified anatomical joints.
 */
export const FINGER_BUTTONS: FingerButtonSpec[] = [
  // Index finger
  {
    id: 'A',
    label: 'A',
    displayLabel: 'A',
    char: 'A',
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
    label: 'B',
    displayLabel: 'B',
    char: 'B',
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
    label: 'C',
    displayLabel: 'C',
    char: 'C',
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
    label: 'D',
    displayLabel: 'D',
    char: 'D',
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
    label: 'E',
    displayLabel: 'E',
    char: 'E',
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
    label: 'F',
    displayLabel: 'F',
    char: 'F',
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
    label: 'G',
    displayLabel: 'G',
    char: 'G',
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
    label: 'H',
    displayLabel: 'H',
    char: 'H',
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
    label: 'I',
    displayLabel: 'I',
    char: 'I',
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
    label: 'J',
    displayLabel: 'J',
    char: 'J',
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
    label: 'K',
    displayLabel: 'K',
    char: 'K',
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
    label: 'Space',
    displayLabel: 'SPC',
    char: ' ',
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
 * Verified practice phrases using ONLY the 12 available buttons: A-K and SPACE.
 */
export const PRACTICE_PHRASES: ReadonlyArray<string> = [
  'BAKE A CAKE',
  'A BAD CAB',
  'FEED A CAFE',
  'JADE CAGE',
  'HIDE A BIKE',
  'BIG CABBAGE',
  'CHECK A BAG',
  'CHEF BAKED A CAKE',
  'HIKE A HIGH BEACH',
  'A DEAF KID HAD A BIKE',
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

export interface SceneSnapshot {
  scene: AppScene;
  inXR: boolean;
  xrSupported: boolean;
  trackingState: TrackingState;
  gazeEnabled: boolean;
  audioEnabled: boolean;
  tapThresholdMm: number;
  cameraActive: boolean;
  cameraFacing: 'user' | 'environment';
  mirrorAIHand: boolean;
  aiError: string | null;
  aiLandingPointer: boolean;
  demoRunning: boolean;
  cameraPreset: CameraPreset;
  typing: TypingMetrics;
}
