/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { Glasses, Minimize2, Maximize2 } from 'lucide-react';
import {
  DEFAULT_ELEVATION_SETTINGS,
  DEFAULT_SIM_POSE_ANGLES,
  PRACTICE_PHRASES,
  SceneSnapshot,
} from './data/keyboardLayout';
import { VRSceneManager } from './engine/vrSceneManager';
import { ControlDock } from './components/ControlDock';
import { LayoutGuideModal } from './components/LayoutGuideModal';
import { SettingsModal } from './components/SettingsModal';

const INITIAL_SNAPSHOT: SceneSnapshot = {
  scene: 'landing',
  inXR: false,
  xrSupported: false,
  arSupported: false,
  mixedReality: false,
  leftLayer: 'rst',
  trackingState: 'simulator',
  gazeEnabled: false,
  audioEnabled: true,
  tapThresholdMm: 19,
  cameraActive: false,
  cameraFacing: 'user',
  mirrorAIHand: true,
  aiEnginePreference: 'auto',
  aiBackendActive: null,
  aiError: null,
  aiLandingPointer: false,
  demoRunning: false,
  cameraPreset: 'ergonomic',
  elevationSettings: { ...DEFAULT_ELEVATION_SETTINGS },
  simPoseAngles: { ...DEFAULT_SIM_POSE_ANGLES },
  rightOrientation: {
    pitchDeg: DEFAULT_SIM_POSE_ANGLES.pitchDeg,
    yawDeg: DEFAULT_SIM_POSE_ANGLES.yawDeg,
    rollDeg: DEFAULT_SIM_POSE_ANGLES.rollDeg,
    palmUp: true,
    keysVisible: true,
  },
  leftOrientation: {
    pitchDeg: DEFAULT_SIM_POSE_ANGLES.pitchDeg,
    yawDeg: DEFAULT_SIM_POSE_ANGLES.yawDeg,
    rollDeg: DEFAULT_SIM_POSE_ANGLES.rollDeg,
    palmUp: true,
    keysVisible: true,
  },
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
  const passthroughVideoRef = useRef<HTMLVideoElement | null>(null);
  const standaloneMrStreamRef = useRef<MediaStream | null>(null);

  const [snapshot, setSnapshot] = useState<SceneSnapshot>(INITIAL_SNAPSHOT);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [previewMinimized, setPreviewMinimized] = useState(false);
  const [mrStreamActive, setMrStreamActive] = useState(false);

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

  // Manage live browser camera passthrough video behind the transparent WebGL canvas in Mixed Reality mode
  useEffect(() => {
    const videoEl = passthroughVideoRef.current;
    const mgr = managerRef.current;
    let cancelled = false;

    const stopStandalone = () => {
      if (standaloneMrStreamRef.current) {
        standaloneMrStreamRef.current.getTracks().forEach((t) => t.stop());
        standaloneMrStreamRef.current = null;
      }
    };

    if (!snapshot.mixedReality || snapshot.inXR) {
      stopStandalone();
      if (videoEl) videoEl.srcObject = null;
      setMrStreamActive(false);
      return;
    }

    const bindStream = async () => {
      // Reuse MediaPipe's camera stream if already running so we never double-open camera hardware
      const shared = mgr?.mediapipe.getStream();
      if (shared && videoEl) {
        stopStandalone();
        videoEl.srcObject = shared;
        await videoEl.play().catch(() => {});
        if (!cancelled) setMrStreamActive(true);
        return;
      }

      // Otherwise request a lightweight passthrough camera feed for S25 Edge / PC MR preview
      if (!navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) setMrStreamActive(false);
        return;
      }
      try {
        let stream: MediaStream;
        const preferredFacing = snapshot.scene === 'tfjs' ? 'environment' : snapshot.cameraFacing;
        if (preferredFacing === 'environment') {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: false,
              video: {
                facingMode: { exact: 'environment' },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
            });
          } catch {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: false,
              video: {
                facingMode: { ideal: 'user' },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
            });
          }
        } else {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              facingMode: { ideal: preferredFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          });
        }
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        standaloneMrStreamRef.current = stream;
        if (videoEl) {
          videoEl.srcObject = stream;
          await videoEl.play().catch(() => {});
        }
        setMrStreamActive(true);
      } catch {
        if (!cancelled) setMrStreamActive(false);
      }
    };

    bindStream();

    return () => {
      cancelled = true;
      stopStandalone();
    };
  }, [snapshot.mixedReality, snapshot.inXR, snapshot.cameraActive, snapshot.cameraFacing, snapshot.scene]);

  // Global shortcut H to toggle HUD on Landing page
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === 'h' || e.key === 'H') && snapshot.scene === 'landing') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [snapshot.scene]);

  const isCameraWorkspace = snapshot.scene === 'ai' || snapshot.scene === 'tfjs';
  const showCameraPreview =
    snapshot.cameraActive &&
    !snapshot.mixedReality &&
    (isCameraWorkspace || snapshot.aiLandingPointer);

  const anyXRSupported = snapshot.xrSupported || snapshot.arSupported;

  return (
    <div
      className="relative h-full w-full overflow-hidden text-slate-100"
      style={{
        backgroundColor: snapshot.mixedReality ? '#080D16' : '#0B0F17',
      }}
    >
      {/* Mixed Reality Live Camera Passthrough Layer (behind transparent WebGL canvas outside headset) */}
      {snapshot.mixedReality && !snapshot.inXR && (
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
          <video
            ref={passthroughVideoRef}
            playsInline
            muted
            className={`h-full w-full object-cover transition-opacity duration-200 ${
              mrStreamActive ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              transform: snapshot.mirrorAIHand && snapshot.cameraFacing === 'user' ? 'scaleX(-1)' : undefined,
            }}
          />
          {/* Subtle architectural passthrough grid fallback if desktop/sandbox has no webcam */}
          {!mrStreamActive && (
            <div
              className="absolute inset-0"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 50% 45%, rgba(16, 185, 129, 0.12), rgba(8, 13, 22, 0.96) 72%), linear-gradient(rgba(148, 163, 184, 0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(148, 163, 184, 0.08) 1px, transparent 1px)',
                backgroundSize: '100% 100%, 44px 44px, 44px 44px',
              }}
            />
          )}
        </div>
      )}

      {/* Dedicated isolated WebGL canvas mount (transparent when Mixed Reality is On) */}
      <div ref={canvasMountRef} className="absolute inset-0 z-10 h-full w-full" />

      {/* Top Bar (3-Zone Contract: Brand wordmark — 4 concise single-line nav links — 1 primary XR CTA) */}
      <header className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-8 px-6 py-3.5 border-b border-slate-800/80 bg-[#0B0F17]/90">
        <button
          type="button"
          onClick={() => managerRef.current?.setScene('landing')}
          className="font-display text-lg font-bold tracking-tight text-slate-100 hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
        >
          Phalanx VR
        </button>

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
            WebXR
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
            MediaPipe
          </button>
          <button
            type="button"
            onClick={() => managerRef.current?.setScene('tfjs')}
            className={`transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
              snapshot.scene === 'tfjs'
                ? 'text-violet-400 border-violet-500'
                : 'border-transparent hover:text-slate-200'
            }`}
          >
            TF.js
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            className={`transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
              settingsOpen
                ? 'text-amber-400 border-amber-500'
                : 'border-transparent hover:text-slate-200'
            }`}
          >
            Settings
          </button>
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="border-b-2 border-transparent pb-0.5 hover:text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            Guide
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (anyXRSupported || snapshot.inXR) {
                managerRef.current?.toggleVRSession();
              } else {
                setGuideOpen(true);
              }
            }}
            title={
              anyXRSupported
                ? snapshot.mixedReality && snapshot.arSupported
                  ? 'Launch WebXR Mixed Reality Passthrough (immersive-ar)'
                  : 'Launch WebXR Virtual Reality (immersive-vr)'
                : 'WebXR headset not detected — click for Quest 3 / S25 Edge setup'
            }
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              snapshot.inXR
                ? 'bg-rose-500 text-white hover:bg-rose-400'
                : anyXRSupported
                  ? snapshot.mixedReality
                    ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700'
            }`}
          >
            <Glasses className="h-3.5 w-3.5" />
            <span>
              {snapshot.inXR
                ? 'Exit XR'
                : anyXRSupported
                  ? snapshot.mixedReality && snapshot.arSupported
                    ? 'Enter MR'
                    : 'Enter VR'
                  : 'XR Setup'}
            </span>
          </button>
        </div>
      </header>

      {/* Subtle contextual camera standby banner */}
      {isCameraWorkspace && snapshot.aiError && (
        <div className="fixed top-16 left-1/2 z-20 -translate-x-1/2 max-w-2xl rounded-lg border border-slate-700 bg-[#0F1624]/95 px-4 py-2 text-xs text-slate-300 shadow-lg flex flex-wrap items-center gap-2">
          <span>
            <span className="font-semibold text-sky-400">Camera Standby:</span> {snapshot.aiError}{' '}
            Dual-hand 3D simulator remains active.
          </span>
          {snapshot.aiEnginePreference !== 'tfjs' && (
            <button
              type="button"
              onClick={() => {
                managerRef.current?.setAIEnginePreference('tfjs', false);
                managerRef.current?.startCamera();
              }}
              className="rounded-md bg-violet-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-violet-400 transition-colors whitespace-nowrap shrink-0"
            >
              Switch to TF.js Engine
            </button>
          )}
        </div>
      )}

      {/* Compact corner AI Skeleton Feed PiP (hidden when MR full-screen passthrough is already shown) */}
      {showCameraPreview && (
        <div className="fixed right-4 bottom-24 z-20 rounded-lg border border-slate-700/80 bg-[#0F1624]/95 overflow-hidden shadow-xl">
          <div className="flex items-center justify-between gap-3 px-2.5 py-1.5 border-b border-slate-800 text-[11px] font-medium text-slate-300">
            <span>{snapshot.aiBackendActive ?? 'AI Vision Feed'}</span>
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
        onPressButton={(hand, idx) => managerRef.current?.pressButtonSimulated(hand, idx)}
        onBackspace={() => managerRef.current?.handleBackspace()}
        onClear={() => managerRef.current?.clearText()}
        onNextPhrase={() => managerRef.current?.nextPhrase()}
        onToggleDemo={() => managerRef.current?.toggleDemoTyping()}
        onToggleGaze={() => managerRef.current?.setGazeEnabled(!snapshot.gazeEnabled)}
        onToggleMixedReality={() => managerRef.current?.setMixedReality(!snapshot.mixedReality)}
        onToggleAudio={() => managerRef.current?.setAudioEnabled(!snapshot.audioEnabled)}
        onChangeThreshold={(mm) => managerRef.current?.setTapThresholdMm(mm)}
        onSelectCameraPreset={(p) => managerRef.current?.setCameraPreset(p)}
        onToggleCamera={() => managerRef.current?.toggleCamera()}
        onFlipCamera={() => managerRef.current?.flipCameraFacing()}
        onToggleMirror={() => managerRef.current?.toggleMirrorAIHand()}
        onCycleAIEngine={() => managerRef.current?.cycleAIEngine()}
        onToggleAILandingPointer={() => managerRef.current?.toggleAILandingPointer()}
        settingsOpen={settingsOpen}
        onOpenSettings={() => setSettingsOpen((v) => !v)}
      />

      {/* Orientation & 3-Axis Elevation Settings Panel */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        elevationSettings={snapshot.elevationSettings}
        simPoseAngles={snapshot.simPoseAngles}
        leftOrientation={snapshot.leftOrientation}
        rightOrientation={snapshot.rightOrientation}
        onChangeElevation={(partial) => managerRef.current?.setElevationSettings(partial)}
        onResetElevation={() => managerRef.current?.resetElevationSettings()}
        onChangeSimPose={(partial) => managerRef.current?.setSimulatorPoseAngles(partial)}
        onResetSimPose={() => managerRef.current?.resetSimulatorPoseAngles()}
      />

      {/* 24-Button Dual-Hand Layout & Hardware Guide Modal */}
      <LayoutGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
