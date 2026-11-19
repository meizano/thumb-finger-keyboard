import {
  ArrowLeft,
  Camera,
  CameraOff,
  ChevronDown,
  ChevronUp,
  Delete,
  Eye,
  FlipHorizontal2,
  Hand,
  Play,
  RotateCcw,
  SkipForward,
  Square,
  SwitchCamera,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AppScene,
  CameraPreset,
  FINGER_BUTTONS,
  SceneSnapshot,
} from '../data/keyboardLayout';

interface ControlDockProps {
  snapshot: SceneSnapshot;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onSelectScene: (scene: AppScene) => void;
  onPressButton: (index: number) => void;
  onBackspace: () => void;
  onClear: () => void;
  onNextPhrase: () => void;
  onToggleDemo: () => void;
  onToggleGaze: () => void;
  onToggleAudio: () => void;
  onChangeThreshold: (mm: number) => void;
  onSelectCameraPreset: (preset: CameraPreset) => void;
  onToggleCamera: () => void;
  onFlipCamera: () => void;
  onToggleMirror: () => void;
  onToggleAILandingPointer: () => void;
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
  onToggleAudio,
  onChangeThreshold,
  onSelectCameraPreset,
  onToggleCamera,
  onFlipCamera,
  onToggleMirror,
  onToggleAILandingPointer,
}: ControlDockProps) {
  const isLanding = snapshot.scene === 'landing';
  const isAI = snapshot.scene === 'ai';

  return (
    <div
      className="fixed bottom-4 left-1/2 z-20 -translate-x-1/2 flex flex-col items-center pointer-events-none"
      style={{ width: 'min(960px, 94vw)' }}
    >
      {/* Collapse / Expand toggle pill attached cleanly to top edge of dock */}
      <button
        type="button"
        onClick={onToggleCollapsed}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-t-lg border border-slate-700/70 bg-[#0F1624]/95 px-3 py-1 text-xs font-medium text-slate-300 hover:text-white hover:bg-[#162033] transition-colors whitespace-nowrap shrink-0"
        title="Toggle control dock (H)"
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
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <Hand className="h-3.5 w-3.5" />
                  <span>Version 1: Native WebXR</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectScene('ai')}
                  className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Version 2: AI MediaPipe</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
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
                  <span>Gaze Dwell: {snapshot.gazeEnabled ? 'On' : 'Off'}</span>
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
                  <span>AI Hand Select: {snapshot.aiLandingPointer ? 'On' : 'Off'}</span>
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
              {/* Row 1: Return to Landing + 12-Button Interactive Phalanx Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectScene('landing')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/60 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 transition-colors whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Landing Page</span>
                </button>

                <div className="flex flex-wrap items-center gap-1">
                  {FINGER_BUTTONS.map((btn, idx) => {
                    const active = snapshot.typing.lastPressedId === btn.label;
                    return (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => onPressButton(idx)}
                        title={`${btn.label} — ${btn.fingerLabel} ${btn.segmentLabel}`}
                        className={`h-8 min-w-[34px] px-2 rounded-md border font-mono-tabular text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-slate-100 text-slate-950 border-white'
                            : 'bg-[#141C2B] text-slate-200 border-slate-700/80 hover:border-slate-500 hover:bg-[#1B263B]'
                        }`}
                        style={{
                          borderBottomWidth: '2px',
                          borderBottomColor: btn.accentColor,
                        }}
                      >
                        {btn.displayLabel}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={onBackspace}
                    title="Backspace"
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Delete className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Del</span>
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
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">Next</span>
                  </button>
                </div>
              </div>

              {/* Row 2: Precision Controls (Tap Threshold, Camera Views, Mode-Specific Actions) */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/90">
                {/* Tap threshold calibration */}
                <div className="flex items-center gap-2.5 text-xs text-slate-400">
                  <label htmlFor="tap-threshold" className="whitespace-nowrap">
                    Tap Threshold
                  </label>
                  <input
                    id="tap-threshold"
                    type="range"
                    min={12}
                    max={35}
                    step={1}
                    value={snapshot.tapThresholdMm}
                    onChange={(e) => onChangeThreshold(Number(e.target.value))}
                    className="studio-range w-24"
                  />
                  <span className="font-mono-tabular text-slate-200 w-11">
                    {snapshot.tapThresholdMm} mm
                  </span>
                </div>

                {/* Camera view presets */}
                <div className="hidden lg:flex items-center gap-1 rounded-lg bg-slate-900/90 p-0.5 border border-slate-800">
                  {PRESET_ORDER.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onSelectCameraPreset(preset)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        snapshot.cameraPreset === preset
                          ? 'bg-slate-700 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {PRESET_LABELS[preset]}
                    </button>
                  ))}
                </div>

                {/* Mode-specific controls + Gaze + Audio */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {isAI ? (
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
                        <span>{snapshot.cameraActive ? 'Stop Camera' : 'Start Camera'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={onFlipCamera}
                        title="Switch Front / Rear camera (Samsung S25 Edge)"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
                      >
                        <SwitchCamera className="h-3.5 w-3.5" />
                        <span>{snapshot.cameraFacing === 'user' ? 'Front' : 'Rear'}</span>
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
                        <span className="hidden sm:inline">Mirror</span>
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
                    <span>{snapshot.demoRunning ? 'Stop Demo' : 'Auto Demo'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleGaze}
                    title="Toggle center Gaze Dwell reticle"
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      snapshot.gazeEnabled
                        ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Gaze</span>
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
