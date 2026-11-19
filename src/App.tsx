/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { Glasses, Minimize2, Maximize2 } from 'lucide-react';
import { PRACTICE_PHRASES, SceneSnapshot } from './data/keyboardLayout';
import { VRSceneManager } from './engine/vrSceneManager';
import { ControlDock } from './components/ControlDock';
import { LayoutGuideModal } from './components/LayoutGuideModal';

const INITIAL_SNAPSHOT: SceneSnapshot = {
  scene: 'landing',
  inXR: false,
  xrSupported: false,
  trackingState: 'simulator',
  gazeEnabled: false,
  audioEnabled: true,
  tapThresholdMm: 19,
  cameraActive: false,
  cameraFacing: 'user',
  mirrorAIHand: true,
  aiError: null,
  aiLandingPointer: false,
  demoRunning: false,
  cameraPreset: 'ergonomic',
  typing: {
    typedText: '',
    targetPhrase: PRACTICE_PHRASES[0],
    phraseIndex: 0,
    wpm: 0,
    accuracy: 100,
    totalKeystrokes: 0,
    lastPressedId: null,
    closestButtonId: null,
    closestDistanceMm: null,
  },
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const managerRef = useRef<VRSceneManager | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [snapshot, setSnapshot] = useState<SceneSnapshot>(INITIAL_SNAPSHOT);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [previewMinimized, setPreviewMinimized] = useState(false);

  // Mount Three.js + WebXR engine once inside isolated container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const manager = new VRSceneManager(mount, (snap) => {
      setSnapshot(snap);
    });
    managerRef.current = manager;

    return () => {
      manager.dispose();
      managerRef.current = null;
    };
  }, []);

  // Connect MediaPipe 2D skeleton preview canvas whenever visible
  useEffect(() => {
    const mgr = managerRef.current;
    if (!mgr) return;
    if (snapshot.cameraActive && !previewMinimized && previewCanvasRef.current) {
      mgr.mediapipe.setPreviewCanvas(previewCanvasRef.current);
    } else {
      mgr.mediapipe.setPreviewCanvas(null);
    }
  }, [snapshot.cameraActive, previewMinimized]);

  // Global shortcut H to toggle Cinema / Zen HUD visibility
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'h' || e.key === 'H') {
        if (snapshot.scene === 'landing') {
          setDockCollapsed((prev) => !prev);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [snapshot.scene]);

  const showCameraPreview =
    snapshot.cameraActive && (snapshot.scene === 'ai' || snapshot.aiLandingPointer);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0B0F17] text-slate-100">
      {/* Dedicated isolated WebGL canvas mount */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {/* Top Bar (3-Zone Contract: Brand wordmark — 4 concise single-line nav links — 1 primary VR CTA) */}
      <header className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-8 px-6 py-3.5 border-b border-slate-800/80 bg-[#0B0F17]/90">
        {/* Zone 1: Single-element Brand wordmark */}
        <button
          type="button"
          onClick={() => managerRef.current?.setScene('landing')}
          className="font-display text-lg font-bold tracking-tight text-slate-100 hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
        >
          Phalanx VR
        </button>

        {/* Zone 2: 4 clean single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400"
        >
          <button
            type="button"
            onClick={() => managerRef.current?.setScene('landing')}
            className={`transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
              snapshot.scene === 'landing'
                ? 'text-slate-100 border-amber-500'
                : 'border-transparent hover:text-slate-200'
            }`}
          >
            Landing
          </button>
          <button
            type="button"
            onClick={() => managerRef.current?.setScene('native')}
            className={`transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
              snapshot.scene === 'native'
                ? 'text-amber-400 border-amber-500'
                : 'border-transparent hover:text-slate-200'
            }`}
          >
            Native WebXR
          </button>
          <button
            type="button"
            onClick={() => managerRef.current?.setScene('ai')}
            className={`transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
              snapshot.scene === 'ai'
                ? 'text-sky-400 border-sky-500'
                : 'border-transparent hover:text-slate-200'
            }`}
          >
            AI MediaPipe
          </button>
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="border-b-2 border-transparent pb-0.5 hover:text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            Layout Guide
          </button>
        </nav>

        {/* Zone 3: 1 Primary Action (Enter / Exit WebXR VR) */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (snapshot.xrSupported || snapshot.inXR) {
                managerRef.current?.toggleVRSession();
              } else {
                setGuideOpen(true);
              }
            }}
            title={
              snapshot.xrSupported
                ? 'Launch immersive WebXR session'
                : 'WebXR headset not detected in this browser — click for Quest 3 / S25 Edge setup'
            }
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              snapshot.inXR
                ? 'bg-rose-500 text-white hover:bg-rose-400'
                : snapshot.xrSupported
                  ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700'
            }`}
          >
            <Glasses className="h-3.5 w-3.5" />
            <span>
              {snapshot.inXR
                ? 'Exit VR'
                : snapshot.xrSupported
                  ? 'Enter VR'
                  : 'VR Setup'}
            </span>
          </button>
        </div>
      </header>

      {/* Subtle contextual camera fallback banner (only if AI camera error occurred in AI mode) */}
      {snapshot.scene === 'ai' && snapshot.aiError && (
        <div className="fixed top-16 left-1/2 z-20 -translate-x-1/2 max-w-lg rounded-lg border border-slate-700 bg-[#0F1624]/95 px-4 py-2 text-xs text-slate-300 shadow-lg">
          <span className="font-semibold text-sky-400">Camera Standby:</span> {snapshot.aiError}{' '}
          Interactive 3D simulator remains active — click keycaps or press A–K &amp; Space to test.
        </div>
      )}

      {/* Compact corner MediaPipe Skeleton Feed PiP (only when camera is running) */}
      {showCameraPreview && (
        <div className="fixed right-4 bottom-24 z-20 rounded-lg border border-slate-700/80 bg-[#0F1624]/95 overflow-hidden shadow-xl">
          <div className="flex items-center justify-between gap-3 px-2.5 py-1.5 border-b border-slate-800 text-[11px] font-medium text-slate-300">
            <span>MediaPipe Feed</span>
            <button
              type="button"
              onClick={() => setPreviewMinimized((v) => !v)}
              className="text-slate-400 hover:text-white"
              aria-label={previewMinimized ? 'Expand camera preview' : 'Minimize camera preview'}
            >
              {previewMinimized ? (
                <Maximize2 className="h-3 w-3" />
              ) : (
                <Minimize2 className="h-3 w-3" />
              )}
            </button>
          </div>
          {!previewMinimized && (
            <canvas
              ref={previewCanvasRef}
              width={200}
              height={150}
              className="block w-[200px] h-[150px] bg-slate-950"
            />
          )}
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock */}
      <ControlDock
        snapshot={snapshot}
        collapsed={dockCollapsed}
        onToggleCollapsed={() => setDockCollapsed((c) => !c)}
        onSelectScene={(s) => managerRef.current?.setScene(s)}
        onPressButton={(idx) => managerRef.current?.pressButtonSimulated(idx)}
        onBackspace={() => managerRef.current?.handleBackspace()}
        onClear={() => managerRef.current?.clearText()}
        onNextPhrase={() => managerRef.current?.nextPhrase()}
        onToggleDemo={() => managerRef.current?.toggleDemoTyping()}
        onToggleGaze={() => managerRef.current?.setGazeEnabled(!snapshot.gazeEnabled)}
        onToggleAudio={() => managerRef.current?.setAudioEnabled(!snapshot.audioEnabled)}
        onChangeThreshold={(mm) => managerRef.current?.setTapThresholdMm(mm)}
        onSelectCameraPreset={(p) => managerRef.current?.setCameraPreset(p)}
        onToggleCamera={() => managerRef.current?.toggleCamera()}
        onFlipCamera={() => managerRef.current?.flipCameraFacing()}
        onToggleMirror={() => managerRef.current?.toggleMirrorAIHand()}
        onToggleAILandingPointer={() => managerRef.current?.toggleAILandingPointer()}
      />

      {/* 12-Button Phalanx Layout & Hardware Guide Modal */}
      <LayoutGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
