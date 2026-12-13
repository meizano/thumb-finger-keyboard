import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  Eye,
  Grid,
  Play,
  SlidersHorizontal,
  Sparkles,
  Square,
  SwitchCamera,
} from 'lucide-react';
import {
  HID_KEY_LABELS,
  LEFT_PHALANX_SPECS,
  RIGHT_PHALANX_SPECS,
  resolveDirectButton,
} from '../engine/keyboardEngine';
import type {
  HandSide,
  KeyboardLayoutMode,
  LeftLayerMode,
  TrackerBackend,
} from '../engine/types';

interface ControlDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  layoutMode: KeyboardLayoutMode;
  onChangeLayout: (mode: KeyboardLayoutMode) => void;
  tracker: TrackerBackend;
  onChangeTracker: (backend: TrackerBackend) => void;
  mrPassthrough: boolean;
  onToggleMR: () => void;
  gazeEnabled: boolean;
  onToggleGaze: () => void;
  cameraActive: boolean;
  cameraFacing: 'user' | 'environment';
  onSwitchCamera: () => void;
  demoRunning: boolean;
  onToggleDemo: () => void;
  menuMode: boolean;
  onToggleMenu: () => void;
  onOpenCalibration: () => void;
  onOpenSettings: () => void;
  t9Labels: string[];
  activeSeg: number;
  leftLayer: LeftLayerMode;
  onVirtualTap: (hand: HandSide, segIndex: number) => void;
  onVirtualBackspace: () => void;
}

const TRACKERS: ReadonlyArray<{ id: TrackerBackend; label: string }> = [
  { id: 'simulator', label: '3D Sim' },
  { id: 'mediapipe', label: 'MediaPipe' },
  { id: 'openxr', label: 'OpenXR' },
  { id: 'mmpose', label: 'MMPose' },
];

export function ControlDock({
  collapsed,
  onToggleCollapse,
  layoutMode,
  onChangeLayout,
  tracker,
  onChangeTracker,
  mrPassthrough,
  onToggleMR,
  gazeEnabled,
  onToggleGaze,
  cameraActive,
  cameraFacing,
  onSwitchCamera,
  demoRunning,
  onToggleDemo,
  menuMode,
  onToggleMenu,
  onOpenCalibration,
  onOpenSettings,
  t9Labels,
  activeSeg,
  leftLayer,
  onVirtualTap,
  onVirtualBackspace,
}: ControlDockProps) {
  return (
    <div className="fixed bottom-3.5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center w-[min(1060px,96vw)] pointer-events-none">
      {/* Collapse / Expand tab attached cleanly to top edge of dock */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-1 text-xs font-medium text-slate-300 bg-[#0F1522]/94 border border-b-0 border-slate-800 rounded-t-lg hover:text-slate-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            Show Controls
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            Hide Controls
          </>
        )}
      </button>

      {!collapsed && (
        <div className="pointer-events-auto w-full bg-[#0F1522]/95 border border-slate-800 rounded-xl px-3 py-2.5 shadow-2xl flex flex-col gap-2">
          {/* Primary single-row toolbar */}
          <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2">
            {/* Layout segmented control */}
            <div className="inline-flex items-center p-0.5 bg-[#090D16] border border-slate-800/90 rounded-lg">
              <button
                type="button"
                onClick={() => onChangeLayout('one-hand-t9')}
                aria-pressed={layoutMode === 'one-hand-t9'}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  layoutMode === 'one-hand-t9'
                    ? 'bg-slate-800 text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                1-Hand T9
              </button>
              <button
                type="button"
                onClick={() => onChangeLayout('two-hand-direct')}
                aria-pressed={layoutMode === 'two-hand-direct'}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  layoutMode === 'two-hand-direct'
                    ? 'bg-slate-800 text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                2-Hand A–Z
              </button>
            </div>

            {/* Hand tracker backend selector */}
            <div className="inline-flex items-center p-0.5 bg-[#090D16] border border-slate-800/90 rounded-lg">
              {TRACKERS.map((t) => {
                const active = tracker === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onChangeTracker(t.id)}
                    aria-pressed={active}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-slate-800 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Functional spatial actions */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleDemo}
                aria-pressed={demoRunning}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  demoRunning
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:text-slate-100 hover:border-slate-700'
                }`}
              >
                {demoRunning ? (
                  <Square className="w-3 h-3" aria-hidden="true" />
                ) : (
                  <Play className="w-3 h-3" aria-hidden="true" />
                )}
                {demoRunning ? 'Stop Demo' : 'Auto Demo'}
              </button>

              <button
                type="button"
                onClick={onToggleMR}
                aria-pressed={mrPassthrough}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mrPassthrough
                    ? 'bg-sky-500/20 text-sky-300 border-sky-500/50'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:text-slate-100 hover:border-slate-700'
                }`}
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                MR
              </button>

              <button
                type="button"
                onClick={onToggleGaze}
                aria-pressed={gazeEnabled}
                title="Toggle center Gaze Dwell reticle (1.15s hover select)"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  gazeEnabled
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:text-slate-100 hover:border-slate-700'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                Gaze
              </button>

              {cameraActive && (
                <button
                  type="button"
                  onClick={onSwitchCamera}
                  title="Switch between Front and Rear camera"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-sky-300 border border-sky-500/40 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <SwitchCamera className="w-3.5 h-3.5" aria-hidden="true" />
                  {cameraFacing === 'user' ? 'Front' : 'Rear'}
                </button>
              )}

              {layoutMode === 'one-hand-t9' && (
                <button
                  type="button"
                  onClick={onToggleMenu}
                  aria-pressed={menuMode}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    menuMode
                      ? 'bg-violet-500/20 text-violet-300 border-violet-500/50'
                      : 'bg-slate-900 text-slate-300 border-slate-800 hover:text-slate-100 hover:border-slate-700'
                  }`}
                >
                  <Grid className="w-3.5 h-3.5" aria-hidden="true" />
                  Menu
                </button>
              )}

              <button
                type="button"
                onClick={onOpenCalibration}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-slate-300 border border-slate-800 hover:text-slate-100 hover:border-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                Calibrate
              </button>

              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-slate-300 border border-slate-800 hover:text-slate-100 hover:border-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                Settings
              </button>
            </div>
          </div>

          {/* Interactive Phalanx Quick-Tap Strip (mirrors 3D hand + physical HID keys 1-9, Q, 0, W) */}
          <div className="pt-2 border-t border-slate-800/80">
            {layoutMode === 'one-hand-t9' ? (
              <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5" role="group" aria-label="12 phalanx keys P1 to P12">
                {t9Labels.map((lbl, idx) => {
                  const isActive = activeSeg === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onVirtualTap('right', idx)}
                      aria-label={`Phalanx P${idx + 1} ${lbl} (Key ${HID_KEY_LABELS[idx]})`}
                      className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-lg border text-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                        isActive
                          ? 'bg-amber-500 text-slate-950 border-amber-300 font-semibold'
                          : 'bg-[#0A0F1A] text-slate-200 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <span className="text-[11px] font-semibold leading-tight truncate max-w-full">
                        {lbl}
                      </span>
                      <span
                        className={`font-mono-tabular text-[10px] leading-tight mt-0.5 ${
                          isActive ? 'text-slate-900' : 'text-slate-500'
                        }`}
                      >
                        P{idx + 1}·{HID_KEY_LABELS[idx]}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Right hand direct keys">
                  {RIGHT_PHALANX_SPECS.map((spec) => (
                    <button
                      key={spec.id}
                      type="button"
                      onClick={() => onVirtualTap('right', spec.segIndex)}
                      aria-label={`Right hand ${spec.directLabel}`}
                      className="min-w-[30px] px-2 py-1 text-xs font-mono-tabular font-semibold rounded-md bg-[#0A0F1A] border border-slate-800 text-slate-200 hover:border-amber-400 transition-colors cursor-pointer"
                    >
                      {spec.directLabel}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Left hand direct keys">
                  {LEFT_PHALANX_SPECS.map((spec) => {
                    const resolved = resolveDirectButton(spec, leftLayer);
                    const isLayerToggle =
                      (spec.action === 'toggle-rst' && leftLayer === 'rst') ||
                      (spec.action === 'toggle-uvw' && leftLayer === 'uvw') ||
                      (spec.action === 'toggle-xyz' && leftLayer === 'xyz');
                    return (
                      <button
                        key={spec.id}
                        type="button"
                        onClick={() => onVirtualTap('left', spec.segIndex)}
                        aria-label={`Left hand ${resolved.label}`}
                        className={`min-w-[30px] px-2 py-1 text-xs font-mono-tabular font-semibold rounded-md border transition-colors cursor-pointer ${
                          isLayerToggle
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                            : 'bg-[#0A0F1A] border-slate-800 text-slate-200 hover:border-sky-400'
                        }`}
                      >
                        {resolved.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={onVirtualBackspace}
                    aria-label="Backspace"
                    className="px-2.5 py-1 text-xs font-medium rounded-md bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    DEL
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
