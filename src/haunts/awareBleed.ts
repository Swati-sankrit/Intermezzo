/**
 * Awareness ladder: blood-red ink bleeds in from the page margin and fades (Classic 2, Nightmare 1,
 * Too Scary 1 quick). Stylised ink, not gore: two soft washes in the outer 12% of each side, drawn with
 * the theme variable --ink-red. The centre, where the active paragraph sits, stays clear. The stage
 * stylesheet fades the washes in and out (opacity only, so it is also the reduced-motion version).
 */
import { RUNG_EFFECT_MS } from './engine/ghost/rungPlan';
import type { HauntMode, ReturnPlan, ReturnPort, VisualLayer } from './engine/types';

export const id = 'awareBleed';
export const name = 'Ink bleeds in from the margin';
export const modes: readonly HauntMode[] = ['classic', 'nightmare', 'tooScary'];

const FULL_MS = RUNG_EFFECT_MS;
const QUICK_MS = 1200;
let overlay: VisualLayer | null = null;

/** The SVG: two washes with a ragged inner edge. Every x is within 0 to 12 or 88 to 100. */
export function inkMarkup(durationMs: number): string {
  const stop = (offset: number, alpha: number): string =>
    `<stop offset="${offset}" style="stop-color: var(--ink-red); stop-opacity: ${alpha}"/>`;
  return [
    `<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="--ink-ms: ${durationMs}ms">`,
    '<defs>',
    `<linearGradient id="inkL" x1="0" y1="0" x2="1" y2="0">${stop(0, 0.6)}${stop(1, 0)}</linearGradient>`,
    `<linearGradient id="inkR" x1="1" y1="0" x2="0" y2="0">${stop(0, 0.6)}${stop(1, 0)}</linearGradient>`,
    '</defs>',
    '<path d="M0 0 H9 C12 14 6 28 11 44 C12 60 6 76 10 100 H0 Z" fill="url(#inkL)"/>',
    '<path d="M100 0 H91 C88 18 94 34 89 52 C88 68 94 84 90 100 H100 Z" fill="url(#inkR)"/>',
    '</svg>',
  ].join('');
}
export function span(plan: ReturnPlan): { startMs: number; endMs: number } | null {
  if (plan.rung.bleed === 'none') return null;
  return { startMs: 0, endMs: plan.rung.bleed === 'quick' ? QUICK_MS : FULL_MS };
}
export function begin(plan: ReturnPlan, p: ReturnPort): void {
  end();
  overlay = p.visual.createOverlay('ink');
  overlay.setMarkup(inkMarkup(plan.rung.bleed === 'quick' ? QUICK_MS : FULL_MS));
  overlay.setOpacity(1, 0);
}
export function end(): void {
  overlay?.remove();
  overlay = null;
}
