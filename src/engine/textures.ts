import * as THREE from 'three';
import { AppScene, TrackingState, TypingMetrics } from '../data/keyboardLayout';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function createKeycapTexture(
  label: string,
  accentColor: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Matte obsidian keycap surface
  ctx.fillStyle = '#131A26';
  ctx.fillRect(0, 0, size, size);

  // Subtle recessed inner dish
  const grad = ctx.createRadialGradient(size * 0.5, size * 0.44, 14, size * 0.5, size * 0.5, size * 0.48);
  grad.addColorStop(0, '#1E293B');
  grad.addColorStop(1, '#0F1520');
  ctx.fillStyle = grad;
  drawRoundedRect(ctx, 14, 14, size - 28, size - 28, 36);
  ctx.fill();

  // Crisp finger-group accent rim
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 8;
  drawRoundedRect(ctx, 18, 18, size - 36, size - 36, 32);
  ctx.stroke();

  // Primary glyph
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const isSpace = label === 'SPC';
  ctx.font = isSpace
    ? '700 72px "JetBrains Mono", monospace'
    : '700 124px "Outfit", sans-serif';
  ctx.fillText(label, size / 2, size / 2 + (isSpace ? 2 : 5));

  // Subtle tactile homing bar for Space & A
  if (isSpace || label === 'A') {
    ctx.fillStyle = accentColor;
    drawRoundedRect(ctx, size * 0.34, size - 44, size * 0.32, 7, 3.5);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface PortalCardOptions {
  versionTag: string;
  title: string;
  subtitle: string;
  devices: string;
  bullets: string[];
  accentColor: string;
  ctaLabel: string;
}

export function createPortalCardCanvas(
  options: PortalCardOptions,
  maxAnisotropy: number,
): {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  redraw: (hovered: boolean, dwellProgress: number) => void;
} {
  const w = 1024;
  const h = 680;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;

  const redraw = (hovered: boolean, dwellProgress: number) => {
    ctx.clearRect(0, 0, w, h);

    // Card base
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, hovered ? '#182234' : '#111827');
    bgGrad.addColorStop(1, hovered ? '#0F172A' : '#0B101B');
    ctx.fillStyle = bgGrad;
    drawRoundedRect(ctx, 16, 16, w - 32, h - 32, 34);
    ctx.fill();

    // Subtle hairline border
    ctx.strokeStyle = hovered ? options.accentColor : 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = hovered ? 6 : 3;
    drawRoundedRect(ctx, 16, 16, w - 32, h - 32, 34);
    ctx.stroke();

    // Top thin horizontal accent bar (symmetric top rule)
    ctx.fillStyle = options.accentColor;
    drawRoundedRect(ctx, 56, 52, 84, 7, 3.5);
    ctx.fill();

    // Version kicker (clean natural text, no pill)
    ctx.fillStyle = options.accentColor;
    ctx.font = '600 28px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(options.versionTag, 56, 78);

    // Title
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 56px "Outfit", sans-serif';
    ctx.fillText(options.title, 56, 126);

    // Subtitle
    ctx.fillStyle = '#94A3B8';
    ctx.font = '400 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(options.subtitle, 56, 200);

    // Divider hairline
    ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.fillRect(56, 258, w - 112, 2);

    // Feature lines
    ctx.font = '500 27px "Plus Jakarta Sans", sans-serif';
    options.bullets.forEach((line, idx) => {
      const y = 290 + idx * 54;
      ctx.fillStyle = options.accentColor;
      ctx.fillText('—', 56, y);
      ctx.fillStyle = '#E2E8F0';
      ctx.fillText(line, 98, y);
    });

    // Hardware target metadata line
    ctx.fillStyle = '#64748B';
    ctx.font = '500 23px "JetBrains Mono", monospace';
    ctx.fillText(options.devices, 56, 480);

    // Action button bar at bottom
    const btnY = 534;
    const btnH = 84;
    const btnW = w - 112;
    ctx.fillStyle = hovered ? options.accentColor : '#1E293B';
    drawRoundedRect(ctx, 56, btnY, btnW, btnH, 18);
    ctx.fill();

    // Dwell fill overlay inside action button when gaze-selecting
    if (dwellProgress > 0.01) {
      ctx.save();
      drawRoundedRect(ctx, 56, btnY, btnW, btnH, 18);
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fillRect(56, btnY, btnW * Math.min(1, dwellProgress), btnH);
      ctx.restore();
    }

    ctx.fillStyle = hovered ? '#0B0F17' : '#F8FAFC';
    ctx.font = '700 30px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      dwellProgress > 0.05 ? `Selecting (${Math.round(dwellProgress * 100)}%)` : options.ctaLabel,
      w / 2,
      btnY + btnH / 2,
    );

    texture.needsUpdate = true;
  };

  redraw(false, 0);
  return { canvas, texture, redraw };
}

export function createLandingHeaderTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1400;
  const h = 280;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#F59E0B';
  ctx.font = '600 26px "JetBrains Mono", monospace';
  ctx.fillText('TWELVE-BUTTON RIGHT-HAND PHALANX KEYBOARD', w / 2, 62);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 72px "Outfit", sans-serif';
  ctx.fillText('Phalanx VR Testbed', w / 2, 138);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '400 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Select a tracking mode with Gaze Dwell, VR Controller, Native Hand, AI Hand, or Click', w / 2, 214);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createSpatialButtonCanvas(
  label: string,
  accentColor: string,
  maxAnisotropy: number,
  isPrimary = false,
): {
  texture: THREE.CanvasTexture;
  redraw: (hovered: boolean, dwellProgress: number, overrideLabel?: string) => void;
} {
  const w = 420;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;

  const redraw = (hovered: boolean, dwellProgress: number, overrideLabel?: string) => {
    const text = overrideLabel ?? label;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = hovered
      ? accentColor
      : isPrimary
        ? '#1A2438'
        : '#111827';
    drawRoundedRect(ctx, 8, 8, w - 16, h - 16, 22);
    ctx.fill();

    if (dwellProgress > 0.01) {
      ctx.save();
      drawRoundedRect(ctx, 8, 8, w - 16, h - 16, 22);
      ctx.clip();
      ctx.fillStyle = hovered ? 'rgba(255,255,255,0.28)' : 'rgba(245,158,11,0.32)';
      ctx.fillRect(8, 8, (w - 16) * Math.min(1, dwellProgress), h - 16);
      ctx.restore();
    }

    ctx.strokeStyle = hovered
      ? '#FFFFFF'
      : isPrimary
        ? accentColor
        : 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = isPrimary || hovered ? 4 : 2.5;
    drawRoundedRect(ctx, 8, 8, w - 16, h - 16, 22);
    ctx.stroke();

    ctx.fillStyle = hovered ? '#0B0F17' : '#F8FAFC';
    ctx.font = '600 36px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 1);

    texture.needsUpdate = true;
  };

  redraw(false, 0);
  return { texture, redraw };
}

export function createTypingConsoleCanvas(maxAnisotropy: number): {
  texture: THREE.CanvasTexture;
  redraw: (
    sceneMode: AppScene,
    trackingState: TrackingState,
    metrics: TypingMetrics,
    tapThresholdMm: number,
  ) => void;
} {
  const w = 1440;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;

  const trackingLabels: Record<TrackingState, string> = {
    simulator: 'Interactive 3D Hand Simulator',
    'webxr-hand': 'WebXR Native Hand Tracking Live',
    'webxr-controller': 'WebXR Controller + Simulator',
    'mediapipe-live': 'MediaPipe AI Hand Tracking Live',
    'mediapipe-loading': 'Initializing MediaPipe Hand Model...',
    'mediapipe-fallback': 'Camera Standby · Interactive Simulator Active',
  };

  const redraw = (
    sceneMode: AppScene,
    trackingState: TrackingState,
    metrics: TypingMetrics,
    tapThresholdMm: number,
  ) => {
    ctx.clearRect(0, 0, w, h);

    // Console body
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#101726');
    bg.addColorStop(1, '#0A0F1A');
    ctx.fillStyle = bg;
    drawRoundedRect(ctx, 10, 10, w - 20, h - 20, 28);
    ctx.fill();

    // Frame stroke
    const accent = sceneMode === 'ai' ? '#38BDF8' : '#F59E0B';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 10, 10, w - 20, h - 20, 28);
    ctx.stroke();

    // Top bar inside monitor
    ctx.fillStyle = '#141D2F';
    drawRoundedRect(ctx, 26, 26, w - 52, 74, 16);
    ctx.fill();

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = accent;
    ctx.font = '700 28px "Outfit", sans-serif';
    ctx.fillText(
      sceneMode === 'ai'
        ? 'Version 2 · MediaPipe AI Hand Tracking'
        : 'Version 1 · Native WebXR Hand Tracking',
      52,
      63,
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 23px "JetBrains Mono", monospace';
    ctx.fillText(trackingLabels[trackingState], w - 52, 63);

    // Practice prompt area
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748B';
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`Practice Phrase ${metrics.phraseIndex + 1} (A–K + Space)`, 52, 146);

    // Render target phrase with per-character progress coloring
    const target = metrics.targetPhrase;
    const typed = metrics.typedText;
    ctx.font = '700 48px "JetBrains Mono", monospace';
    let cursorX = 52;
    const targetY = 204;
    for (let i = 0; i < target.length; i++) {
      const ch = target[i];
      const displayCh = ch === ' ' ? '␣' : ch;
      if (i < typed.length) {
        ctx.fillStyle = typed[i] === ch ? '#10B981' : '#F43F5E';
      } else if (i === typed.length) {
        ctx.fillStyle = accent;
      } else {
        ctx.fillStyle = '#64748B';
      }
      ctx.fillText(displayCh, cursorX, targetY);
      const charW = ctx.measureText(displayCh).width;
      if (i === typed.length) {
        ctx.fillStyle = accent;
        ctx.fillRect(cursorX, targetY + 30, charW, 5);
      }
      cursorX += charW + 6;
    }

    // Main typed text field
    ctx.fillStyle = '#070B12';
    drawRoundedRect(ctx, 48, 266, w - 96, 174, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, 48, 266, w - 96, 174, 18);
    ctx.stroke();

    const visibleTyped = typed.length > 26 ? typed.slice(-26) : typed;
    ctx.fillStyle = visibleTyped.length > 0 ? '#F8FAFC' : '#475569';
    ctx.font = '600 58px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(
      visibleTyped.length > 0 ? `${visibleTyped}_` : 'Tap finger segments A–K or Space...',
      78,
      354,
    );

    // Bottom metrics strip (clean unboxed text with subtle dividers)
    const metricY = 516;
    const cols = [
      { label: 'Speed', value: `${metrics.wpm} WPM` },
      { label: 'Accuracy', value: `${metrics.accuracy}%` },
      { label: 'Last Button', value: metrics.lastPressedId ?? '—' },
      {
        label: 'Thumb Proximity',
        value:
          metrics.closestButtonId && metrics.closestDistanceMm !== null
            ? `${metrics.closestButtonId} · ${metrics.closestDistanceMm} mm`
            : `Threshold ${tapThresholdMm} mm`,
      },
    ];

    const colW = (w - 96) / cols.length;
    cols.forEach((col, i) => {
      const x = 52 + i * colW;
      if (i > 0) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
        ctx.fillRect(x - 18, metricY - 36, 2, 74);
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = '#64748B';
      ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(col.label, x, metricY - 18);

      ctx.fillStyle = i === 2 && metrics.lastPressedId ? accent : '#F1F5F9';
      ctx.font = '700 32px "JetBrains Mono", monospace';
      ctx.fillText(col.value, x, metricY + 22);
    });

    // Subtle phalanx reference legend at very bottom
    ctx.fillStyle = '#64748B';
    ctx.font = '500 20px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      'Index: A B C   ·   Middle: D E F   ·   Ring: G H I   ·   Little: J K Space',
      w / 2,
      596,
    );

    texture.needsUpdate = true;
  };

  return { texture, redraw };
}

export function createFloorGridTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0D131E';
  ctx.fillRect(0, 0, size, size);

  // Subtle calibration grid lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1.5;
  const step = size / 16;
  for (let i = 0; i <= 16; i++) {
    const pos = i * step;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();
  }

  // Concentric studio lab calibration rings
  const cx = size / 2;
  const cy = size / 2;
  [120, 240, 360, 470].forEach((radius, idx) => {
    ctx.strokeStyle = idx === 0 ? 'rgba(245, 158, 11, 0.24)' : 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = idx === 0 ? 3 : 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Crosshair ticks
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 480, cy);
  ctx.lineTo(cx + 480, cy);
  ctx.moveTo(cx, cy - 480);
  ctx.lineTo(cx, cy + 480);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}
