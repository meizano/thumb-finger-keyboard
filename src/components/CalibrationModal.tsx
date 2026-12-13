import { Download, Trash2, X } from 'lucide-react';
import { OPEN_CLASS, SEGMENT_NAMES } from '../engine/gestureEngine';

interface CalibrationModalProps {
  open: boolean;
  onClose: () => void;
  sampleCount: number;
  classCounts: Record<number, number>;
  useClassifier: boolean;
  onToggleUseClassifier: (enabled: boolean) => void;
  recordingClass: number | null;
  onStartRecordClass: (classIdx: number) => void;
  onTrainDemoDataset: () => void;
  onClearDataset: () => void;
  onExportDataset: () => void;
  cameraActive: boolean;
}

const CALIBRATION_CLASSES: ReadonlyArray<{ idx: number; label: string }> = [
  ...SEGMENT_NAMES.map((name, i) => ({ idx: i, label: name })),
  { idx: OPEN_CLASS, label: 'Open Palm' },
];

export function CalibrationModal({
  open,
  onClose,
  sampleCount,
  classCounts,
  useClassifier,
  onToggleUseClassifier,
  recordingClass,
  onStartRecordClass,
  onTrainDemoDataset,
  onClearDataset,
  onExportDataset,
  cameraActive,
}: CalibrationModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="calibration-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-2xl bg-[#0F1522] border border-slate-800 rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div>
            <h2 id="calibration-title" className="font-display text-base font-semibold text-slate-100">
              Per-User k-NN Gesture Calibration
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              15-feature classifier (12 thumb-to-phalanx distances + 3 hand-local thumb coords) across 13 classes
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calibration modal"
            className="p-2 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Summary & active toggle */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
            <div className="text-xs text-slate-400 font-mono-tabular flex items-center gap-2">
              <span>
                Samples <strong className="text-slate-100">{sampleCount}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Classes <strong className="text-slate-100">{Object.keys(classCounts).length}/13</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>k = 7 (weighted)</span>
            </div>

            <label className="inline-flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={useClassifier}
                disabled={sampleCount === 0}
                onChange={(e) => onToggleUseClassifier(e.target.checked)}
                className="w-4 h-4 accent-amber-500 rounded cursor-pointer disabled:opacity-40"
              />
              <span>Use k-NN Classifier</span>
            </label>
          </div>

          {/* 13 Class capture grid */}
          <div>
            <p className="text-xs text-slate-400 mb-3">
              {cameraActive
                ? 'Hold your thumb on each phalanx and click a class below to capture 25 live frames.'
                : 'Start camera tracking to record live poses, or generate a 13-class synthetic dataset to test k-NN classification immediately.'}
            </p>
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
              {CALIBRATION_CLASSES.map((c) => {
                const count = classCounts[c.idx] || 0;
                const isRec = recordingClass === c.idx;
                return (
                  <button
                    key={c.idx}
                    type="button"
                    onClick={() => onStartRecordClass(c.idx)}
                    className={`px-3 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      isRec
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : count > 0
                          ? 'bg-slate-900 border-emerald-500/40 text-slate-100 hover:border-emerald-400'
                          : 'bg-[#090D16] border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">{c.label}</div>
                    <div className="font-mono-tabular text-[11px] text-slate-400 mt-0.5">
                      {isRec ? 'Capturing...' : `${count} frames`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-800/80">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onTrainDemoDataset}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
              >
                Train Demo Model (325 frames)
              </button>
              <button
                type="button"
                onClick={onExportDataset}
                disabled={sampleCount === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-slate-900 border border-slate-800 text-slate-200 hover:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Export JSON
              </button>
            </div>

            <button
              type="button"
              onClick={onClearDataset}
              disabled={sampleCount === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg text-rose-300 hover:bg-rose-500/10 disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Clear Data
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
