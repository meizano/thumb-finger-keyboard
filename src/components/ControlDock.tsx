import { useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CameraOff,
  ChevronDown,
  ChevronUp,
  Cpu,
  Delete,
  Eye,
  FlipHorizontal2,
  Hand,
  Layers,
  Play,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Square,
  SwitchCamera,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AppScene,
  CameraPreset,
  HandSide,
  LEFT_HAND_BUTTONS,
  resolveButtonOutput,
  RIGHT_HAND_BUTTONS,
  SceneSnapshot,
} from '../data/keyboardLayout';

interface ControlDockProps {
  snapshot: SceneSnapshot;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onSelectScene: (scene: AppScene) => void;
  onPressButton: (hand: HandSide, index: number) => void;
  onBackspace: () => void;
  onClear: () => void;
  onNextPhrase: () => void;
  onToggleDemo: () => void;
  onToggleGaze: () => void;
  onToggleMixedReality: () => void;
  onToggleAudio: () => void;
  onChangeThreshold: (mm: number) => void;
  onSelectCameraPreset: (preset: CameraPreset) => void;
  onToggleCamera: () => void;
  onFlipCamera: () => void;
  onToggleMirror: () => void;
  onCycleAIEngine: () => void;
  onToggleAILandingPointer: () => void;
  settingsOpen: boolean;
  onOpenSettings: () => void;
}

const PRESET_ORDER: CameraPreset[] = ['ergonomic', 'closeup', 'overview', 'console'];
const PRESET_LABELS: Record<CameraPreset, string> = {
  ergonomic: 'Ergonomic',
  closeup: 'Close-Up',
  overview: 'Overview',
  console: 'Console',
};

export function ControlDock({
  snapshot,
  collapsed,
  onToggleCollapsed,
  onSelectScene,
  onPressButton,
  onBackspace,
  onClear,
  onNextPhrase,
  onToggleDemo,
  onToggleGaze,
  onToggleMixedReality,
  onToggleAudio,
  onChangeThreshold,
  onSelectCameraPreset,
  onToggleCamera,
  onFlipCamera,
  onToggleMirror,
  onCycleAIEngine,
  onToggleAILandingPointer,
  settingsOpen,
  onOpenSettings,
}: ControlDockProps) {
  const [activeStripHand, setActiveStripHand] = useState<HandSide>('right');
  const isLanding = snapshot.scene === 'landing';
  const isCameraScene = snapshot.scene === 'ai' || snapshot.scene === 'tfjs';

  const engineLabel =
    snapshot.aiEnginePreference === 'tfjs'
      ? 'TF.js'
      : snapshot.aiEnginePreference === 'mediapipe'
        ? 'MP'
        : snapshot.aiBackendActive?.startsWith('TF.js')
          ? 'Auto (TF.js)'
          : 'Auto';

  const stripButtons = activeStripHand === 'right' ? RIGHT_HAND_BUTTONS : LEFT_HAND_BUTTONS;
  const activeHandOrientation =
    activeStripHand === 'right' ? snapshot.rightOrientation : snapshot.leftOrientation;
  const stripKeysHidden = !activeHandOrientation.keysVisible;

  return (
    <div
      className="fixed bottom-4 left-1/2 z-20 -translate-x-1/2 flex flex-col items-center pointer-events-none"
      style={{ width: 'min(990px, 95vw)' }}
    >
      {/* Collapse / Expand toggle */}
      <button
        type="button"
        onClick={onToggleCollapsed}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-t-lg border border-slate-700/70 bg-[#0F1624]/95 px-3 py-1 text-xs font-medium text-slate-300 hover:text-white hover:bg-[#162033] transition-colors whitespace-nowrap shrink-0"
        title="Toggle control dock"
      >
        {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        <span>{collapsed ? 'Show Controls' : 'Hide Controls'}</span>
      </button>

      {!collapsed && (
        <div className="pointer-events-auto w-full rounded-xl border border-slate-700/70 bg-[#0F1624]/95 px-4 py-3 shadow-2xl">
          {isLanding ? (
            /* ==================== LANDING SCENE DOCK ==================== */
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSelectScene('native')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <Hand className="h-3.5 w-3.5" />
                  <span>V1: Native WebXR</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectScene('ai')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>V2: MediaPipe AI</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectScene('tfjs')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-violet-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-violet-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <Cpu className="h-3.5 w-3.5" />
                  <span>V3: TF.js HandPose</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleMixedReality}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    snapshot.mixedReality
                      ? 'border-emerald-500/80 bg-emerald-500/15 text-emerald-300'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>Mixed Reality: {snapshot.mixedReality ? 'On' : 'Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleGaze}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    snapshot.gazeEnabled
                      ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Gaze: {snapshot.gazeEnabled ? 'On' : 'Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleAILandingPointer}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    snapshot.aiLandingPointer
                      ? 'border-sky-500/70 bg-sky-500/15 text-sky-300'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                  }`}
                >
                  <Hand className="h-3.5 w-3.5" />
                  <span>AI Select: {snapshot.aiLandingPointer ? 'On' : 'Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenSettings}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    settingsOpen
                      ? 'border-amber-500/80 bg-amber-500/15 text-amber-300'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                  }`}
                  title="Orientation & Elevation Settings"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Elevation</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleAudio}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white transition-colors shrink-0"
                  aria-label={snapshot.audioEnabled ? 'Mute sound' : 'Unmute sound'}
                  title={snapshot.audioEnabled ? 'Mute sound' : 'Unmute sound'}
                >
                  {snapshot.audioEnabled ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          ) : (
            /* ==================== WORKSPACE DOCK (NATIVE OR AI) ==================== */
            <div className="space-y-2.5">
              {/* Row 1: Return to Landing + Hand Selector + 12-Button Interactive Phalanx Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectScene('landing')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/60 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 transition-colors whitespace-nowrap shrink-0"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Landing</span>
                  </button>

                  {/* Segmented Left / Right Hand quick-tester toggle */}
                  <div className="flex items-center gap-0.5 rounded-lg bg-slate-900 p-0.5 border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setActiveStripHand('left')}
                      className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        activeStripHand === 'left'
                          ? 'bg-sky-500/20 text-sky-300'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Left (L–Z)
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveStripHand('right')}
                      className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        activeStripHand === 'right'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Right (A–K)
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {stripButtons.map((btn, idx) => {
                    const resolved = resolveButtonOutput(btn, snapshot.leftLayer);
                    const isToggleLatched =
                      (btn.action === 'toggle-rst' && snapshot.leftLayer === 'rst') ||
                      (btn.action === 'toggle-uvw' && snapshot.leftLayer === 'uvw') ||
                      (btn.action === 'toggle-xyz' && snapshot.leftLayer === 'xyz');
                    const isLastPressed = snapshot.typing.lastPressedId === resolved.label;
                    const display =
                      btn.action === 'char'
                        ? btn.id === 'SPACE'
                          ? 'SPC'
                          : resolved.label
                        : btn.displayLabel;
                    const accent =
                      btn.hand === 'left' && btn.uvwChar && snapshot.leftLayer === 'uvw'
                        ? '#A78BFA'
                        : btn.hand === 'left' && btn.xyzChar && snapshot.leftLayer === 'xyz'
                          ? '#FB7185'
                          : btn.accentColor;

                    return (
                      <button
                        key={`${btn.hand}-${btn.id}`}
                        type="button"
                        disabled={stripKeysHidden}
                        onClick={() => onPressButton(activeStripHand, idx)}
                        title={
                          stripKeysHidden
                            ? 'Keys hidden — face palm up within elevation limits to type'
                            : `${display} — ${btn.hand === 'left' ? 'Left' : 'Right'} ${btn.fingerLabel} ${btn.segmentLabel}`
                        }
                        className={`h-8 min-w-[32px] px-1.5 rounded-md border font-mono-tabular text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          stripKeysHidden
                            ? 'bg-slate-900/60 text-slate-600 border-slate-800 opacity-45 cursor-not-allowed'
                            : isToggleLatched
                              ? 'bg-violet-500 text-slate-950 border-white'
                              : isLastPressed
                                ? 'bg-slate-100 text-slate-950 border-white'
                                : 'bg-[#141C2B] text-slate-200 border-slate-700/80 hover:border-slate-500 hover:bg-[#1B263B]'
                        }`}
                        style={{
                          backgroundColor: !stripKeysHidden && isToggleLatched ? accent : undefined,
                          borderBottomWidth: '2px',
                          borderBottomColor: stripKeysHidden ? '#334155' : accent,
                        }}
                      >
                        {display}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={onBackspace}
                    title="Backspace"
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Delete className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={onClear}
                    title="Clear typed text"
                    className="inline-flex h-8 items-center justify-center rounded-md border border-slate-700 bg-slate-900 px-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={onNextPhrase}
                    title="Next practice phrase"
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Row 2: Precision Controls (Tap Threshold, Camera Views, Mixed Reality, Mode Controls) */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/90">
                <div className="flex items-center gap-2.5 text-xs text-slate-400">
                  <label htmlFor="tap-threshold" className="whitespace-nowrap">
                    Tap
                  </label>
                  <input
                    id="tap-threshold"
                    type="range"
                    min={12}
                    max={35}
                    step={1}
                    value={snapshot.tapThresholdMm}
                    onChange={(e) => onChangeThreshold(Number(e.target.value))}
                    className="studio-range w-20"
                  />
                  <span className="font-mono-tabular text-slate-200 w-11">
                    {snapshot.tapThresholdMm} mm
                  </span>
                </div>

                <div className="hidden lg:flex items-center gap-1 rounded-lg bg-slate-900/90 p-0.5 border border-slate-800">
                  {PRESET_ORDER.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onSelectCameraPreset(preset)}
                      className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        snapshot.cameraPreset === preset
                          ? 'bg-slate-700 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {PRESET_LABELS[preset]}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleMixedReality}
                    title="Toggle Mixed Reality passthrough (Quest 3 immersive-ar or live camera backdrop)"
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      snapshot.mixedReality
                        ? 'border-emerald-500/80 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>MR: {snapshot.mixedReality ? 'On' : 'Off'}</span>
                  </button>

                  {isCameraScene ? (
                    <>
                      <button
                        type="button"
                        onClick={onToggleCamera}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          snapshot.cameraActive
                            ? 'border-sky-500/70 bg-sky-500/15 text-sky-300'
                            : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        {snapshot.cameraActive ? (
                          <CameraOff className="h-3.5 w-3.5" />
                        ) : (
                          <Camera className="h-3.5 w-3.5" />
                        )}
                        <span>{snapshot.cameraActive ? 'Stop Cam' : 'Start Cam'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={onFlipCamera}
                        title="Switch Front / Rear camera"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
                      >
                        <SwitchCamera className="h-3.5 w-3.5" />
                        <span>{snapshot.cameraFacing === 'user' ? 'Front' : 'Rear'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={onCycleAIEngine}
                        title="Switch AI hand tracking engine: Auto (MediaPipe local WASM with TensorFlow.js fallback) -> TF.js (pure JS/WebGL for Android Chrome) -> MP (MediaPipe only)"
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          snapshot.aiEnginePreference === 'tfjs'
                            ? 'border-violet-500/70 bg-violet-500/15 text-violet-300'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                        }`}
                      >
                        <Cpu className="h-3.5 w-3.5" />
                        <span>{engineLabel}</span>
                      </button>

                      <button
                        type="button"
                        onClick={onToggleMirror}
                        title="Mirror horizontal hand orientation"
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          snapshot.mirrorAIHand
                            ? 'border-slate-600 bg-slate-800 text-slate-100'
                            : 'border-slate-700 bg-slate-900 text-slate-400'
                        }`}
                      >
                        <FlipHorizontal2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : null}

                  <button
                    type="button"
                    onClick={onToggleDemo}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      snapshot.demoRunning
                        ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                    }`}
                  >
                    {snapshot.demoRunning ? (
                      <Square className="h-3 w-3" />
                    ) : (
                      <Play className="h-3 w-3" />
                    )}
                    <span>{snapshot.demoRunning ? 'Stop' : 'Demo'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleGaze}
                    title="Toggle center Gaze Dwell reticle"
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      snapshot.gazeEnabled
                        ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={onOpenSettings}
                    title="Orientation & 3-Axis Elevation Settings"
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      settingsOpen
                        ? 'border-amber-500/80 bg-amber-500/15 text-amber-300'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                    }`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>Elevation</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleAudio}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white transition-colors shrink-0"
                    aria-label={snapshot.audioEnabled ? 'Mute sound' : 'Unmute sound'}
                  >
                    {snapshot.audioEnabled ? (
                      <Volume2 className="h-3.5 w-3.5" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
