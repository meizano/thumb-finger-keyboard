import { useState } from 'react';
import { Check, Copy, Download, Volume2, VolumeX, X } from 'lucide-react';
import { HID_KEY_LABELS, MULTITAP_MAP } from '../engine/keyboardEngine';
import type { CameraPreset, EngineOptions } from '../engine/types';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  engineOpts: EngineOptions;
  onUpdateEngineOpts: (patch: Partial<EngineOptions>) => void;
  multitapMs: number;
  onChangeMultitapMs: (ms: number) => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  onSelectCameraPreset: (preset: CameraPreset) => void;
  mmposeUrl: string;
  mmposeConnected: boolean;
  mmposeError: string | null;
  onConnectMMPose: (url: string) => void;
  onDisconnectMMPose: () => void;
  onInjectSampleMMPose: () => void;
}

type SettingsTab = 'keymap' | 'stacks' | 'bridge' | 'quest';

const QUEST_BUILD_CMD = `./scripts/build-quest-apk.sh && adb install -r release/PhalanxXR-quest-release.apk`;

const AFRAME_SNIPPET = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>PhalanxXR — A-Frame + OpenXR Hand Tracking</title>
    <script src="https://aframe.io/releases/1.6.0/aframe.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/mind-ar@1.2.5/dist/mindar-image-aframe.prod.js"></script>
  </head>
  <body>
    <a-scene xr-mode-ui="XRMode: ar" webxr="optionalFeatures: hand-tracking, local-floor">
      <a-entity id="rightHand" hand-tracking-controls="hand: right; modelStyle: mesh"></a-entity>
      <a-entity id="leftHand" hand-tracking-controls="hand: left; modelStyle: mesh"></a-entity>
      <a-entity position="0 1.45 -0.65">
        <a-plane width="0.58" height="0.22" color="#0F1522" opacity="0.92"></a-plane>
        <a-text value="PhalanxXR — P1..P12 Ready" align="center" width="0.9" position="0 0.02 0.01" color="#F8FAFC"></a-text>
      </a-entity>
    </a-scene>
  </body>
</html>`;

export function SettingsModal({
  open,
  onClose,
  engineOpts,
  onUpdateEngineOpts,
  multitapMs,
  onChangeMultitapMs,
  audioEnabled,
  onToggleAudio,
  onSelectCameraPreset,
  mmposeUrl,
  mmposeConnected,
  mmposeError,
  onConnectMMPose,
  onDisconnectMMPose,
  onInjectSampleMMPose,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>('keymap');
  const [wsInput, setWsInput] = useState(mmposeUrl);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopyAFrame = () => {
    navigator.clipboard?.writeText(AFRAME_SNIPPET).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadAFrame = () => {
    const blob = new Blob([AFRAME_SNIPPET], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'phalanx-xr-aframe.html';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-2xl max-h-[86vh] flex flex-col bg-[#0F1522] border border-slate-800 rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 shrink-0">
          <h2 id="settings-title" className="font-display text-base font-semibold text-slate-100">
            Keymap, Tuning &amp; AR/XR Bridges
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings modal"
            className="p-2 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Clean segmented tab strip */}
        <div className="px-6 pt-3 pb-2 border-b border-slate-800/80 flex items-center gap-2 shrink-0">
          {(
            [
              ['keymap', 'Keymap & Tuning'],
              ['stacks', 'A-Frame / MindAR / AR.js'],
              ['bridge', 'MMPose & OpenXR Bridge'],
              ['quest', 'Quest 2/3 APK'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              aria-pressed={tab === id}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                tab === id
                  ? 'bg-slate-800 text-amber-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-sm">
          {tab === 'keymap' && (
            <>
              <div>
                <h3 className="font-display text-xs font-semibold text-slate-300 mb-2">
                  One-Handed 12-Phalanx Keymap &amp; sEMG BLE HID Contract
                </h3>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {Array.from({ length: 12 }).map((_, i) => {
                    const chars =
                      i < 9
                        ? MULTITAP_MAP[i].join('')
                        : i === 9
                          ? 'DEL (Hold: Menu)'
                          : i === 10
                            ? 'SPACE / 0'
                            : 'CASE (Hold: Enter)';
                    return (
                      <div
                        key={i}
                        className="p-2.5 rounded-lg bg-[#090D16] border border-slate-800/90"
                      >
                        <div className="flex items-center justify-between font-mono-tabular text-[11px] text-slate-400">
                          <span>P{i + 1}</span>
                          <span className="text-amber-400">Key {HID_KEY_LABELS[i]}</span>
                        </div>
                        <div className="text-xs font-semibold text-slate-100 mt-1 truncate">
                          {chars}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-800/80">
                <label className="block">
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Touch threshold (norm)</span>
                    <span className="font-mono-tabular text-amber-300">
                      {engineOpts.touchThreshold.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.12}
                    max={0.34}
                    step={0.01}
                    value={engineOpts.touchThreshold}
                    onChange={(e) =>
                      onUpdateEngineOpts({ touchThreshold: parseFloat(e.target.value) })
                    }
                    className="w-full accent-amber-500"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Release hysteresis</span>
                    <span className="font-mono-tabular text-amber-300">
                      {engineOpts.releaseThreshold.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.24}
                    max={0.50}
                    step={0.01}
                    value={engineOpts.releaseThreshold}
                    onChange={(e) =>
                      onUpdateEngineOpts({ releaseThreshold: parseFloat(e.target.value) })
                    }
                    className="w-full accent-amber-500"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Stable frames before tap</span>
                    <span className="font-mono-tabular text-amber-300">
                      {engineOpts.stableFrames} frames
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={6}
                    step={1}
                    value={engineOpts.stableFrames}
                    onChange={(e) =>
                      onUpdateEngineOpts({ stableFrames: parseInt(e.target.value, 10) })
                    }
                    className="w-full accent-amber-500"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Multi-tap commit timeout</span>
                    <span className="font-mono-tabular text-amber-300">{multitapMs} ms</span>
                  </div>
                  <input
                    type="range"
                    min={450}
                    max={1500}
                    step={50}
                    value={multitapMs}
                    onChange={(e) => onChangeMultitapMs(parseInt(e.target.value, 10))}
                    className="w-full accent-amber-500"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800/80">
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-200">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={engineOpts.requireOpenPalm}
                      onChange={(e) =>
                        onUpdateEngineOpts({ requireOpenPalm: e.target.checked })
                      }
                      className="accent-amber-500"
                    />
                    <span>Require open palm to re-arm</span>
                  </label>

                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={engineOpts.requirePalmUp}
                      onChange={(e) =>
                        onUpdateEngineOpts({ requirePalmUp: e.target.checked })
                      }
                      className="accent-amber-500"
                    />
                    <span>Gate typing to palm-facing</span>
                  </label>
                </div>

                <button
                  type="button"
                  onClick={onToggleAudio}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 border border-slate-800 text-slate-200 hover:border-slate-700 cursor-pointer"
                >
                  {audioEnabled ? (
                    <Volume2 className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  )}
                  {audioEnabled ? 'Audio On' : 'Audio Muted'}
                </button>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <span className="text-xs text-slate-400 mr-1">Camera view:</span>
                {(
                  [
                    ['ergonomic', 'Ergonomic'],
                    ['palmar', 'Palmar Close-Up'],
                    ['ar-desk', 'AR Desk Overview'],
                  ] as const
                ).map(([preset, label]) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onSelectCameraPreset(preset)}
                    className="px-2.5 py-1 text-xs font-medium rounded-md bg-slate-900 border border-slate-800 text-slate-300 hover:text-slate-100 hover:border-slate-600 cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}

          {tab === 'stacks' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Printable AR.js Hiro Marker */}
                <div className="p-4 rounded-lg bg-[#090D16] border border-slate-800 flex flex-col items-center">
                  <div className="text-xs font-semibold text-slate-200 mb-2">
                    AR.js Hiro Fiducial Marker
                  </div>
                  <svg
                    viewBox="0 0 120 120"
                    className="w-28 h-28 rounded-sm bg-white p-1.5"
                    aria-label="AR.js Hiro fiducial marker pattern"
                  >
                    <rect x="6" y="6" width="108" height="108" fill="#09090B" />
                    <rect x="26" y="26" width="68" height="68" fill="#FFFFFF" />
                    <text
                      x="60"
                      y="68"
                      textAnchor="middle"
                      fill="#09090B"
                      fontSize="22"
                      fontWeight="800"
                      fontFamily="sans-serif"
                    >
                      HIRO
                    </text>
                  </svg>
                  <p className="text-[11px] text-slate-400 text-center mt-2">
                    Use in AR.js mode to anchor the 3D phalanx keyboard over a desk marker.
                  </p>
                </div>

                {/* MindAR Optical Image Target */}
                <div className="p-4 rounded-lg bg-[#090D16] border border-slate-800 flex flex-col items-center">
                  <div className="text-xs font-semibold text-slate-200 mb-2">
                    MindAR Optical NFT Target
                  </div>
                  <svg
                    viewBox="0 0 120 120"
                    className="w-28 h-28 rounded-sm bg-[#0F172A] border border-amber-500/50"
                    aria-label="MindAR optical image target pattern"
                  >
                    <circle cx="60" cy="60" r="38" fill="none" stroke="#38BDF8" strokeWidth="1.5" />
                    <circle cx="60" cy="60" r="22" fill="none" stroke="#38BDF8" strokeWidth="1.5" />
                    <polygon points="60,20 94,86 26,82" fill="none" stroke="#F8FAFC" strokeWidth="2" />
                    <circle cx="60" cy="20" r="3.5" fill="#F59E0B" />
                    <circle cx="94" cy="86" r="3.5" fill="#F59E0B" />
                    <circle cx="26" cy="82" r="3.5" fill="#F59E0B" />
                    <circle cx="60" cy="60" r="3.5" fill="#F59E0B" />
                  </svg>
                  <p className="text-[11px] text-slate-400 text-center mt-2">
                    High-feature asymmetric target for MindAR natural feature tracking.
                  </p>
                </div>
              </div>

              {/* Standalone A-Frame + MindAR + OpenXR Hand Tracking HTML Exporter */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-display text-xs font-semibold text-slate-200">
                    Standalone A-Frame + OpenXR / MindAR Scene Export
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyAFrame}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
                    >
                      {copied ? (
                        <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3 h-3" aria-hidden="true" />
                      )}
                      {copied ? 'Copied' : 'Copy HTML'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadAFrame}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer"
                    >
                      <Download className="w-3 h-3" aria-hidden="true" />
                      Download
                    </button>
                  </div>
                </div>
                <pre className="p-3 rounded-lg bg-[#090D16] border border-slate-800 text-[11px] font-mono-tabular text-slate-300 overflow-x-auto leading-relaxed">
                  {AFRAME_SNIPPET}
                </pre>
              </div>
            </div>
          )}

          {tab === 'bridge' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-xs font-semibold text-slate-200 mb-1">
                  MMPose RTMPose-Hand WebSocket Stream
                </h3>
                <p className="text-xs text-slate-400 mb-3">
                  Stream 21-keypoint 3D/2D hand arrays from a local MMPose Python server as JSON:{' '}
                  <code className="text-amber-300">{`{"hand":"right","keypoints":[[x,y,z],...]}`}</code>
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={wsInput}
                    onChange={(e) => setWsInput(e.target.value)}
                    aria-label="MMPose WebSocket URL"
                    placeholder="ws://localhost:8765"
                    className="flex-1 px-3 py-2 text-xs font-mono-tabular rounded-lg bg-[#090D16] border border-slate-800 text-slate-100 focus:outline-none focus:border-amber-400"
                  />
                  {mmposeConnected ? (
                    <button
                      type="button"
                      onClick={onDisconnectMMPose}
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-800 text-slate-100 hover:bg-slate-700 cursor-pointer"
                    >
                      Disconnect
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onConnectMMPose(wsInput)}
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer"
                    >
                      Connect
                    </button>
                  )}
                </div>
                {mmposeError && (
                  <p className="text-xs text-rose-400 mt-2">{mmposeError}</p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-400">
                  Test the MMPose parser without a live Python server:
                </div>
                <button
                  type="button"
                  onClick={onInjectSampleMMPose}
                  className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-800 text-amber-300 hover:bg-slate-700 cursor-pointer"
                >
                  Inject Sample MMPose Frame
                </button>
              </div>

              <div className="p-3.5 rounded-lg bg-[#090D16] border border-slate-800 text-xs text-slate-300 space-y-1.5">
                <div className="font-semibold text-slate-100">Console &amp; sEMG Integration API</div>
                <div className="font-mono-tabular text-[11px] text-slate-400">
                  window.phalanxXR.injectMMPose(keypoints21, &apos;right&apos;)
                </div>
                <div className="font-mono-tabular text-[11px] text-slate-400">
                  window.phalanxXR.simulateTap(0..11) · HID keys: 1–9, Q (P10), 0 (P11), W (P12)
                </div>
              </div>
            </div>
          )}

          {tab === 'quest' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-xs font-semibold text-slate-200 mb-1">
                  Meta Quest 2 &amp; Quest 3 Release APK Sideload
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  The workspace includes a complete Horizon OS Android project (<code className="text-amber-300">android-quest/</code>)
                  configured for <code className="text-slate-200">quest2|quest3|quest3s</code> with hand-tracking, WebGL3, and offline bundled assets.
                </p>
              </div>

              <div className="p-3.5 rounded-lg bg-[#090D16] border border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100">
                    1. Local Build &amp; ADB Sideload (JDK 17 + Android SDK)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(QUEST_BUILD_CMD).catch(() => {});
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3 h-3" aria-hidden="true" />
                    )}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="text-[11px] font-mono-tabular text-amber-300 overflow-x-auto">
                  {QUEST_BUILD_CMD}
                </pre>
              </div>

              <div className="p-3.5 rounded-lg bg-[#090D16] border border-slate-800 text-xs text-slate-300 space-y-1.5">
                <div className="font-semibold text-slate-100">
                  2. Cloud Build via GitHub Actions (No Local Android Studio Required)
                </div>
                <p className="text-slate-400 leading-relaxed">
                  Push the project to GitHub and run the <code className="text-slate-200">Build Meta Quest 2 &amp; 3 Release APK</code> workflow
                  under <strong>Actions</strong> to download the signed <code className="text-amber-300">PhalanxXR-quest-release.apk</code> artifact for SideQuest or ADB.
                </p>
              </div>

              <div className="p-3.5 rounded-lg bg-[#090D16] border border-slate-800 text-xs text-slate-300 space-y-1.5">
                <div className="font-semibold text-slate-100">
                  3. Direct Quest Browser Install (Native OpenXR Hand Tracking + Passthrough)
                </div>
                <p className="text-slate-400 leading-relaxed">
                  Open PhalanxXR in <strong>Meta Quest Browser</strong> on Quest 2 or 3, install as a standalone app from the address bar, and tap <strong>Enter XR</strong> for live OpenXR hand tracking.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
