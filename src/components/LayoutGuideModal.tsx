import { X } from 'lucide-react';
import { FINGER_BUTTONS } from '../data/keyboardLayout';

interface LayoutGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function LayoutGuideModal({ open, onClose }: LayoutGuideModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060911]/85 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="layout-guide-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] overflow-y-auto rounded-xl bg-[#0F1624] border border-slate-700/70 p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <h2
              id="layout-guide-title"
              className="font-display text-xl font-semibold text-slate-100"
            >
              12-Button Right-Hand Phalanx Mapping
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Four non-thumb fingers with three phalanges each, positioned at exact anatomical joint midpoints.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors shrink-0"
            aria-label="Close layout guide"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Button</th>
                <th className="py-2.5 pr-4 font-medium">Finger</th>
                <th className="py-2.5 pr-4 font-medium">Segment</th>
                <th className="py-2.5 pr-4 font-medium">WebXR Joint Midpoint</th>
                <th className="py-2.5 font-medium">MediaPipe Landmarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {FINGER_BUTTONS.map((btn) => (
                <tr key={btn.id} className="hover:bg-slate-800/35 transition-colors">
                  <td className="py-2.5 pr-4 font-mono-tabular font-semibold text-slate-100">
                    <span
                      className="inline-block h-2 w-2 rounded-xs mr-2.5 align-middle"
                      style={{ backgroundColor: btn.accentColor }}
                    />
                    {btn.label}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-300">{btn.fingerLabel}</td>
                  <td className="py-2.5 pr-4 text-slate-400">{btn.segmentLabel}</td>
                  <td className="py-2.5 pr-4 font-mono-tabular text-xs text-slate-300">
                    {btn.xrJointA} ↔ {btn.xrJointB}
                  </td>
                  <td className="py-2.5 font-mono-tabular text-xs text-slate-400">
                    #{btn.mpLandmarkA} ↔ #{btn.mpLandmarkB}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4 pt-5 border-t border-slate-800 text-xs">
          <div className="space-y-1.5">
            <h3 className="font-display text-sm font-semibold text-amber-400">
              Meta Quest 3
            </h3>
            <p className="text-slate-400 leading-relaxed">
              Open in Quest Browser and click Enter VR. Select Version 1 via Gaze dwell, Touch controllers, or direct hand poke/pinch. Tap right-hand phalanx segments with your right thumb or left index finger.
            </p>
          </div>
          <div className="space-y-1.5">
            <h3 className="font-display text-sm font-semibold text-sky-400">
              Samsung S25 Edge
            </h3>
            <p className="text-slate-400 leading-relaxed">
              Launch Version 2 (AI Vision) for MediaPipe 3D hand tracking using the front or rear camera. Toggle Gaze Dwell to test hands-free selection of VR landing cards and console buttons.
            </p>
          </div>
          <div className="space-y-1.5">
            <h3 className="font-display text-sm font-semibold text-emerald-400">
              Legion 5 PC (RTX 3060)
            </h3>
            <p className="text-slate-400 leading-relaxed">
              Test via webcam in Version 2, connect Quest 3 via Link/Air Link for WebXR, or press physical keys A–K, Space, and Backspace (or click 3D keycaps) to test thumb kinematics.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
