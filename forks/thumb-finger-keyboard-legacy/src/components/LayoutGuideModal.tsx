import { useState } from 'react';
import { X } from 'lucide-react';
import { LEFT_HAND_BUTTONS, RIGHT_HAND_BUTTONS } from '../data/keyboardLayout';

interface LayoutGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function LayoutGuideModal({ open, onClose }: LayoutGuideModalProps) {
  const [activeHand, setActiveHand] = useState<'both' | 'left' | 'right'>('both');

  if (!open) return null;

  const renderTable = (
    title: string,
    subtitle: string,
    buttons: typeof RIGHT_HAND_BUTTONS,
    accentClass: string,
  ) => (
    <div className="mt-5">
      <div className="flex items-baseline justify-between gap-4 mb-2">
        <h3 className={`font-display text-base font-semibold ${accentClass}`}>{title}</h3>
        <span className="text-xs text-slate-400">{subtitle}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="border-b border-slate-800 text-xs text-slate-400">
              <th className="py-2 pr-4 font-medium">Button</th>
              <th className="py-2 pr-4 font-medium">Finger</th>
              <th className="py-2 pr-4 font-medium">Segment</th>
              <th className="py-2 pr-4 font-medium">WebXR Joint Midpoint</th>
              <th className="py-2 font-medium">MediaPipe</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {buttons.map((btn) => (
              <tr key={`${btn.hand}-${btn.id}`} className="hover:bg-slate-800/35 transition-colors">
                <td className="py-2 pr-4 font-mono-tabular font-semibold text-slate-100 whitespace-nowrap">
                  <span
                    className="inline-block h-2 w-2 rounded-xs mr-2.5 align-middle"
                    style={{ backgroundColor: btn.accentColor }}
                  />
                  {btn.label}
                  {btn.subHint ? (
                    <span className="ml-2 text-xs font-normal text-slate-400">
                      ({btn.uvwLabel} / {btn.xyzLabel})
                    </span>
                  ) : null}
                  {btn.action === 'toggle-rst' ? (
                    <span className="ml-2 text-xs font-normal text-emerald-300">Ring → R·S·T</span>
                  ) : null}
                  {btn.action === 'toggle-uvw' ? (
                    <span className="ml-2 text-xs font-normal text-violet-300">Ring → U·V·W</span>
                  ) : null}
                  {btn.action === 'toggle-xyz' ? (
                    <span className="ml-2 text-xs font-normal text-rose-300">Ring → X·Y·Z</span>
                  ) : null}
                </td>
                <td className="py-2 pr-4 text-slate-300">{btn.fingerLabel}</td>
                <td className="py-2 pr-4 text-slate-400">{btn.segmentLabel}</td>
                <td className="py-2 pr-4 font-mono-tabular text-xs text-slate-300">
                  {btn.xrJointA} ↔ {btn.xrJointB}
                </td>
                <td className="py-2 font-mono-tabular text-xs text-slate-400 whitespace-nowrap">
                  #{btn.mpLandmarkA} ↔ #{btn.mpLandmarkB}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060911]/85 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="layout-guide-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[88vh] overflow-y-auto rounded-xl bg-[#0F1624] border border-slate-700/70 p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <h2
              id="layout-guide-title"
              className="font-display text-xl font-semibold text-slate-100"
            >
              24-Button Dual-Hand Phalanx Mapping &amp; Setup
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Right hand covers A–K and Space; left hand covers L–Q, dynamic Ring keys (R–T / U–W / X–Z), and Little finger toggles (RST, UVW, XYZ).
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1 border border-slate-800">
              {(['both', 'left', 'right'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveHand(tab)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                    activeHand === tab
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab === 'both' ? 'Both Hands' : `${tab} Hand`}
                </button>
              ))}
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
        </div>

        {(activeHand === 'both' || activeHand === 'left') &&
          renderTable(
            'Left Hand (L–Q · Ring R–Z · Little RST / UVW / XYZ Toggles)',
            'Tap Little Distal (RST), Intermediate (UVW), or Proximal (XYZ) to switch Left Ring keys',
            LEFT_HAND_BUTTONS,
            'text-sky-400',
          )}

        {(activeHand === 'both' || activeHand === 'right') &&
          renderTable(
            'Right Hand (A–K · Space)',
            'Index tip A sequentially to Little base Space (thumb on right side)',
            RIGHT_HAND_BUTTONS,
            'text-amber-400',
          )}

        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4 pt-5 border-t border-slate-800 text-xs">
          <div className="space-y-1.5">
            <h3 className="font-display text-sm font-semibold text-amber-400">
              Version 1 · Meta Quest 3 (WebXR)
            </h3>
            <p className="text-slate-400 leading-relaxed">
              Native 25-joint <span className="font-mono-tabular">XRHand</span> tracking in VR Studio (<span className="font-mono-tabular">immersive-vr</span>) or color Mixed Reality (<span className="font-mono-tabular">immersive-ar</span>), plus Auto Demo.
            </p>
          </div>
          <div className="space-y-1.5">
            <h3 className="font-display text-sm font-semibold text-sky-400">
              Version 2 · MediaPipe AI
            </h3>
            <p className="text-slate-400 leading-relaxed">
              Local exact-version WASM hand tracking with CPU/GPU delegates, automatic TF.js failover, Mixed Reality passthrough, and Auto Demo.
            </p>
          </div>
          <div className="space-y-1.5">
            <h3 className="font-display text-sm font-semibold text-violet-400">
              Version 3 · TensorFlow.js HandPose
            </h3>
            <p className="text-slate-400 leading-relaxed">
              Pure JS/WebGL HandPose built for Android Chrome (Samsung S25 Edge). Uses Rear Camera by default with automatic Front Camera fallback, Mixed Reality, and Auto Demo.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
