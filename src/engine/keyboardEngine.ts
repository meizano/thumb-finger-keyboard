import type {
  CaseMode,
  GestureEvent,
  LeftLayerMode,
  MenuItemSpec,
  PhalanxButtonSpec,
  TypingMetrics,
} from './types';

// ---------------------------------------------------------------------------
// 1. One-Handed 12-Key T9 / Multi-Tap Layout (from thumb-finger-typing)
// ---------------------------------------------------------------------------
export const MULTITAP_MAP: ReadonlyArray<ReadonlyArray<string>> = [
  ['.', ',', '?', '!', "'", '-', '1'], // P1 (Index Distal)
  ['a', 'b', 'c', '2'],                // P2 (Index Intermediate)
  ['d', 'e', 'f', '3'],                // P3 (Index Proximal)
  ['g', 'h', 'i', '4'],                // P4 (Middle Distal)
  ['j', 'k', 'l', '5'],                // P5 (Middle Intermediate)
  ['m', 'n', 'o', '6'],                // P6 (Middle Proximal)
  ['p', 'q', 'r', 's', '7'],           // P7 (Ring Distal)
  ['t', 'u', 'v', '8'],                // P8 (Ring Intermediate)
  ['w', 'x', 'y', 'z', '9'],           // P9 (Ring Proximal)
];

export const KEY_BACK = 9;   // P10 (Little Distal)
export const KEY_SPACE = 10; // P11 (Little Intermediate)
export const KEY_SHIFT = 11; // P12 (Little Proximal)

export const CASE_MODES: ReadonlyArray<CaseMode> = ['abc', 'Abc', 'ABC', '123'];

export const MENU_ITEMS: ReadonlyArray<MenuItemSpec> = [
  { id: 'home', shortLabel: 'HOME', label: 'Home' },
  { id: 'chat', shortLabel: 'CHAT', label: 'Chat' },
  { id: 'web', shortLabel: 'WEB', label: 'Browser' },
  { id: 'play', shortLabel: 'PLAY', label: 'Play / Pause' },
  { id: 'vol-up', shortLabel: 'VOL+', label: 'Volume +' },
  { id: 'vol-dn', shortLabel: 'VOL-', label: 'Volume -' },
  { id: 'cam', shortLabel: 'CAM', label: 'Camera' },
  { id: 'notes', shortLabel: 'NOTE', label: 'Notes' },
  { id: 'cfg', shortLabel: 'SET', label: 'Settings' },
  { id: 'back', shortLabel: 'BACK', label: 'Back' },
  { id: 'ok', shortLabel: 'OK', label: 'Confirm' },
  { id: 'kbd', shortLabel: 'KBD', label: 'Keyboard' },
];

export const HID_KEY_LABELS: ReadonlyArray<string> = [
  '1', '2', '3',
  '4', '5', '6',
  '7', '8', '9',
  'Q', '0', 'W',
];

// ---------------------------------------------------------------------------
// 2. Canonical 3D Phalanx Specifications (Right & Left Hands)
// ---------------------------------------------------------------------------
const FINGER_META = [
  { name: 'index' as const, accent: '#F59E0B', hex: 0xf59e0b, lm: [5, 6, 7, 8], xr: ['index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate', 'index-finger-phalanx-distal', 'index-finger-tip'] },
  { name: 'middle' as const, accent: '#38BDF8', hex: 0x38bdf8, lm: [9, 10, 11, 12], xr: ['middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal', 'middle-finger-tip'] },
  { name: 'ring' as const, accent: '#10B981', hex: 0x10b981, lm: [13, 14, 15, 16], xr: ['ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal', 'ring-finger-tip'] },
  { name: 'little' as const, accent: '#A78BFA', hex: 0xa78bfa, lm: [17, 18, 19, 20], xr: ['pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal', 'pinky-finger-tip'] },
];

const SEGMENT_NAMES_ORDER = ['distal', 'intermediate', 'proximal'] as const;

function buildBaseHandButtons(hand: 'right' | 'left'): PhalanxButtonSpec[] {
  const buttons: PhalanxButtonSpec[] = [];
  for (let f = 0; f < 4; f++) {
    const fm = FINGER_META[f];
    for (let segIdx = 0; segIdx < 3; segIdx++) {
      const s = f * 3 + segIdx;
      // segIdx 0 = distal (lm[2]..lm[3]), 1 = intermediate (lm[1]..lm[2]), 2 = proximal (lm[0]..lm[1])
      const aOffset = 2 - segIdx;
      buttons.push({
        id: `${hand === 'right' ? 'R' : 'L'}-P${s + 1}`,
        segIndex: s,
        hand,
        finger: fm.name,
        fingerIndex: f,
        segment: SEGMENT_NAMES_ORDER[segIdx],
        segmentIndex: segIdx,
        mpLandmarkA: fm.lm[aOffset],
        mpLandmarkB: fm.lm[aOffset + 1],
        xrJointA: fm.xr[aOffset],
        xrJointB: fm.xr[aOffset + 1],
        accentColor: fm.accent,
        accentHex: fm.hex,
      });
    }
  }
  return buttons;
}

export const RIGHT_PHALANX_SPECS: ReadonlyArray<PhalanxButtonSpec> = (() => {
  const base = buildBaseHandButtons('right');
  const directDefs: Array<{ label: string; char: string; action: PhalanxButtonSpec['action']; hint?: string }> = [
    { label: 'A', char: 'A', action: 'char' },
    { label: 'B', char: 'B', action: 'char' },
    { label: 'C', char: 'C', action: 'char' },
    { label: 'D', char: 'D', action: 'char' },
    { label: 'E', char: 'E', action: 'char' },
    { label: 'F', char: 'F', action: 'char' },
    { label: 'G', char: 'G', action: 'char' },
    { label: 'H', char: 'H', action: 'char' },
    { label: 'I', char: 'I', action: 'char' },
    { label: 'J', char: 'J', action: 'char' },
    { label: 'K', char: 'K', action: 'char' },
    { label: 'SPC', char: ' ', action: 'space', hint: 'Space' },
  ];
  return base.map((b, i) => ({
    ...b,
    directLabel: directDefs[i].label,
    directChar: directDefs[i].char,
    action: directDefs[i].action,
    subHint: directDefs[i].hint,
  }));
})();

export const LEFT_PHALANX_SPECS: ReadonlyArray<PhalanxButtonSpec> = (() => {
  const base = buildBaseHandButtons('left');
  const directDefs: Array<{
    label: string;
    char: string;
    action: PhalanxButtonSpec['action'];
    uvwLabel?: string;
    uvwChar?: string;
    xyzLabel?: string;
    xyzChar?: string;
    hint?: string;
  }> = [
    { label: 'L', char: 'L', action: 'char' },
    { label: 'M', char: 'M', action: 'char' },
    { label: 'N', char: 'N', action: 'char' },
    { label: 'O', char: 'O', action: 'char' },
    { label: 'P', char: 'P', action: 'char' },
    { label: 'Q', char: 'Q', action: 'char' },
    { label: 'R', char: 'R', action: 'char', uvwLabel: 'U', uvwChar: 'U', xyzLabel: 'X', xyzChar: 'X', hint: 'U·X' },
    { label: 'S', char: 'S', action: 'char', uvwLabel: 'V', uvwChar: 'V', xyzLabel: 'Y', xyzChar: 'Y', hint: 'V·Y' },
    { label: 'T', char: 'T', action: 'char', uvwLabel: 'W', uvwChar: 'W', xyzLabel: 'Z', xyzChar: 'Z', hint: 'W·Z' },
    { label: 'RST', char: '', action: 'toggle-rst', hint: 'Layer 1' },
    { label: 'UVW', char: '', action: 'toggle-uvw', hint: 'Layer 2' },
    { label: 'XYZ', char: '', action: 'toggle-xyz', hint: 'Layer 3' },
  ];
  return base.map((b, i) => ({
    ...b,
    directLabel: directDefs[i].label,
    directChar: directDefs[i].char,
    action: directDefs[i].action,
    uvwLabel: directDefs[i].uvwLabel,
    uvwChar: directDefs[i].uvwChar,
    xyzLabel: directDefs[i].xyzLabel,
    xyzChar: directDefs[i].xyzChar,
    subHint: directDefs[i].hint,
  }));
})();

export function resolveDirectButton(
  spec: PhalanxButtonSpec,
  leftLayer: LeftLayerMode,
): { label: string; char: string } {
  if (spec.hand === 'left') {
    if (leftLayer === 'uvw' && spec.uvwLabel && spec.uvwChar) {
      return { label: spec.uvwLabel, char: spec.uvwChar };
    }
    if (leftLayer === 'xyz' && spec.xyzLabel && spec.xyzChar) {
      return { label: spec.xyzLabel, char: spec.xyzChar };
    }
  }
  return { label: spec.directLabel || spec.id, char: spec.directChar || '' };
}

// ---------------------------------------------------------------------------
// 3. One-Handed T9 Multi-Tap Keyboard State Machine
// ---------------------------------------------------------------------------
export interface PendingMultiTap {
  seg: number;
  idx: number;
  time: number;
}

export class ThumbT9Keyboard {
  multitapMs: number;
  mode: 'type' | 'menu' = 'type';
  text = '';
  caseIdx = 1; // start in 'Abc'
  pending: PendingMultiTap | null = null;
  lastAction = '';
  totalKeystrokes = 0;
  backspaces = 0;
  firstStrokeAt: number | null = null;
  lastStrokeAt: number | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private onChange: (kb: ThumbT9Keyboard) => void;
  private onMenuAction: (item: MenuItemSpec, seg: number) => void;

  constructor(opts: {
    multitapMs?: number;
    onChange?: (kb: ThumbT9Keyboard) => void;
    onMenuAction?: (item: MenuItemSpec, seg: number) => void;
  } = {}) {
    this.multitapMs = opts.multitapMs ?? 900;
    this.onChange = opts.onChange ?? (() => {});
    this.onMenuAction = opts.onMenuAction ?? (() => {});
  }

  get caseName(): CaseMode {
    return CASE_MODES[this.caseIdx];
  }

  label(s: number): string {
    if (this.mode === 'menu') return MENU_ITEMS[s]?.shortLabel ?? `M${s + 1}`;
    if (s === KEY_BACK) return 'DEL';
    if (s === KEY_SPACE) return this.caseName === '123' ? '0' : 'SPC';
    if (s === KEY_SHIFT) return this.caseName;
    if (this.caseName === '123') return String(s + 1);
    const letters = MULTITAP_MAP[s].filter((c) => !/\d/.test(c)).join('');
    return this.caseName === 'abc' ? letters : letters.toUpperCase();
  }

  sublabel(s: number): string {
    if (this.mode === 'menu') return MENU_ITEMS[s]?.label ?? '';
    if (s === KEY_BACK) return 'Hold: Menu';
    if (s === KEY_SPACE) return this.caseName === '123' ? 'Zero' : 'Space';
    if (s === KEY_SHIFT) return 'Hold: Enter';
    return `P${s + 1} · ${HID_KEY_LABELS[s]}`;
  }

  hasLongAction(s: number): boolean {
    return this.mode === 'type' && (s === KEY_BACK || s === KEY_SHIFT);
  }

  handle(ev: GestureEvent, now = Date.now()): void {
    if (ev.type === 'press' && !this.hasLongAction(ev.seg)) {
      this.tap(ev.seg, now);
    } else if (ev.type === 'release' && this.hasLongAction(ev.seg) && !ev.long) {
      this.tap(ev.seg, now);
    } else if (ev.type === 'longpress' && this.hasLongAction(ev.seg)) {
      this.longPress(ev.seg, now);
    }
  }

  tap(s: number, now = Date.now()): void {
    if (s < 0 || s > 11) return;
    if (this.mode === 'menu') {
      this.menuTap(s);
      return;
    }

    if (this.firstStrokeAt === null) this.firstStrokeAt = now;
    this.lastStrokeAt = now;
    this.totalKeystrokes++;

    if (s === KEY_BACK) {
      this.backspaces++;
      if (this.pending) {
        this.pending = null;
      } else {
        this.text = this.text.slice(0, -1);
      }
      this.lastAction = 'Backspace';
      this.clearTimer();
    } else if (s === KEY_SPACE) {
      this.commit();
      this.text += this.caseName === '123' ? '0' : ' ';
      this.lastAction = this.caseName === '123' ? '0' : 'Space';
    } else if (s === KEY_SHIFT) {
      this.commit();
      this.caseIdx = (this.caseIdx + 1) % CASE_MODES.length;
      this.lastAction = `Case: ${this.caseName}`;
    } else if (this.caseName === '123') {
      this.commit();
      this.text += String(s + 1);
      this.lastAction = String(s + 1);
    } else {
      if (this.pending && this.pending.seg === s && now - this.pending.time < this.multitapMs) {
        this.pending.idx = (this.pending.idx + 1) % MULTITAP_MAP[s].length;
        this.pending.time = now;
      } else {
        this.commit();
        this.pending = { seg: s, idx: 0, time: now };
      }
      this.lastAction = this.pendingChar();
      this.clearTimer();
      this.timer = setTimeout(() => {
        this.commit();
        this.emit();
      }, this.multitapMs);
    }

    this.emit();
  }

  longPress(s: number, now = Date.now()): void {
    if (s === KEY_SHIFT) {
      if (this.firstStrokeAt === null) this.firstStrokeAt = now;
      this.lastStrokeAt = now;
      this.totalKeystrokes++;
      this.commit();
      this.text += '\n';
      this.lastAction = 'Enter';
    } else if (s === KEY_BACK) {
      this.commit();
      this.mode = 'menu';
      this.lastAction = 'Menu Opened';
    }
    this.emit();
  }

  menuTap(s: number): void {
    const item = MENU_ITEMS[s];
    if (!item) return;
    if (item.id === 'kbd') {
      this.mode = 'type';
      this.lastAction = 'Keyboard';
    } else {
      this.lastAction = item.label;
      this.onMenuAction(item, s);
    }
    this.emit();
  }

  pendingChar(): string {
    if (!this.pending) return '';
    let c = MULTITAP_MAP[this.pending.seg][this.pending.idx];
    if (this.caseName === 'ABC' || this.caseName === 'Abc') c = c.toUpperCase();
    return c;
  }

  displayText(): string {
    return this.text + this.pendingChar();
  }

  commit(): void {
    if (!this.pending) return;
    const c = this.pendingChar();
    this.text += c;
    this.pending = null;
    this.clearTimer();
    if (this.caseName === 'Abc' && /[a-z]/i.test(c)) this.caseIdx = 0;
    if (this.caseName === 'abc' && /[.!?]/.test(c)) this.caseIdx = 1;
  }

  clearTimer(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  resetSession(): void {
    this.text = '';
    this.pending = null;
    this.caseIdx = 1;
    this.totalKeystrokes = 0;
    this.backspaces = 0;
    this.firstStrokeAt = null;
    this.lastStrokeAt = null;
    this.lastAction = '';
    this.clearTimer();
    this.emit();
  }

  setMode(mode: 'type' | 'menu'): void {
    this.commit();
    this.mode = mode;
    this.lastAction = mode === 'menu' ? 'Menu Opened' : 'Keyboard';
    this.emit();
  }

  emit(): void {
    this.onChange(this);
  }
}

// ---------------------------------------------------------------------------
// 4. Two-Handed Direct A-Z Keyboard State Machine (from thumb-finger-keyboard)
// ---------------------------------------------------------------------------
export class DirectTwoHandKeyboard {
  text = '';
  leftLayer: LeftLayerMode = 'rst';
  totalKeystrokes = 0;
  backspaces = 0;
  firstStrokeAt: number | null = null;
  lastStrokeAt: number | null = null;
  lastAction = '';

  tapSpec(spec: PhalanxButtonSpec, now = Date.now()): void {
    if (this.firstStrokeAt === null) this.firstStrokeAt = now;
    this.lastStrokeAt = now;
    this.totalKeystrokes++;

    if (spec.action === 'toggle-rst') {
      this.leftLayer = 'rst';
      this.lastAction = 'Layer: RST';
      return;
    }
    if (spec.action === 'toggle-uvw') {
      this.leftLayer = 'uvw';
      this.lastAction = 'Layer: UVW';
      return;
    }
    if (spec.action === 'toggle-xyz') {
      this.leftLayer = 'xyz';
      this.lastAction = 'Layer: XYZ';
      return;
    }
    if (spec.action === 'backspace') {
      this.backspaces++;
      this.text = this.text.slice(0, -1);
      this.lastAction = 'Backspace';
      return;
    }
    const { label, char } = resolveDirectButton(spec, this.leftLayer);
    this.text += char;
    this.lastAction = label;
  }

  backspace(now = Date.now()): void {
    if (this.firstStrokeAt === null) this.firstStrokeAt = now;
    this.lastStrokeAt = now;
    this.totalKeystrokes++;
    this.backspaces++;
    this.text = this.text.slice(0, -1);
    this.lastAction = 'Backspace';
  }

  resetSession(): void {
    this.text = '';
    this.leftLayer = 'rst';
    this.totalKeystrokes = 0;
    this.backspaces = 0;
    this.firstStrokeAt = null;
    this.lastStrokeAt = null;
    this.lastAction = '';
  }
}

// ---------------------------------------------------------------------------
// 5. HCI Typing Evaluation Metrics (WPM, TER, KSPC, Accuracy)
// ---------------------------------------------------------------------------
export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

export function computeTypingMetrics(params: {
  targetPhrase: string;
  typedText: string;
  totalKeystrokes: number;
  backspaces: number;
  elapsedMs: number;
  caseInsensitive?: boolean;
}): TypingMetrics {
  const { targetPhrase, typedText, totalKeystrokes, backspaces, elapsedMs, caseInsensitive = true } = params;
  const cleanTyped = typedText.replace(/\n/g, ' ');
  const elapsedSec = Math.max(0, elapsedMs / 1000);
  const minutes = Math.max(elapsedMs / 60000, 1 / 60); // clamp to >= 1s for stability

  const wpm = cleanTyped.length > 0 && elapsedMs > 0
    ? Math.round(((cleanTyped.length / 5) / minutes) * 10) / 10
    : 0;
  const cpm = cleanTyped.length > 0 && elapsedMs > 0
    ? Math.round(cleanTyped.length / minutes)
    : 0;

  // Compare against the prefix of targetPhrase matching typed length (or full phrase if typed >= target)
  const normTarget = caseInsensitive ? targetPhrase.toLowerCase() : targetPhrase;
  const normTyped = caseInsensitive ? cleanTyped.toLowerCase() : cleanTyped;
  const targetSlice = normTyped.length <= normTarget.length
    ? normTarget.slice(0, normTyped.length)
    : normTarget;

  const uncorrectedErrors = normTyped.length > 0 ? levenshteinDistance(targetSlice, normTyped) : 0;
  const correctChars = Math.max(0, normTyped.length - uncorrectedErrors);
  const terDenom = correctChars + uncorrectedErrors + backspaces;
  const ter = terDenom > 0
    ? Math.round(((uncorrectedErrors + backspaces) / terDenom) * 1000) / 10
    : 0;

  const kspc = normTyped.length > 0
    ? Math.round((totalKeystrokes / normTyped.length) * 100) / 100
    : 0;

  const accDenom = Math.max(1, targetSlice.length, normTyped.length);
  const accuracy = normTyped.length > 0
    ? Math.round(Math.max(0, (1 - uncorrectedErrors / accDenom) * 100) * 10) / 10
    : 100;

  return {
    wpm,
    cpm,
    ter,
    kspc,
    accuracy,
    totalKeystrokes,
    backspaces,
    elapsedSec: Math.round(elapsedSec * 10) / 10,
    uncorrectedErrors,
  };
}

/**
 * Generates the exact T9 segment tap sequence needed to type an English phrase in One-Handed T9 mode
 * (used by Auto-Demo so users can watch real thumb-to-phalanx multi-tap typing live in 3D!).
 */
export function phraseToT9Sequence(phrase: string): Array<{ seg: number; waitCommit: boolean }> {
  const seq: Array<{ seg: number; waitCommit: boolean }> = [];
  const lower = phrase.toLowerCase();
  let prevSeg = -1;
  for (let i = 0; i < lower.length; i++) {
    const ch = lower[i];
    if (ch === ' ') {
      seq.push({ seg: KEY_SPACE, waitCommit: false });
      prevSeg = -1;
      continue;
    }
    let foundSeg = -1;
    let tapCount = 0;
    for (let s = 0; s < MULTITAP_MAP.length; s++) {
      const idx = MULTITAP_MAP[s].indexOf(ch);
      if (idx >= 0) {
        foundSeg = s;
        tapCount = idx + 1;
        break;
      }
    }
    if (foundSeg >= 0) {
      // If same segment as previous letter, pause for commit first
      if (foundSeg === prevSeg && seq.length > 0) {
        seq[seq.length - 1].waitCommit = true;
      }
      for (let t = 0; t < tapCount; t++) {
        seq.push({ seg: foundSeg, waitCommit: false });
      }
      prevSeg = foundSeg;
    }
  }
  return seq;
}

export const PRACTICE_PHRASES: ReadonlyArray<string> = [
  'Hello world',
  'Mixed reality typing',
  'One hand text input',
  'Quick brown fox',
  'Spatial hand tracking',
  'Open palm to arm',
];
