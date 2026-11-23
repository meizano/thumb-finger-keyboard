import * as THREE from 'three';
import { AppScene, LeftLayerMode, TrackingState, TypingMetrics } from '../data/keyboardLayout';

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
  options?: {
    subHint?: string;
    isToggleActive?: boolean;
  },
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const isToggleActive = options?.isToggleActive ?? false;

  // Matte obsidian keycap surface (or illuminated solid accent when toggle is latched ON)
  ctx.fillStyle = isToggleActive ? accentColor : '#131A26';
  ctx.fillRect(0, 0, size, size);

  // Subtle recessed inner dish
  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.44,
    14,
    size * 0.5,
    size * 0.5,
    size * 0.48,
  );
  if (isToggleActive) {
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.25, accentColor);
    grad.addColorStop(1, accentColor);
  } else {
    grad.addColorStop(0, '#1E293B');
    grad.addColorStop(1, '#0F1520');
  }
  ctx.fillStyle = grad;
  drawRoundedRect(ctx, 14, 14, size - 28, size - 28, 36);
  ctx.fill();

  // Crisp finger-group accent rim
  ctx.strokeStyle = isToggleActive ? '#FFFFFF' : accentColor;
  ctx.lineWidth = isToggleActive ? 10 : 8;
  drawRoundedRect(ctx, 18, 18, size - 36, size - 36, 32);
  ctx.stroke();

  // Primary glyph
  ctx.fillStyle = isToggleActive ? '#0B0F17' : '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const isMultiChar = label.length >= 3;
  const isDot = label === '.';
  ctx.font = isMultiChar
    ? '700 66px "JetBrains Mono", monospace'
    : isDot
      ? '700 160px "Outfit", sans-serif'
      : '700 118px "Outfit", sans-serif';
  const yOffset = options?.subHint ? -12 : isDot ? -14 : isMultiChar ? 2 : 4;
  ctx.fillText(label, size / 2, size / 2 + yOffset);

  // Micro sub-hint for dual-layer Left Index keys (e.g., U·X / V·Y / W·Z)
  if (options?.subHint) {
    ctx.fillStyle = isToggleActive ? '#0F172A' : '#94A3B8';
    ctx.font = '600 32px "JetBrains Mono", monospace';
    ctx.fillText(options.subHint, size / 2, size - 54);
  } else if (label === 'SPC' || label === 'A' || label === 'L' || label === '.') {
    // Subtle tactile homing bar on anchor keys
    ctx.fillStyle = isToggleActive ? '#0B0F17' : accentColor;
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

    // Top thin horizontal accent bar
    ctx.fillStyle = options.accentColor;
    drawRoundedRect(ctx, 56, 52, 84, 7, 3.5);
    ctx.fill();

    // Version kicker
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
  const w = 1480;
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
  ctx.fillText('TWO-HAND 24-SEGMENT PHALANX KEYBOARD · FULL A–Z & MIXED REALITY', w / 2, 62);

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
  redraw: (
    hovered: boolean,
    dwellProgress: number,
    overrideLabel?: string,
    activeHighlight?: boolean,
  ) => void;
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

  const redraw = (
    hovered: boolean,
    dwellProgress: number,
    overrideLabel?: string,
    activeHighlight = false,
  ) => {
    const text = overrideLabel ?? label;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = hovered
      ? accentColor
      : activeHighlight
        ? '#132A38'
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
      : activeHighlight || isPrimary
        ? accentColor
        : 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = isPrimary || hovered || activeHighlight ? 4 : 2.5;
    drawRoundedRect(ctx, 8, 8, w - 16, h - 16, 22);
    ctx.stroke();

    ctx.fillStyle = hovered ? '#0B0F17' : activeHighlight ? accentColor : '#F8FAFC';
    ctx.font = '600 34px "Outfit", sans-serif';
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
    leftLayer: LeftLayerMode,
    mixedReality: boolean,
    aiBackendActive?: string | null,
    palmGateHint?: string | null,
  ) => void;
} {
  const w = 1440;
  const h = 660;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;

  const trackingLabels: Record<TrackingState, string> = {
    simulator: 'Dual-Hand 3D Simulator',
    'webxr-hand': 'WebXR Native Hand Tracking Live',
    'webxr-controller': 'WebXR Controller + Simulator',
    'mediapipe-live': 'AI Hand Tracking Live',
    'mediapipe-loading': 'Initializing AI Hand Engine...',
    'mediapipe-fallback': 'Camera Standby · Dual-Hand Simulator',
  };

  const layerLabels: Record<LeftLayerMode, { text: string; color: string }> = {
    rst: { text: 'Ring: R–T (RST Active)', color: '#10B981' },
    uvw: { text: 'Ring: U–W (UVW Active)', color: '#A78BFA' },
    xyz: { text: 'Ring: X–Z (XYZ Active)', color: '#FB7185' },
  };

  const redraw = (
    sceneMode: AppScene,
    trackingState: TrackingState,
    metrics: TypingMetrics,
    tapThresholdMm: number,
    leftLayer: LeftLayerMode,
    mixedReality: boolean,
    aiBackendActive?: string | null,
    palmGateHint?: string | null,
  ) => {
    ctx.clearRect(0, 0, w, h);

    // Console body (slightly more translucent backing feel in Mixed Reality)
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, mixedReality ? 'rgba(13, 20, 34, 0.90)' : '#101726');
    bg.addColorStop(1, mixedReality ? 'rgba(8, 13, 24, 0.92)' : '#0A0F1A');
    ctx.fillStyle = bg;
    drawRoundedRect(ctx, 10, 10, w - 20, h - 20, 28);
    ctx.fill();

    // Frame stroke
    const accent =
      sceneMode === 'tfjs' ? '#A78BFA' : sceneMode === 'ai' ? '#38BDF8' : '#F59E0B';
    ctx.strokeStyle = mixedReality ? 'rgba(56, 189, 248, 0.48)' : 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 10, 10, w - 20, h - 20, 28);
    ctx.stroke();

    // Top bar inside monitor
    ctx.fillStyle = '#141D2F';
    drawRoundedRect(ctx, 26, 26, w - 52, 74, 16);
    ctx.fill();

    const versionTitle =
      sceneMode === 'tfjs'
        ? 'Version 3 · TensorFlow.js HandPose'
        : sceneMode === 'ai'
          ? 'Version 2 · MediaPipe AI'
          : 'Version 1 · Native WebXR';

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = accent;
    ctx.font = '700 28px "Outfit", sans-serif';
    ctx.fillText(`${versionTitle}${mixedReality ? '  ·  Mixed Reality' : ''}`, 52, 63);

    const statusText =
      trackingState === 'mediapipe-live' && aiBackendActive
        ? `${aiBackendActive} Live`
        : trackingLabels[trackingState];
    ctx.textAlign = 'right';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 22px "JetBrains Mono", monospace';
    ctx.fillText(statusText, w - 52, 63);

    // Practice prompt header + Left Hand active layer or Palm Gate status
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748B';
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`Practice Phrase ${metrics.phraseIndex + 1} (Full A–Z · Space)`, 52, 144);

    if (palmGateHint) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#F59E0B';
      ctx.font = '600 22px "JetBrains Mono", monospace';
      ctx.fillText(palmGateHint, w - 52, 144);
    } else {
      const layerInfo = layerLabels[leftLayer];
      ctx.textAlign = 'right';
      ctx.fillStyle = layerInfo.color;
      ctx.font = '600 22px "JetBrains Mono", monospace';
      ctx.fillText(`Left Hand: ${layerInfo.text}`, w - 52, 144);
    }

    // Render target phrase with per-character progress coloring
    const target = metrics.targetPhrase;
    const typed = metrics.typedText;
    ctx.textAlign = 'left';
    ctx.font = '700 46px "JetBrains Mono", monospace';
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
      cursorX += charW + 5;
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
    ctx.font = '600 56px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(
      visibleTyped.length > 0
        ? `${visibleTyped}_`
        : palmGateHint
          ? 'Turn palms UP within elevation range...'
          : 'Tap Left (L–Z) or Right (A–K, SPC)...',
      78,
      354,
    );

    // Bottom metrics strip
    const metricY = 516;
    const cols = [
      { label: 'Speed', value: `${metrics.wpm} WPM` },
      { label: 'Accuracy', value: `${metrics.accuracy}%` },
      { label: 'Last Input', value: metrics.lastPressedId ?? '—' },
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

    // Subtle two-hand phalanx reference legend at very bottom
    ctx.fillStyle = '#64748B';
    ctx.font = '500 19px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      'Left: L–N · O–Q · Ring R–T/U–W/X–Z · Little RST/UVW/XYZ     |     Right: A–C · D–F · G–I · J · K · Space',
      w / 2,
      610,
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
