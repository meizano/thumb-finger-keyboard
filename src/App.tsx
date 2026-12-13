import { useCallback, useEffect, useRef, useState } from 'react';
import { CalibrationModal } from './components/CalibrationModal';
import { ControlDock } from './components/ControlDock';
import { SettingsModal } from './components/SettingsModal';
import { TopBar } from './components/TopBar';
import { TypingBar } from './components/TypingBar';
import {
  DEFAULT_ENGINE_OPTIONS,
  LM,
  OPEN_CLASS,
  ThumbTypeEngine,
  computeFeatures,
  featureVector,
  hidKeyToSegment,
  synthesizeHandLandmarks,
} from './engine/gestureEngine';
import type { KeycapVisualState } from './engine/handRig3D';
import {
  DirectTwoHandKeyboard,
  HID_KEY_LABELS,
  KEY_BACK,
  KEY_SHIFT,
  LEFT_PHALANX_SPECS,
  PRACTICE_PHRASES,
  RIGHT_PHALANX_SPECS,
  ThumbT9Keyboard,
  computeTypingMetrics,
  phraseToT9Sequence,
  resolveDirectButton,
} from './engine/keyboardEngine';
import { tactileAudio } from './engine/sound';
import { SpatialSceneController } from './engine/spatialScene';
import { MMPoseBridge, MediaPipeHandTracker, extractOpenXRHands } from './engine/trackers';
import type { XRConsoleAction } from './engine/xrConsole3D';
import type {
  CameraPreset,
  EngineOptions,
  HandSide,
  KeyboardLayoutMode,
  Landmark3D,
  LeftLayerMode,
  StackRuntime,
  TrackerBackend,
  TypingMetrics,
} from './engine/types';

declare global {
  interface Window {
    phalanxXR?: {
      injectMMPose: (keypoints: number[][], hand?: HandSide) => boolean;
      injectLandmarks: (lm: Landmark3D[], hand?: HandSide) => void;
      simulateTap: (seg: number, hand?: HandSide) => void;
    };
  }
}

interface SimTapAnim {
  hand: HandSide;
  seg: number;
  amount: number;
  phase: 'idle' | 'in' | 'hold' | 'out';
  holdTimer: number;
}

const EMPTY_METRICS: TypingMetrics = {
  wpm: 0,
  cpm: 0,
  ter: 0,
  kspc: 0,
  accuracy: 100,
  totalKeystrokes: 0,
  backspaces: 0,
  elapsedSec: 0,
  uncorrectedErrors: 0,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sceneRef = useRef<SpatialSceneController | null>(null);

  // Core engines in refs so WebGL render loop never triggers re-mounts
  const rightEngineRef = useRef<ThumbTypeEngine>(new ThumbTypeEngine(DEFAULT_ENGINE_OPTIONS));
  const leftEngineRef = useRef<ThumbTypeEngine>(new ThumbTypeEngine(DEFAULT_ENGINE_OPTIONS));
  const t9KeyboardRef = useRef<ThumbT9Keyboard | null>(null);
  const directKeyboardRef = useRef<DirectTwoHandKeyboard>(new DirectTwoHandKeyboard());
  const mpTrackerRef = useRef<MediaPipeHandTracker>(new MediaPipeHandTracker());
  const mmposeBridgeRef = useRef<MMPoseBridge>(new MMPoseBridge());

  // Mutable animation & tracking state for 60Hz loop
  const simAnimRef = useRef<SimTapAnim>({
    hand: 'right',
    seg: -1,
    amount: 0,
    phase: 'idle',
    holdTimer: 0,
  });
  const hoverRef = useRef<{ hand: HandSide | null; seg: number }>({ hand: null, seg: -1 });
  const liveLandmarksRef = useRef<{ right: Landmark3D[] | null; left: Landmark3D[] | null }>({
    right: null,
    left: null,
  });
  const demoStateRef = useRef<{
    running: boolean;
    steps: Array<{ hand: HandSide; seg: number; waitMs: number }>;
    idx: number;
    timer: number;
  }>({ running: false, steps: [], idx: 0, timer: 0 });
  const recordingRef = useRef<{ classIdx: number | null; remaining: number }>({
    classIdx: null,
    remaining: 0,
  });
  const keyHoldTimersRef = useRef<Map<number, { timer: ReturnType<typeof setTimeout>; firedLong: boolean }>>(
    new Map(),
  );

  // React UI state
  const [stack, setStack] = useState<StackRuntime>('three');
  const [layoutMode, setLayoutMode] = useState<KeyboardLayoutMode>('one-hand-t9');
  const [tracker, setTracker] = useState<TrackerBackend>('simulator');
  const [mrPassthrough, setMrPassthrough] = useState(false);
  const [gazeEnabled, setGazeEnabled] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [demoRunning, setDemoRunning] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [xrSupported, setXrSupported] = useState(false);
  const [inXR, setInXR] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const [phraseIdx, setPhraseIdx] = useState(0);
  const [typedText, setTypedText] = useState('');
  const [pendingChar, setPendingChar] = useState('');
  const [menuMode, setMenuMode] = useState(false);
  const [caseMode, setCaseMode] = useState<'abc' | 'Abc' | 'ABC' | '123'>('Abc');
  const [leftLayer, setLeftLayer] = useState<LeftLayerMode>('rst');
  const [lastAction, setLastAction] = useState('');
  const [activeSeg, setActiveSeg] = useState(-1);
  const [armed, setArmed] = useState(true);
  const [metrics, setMetrics] = useState<TypingMetrics>(EMPTY_METRICS);
  const [t9Labels, setT9Labels] = useState<string[]>(() => {
    const tmp = new ThumbT9Keyboard();
    return Array.from({ length: 12 }, (_, i) => tmp.label(i));
  });

  // Modals & settings state
  const [calibrationOpen, setCalibrationOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [engineOpts, setEngineOpts] = useState<EngineOptions>(DEFAULT_ENGINE_OPTIONS);
  const [multitapMs, setMultitapMs] = useState(900);
  const [sampleCount, setSampleCount] = useState(0);
  const [classCounts, setClassCounts] = useState<Record<number, number>>({});
  const [recordingClass, setRecordingClass] = useState<number | null>(null);
  const [mmposeUrl, setMmposeUrl] = useState('ws://localhost:8765');
  const [mmposeConnected, setMmposeConnected] = useState(false);
  const [mmposeError, setMmposeError] = useState<string | null>(null);

  const targetPhrase = PRACTICE_PHRASES[phraseIdx % PRACTICE_PHRASES.length];

  // Keep refs of reactive settings for the 60Hz render loop & 3D XR console
  const uiStateRef = useRef({
    stack,
    layoutMode,
    tracker,
    mrPassthrough,
    gazeEnabled,
    cameraFacing,
    phraseIdx,
    leftLayer,
    targetPhrase,
    typedText,
    pendingChar,
    metrics,
    demoRunning,
  });
  uiStateRef.current = {
    stack,
    layoutMode,
    tracker,
    mrPassthrough,
    gazeEnabled,
    cameraFacing,
    phraseIdx,
    leftLayer,
    targetPhrase,
    typedText,
    pendingChar,
    metrics,
    demoRunning,
  };

  // Ref for 3D XRConsole action dispatch without remounting Three.js controller
  const xrConsoleActionRef = useRef<(action: XRConsoleAction) => void>(() => {});

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4200);
    return () => clearTimeout(t);
  }, [notice]);

  const syncKeyboardStateToUI = useCallback(() => {
    const mode = uiStateRef.current.layoutMode;
    const phrase = PRACTICE_PHRASES[uiStateRef.current.phraseIdx % PRACTICE_PHRASES.length];
    const now = Date.now();

    if (mode === 'one-hand-t9') {
      const kb = t9KeyboardRef.current;
      if (!kb) return;
      const committed = kb.text;
      const pending = kb.pendingChar();
      setTypedText(committed);
      setPendingChar(pending);
      setMenuMode(kb.mode === 'menu');
      setCaseMode(kb.caseName);
      setLastAction(kb.lastAction);
      setT9Labels(Array.from({ length: 12 }, (_, i) => kb.label(i)));

      const elapsedMs = kb.firstStrokeAt ? Math.max(500, now - kb.firstStrokeAt) : 0;
      const m = computeTypingMetrics({
        targetPhrase: phrase,
        typedText: committed + pending,
        totalKeystrokes: kb.totalKeystrokes,
        backspaces: kb.backspaces,
        elapsedMs,
      });
      setMetrics(m);
    } else {
      const kb = directKeyboardRef.current;
      setTypedText(kb.text);
      setPendingChar('');
      setMenuMode(false);
      setLeftLayer(kb.leftLayer);
      setLastAction(kb.lastAction);

      const elapsedMs = kb.firstStrokeAt ? Math.max(500, now - kb.firstStrokeAt) : 0;
      const m = computeTypingMetrics({
        targetPhrase: phrase,
        typedText: kb.text,
        totalKeystrokes: kb.totalKeystrokes,
        backspaces: kb.backspaces,
        elapsedMs,
      });
      setMetrics(m);
    }
  }, []);

  // Initialize ThumbT9Keyboard once
  if (!t9KeyboardRef.current) {
    t9KeyboardRef.current = new ThumbT9Keyboard({
      multitapMs: 900,
      onChange: () => syncKeyboardStateToUI(),
      onMenuAction: (item) => {
        tactileAudio.playLongPress();
        setNotice(`Menu action triggered: ${item.label}`);
      },
    });
  }

  // Trigger a phalanx tap with 3D thumb animation + audio + keyboard update
  const triggerPhalanxTap = useCallback(
    (hand: HandSide, segIndex: number, isLong = false) => {
      if (segIndex < 0 || segIndex > 11) return;

      // Kick 3D thumb animation toward tapped phalanx
      simAnimRef.current = {
        hand,
        seg: segIndex,
        amount: 0,
        phase: 'in',
        holdTimer: isLong ? 0.24 : 0.12,
      };
      setActiveSeg(segIndex);
      setTimeout(() => setActiveSeg((curr) => (curr === segIndex ? -1 : curr)), 210);

      if (isLong) tactileAudio.playLongPress();
      else tactileAudio.playTap(segIndex);

      if (uiStateRef.current.layoutMode === 'one-hand-t9') {
        const kb = t9KeyboardRef.current;
        if (!kb) return;
        if (isLong) kb.longPress(segIndex);
        else kb.tap(segIndex);
      } else {
        const spec = hand === 'right' ? RIGHT_PHALANX_SPECS[segIndex] : LEFT_PHALANX_SPECS[segIndex];
        if (spec) {
          directKeyboardRef.current.tapSpec(spec);
          syncKeyboardStateToUI();
        }
      }
    },
    [syncKeyboardStateToUI],
  );

  // Build visual keycap state arrays for both 3D hands
  const buildVisualStates = useCallback((): {
    rightVisuals: KeycapVisualState[];
    leftVisuals: KeycapVisualState[];
  } => {
    const mode = uiStateRef.current.layoutMode;
    const hover = hoverRef.current;
    const anim = simAnimRef.current;
    const rightPressed =
      rightEngineRef.current.pressed >= 0
        ? rightEngineRef.current.pressed
        : anim.hand === 'right' && anim.phase !== 'idle'
          ? anim.seg
          : -1;
    const leftPressed =
      leftEngineRef.current.pressed >= 0
        ? leftEngineRef.current.pressed
        : anim.hand === 'left' && anim.phase !== 'idle'
          ? anim.seg
          : -1;

    const rightVisuals: KeycapVisualState[] = [];
    const leftVisuals: KeycapVisualState[] = [];

    if (mode === 'one-hand-t9') {
      const kb = t9KeyboardRef.current!;
      for (let i = 0; i < 12; i++) {
        const state: KeycapVisualState['state'] =
          rightPressed === i
            ? 'pressed'
            : hover.hand === 'right' && hover.seg === i
              ? 'hover'
              : 'idle';
        rightVisuals.push({
          label: kb.label(i),
          sublabel: kb.mode === 'menu' ? kb.sublabel(i) : `P${i + 1}·${HID_KEY_LABELS[i]}`,
          state,
        });
        leftVisuals.push({
          label: kb.label(i),
          sublabel: `P${i + 1}`,
          state: leftPressed === i ? 'pressed' : 'idle',
        });
      }
    } else {
      const layer = directKeyboardRef.current.leftLayer;
      for (let i = 0; i < 12; i++) {
        const rSpec = RIGHT_PHALANX_SPECS[i];
        const rResolved = resolveDirectButton(rSpec, layer);
        rightVisuals.push({
          label: rResolved.label,
          sublabel: rSpec.subHint ?? `P${i + 1}`,
          state:
            rightPressed === i
              ? 'pressed'
              : hover.hand === 'right' && hover.seg === i
                ? 'hover'
                : 'idle',
        });

        const lSpec = LEFT_PHALANX_SPECS[i];
        const lResolved = resolveDirectButton(lSpec, layer);
        const isActiveLayerToggle =
          (lSpec.action === 'toggle-rst' && layer === 'rst') ||
          (lSpec.action === 'toggle-uvw' && layer === 'uvw') ||
          (lSpec.action === 'toggle-xyz' && layer === 'xyz');
        leftVisuals.push({
          label: lResolved.label,
          sublabel: lSpec.subHint ?? `P${i + 1}`,
          state:
            leftPressed === i
              ? 'pressed'
              : hover.hand === 'left' && hover.seg === i
                ? 'hover'
                : isActiveLayerToggle
                  ? 'active-layer'
                  : 'idle',
        });
      }
    }

    return { rightVisuals, leftVisuals };
  }, []);

  const refreshCalibrationCounts = useCallback(() => {
    const knn = rightEngineRef.current.knn;
    const counts: Record<number, number> = {};
    for (const lbl of knn.y) {
      counts[lbl] = (counts[lbl] || 0) + 1;
    }
    setSampleCount(knn.size);
    setClassCounts(counts);
  }, []);

  // Detect WebXR capability once
  useEffect(() => {
    const navXR = (navigator as Navigator & { xr?: XRSystem }).xr;
    if (!navXR || typeof navXR.isSessionSupported !== 'function') return;
    Promise.all([
      navXR.isSessionSupported('immersive-ar').catch(() => false),
      navXR.isSessionSupported('immersive-vr').catch(() => false),
    ]).then(([ar, vr]) => {
      setXrSupported(ar || vr);
    });
  }, []);

  // Mount Three.js SpatialSceneController ONCE
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const initialVisuals = buildVisualStates();
    const controller = new SpatialSceneController(
      mount,
      {
        stack: uiStateRef.current.stack,
        layoutMode: uiStateRef.current.layoutMode,
        mrPassthrough: uiStateRef.current.mrPassthrough,
        rightVisuals: initialVisuals.rightVisuals,
        leftVisuals: initialVisuals.leftVisuals,
        rightLandmarks: null,
        leftLandmarks: null,
        simTargetHand: 'right',
        simTargetSeg: -1,
        simTouchAmount: 0,
        simPose: { pitchDeg: 0, yawDeg: 0, rollDeg: 0 },
        showKeysRight: true,
        showKeysLeft: true,
      },
      {
        onPhalanxTap: (hand, segIndex) => {
          triggerPhalanxTap(hand, segIndex, false);
        },
        onPhalanxHover: (hand, segIndex) => {
          hoverRef.current = { hand, seg: segIndex };
        },
        onXRConsoleAction: (action) => {
          xrConsoleActionRef.current(action);
        },
        onXREnd: () => {
          setInXR(false);
        },
        onFrameTick: (dt, now, xrFrame) => {
          // 1. Advance Auto-Demo sequence if active
          const demo = demoStateRef.current;
          if (demo.running && demo.steps.length > 0) {
            demo.timer -= dt * 1000;
            if (demo.timer <= 0) {
              const step = demo.steps[demo.idx];
              triggerPhalanxTap(step.hand, step.seg, false);
              demo.idx++;
              if (demo.idx >= demo.steps.length) {
                demo.running = false;
                setDemoRunning(false);
                tactileAudio.playSuccess();
              } else {
                demo.timer = step.waitMs;
              }
            }
          }

          // 2. Advance simulated thumb opposition animation smoothly
          const anim = simAnimRef.current;
          if (anim.phase === 'in') {
            anim.amount = Math.min(1, anim.amount + dt * 9.5);
            if (anim.amount >= 1) anim.phase = 'hold';
          } else if (anim.phase === 'hold') {
            anim.holdTimer -= dt;
            if (anim.holdTimer <= 0) anim.phase = 'out';
          } else if (anim.phase === 'out') {
            anim.amount = Math.max(0, anim.amount - dt * 7.5);
            if (anim.amount <= 0) {
              anim.phase = 'idle';
              anim.seg = -1;
            }
          }

          // 3. Poll active real hand tracker (OpenXR WebXR, MediaPipe, or MMPose)
          let rightLm: Landmark3D[] | null = null;
          let leftLm: Landmark3D[] | null = null;

          if (xrFrame) {
            const refSpace = sceneRef.current?.getXRFrameContext().refSpace ?? null;
            const xrHands = extractOpenXRHands(xrFrame, refSpace);
            if (xrHands) {
              rightLm = xrHands.right;
              leftLm = xrHands.left;
            }
          } else if (uiStateRef.current.tracker === 'mediapipe' && mpTrackerRef.current.active) {
            const mirror = uiStateRef.current.cameraFacing === 'user';
            const frame = mpTrackerRef.current.detect(mirror);
            if (frame) {
              liveLandmarksRef.current = { right: frame.right, left: frame.left };
            }
            rightLm = liveLandmarksRef.current.right;
            leftLm = liveLandmarksRef.current.left;
          } else if (uiStateRef.current.tracker === 'mmpose') {
            const frame = mmposeBridgeRef.current.latestFrame;
            if (frame && now - mmposeBridgeRef.current.lastMessageAt < 4000) {
              rightLm = frame.right;
              leftLm = frame.left;
            }
          }

          // 4. Feed live landmarks into ThumbTypeEngine (with cross-hand index-tip poke support)
          const isTwoHand = uiStateRef.current.layoutMode === 'two-hand-direct';
          if (rightLm) {
            if (recordingRef.current.classIdx !== null && recordingRef.current.remaining > 0) {
              const feat = computeFeatures(rightLm, 'right');
              rightEngineRef.current.knn.add(featureVector(feat), recordingRef.current.classIdx);
              recordingRef.current.remaining--;
              if (recordingRef.current.remaining === 0) {
                recordingRef.current.classIdx = null;
                setRecordingClass(null);
                refreshCalibrationCounts();
              }
            } else {
              const oppIndexTip = isTwoHand ? (leftLm?.[LM.INDEX_TIP] ?? null) : null;
              const events = rightEngineRef.current.update(rightLm, now, 'right', oppIndexTip);
              for (const ev of events) {
                if (!isTwoHand) {
                  t9KeyboardRef.current?.handle(ev);
                  if (ev.type === 'press') tactileAudio.playTap(ev.seg);
                  if (ev.type === 'longpress') tactileAudio.playLongPress();
                } else if (ev.type === 'press') {
                  const spec = RIGHT_PHALANX_SPECS[ev.seg];
                  if (spec) {
                    directKeyboardRef.current.tapSpec(spec);
                    tactileAudio.playTap(ev.seg);
                    syncKeyboardStateToUI();
                  }
                }
              }
            }
            setArmed(rightEngineRef.current.armed);
          }

          if (leftLm && isTwoHand) {
            const oppIndexTip = rightLm?.[LM.INDEX_TIP] ?? null;
            const events = leftEngineRef.current.update(leftLm, now, 'left', oppIndexTip);
            for (const ev of events) {
              if (ev.type === 'press') {
                const spec = LEFT_PHALANX_SPECS[ev.seg];
                if (spec) {
                  directKeyboardRef.current.tapSpec(spec);
                  tactileAudio.playTap(ev.seg);
                  syncKeyboardStateToUI();
                }
              }
            }
          }

          // 5. Push updated visuals, landmarks, Gaze Dwell, and 3D XR Console state into Three.js controller
          const visuals = buildVisualStates();
          const ui = uiStateRef.current;
          sceneRef.current?.updateState({
            stack: ui.stack,
            layoutMode: ui.layoutMode,
            mrPassthrough: ui.mrPassthrough,
            rightVisuals: visuals.rightVisuals,
            leftVisuals: visuals.leftVisuals,
            rightLandmarks: rightLm,
            leftLandmarks: leftLm,
            simTargetHand: anim.hand,
            simTargetSeg: anim.seg,
            simTouchAmount: anim.amount,
            simPose: { pitchDeg: 0, yawDeg: 0, rollDeg: 0 },
            showKeysRight: true,
            showKeysLeft: true,
            gazeEnabled: ui.gazeEnabled,
            xrConsoleState: {
              targetPhrase: ui.targetPhrase,
              typedText: ui.typedText,
              pendingChar: ui.pendingChar,
              wpm: ui.metrics.wpm,
              ter: ui.metrics.ter,
              accuracy: ui.metrics.accuracy,
              layoutLabel: ui.layoutMode === 'one-hand-t9' ? '1-Hand T9' : '2-Hand A–Z',
              mrActive: ui.mrPassthrough,
              demoRunning: ui.demoRunning,
            },
          });
        },
      },
    );

    sceneRef.current = controller;

    // Expose programmatic research bridge on window.phalanxXR
    window.phalanxXR = {
      injectMMPose: (keypoints, hand = 'right') => {
        setTracker('mmpose');
        return mmposeBridgeRef.current.ingestPayload({ hand, keypoints });
      },
      injectLandmarks: (lm, hand = 'right') => {
        setTracker('mmpose');
        mmposeBridgeRef.current.latestFrame = {
          right: hand === 'right' ? lm : null,
          left: hand === 'left' ? lm : null,
          source: 'mmpose',
        };
        mmposeBridgeRef.current.lastMessageAt = performance.now();
      },
      simulateTap: (seg, hand = 'right') => {
        triggerPhalanxTap(hand, seg, false);
      },
    };

    return () => {
      delete window.phalanxXR;
      mpTrackerRef.current.dispose();
      mmposeBridgeRef.current.disconnect();
      controller.dispose();
      sceneRef.current = null;
    };
  }, [buildVisualStates, refreshCalibrationCounts, syncKeyboardStateToUI, triggerPhalanxTap]);

  // Physical Keyboard & sEMG BLE HID listener (1-9 -> P1-P9, Q -> P10, 0 -> P11, W -> P12; hold Q/W for long-press)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const isTwoHand = uiStateRef.current.layoutMode === 'two-hand-direct';

      // In 2-Hand A-Z mode, allow direct A-Z, Space, and Backspace physical typing
      if (isTwoHand) {
        if (e.key === 'Backspace') {
          e.preventDefault();
          directKeyboardRef.current.backspace();
          tactileAudio.playTap(KEY_BACK);
          syncKeyboardStateToUI();
          return;
        }
        if (e.key === ' ') {
          e.preventDefault();
          if (!e.repeat) triggerPhalanxTap('right', 11, false);
          return;
        }
        if (e.key.length === 1 && /^[a-zA-Z]$/.test(e.key)) {
          e.preventDefault();
          if (e.repeat) return;
          const ch = e.key.toUpperCase();
          const rIdx = RIGHT_PHALANX_SPECS.findIndex((s) => s.directChar === ch);
          if (rIdx >= 0) {
            triggerPhalanxTap('right', rIdx, false);
            return;
          }
          const lBase = LEFT_PHALANX_SPECS.findIndex((s) => s.directChar === ch);
          if (lBase >= 0) {
            if (lBase >= 6 && lBase <= 8 && directKeyboardRef.current.leftLayer !== 'rst') {
              directKeyboardRef.current.tapSpec(LEFT_PHALANX_SPECS[9]);
            }
            triggerPhalanxTap('left', lBase, false);
            return;
          }
          const lUvw = LEFT_PHALANX_SPECS.findIndex((s) => s.uvwChar === ch);
          if (lUvw >= 0) {
            if (directKeyboardRef.current.leftLayer !== 'uvw') {
              directKeyboardRef.current.tapSpec(LEFT_PHALANX_SPECS[10]);
            }
            triggerPhalanxTap('left', lUvw, false);
            return;
          }
          const lXyz = LEFT_PHALANX_SPECS.findIndex((s) => s.xyzChar === ch);
          if (lXyz >= 0) {
            if (directKeyboardRef.current.leftLayer !== 'xyz') {
              directKeyboardRef.current.tapSpec(LEFT_PHALANX_SPECS[11]);
            }
            triggerPhalanxTap('left', lXyz, false);
            return;
          }
        }
        return;
      }

      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
        return;
      }

      const seg = hidKeyToSegment(e.key);
      if (seg < 0) return;
      e.preventDefault();
      if (e.repeat) return;

      const isLongCapable =
        t9KeyboardRef.current?.mode === 'type' &&
        (seg === KEY_BACK || seg === KEY_SHIFT);

      if (isLongCapable) {
        if (keyHoldTimersRef.current.has(seg)) return;
        const entry = {
          firedLong: false,
          timer: setTimeout(() => {
            entry.firedLong = true;
            triggerPhalanxTap('right', seg, true);
          }, engineOpts.longPressMs),
        };
        keyHoldTimersRef.current.set(seg, entry);
      } else {
        triggerPhalanxTap('right', seg, false);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const seg = hidKeyToSegment(e.key);
      if (seg < 0) return;
      const entry = keyHoldTimersRef.current.get(seg);
      if (entry) {
        clearTimeout(entry.timer);
        keyHoldTimersRef.current.delete(seg);
        if (!entry.firedLong) {
          triggerPhalanxTap('right', seg, false);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      keyHoldTimersRef.current.forEach((entry) => clearTimeout(entry.timer));
      keyHoldTimersRef.current.clear();
    };
  }, [engineOpts.longPressMs, syncKeyboardStateToUI, triggerPhalanxTap]);

  // Camera / MediaPipe toggle
  const handleToggleCamera = async () => {
    if (cameraActive) {
      mpTrackerRef.current.stop();
      liveLandmarksRef.current = { right: null, left: null };
      setCameraActive(false);
      setTracker('simulator');
      return;
    }

    const videoEl = videoRef.current;
    if (!videoEl) return;
    setCameraLoading(true);
    try {
      await mpTrackerRef.current.start(videoEl, cameraFacing);
      setCameraActive(true);
      setTracker('mediapipe');
      if (stack === 'mindar' || stack === 'arjs') {
        setMrPassthrough(true);
      }
      showNotice(
        `MediaPipe HandLandmarker active (${cameraFacing === 'user' ? 'Front' : 'Rear'} cam) — hold your palm facing the camera.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Camera unavailable.';
      showNotice(`Camera unavailable (${msg}). Continuing in 3D Simulator mode.`);
      setCameraActive(false);
      setTracker('simulator');
    } finally {
      setCameraLoading(false);
    }
  };

  // Switch Front / Rear camera lens while MediaPipe is running
  const handleSwitchCamera = async () => {
    const nextFacing: 'user' | 'environment' = cameraFacing === 'user' ? 'environment' : 'user';
    setCameraFacing(nextFacing);
    uiStateRef.current.cameraFacing = nextFacing;
    if (!cameraActive) return;
    const videoEl = videoRef.current;
    if (!videoEl) return;
    setCameraLoading(true);
    try {
      await mpTrackerRef.current.start(videoEl, nextFacing);
      showNotice(`Switched to ${nextFacing === 'user' ? 'Front (Selfie)' : 'Rear (World)'} camera.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to switch lens.';
      showNotice(`Camera switch failed (${msg}).`);
    } finally {
      setCameraLoading(false);
    }
  };

  // WebXR / OpenXR session toggle
  const handleToggleXR = async () => {
    const ctrl = sceneRef.current;
    if (!ctrl) return;
    if (inXR) {
      await ctrl.exitXR();
      setInXR(false);
      return;
    }
    try {
      const navXR = (navigator as Navigator & { xr?: XRSystem }).xr;
      const arOk = await navXR?.isSessionSupported('immersive-ar').catch(() => false);
      await ctrl.enterXR(arOk ? 'immersive-ar' : 'immersive-vr');
      setInXR(true);
      setTracker('openxr');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Unable to start WebXR session.');
    }
  };

  // Change tracker backend
  const handleChangeTracker = (next: TrackerBackend) => {
    setTracker(next);
    if (next === 'mediapipe' && !cameraActive) {
      handleToggleCamera();
    } else if (next === 'openxr') {
      if (xrSupported) handleToggleXR();
      else showNotice('OpenXR headset not detected on this browser — open on Quest or WebXR device.');
    } else if (next === 'mmpose') {
      if (!mmposeConnected) {
        setSettingsOpen(true);
      }
    } else if (next === 'simulator' && cameraActive) {
      mpTrackerRef.current.stop();
      liveLandmarksRef.current = { right: null, left: null };
      setCameraActive(false);
    }
  };

  // Switch between 1-Hand T9 and 2-Hand Direct A-Z
  const handleChangeLayout = (mode: KeyboardLayoutMode) => {
    demoStateRef.current.running = false;
    setDemoRunning(false);
    setLayoutMode(mode);
    uiStateRef.current.layoutMode = mode;
    syncKeyboardStateToUI();
  };

  // Auto-Demo sequence builder
  const handleToggleDemo = () => {
    if (demoRunning) {
      demoStateRef.current.running = false;
      setDemoRunning(false);
      return;
    }
    // Reset current phrase before starting clean demo
    if (layoutMode === 'one-hand-t9') {
      t9KeyboardRef.current?.resetSession();
      const seq = phraseToT9Sequence(targetPhrase.slice(0, 14));
      demoStateRef.current = {
        running: true,
        steps: seq.map((item) => ({
          hand: 'right',
          seg: item.seg,
          waitMs: item.waitCommit ? multitapMs + 120 : 320,
        })),
        idx: 0,
        timer: 180,
      };
    } else {
      directKeyboardRef.current.resetSession();
      const upper = targetPhrase.toUpperCase().slice(0, 14);
      const steps: Array<{ hand: HandSide; seg: number; waitMs: number }> = [];
      let currentLayer: LeftLayerMode = 'rst';
      for (const ch of upper) {
        const rIdx = RIGHT_PHALANX_SPECS.findIndex((s) => s.directChar === ch);
        if (rIdx >= 0) {
          steps.push({ hand: 'right', seg: rIdx, waitMs: 360 });
          continue;
        }
        const lBase = LEFT_PHALANX_SPECS.findIndex((s) => s.directChar === ch);
        if (lBase >= 0) {
          if (lBase >= 6 && lBase <= 8 && currentLayer !== 'rst') {
            steps.push({ hand: 'left', seg: 9, waitMs: 280 });
            currentLayer = 'rst';
          }
          steps.push({ hand: 'left', seg: lBase, waitMs: 360 });
          continue;
        }
        const lUvw = LEFT_PHALANX_SPECS.findIndex((s) => s.uvwChar === ch);
        if (lUvw >= 0) {
          if (currentLayer !== 'uvw') {
            steps.push({ hand: 'left', seg: 10, waitMs: 280 });
            currentLayer = 'uvw';
          }
          steps.push({ hand: 'left', seg: lUvw, waitMs: 360 });
          continue;
        }
        const lXyz = LEFT_PHALANX_SPECS.findIndex((s) => s.xyzChar === ch);
        if (lXyz >= 0) {
          if (currentLayer !== 'xyz') {
            steps.push({ hand: 'left', seg: 11, waitMs: 280 });
            currentLayer = 'xyz';
          }
          steps.push({ hand: 'left', seg: lXyz, waitMs: 360 });
        }
      }
      demoStateRef.current = { running: true, steps, idx: 0, timer: 180 };
    }
    setDemoRunning(true);
    syncKeyboardStateToUI();
  };

  const handleResetPhrase = () => {
    demoStateRef.current.running = false;
    setDemoRunning(false);
    if (layoutMode === 'one-hand-t9') {
      t9KeyboardRef.current?.resetSession();
    } else {
      directKeyboardRef.current.resetSession();
      syncKeyboardStateToUI();
    }
  };

  const handleNextPhrase = () => {
    demoStateRef.current.running = false;
    setDemoRunning(false);
    const nextIdx = (phraseIdx + 1) % PRACTICE_PHRASES.length;
    setPhraseIdx(nextIdx);
    uiStateRef.current.phraseIdx = nextIdx;
    if (layoutMode === 'one-hand-t9') {
      t9KeyboardRef.current?.resetSession();
    } else {
      directKeyboardRef.current.resetSession();
      syncKeyboardStateToUI();
    }
  };

  const handleExportMetricsCSV = () => {
    const header = 'timestamp,stack,layout,tracker,target_phrase,typed_text,wpm,ter_pct,kspc,accuracy_pct,keystrokes,backspaces\n';
    const row = [
      new Date().toISOString(),
      stack,
      layoutMode,
      tracker,
      `"${targetPhrase.replace(/"/g, '""')}"`,
      `"${(typedText + pendingChar).replace(/"/g, '""')}"`,
      metrics.wpm,
      metrics.ter,
      metrics.kspc,
      metrics.accuracy,
      metrics.totalKeystrokes,
      metrics.backspaces,
    ].join(',');
    const blob = new Blob([header + row + '\n'], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phalanx-xr-metrics-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('Exported typing session metrics CSV.');
  };

  // Calibration handlers
  const handleStartRecordClass = (classIdx: number) => {
    if (cameraActive) {
      recordingRef.current = { classIdx, remaining: 25 };
      setRecordingClass(classIdx);
    } else {
      // Synthesize 25 realistic jittered samples for this class
      for (let i = 0; i < 25; i++) {
        const lm = synthesizeHandLandmarks(
          'right',
          classIdx === OPEN_CLASS ? -1 : classIdx,
          classIdx === OPEN_CLASS ? 0 : 0.92 + Math.random() * 0.12,
          {
            pitchDeg: (Math.random() - 0.5) * 14,
            yawDeg: (Math.random() - 0.5) * 14,
            rollDeg: (Math.random() - 0.5) * 12,
          },
          0.0025,
        );
        rightEngineRef.current.knn.add(featureVector(computeFeatures(lm, 'right')), classIdx);
      }
      refreshCalibrationCounts();
      tactileAudio.playTap(classIdx % 12);
    }
  };

  const handleTrainDemoDataset = () => {
    rightEngineRef.current.knn.clear();
    for (let c = 0; c <= OPEN_CLASS; c++) {
      for (let i = 0; i < 25; i++) {
        const lm = synthesizeHandLandmarks(
          'right',
          c === OPEN_CLASS ? -1 : c,
          c === OPEN_CLASS ? 0 : 0.94 + Math.random() * 0.1,
          {
            pitchDeg: (Math.random() - 0.5) * 16,
            yawDeg: (Math.random() - 0.5) * 16,
            rollDeg: (Math.random() - 0.5) * 12,
          },
          0.0025,
        );
        rightEngineRef.current.knn.add(featureVector(computeFeatures(lm, 'right')), c);
      }
    }
    rightEngineRef.current.updateOptions({ useClassifier: true });
    setEngineOpts((prev) => ({ ...prev, useClassifier: true }));
    refreshCalibrationCounts();
    tactileAudio.playSuccess();
    showNotice('Trained 13-class k-NN model (325 samples) and enabled classifier.');
  };

  const handleClearDataset = () => {
    rightEngineRef.current.knn.clear();
    rightEngineRef.current.updateOptions({ useClassifier: false });
    setEngineOpts((prev) => ({ ...prev, useClassifier: false }));
    refreshCalibrationCounts();
  };

  const handleExportDataset = () => {
    const ds = rightEngineRef.current.knn.toDataset();
    const blob = new Blob([JSON.stringify(ds, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phalanx-xr-knn-dataset.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUpdateEngineOpts = (patch: Partial<EngineOptions>) => {
    rightEngineRef.current.updateOptions(patch);
    leftEngineRef.current.updateOptions(patch);
    setEngineOpts((prev) => ({ ...prev, ...patch }));
  };

  const handleChangeMultitapMs = (ms: number) => {
    setMultitapMs(ms);
    if (t9KeyboardRef.current) t9KeyboardRef.current.multitapMs = ms;
  };

  const handleToggleAudio = () => {
    const next = !audioEnabled;
    tactileAudio.enabled = next;
    setAudioEnabled(next);
  };

  const handleSelectCameraPreset = (preset: CameraPreset) => {
    sceneRef.current?.setCameraPreset(preset);
  };

  const handleConnectMMPose = (url: string) => {
    setMmposeUrl(url);
    setMmposeError(null);
    setTracker('mmpose');
    mmposeBridgeRef.current.connect(url, (connected, err) => {
      setMmposeConnected(connected);
      if (err) setMmposeError(err);
    });
  };

  const handleDisconnectMMPose = () => {
    mmposeBridgeRef.current.disconnect();
    setMmposeConnected(false);
    setMmposeError(null);
  };

  const handleInjectSampleMMPose = () => {
    const samplePts = synthesizeHandLandmarks('right', 1, 1).map((p) => [
      p.x * 1000 + 320,
      -p.y * 1000 + 240,
      p.z * 1000,
    ]);
    mmposeBridgeRef.current.ingestPayload({ hand: 'right', keypoints: samplePts });
    setTracker('mmpose');
    triggerPhalanxTap('right', 1, false);
    showNotice('Injected 21-keypoint MMPose hand pose (P2 contact).');
  };

  // Keep XR 3D console button dispatch wired to the latest React handlers
  xrConsoleActionRef.current = (action: XRConsoleAction) => {
    tactileAudio.playTap(0);
    if (action === 'reset') {
      handleResetPhrase();
    } else if (action === 'next') {
      handleNextPhrase();
    } else if (action === 'toggle-layout') {
      handleChangeLayout(layoutMode === 'one-hand-t9' ? 'two-hand-direct' : 'one-hand-t9');
    } else if (action === 'toggle-demo') {
      handleToggleDemo();
    } else if (action === 'toggle-mr') {
      setMrPassthrough((m) => !m);
    } else if (action === 'exit-xr') {
      void handleToggleXR();
    }
  };

  return (
    <div
      className="relative w-full h-full bg-[#0B0F17] overflow-hidden select-none"
      data-stack={stack}
      data-layout={layoutMode}
      data-tracker={tracker}
    >
      {/* Full-bleed webcam video layer (mirrored only on Front 'user' camera) */}
      <video
        ref={videoRef}
        playsInline
        muted
        className={
          mrPassthrough && cameraActive
            ? `fixed inset-0 w-full h-full object-cover ${cameraFacing === 'user' ? 'scale-x-[-1]' : ''} z-0`
            : 'fixed bottom-0 right-0 w-0.5 h-0.5 opacity-0 pointer-events-none'
        }
      />

      {/* Dedicated isolated WebGL canvas container (mounted once) */}
      <div
        ref={canvasMountRef}
        data-testid="spatial-canvas-mount"
        className="fixed inset-0 w-full h-full z-0"
      />

      {/* Top 3-zone navigation & runtime switcher */}
      <TopBar
        stack={stack}
        onSelectStack={(next) => {
          setStack(next);
          if (next === 'mindar' || next === 'arjs') {
            sceneRef.current?.setCameraPreset('ar-desk');
          } else {
            sceneRef.current?.setCameraPreset('ergonomic');
          }
        }}
        cameraActive={cameraActive}
        cameraLoading={cameraLoading}
        xrSupported={xrSupported}
        inXR={inXR}
        onToggleCamera={handleToggleCamera}
        onToggleXR={handleToggleXR}
      />

      {/* Top-center compact spatial typing & evaluation bar */}
      <TypingBar
        targetPhrase={targetPhrase}
        typedText={typedText}
        pendingChar={pendingChar}
        menuMode={menuMode}
        lastAction={lastAction}
        layoutMode={layoutMode}
        caseMode={caseMode}
        leftLayer={leftLayer}
        stack={stack}
        metrics={metrics}
        armed={armed}
        knnActive={engineOpts.useClassifier && sampleCount > 0}
        onNextPhrase={handleNextPhrase}
        onResetPhrase={handleResetPhrase}
        onExportMetrics={handleExportMetricsCSV}
        onExitMenu={() => t9KeyboardRef.current?.setMode('type')}
      />

      {/* Quiet transient feedback toast (bottom-left above fold, never blocking center) */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-[200px] left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-lg bg-[#0F1522] border border-amber-500/40 text-xs text-amber-200 shadow-lg max-w-[90vw] truncate"
        >
          {notice}
        </div>
      )}

      {/* Unified collapsible bottom control dock */}
      <ControlDock
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((c) => !c)}
        layoutMode={layoutMode}
        onChangeLayout={handleChangeLayout}
        tracker={tracker}
        onChangeTracker={handleChangeTracker}
        mrPassthrough={mrPassthrough}
        onToggleMR={() => setMrPassthrough((m) => !m)}
        gazeEnabled={gazeEnabled}
        onToggleGaze={() => setGazeEnabled((g) => !g)}
        cameraActive={cameraActive}
        cameraFacing={cameraFacing}
        onSwitchCamera={handleSwitchCamera}
        demoRunning={demoRunning}
        onToggleDemo={handleToggleDemo}
        menuMode={menuMode}
        onToggleMenu={() => {
          const kb = t9KeyboardRef.current;
          if (!kb) return;
          kb.setMode(kb.mode === 'menu' ? 'type' : 'menu');
        }}
        onOpenCalibration={() => setCalibrationOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        t9Labels={t9Labels}
        activeSeg={activeSeg}
        leftLayer={leftLayer}
        onVirtualTap={(hand, seg) => triggerPhalanxTap(hand, seg, false)}
        onVirtualBackspace={() => {
          directKeyboardRef.current.backspace();
          tactileAudio.playTap(KEY_BACK);
          syncKeyboardStateToUI();
        }}
      />

      {/* Per-user 13-class k-NN Calibration Modal */}
      <CalibrationModal
        open={calibrationOpen}
        onClose={() => setCalibrationOpen(false)}
        sampleCount={sampleCount}
        classCounts={classCounts}
        useClassifier={engineOpts.useClassifier}
        onToggleUseClassifier={(enabled) => handleUpdateEngineOpts({ useClassifier: enabled })}
        recordingClass={recordingClass}
        onStartRecordClass={handleStartRecordClass}
        onTrainDemoDataset={handleTrainDemoDataset}
        onClearDataset={handleClearDataset}
        onExportDataset={handleExportDataset}
        cameraActive={cameraActive}
      />

      {/* Keymap, Tuning, AR Markers, A-Frame Export & MMPose Bridge Modal */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        engineOpts={engineOpts}
        onUpdateEngineOpts={handleUpdateEngineOpts}
        multitapMs={multitapMs}
        onChangeMultitapMs={handleChangeMultitapMs}
        audioEnabled={audioEnabled}
        onToggleAudio={handleToggleAudio}
        onSelectCameraPreset={handleSelectCameraPreset}
        mmposeUrl={mmposeUrl}
        mmposeConnected={mmposeConnected}
        mmposeError={mmposeError}
        onConnectMMPose={handleConnectMMPose}
        onDisconnectMMPose={handleDisconnectMMPose}
        onInjectSampleMMPose={handleInjectSampleMMPose}
      />
    </div>
  );
}
