import * as THREE from 'three';

export type XRConsoleAction = 'reset' | 'next' | 'toggle-layout' | 'toggle-demo' | 'toggle-mr' | 'exit-xr';

export interface XRConsoleDisplayState {
  targetPhrase: string;
  typedText: string;
  pendingChar: string;
  wpm: number;
  ter: number;
  accuracy: number;
  layoutLabel: string;
  mrActive: boolean;
  demoRunning: boolean;
}

interface SpatialButtonDef {
  action: XRConsoleAction;
  label: string;
  x: number;
  w: number;
  accent?: boolean;
}

const CONSOLE_BUTTONS: ReadonlyArray<SpatialButtonDef> = [
  { action: 'reset', label: 'Reset', x: -0.22, w: 0.088 },
  { action: 'next', label: 'Next', x: -0.125, w: 0.088 },
  { action: 'toggle-layout', label: '1H / 2H', x: -0.025, w: 0.098 },
  { action: 'toggle-demo', label: 'Demo', x: 0.075, w: 0.088 },
  { action: 'toggle-mr', label: 'MR', x: 0.165, w: 0.078 },
  { action: 'exit-xr', label: 'Exit XR', x: 0.245, w: 0.074, accent: true },
];

/**
 * Floating 3D Spatial Typing Console visible inside immersive WebXR (VR & MR) sessions
 * on Meta Quest 2 / Quest 3 headsets where 2D DOM overlays are not displayed.
 * Supports VR controller ray select, gaze dwell (1.15s), and physical fingertip poke.
 */
export class XRConsole3D {
  readonly group = new THREE.Group();
  readonly hitMeshes: THREE.Mesh[] = [];

  private readonly displayCanvas: HTMLCanvasElement;
  private readonly displayCtx: CanvasRenderingContext2D;
  private readonly displayTex: THREE.CanvasTexture;
  private readonly buttonMats = new Map<XRConsoleAction, THREE.MeshStandardMaterial>();
  private lastSignature = '';

  constructor(maxAnisotropy = 4) {
    this.group.name = 'xr-spatial-console';
    this.group.position.set(0, 1.38, -0.62);
    this.group.visible = false;

    // Backing slate bezel frame
    const frameGeo = new THREE.BoxGeometry(0.62, 0.27, 0.012);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x0f1522,
      roughness: 0.55,
      metalness: 0.25,
    });
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.position.z = -0.008;
    this.group.add(frame);

    // High-DPI dynamic CanvasTexture display screen
    this.displayCanvas = document.createElement('canvas');
    this.displayCanvas.width = 1024;
    this.displayCanvas.height = 360;
    this.displayCtx = this.displayCanvas.getContext('2d')!;
    this.displayTex = new THREE.CanvasTexture(this.displayCanvas);
    this.displayTex.colorSpace = THREE.SRGBColorSpace;
    this.displayTex.anisotropy = maxAnisotropy;

    const screenGeo = new THREE.PlaneGeometry(0.58, 0.19);
    const screenMat = new THREE.MeshBasicMaterial({ map: this.displayTex });
    const screen = new THREE.Mesh(screenGeo, screenMat);
    screen.position.set(0, 0.025, 0.001);
    this.group.add(screen);

    // 3D interactive action buttons along the bottom rail of the console
    for (const def of CONSOLE_BUTTONS) {
      const btnCanvas = document.createElement('canvas');
      btnCanvas.width = 256;
      btnCanvas.height = 96;
      const bctx = btnCanvas.getContext('2d')!;
      bctx.fillStyle = def.accent ? '#F59E0B' : '#1E293B';
      bctx.fillRect(0, 0, 256, 96);
      bctx.strokeStyle = def.accent ? '#FDE68A' : '#475569';
      bctx.lineWidth = 6;
      bctx.strokeRect(4, 4, 248, 88);
      bctx.fillStyle = def.accent ? '#090D16' : '#F8FAFC';
      bctx.font = '700 36px "Plus Jakarta Sans", system-ui, sans-serif';
      bctx.textAlign = 'center';
      bctx.textBaseline = 'middle';
      bctx.fillText(def.label, 128, 50);

      const tex = new THREE.CanvasTexture(btnCanvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAnisotropy;

      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.4,
        metalness: 0.15,
        emissive: new THREE.Color(0x000000),
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(def.w, 0.042, 0.01), mat);
      mesh.position.set(def.x, -0.098, 0.003);
      mesh.userData = { xrAction: def.action };
      this.group.add(mesh);
      this.hitMeshes.push(mesh);
      this.buttonMats.set(def.action, mat);
    }

    this.updateDisplay({
      targetPhrase: 'Hello world',
      typedText: '',
      pendingChar: '',
      wpm: 0,
      ter: 0,
      accuracy: 100,
      layoutLabel: '1-Hand T9',
      mrActive: false,
      demoRunning: false,
    });
  }

  setHoveredAction(action: XRConsoleAction | null): void {
    this.buttonMats.forEach((mat, key) => {
      mat.emissive.setHex(key === action ? 0x334155 : 0x000000);
    });
  }

  updateDisplay(state: XRConsoleDisplayState): void {
    const sig = `${state.targetPhrase}|${state.typedText}|${state.pendingChar}|${state.wpm.toFixed(1)}|${state.ter.toFixed(1)}|${state.layoutLabel}|${state.mrActive}|${state.demoRunning}`;
    if (sig === this.lastSignature) return;
    this.lastSignature = sig;

    const ctx = this.displayCtx;
    const w = this.displayCanvas.width;
    const h = this.displayCanvas.height;

    ctx.fillStyle = '#090D16';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    // Header row
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      `PhalanxXR · ${state.layoutLabel} · ${state.mrActive ? 'MR Passthrough' : 'VR Stage'}${state.demoRunning ? ' · Demo' : ''}`,
      32,
      26,
    );

    // Target phrase
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 34px "JetBrains Mono", monospace';
    ctx.fillText(state.targetPhrase.slice(0, 44), 32, 82);

    // Typed buffer box
    ctx.fillStyle = '#111827';
    ctx.fillRect(28, 146, w - 56, 108);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.strokeRect(28, 146, w - 56, 108);

    const displayBuf = (state.typedText + state.pendingChar).slice(-36);
    ctx.fillStyle = displayBuf ? '#F8FAFC' : '#64748B';
    ctx.font = '700 44px "JetBrains Mono", monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText(displayBuf ? `${displayBuf}_` : 'Tap finger phalanges with thumb...', 46, 200);

    // Bottom metrics row
    ctx.fillStyle = '#F59E0B';
    ctx.font = '600 26px "JetBrains Mono", monospace';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(
      `WPM ${state.wpm.toFixed(1)}   ·   TER ${state.ter.toFixed(1)}%   ·   Acc ${state.accuracy.toFixed(0)}%`,
      32,
      318,
    );

    this.displayTex.needsUpdate = true;
  }

  dispose(): void {
    this.displayTex.dispose();
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });
  }
}
