import { Download, RotateCcw, SkipForward } from 'lucide-react';
import type { CaseMode, KeyboardLayoutMode, LeftLayerMode, StackRuntime, TypingMetrics } from '../engine/types';

interface TypingBarProps {
  targetPhrase: string;
  typedText: string;
  pendingChar: string;
  menuMode: boolean;
  lastAction: string;
  layoutMode: KeyboardLayoutMode;
  caseMode: CaseMode;
  leftLayer: LeftLayerMode;
  stack: StackRuntime;
  metrics: TypingMetrics;
  armed: boolean;
  knnActive: boolean;
  onNextPhrase: () => void;
  onResetPhrase: () => void;
  onExportMetrics: () => void;
  onExitMenu: () => void;
}

const STACK_CONTEXT: Record<StackRuntime, string> = {
  three: 'Three.js WebXR Stage',
  aframe: 'A-Frame Entity Volume',
  mindar: 'MindAR Image-Target Anchor',
  arjs: 'AR.js Hiro Fiducial Anchor',
};

export function TypingBar({
  targetPhrase,
  typedText,
  pendingChar,
  menuMode,
  lastAction,
  layoutMode,
  caseMode,
  leftLayer,
  stack,
  metrics,
  armed,
  knnActive,
  onNextPhrase,
  onResetPhrase,
  onExportMetrics,
  onExitMenu,
}: TypingBarProps) {
  const fullTyped = typedText + pendingChar;
  const targetChars = targetPhrase.split('');

  return (
    <section
      aria-label="Typing workspace and evaluation metrics"
      className="fixed top-[68px] left-1/2 -translate-x-1/2 z-10 w-[min(740px,92vw)] bg-[#0F1522]/92 border border-slate-800/90 rounded-xl px-5 py-3.5 shadow-xl"
    >
      {/* Row 1: Target phrase with inline per-character verification */}
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] text-slate-400 flex items-center gap-2 mb-1 truncate">
            <span>{STACK_CONTEXT[stack]}</span>
            <span aria-hidden="true">·</span>
            <span>{layoutMode === 'one-hand-t9' ? `Case ${caseMode}` : `Left Ring ${leftLayer.toUpperCase()}`}</span>
            <span aria-hidden="true">·</span>
            <span>{armed ? 'Palm Armed' : 'Touching'}</span>
            {knnActive && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-400">k-NN Active</span>
              </>
            )}
          </div>
          <p className="font-mono-tabular text-sm leading-snug truncate" aria-label="Target phrase">
            {targetChars.map((ch, idx) => {
              const typedCh = fullTyped[idx];
              let cls = 'text-slate-500';
              if (idx < fullTyped.length) {
                cls =
                  typedCh.toLowerCase() === ch.toLowerCase()
                    ? 'text-emerald-400'
                    : 'text-rose-400 underline decoration-rose-400/70';
              } else if (idx === fullTyped.length) {
                cls = 'text-amber-300 bg-amber-500/15 rounded-xs';
              }
              return (
                <span key={idx} className={cls}>
                  {ch}
                </span>
              );
            })}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onResetPhrase}
            aria-label="Reset current phrase"
            title="Reset phrase"
            className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onNextPhrase}
            aria-label="Next practice phrase"
            title="Next phrase"
            className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onExportMetrics}
            aria-label="Export typing metrics CSV"
            title="Export session CSV"
            className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Row 2: Live typed buffer (or Spatial Menu notification) */}
      <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between gap-3">
        {menuMode ? (
          <div className="flex items-center justify-between w-full gap-3">
            <div className="text-sm text-amber-300 font-medium truncate">
              Spatial Menu Active — tap any finger key or P12 (KBD) to return
              {lastAction ? ` · Last: ${lastAction}` : ''}
            </div>
            <button
              type="button"
              onClick={onExitMenu}
              className="px-3 py-1 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              Return to Keyboard
            </button>
          </div>
        ) : (
          <div
            data-testid="typed-output"
            className="font-mono-tabular text-base text-slate-50 min-h-[24px] flex-1 truncate"
          >
            {typedText || pendingChar ? (
              <>
                <span className="whitespace-pre">{typedText}</span>
                {pendingChar && (
                  <span className="bg-amber-500/25 text-amber-300 px-0.5 rounded-xs border-b-2 border-amber-400">
                    {pendingChar}
                  </span>
                )}
              </>
            ) : (
              <span className="text-slate-500 text-sm">
                Tap a 3D finger key, press keys 1–9 / Q / 0 / W, or start Camera tracking...
              </span>
            )}
            <span aria-hidden="true" className="inline-block w-0.5 h-4 bg-amber-400 ml-0.5 align-middle animate-caret" />
          </div>
        )}
      </div>

      {/* Row 3: Clean unboxed tabular HCI metrics (WPM · TER · KSPC · Accuracy) */}
      <div
        data-testid="metrics-strip"
        className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400 font-mono-tabular"
      >
        <span>
          WPM <strong className="text-slate-100 font-semibold">{metrics.wpm.toFixed(1)}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          TER <strong className="text-slate-100 font-semibold">{metrics.ter.toFixed(1)}%</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          KSPC <strong className="text-slate-100 font-semibold">{metrics.kspc.toFixed(2)}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Acc <strong className="text-slate-100 font-semibold">{metrics.accuracy.toFixed(0)}%</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Keys <strong className="text-slate-100 font-semibold">{metrics.totalKeystrokes}</strong>
        </span>
        {lastAction && !menuMode && (
          <>
            <span aria-hidden="true">·</span>
            <span className="text-amber-300/90 truncate max-w-[140px]">Last: {lastAction}</span>
          </>
        )}
      </div>
    </section>
  );
}
