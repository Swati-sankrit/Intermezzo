/**
 * Awareness ladder: the page darkens (Classic step 1). Reuses the candle dim through the return port.
 * The dim fades in and out; under reduced motion the gate raises the fade to its slow floor.
 */
import { RUNG_EFFECT_MS } from './engine/ghost/rungPlan';
import type { HauntMode, ReturnPlan, ReturnPort } from './engine/types';

export const id = 'awareDarken';
export const name = 'The page darkens';
export const modes: readonly HauntMode[] = ['classic', 'nightmare', 'tooScary'];

/** Dim amount (0 calm, 1 darkest allowed) and the fade lengths, in ms. */
const DIM = 0.6;
const FADE_IN_MS = 600;
const FADE_OUT_MS = 600;
let port: ReturnPort | null = null;

export function span(plan: ReturnPlan): { startMs: number; endMs: number } | null {
  return plan.rung.darken ? { startMs: 0, endMs: RUNG_EFFECT_MS } : null;
}
export function begin(_plan: ReturnPlan, p: ReturnPort): void {
  end();
  port = p;
  p.visual.glow.setDim(DIM, FADE_IN_MS);
}
export function end(): void {
  port?.visual.glow.setDim(0, FADE_OUT_MS);
  port = null;
}
