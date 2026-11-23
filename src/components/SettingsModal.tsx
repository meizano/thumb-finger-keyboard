import { RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import {
  ElevationSettings,
  HandOrientationStatus,
  SimulatorPoseAngles,
} from '../data/keyboardLayout';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  elevationSettings: ElevationSettings;
  simPoseAngles: SimulatorPoseAngles;
  leftOrientation: HandOrientationStatus;
  rightOrientation: HandOrientationStatus;
  onChangeElevation: (partial: Partial<ElevationSettings>) => void;
  onResetElevation: () => void;
  onChangeSimPose: (partial: Partial<SimulatorPoseAngles>) => void;
  onResetSimPose: () => void;
}

const SIM_PRESETS: ReadonlyArray<{
  label: string;
  pose: SimulatorPoseAngles;
}> = [
  { label: 'Horizontal 0°', pose: { pitchDeg: 0, yawDeg: 0, rollDeg: 0 } },
  { label: 'Natural +18°', pose: { pitchDeg: 18, yawDeg: 0, rollDeg: 0 } },
  { label: 'Tilt Up +60°', pose: { pitchDeg: 60, yawDeg: 0, rollDeg: 0 } },
  { label: 'Tilt Down -60°', pose: { pitchDeg: -60, yawDeg: 0, rollDeg: 0 } },
  { label: 'Palm Down 180°', pose: { pitchDeg: 0, yawDeg: 0, rollDeg: 180 } },
];

function formatDeg(value: number): string {
  return value > 0 ? `+${value}°` : `${value}°`;
}

export function SettingsModal({
  open,
  onClose,
  elevationSettings,
  simPoseAngles,
  leftOrientation,
  rightOrientation,
  onChangeElevation,
  onResetElevation,
  onChangeSimPose,
  onResetSimPose,
}: SettingsModalProps) {
  if (!open) return null;

  const renderHandCard = (title: string, accentClass: string, status: HandOrientationStatus) => {
    const pitchOut =
      status.pitchDeg < elevationSettings.pitchMinDeg ||
      status.pitchDeg > elevationSettings.pitchMaxDeg;
    const yawOut =
      status.yawDeg < elevationSettings.yawMinDeg || status.yawDeg > elevationSettings.yawMaxDeg;
    const rollOut =
      status.rollDeg < elevationSettings.rollMinDeg ||
      status.rollDeg > elevationSettings.rollMaxDeg;
    const palmBlocked = elevationSettings.requirePalmUp && !status.palmUp;

    return (
      <div className="rounded-lg border border-slate-800 bg-[#0A101B] p-3">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
          <span className={`font-display text-xs font-semibold ${accentClass}`}>{title}</span>
          <span
            className={`font-mono-tabular text-[11px] font-semibold ${
              status.keysVisible ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            {status.keysVisible ? 'Keys Active' : 'Keys Hidden'}
          </span>
        </div>

        <div className="mt-2 grid grid-cols-4 gap-1.5 text-center">
          <div>
            <div className="text-[10px] text-slate-500">X Pitch</div>
            <div
              className={`font-mono-tabular text-xs font-semibold ${
                pitchOut ? 'text-rose-400' : 'text-slate-200'
              }`}
            >
              {formatDeg(status.pitchDeg)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-500">Y Yaw</div>
            <div
              className={`font-mono-tabular text-xs font-semibold ${
                yawOut ? 'text-rose-400' : 'text-slate-200'
              }`}
            >
              {formatDeg(status.yawDeg)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-500">Z Roll</div>
            <div
              className={`font-mono-tabular text-xs font-semibold ${
                rollOut ? 'text-rose-400' : 'text-slate-200'
              }`}
            >
              {formatDeg(status.rollDeg)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-500">Palm</div>
            <div
              className={`text-xs font-semibold ${
                palmBlocked
                  ? 'text-rose-400'
                  : status.palmUp
                    ? 'text-emerald-400'
                    : 'text-slate-400'
              }`}
            >
              {status.palmUp ? 'Up' : 'Down'}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderAxisBlock = (opts: {
    axisTag: string;
    title: string;
    subtitle: string;
    minVal: number;
    maxVal: number;
    minBound: number;
    maxBound: number;
    accentColor: string;
    onMinChange: (v: number) => void;
    onMaxChange: (v: number) => void;
  }) => {
    const span = opts.maxBound - opts.minBound;
    const leftPct = ((opts.minVal - opts.minBound) / span) * 100;
    const widthPct = ((opts.maxVal - opts.minVal) / span) * 100;

    return (
      <div className="rounded-lg border border-slate-800 bg-[#0A101B] p-3 space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <span className="font-mono-tabular text-xs font-semibold text-slate-100">
              {opts.axisTag} · {opts.title}
            </span>
            <p className="text-[11px] text-slate-400 mt-0.5">{opts.subtitle}</p>
          </div>
          <span className="font-mono-tabular text-xs font-semibold text-amber-300 whitespace-nowrap shrink-0">
            {formatDeg(opts.minVal)} to {formatDeg(opts.maxVal)}
          </span>
        </div>

        {/* Visual active angle window */}
        <div className="relative h-1.5 w-full rounded-sm bg-slate-800 overflow-hidden">
          <div
            className="absolute top-0 bottom-0"
            style={{
              left: `${leftPct}%`,
              width: `${Math.max(widthPct, 1)}%`,
              backgroundColor: opts.accentColor,
            }}
          />
          <div
            className="absolute top-0 bottom-0 w-px bg-slate-300/70"
            style={{ left: `${((0 - opts.minBound) / span) * 100}%` }}
            title="0° Horizontal Reference"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Min Limit</span>
              <span className="font-mono-tabular text-slate-200">{formatDeg(opts.minVal)}</span>
            </div>
            <input
              type="range"
              min={opts.minBound}
              max={0}
              step={1}
              value={opts.minVal}
              onChange={(e) => opts.onMinChange(Number(e.target.value))}
              className="studio-range w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Max Limit</span>
              <span className="font-mono-tabular text-slate-200">{formatDeg(opts.maxVal)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={opts.maxBound}
              step={1}
              value={opts.maxVal}
              onChange={(e) => opts.onMaxChange(Number(e.target.value))}
              className="studio-range w-full"
            />
          </div>
        </div>
      </div>
    );
  };

  return (
    <aside
      role="dialog"
      aria-label="Palm-Up Elevation Settings"
      className="fixed top-16 right-4 bottom-24 z-30 flex flex-col w-[min(430px,calc(100vw-2rem))] rounded-xl border border-slate-700/80 bg-[#0F1624] shadow-2xl overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-amber-400 shrink-0" />
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Orientation &amp; Elevation Settings
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors shrink-0"
          aria-label="Close settings"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
        {/* 1. Live Hand Orientation Telemetry */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-300">Live Hand Angles</h3>
            <span className="text-[11px] text-slate-500">0° = Horizontal Palm Up</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {renderHandCard('Left Hand', 'text-sky-400', leftOrientation)}
            {renderHandCard('Right Hand', 'text-amber-400', rightOrientation)}
          </div>
        </section>

        {/* 2. Palm-Up Gate Switch */}
        <section className="rounded-lg border border-slate-800 bg-[#0A101B] p-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-slate-100">Require Palm Facing Up</div>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                Hide all buttons and disable typing whenever a hand faces downward.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={elevationSettings.requirePalmUp}
              onClick={() =>
                onChangeElevation({ requirePalmUp: !elevationSettings.requirePalmUp })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-md border transition-colors ${
                elevationSettings.requirePalmUp
                  ? 'border-amber-400 bg-amber-500'
                  : 'border-slate-700 bg-slate-800'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-sm bg-slate-950 transition-transform ${
                  elevationSettings.requirePalmUp ? 'translate-x-5.5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </section>

        {/* 3. Elevation Bounds per Axis */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-300">
              Active Elevation Range (Per Axis)
            </h3>
            <button
              type="button"
              onClick={onResetElevation}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset ±45°</span>
            </button>
          </div>

          {renderAxisBlock({
            axisTag: 'X-Axis',
            title: 'Pitch (Up / Down)',
            subtitle: '0° horizontal · + up toward face · - down toward floor',
            minVal: elevationSettings.pitchMinDeg,
            maxVal: elevationSettings.pitchMaxDeg,
            minBound: -90,
            maxBound: 90,
            accentColor: '#F59E0B',
            onMinChange: (v) => onChangeElevation({ pitchMinDeg: v }),
            onMaxChange: (v) => onChangeElevation({ pitchMaxDeg: v }),
          })}

          {renderAxisBlock({
            axisTag: 'Y-Axis',
            title: 'Yaw (Left / Right)',
            subtitle: '0° straight ahead · - left · + right relative to view',
            minVal: elevationSettings.yawMinDeg,
            maxVal: elevationSettings.yawMaxDeg,
            minBound: -180,
            maxBound: 180,
            accentColor: '#38BDF8',
            onMinChange: (v) => onChangeElevation({ yawMinDeg: v }),
            onMaxChange: (v) => onChangeElevation({ yawMaxDeg: v }),
          })}

          {renderAxisBlock({
            axisTag: 'Z-Axis',
            title: 'Roll (Palm Sideways Tilt)',
            subtitle: '0° flat palm facing up · ±180° palm facing down',
            minVal: elevationSettings.rollMinDeg,
            maxVal: elevationSettings.rollMaxDeg,
            minBound: -90,
            maxBound: 90,
            accentColor: '#10B981',
            onMinChange: (v) => onChangeElevation({ rollMinDeg: v }),
            onMaxChange: (v) => onChangeElevation({ rollMaxDeg: v }),
          })}
        </section>

        {/* 4. Interactive Simulator Posture Tester */}
        <section className="rounded-lg border border-slate-800 bg-[#0A101B] p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-slate-200">Simulator Hand Angle Tester</h3>
              <p className="text-[11px] text-slate-400">
                Rotate the 3D simulator hands live to test button auto-hide.
              </p>
            </div>
            <button
              type="button"
              onClick={onResetSimPose}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SIM_PRESETS.map((preset) => {
              const isSelected =
                simPoseAngles.pitchDeg === preset.pose.pitchDeg &&
                simPoseAngles.yawDeg === preset.pose.yawDeg &&
                simPoseAngles.rollDeg === preset.pose.rollDeg;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => onChangeSimPose(preset.pose)}
                  className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-2">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Sim X-Pitch (Elevation)</span>
                <span className="font-mono-tabular text-slate-200">
                  {formatDeg(simPoseAngles.pitchDeg)}
                </span>
              </div>
              <input
                type="range"
                min={-90}
                max={90}
                step={1}
                value={simPoseAngles.pitchDeg}
                onChange={(e) => onChangeSimPose({ pitchDeg: Number(e.target.value) })}
                className="studio-range w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Sim Y-Yaw (Heading)</span>
                <span className="font-mono-tabular text-slate-200">
                  {formatDeg(simPoseAngles.yawDeg)}
                </span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={simPoseAngles.yawDeg}
                onChange={(e) => onChangeSimPose({ yawDeg: Number(e.target.value) })}
                className="studio-range w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Sim Z-Roll (Palm Up 0° ↔ Down ±180°)</span>
                <span className="font-mono-tabular text-slate-200">
                  {formatDeg(simPoseAngles.rollDeg)}
                </span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={simPoseAngles.rollDeg}
                onChange={(e) => onChangeSimPose({ rollDeg: Number(e.target.value) })}
                className="studio-range w-full"
              />
            </div>
          </div>
        </section>
      </div>
    </aside>
  );
}
