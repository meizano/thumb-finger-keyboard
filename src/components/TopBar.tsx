import { Camera, CameraOff, Glasses } from 'lucide-react';
import type { StackRuntime } from '../engine/types';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  stack: StackRuntime;
  onSelectStack: (stack: StackRuntime) => void;
  cameraActive: boolean;
  cameraLoading: boolean;
  xrSupported: boolean;
  inXR: boolean;
  onToggleCamera: () => void;
  onToggleXR: () => void;
}

const STACK_TABS: ReadonlyArray<{ id: StackRuntime; label: string }> = [
  { id: 'three', label: 'Three.js XR' },
  { id: 'aframe', label: 'A-Frame' },
  { id: 'mindar', label: 'MindAR' },
  { id: 'arjs', label: 'AR.js' },
];

export function TopBar({
  stack,
  onSelectStack,
  cameraActive,
  cameraLoading,
  xrSupported,
  inXR,
  onToggleCamera,
  onToggleXR,
}: TopBarProps) {
  const showXRPrimary = xrSupported && (stack === 'three' || stack === 'aframe');

  return (
    <header className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-8 px-6 h-14 bg-[#0B0F17]/92 border-b border-slate-800/80">
      {/* Zone 1: Single-line Brand Wordmark */}
      <span className="font-display text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
        PhalanxXR
      </span>

      {/* Zone 2: 4 Clean Single-Line Stack Runtime Links */}
      <nav aria-label="AR and XR stack runtime" className="flex items-center gap-5 overflow-x-auto">
        {STACK_TABS.map((tab) => {
          const active = stack === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectStack(tab.id)}
              aria-pressed={active}
              className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-sm ${
                active ? 'text-slate-50' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-400"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Primary Action (+ conditional PWA install button when supported) */}
      <div className="flex items-center gap-2 shrink-0">
        <PWAInstallButton />
        {showXRPrimary ? (
          <button
            type="button"
            onClick={onToggleXR}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <Glasses className="w-3.5 h-3.5" aria-hidden="true" />
            {inXR ? 'Exit XR' : 'Enter XR'}
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCamera}
            disabled={cameraLoading}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:opacity-60 ${
              cameraActive
                ? 'bg-slate-800 text-slate-100 border border-slate-700 hover:bg-slate-700'
                : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
            }`}
          >
            {cameraActive ? (
              <CameraOff className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {cameraLoading ? 'Starting...' : cameraActive ? 'Stop Camera' : 'Start Camera'}
          </button>
        )}
      </div>
    </header>
  );
}
