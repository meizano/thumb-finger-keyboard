import * as THREE from 'three';

const keycapCache = new Map<string, THREE.CanvasTexture>();

export interface KeycapTextureOpts {
  label: string;
  sublabel?: string;
  accentColor: string;
  state: 'idle' | 'hover' | 'pressed' | 'active-layer';
  maxAnisotropy?: number;
}

/**
 * Generates and caches sharp, high-contrast procedural CanvasTextures for 3D phalanx keycaps.
 * Zero runtime allocations once warmed.
 */
export function getKeycapTexture(opts: KeycapTextureOpts): THREE.CanvasTexture {
  const key = `${opts.label}|${opts.sublabel ?? ''}|${opts.accentColor}|${opts.state}`;
  const cached = keycapCache.get(key);
  if (cached) return cached;

  const w = 220;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Background fill by interaction state
  if (opts.state === 'pressed') {
    ctx.fillStyle = opts.accentColor;
  } else if (opts.state === 'active-layer') {
    ctx.fillStyle = '#1E293B';
  } else if (opts.state === 'hover') {
    ctx.fillStyle = '#1C2536';
  } else {
    ctx.fillStyle = '#111827';
  }
  ctx.fillRect(0, 0, w, h);

  // Crisp inner inset border
  const pad = 12;
  ctx.strokeStyle =
    opts.state === 'pressed'
      ? '#FFFFFF'
      : opts.state === 'hover' || opts.state === 'active-layer'
        ? opts.accentColor
        : 'rgba(148, 163, 184, 0.38)';
  ctx.lineWidth = opts.state === 'pressed' || opts.state === 'hover' ? 8 : 5;
  ctx.beginPath();
  ctx.roundRect(pad, pad, w - pad * 2, h - pad * 2, 24);
  ctx.stroke();

  // Top accent bar inside keycap
  if (opts.state !== 'pressed') {
    ctx.fillStyle = opts.accentColor;
    ctx.beginPath();
    ctx.roundRect(w * 0.26, 26, w * 0.48, 9, 4.5);
    ctx.fill();
  }

  // Primary label
  const textColor = opts.state === 'pressed' ? '#090D16' : '#F8FAFC';
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const len = opts.label.length;
  const fontSize = len <= 1 ? 102 : len <= 2 ? 78 : len <= 3 ? 60 : len <= 4 ? 46 : 38;
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.fillText(opts.label, w / 2, opts.sublabel ? h * 0.48 : h * 0.54);

  // Optional crisp sublabel (P-index / HID hint / toggle hint)
  if (opts.sublabel) {
    ctx.fillStyle = opts.state === 'pressed' ? 'rgba(9, 13, 22, 0.78)' : '#94A3B8';
    ctx.font = '600 24px "JetBrains Mono", monospace';
    ctx.fillText(opts.sublabel, w / 2, h * 0.79);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = opts.maxAnisotropy ?? 4;
  tex.needsUpdate = true;
  keycapCache.set(key, tex);
  return tex;
}

/**
 * Generates an authentic AR.js Hiro fiducial marker texture (black frame + HIRO glyph).
 */
export function createHiroMarkerTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // White paper card margin
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, size, size);

  // Thick black fiducial square border
  const margin = 36;
  ctx.fillStyle = '#09090B';
  ctx.fillRect(margin, margin, size - margin * 2, size - margin * 2);

  // Inner white field
  const inner = 124;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(inner, inner, size - inner * 2, size - inner * 2);

  // Classic HIRO bold mark
  ctx.fillStyle = '#09090B';
  ctx.font = '800 96px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HIRO', size / 2, size / 2 + 4);

  // Subtle corner registration marks
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 4;
  const c = 18;
  const l = 28;
  const corners = [
    [c, c, 1, 1],
    [size - c, c, -1, 1],
    [c, size - c, 1, -1],
    [size - c, size - c, -1, -1],
  ];
  for (const [x, y, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(x, y + dy * l);
    ctx.lineTo(x, y);
    ctx.lineTo(x + dx * l, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a high-feature-density MindAR optical image-target anchor card texture.
 */
export function createMindARTargetTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, size, size);

  // High-contrast asymmetric geometric feature pattern for natural feature tracking
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
  ctx.lineWidth = 5;
  ctx.strokeRect(24, 24, size - 48, size - 48);

  // Concentric calibration rings
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.lineWidth = 3;
  for (const r of [64, 116, 168]) {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Asymmetric triangle + constellation keypoints (typical MindAR NFT feature points)
  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(size * 0.5, 92);
  ctx.lineTo(size * 0.78, size * 0.72);
  ctx.lineTo(size * 0.22, size * 0.68);
  ctx.closePath();
  ctx.stroke();

  const pts = [
    [110, 120], [390, 115], [140, 390], [380, 360],
    [256, 92], [400, 240], [116, 250], [256, 256],
    [195, 185], [315, 195], [210, 320], [310, 310],
  ];
  for (const [px, py] of pts) {
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(px, py, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, 16, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '700 28px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('MINDAR · NFT ANCHOR', size / 2, size - 44);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft radial contact shadow disc texture for grounding objects on the stage.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.25)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a subtle radial lab studio floor grid texture.
 */
export function createStudioFloorTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0D1320';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1.5;
  const step = 64;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Subtle crosshairs at intersections
  ctx.fillStyle = 'rgba(245, 158, 11, 0.28)';
  for (let x = 0; x <= size; x += step * 2) {
    for (let y = 0; y <= size; y += step * 2) {
      ctx.fillRect(x - 2, y - 2, 4, 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function disposeKeycapTextureCache(): void {
  keycapCache.forEach((tex) => tex.dispose());
  keycapCache.clear();
}
