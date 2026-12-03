import { LINES } from './engine/ghost/ladder';
import type { AudioOut, HauntLevel, StartInfo, VisualLayer, VisualOut } from './engine/types';

export const id = 'candle';
export const name = 'The candle gutters';

/** Glow dim per level: 0 = calm, 1 = darkest allowed. */
const DIM: Record<HauntLevel, number> = { 1: 0.25, 2: 0.5, 3: 0.7 };

/** Gutter depth and dips per second. Level 1 has none; rates stay well under the flash budget. */
const GUTTER: Record<HauntLevel, { depth: number; rate: number }> = {
  1: { depth: 0, rate: 0 },
  2: { depth: 0.15, rate: 0.2 },
  3: { depth: 0.3, rate: 0.5 },
};

let visual: VisualOut | null = null;
let gentleLine: VisualLayer | null = null;
/** The Gentle line fades in slowly; the gate raises it to its floor under reduced motion. */
const LINE_FADE_IN_MS = 1500;

function apply(level: HauntLevel): void {
  if (!visual) return;
  const gutter = GUTTER[level];
  visual.glow.setDim(DIM[level]);
  visual.glow.setGutter(gutter.depth, gutter.rate);
}

export function start(level: HauntLevel, _audio: AudioOut, v: VisualOut, info?: StartInfo): void {
  visual = v;
  apply(level);
  // Gentle: the candle dims only, with one quiet line in the margin (the-watcher). No tracking-triggered scare.
  if (info?.mode === 'gentle') {
    const r = info.regions;
    const wider = r !== undefined && r.left.right - r.left.left > r.right.right - r.right.left ? 'left' : 'right';
    gentleLine = v.createLayer(wider);
    gentleLine.setLine(LINES.gentle);
    gentleLine.setLabel(LINES.gentle);
    gentleLine.setOpacity(1, LINE_FADE_IN_MS);
  }
}

export function setLevel(level: HauntLevel): void {
  apply(level);
}

export function stop(): void {
  gentleLine?.remove();
  gentleLine = null;
  if (visual) {
    visual.glow.setDim(0);
    visual.glow.setGutter(0, 0);
  }
  visual = null;
}
