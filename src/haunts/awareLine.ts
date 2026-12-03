/**
 * Awareness ladder: the margin line of a rung. Cormorant Garamond in the warm paper colour with a faint
 * blood-red glow, beside the column or in a band at the top edge, never over the active paragraph. It
 * fades in and out (stage stylesheet). A Behind You rung draws its own caption, so no margin line there.
 */
import { RUNG_EFFECT_MS } from './engine/ghost/rungPlan';
import type { HauntMode, ReturnPlan, ReturnPort, VisualLayer } from './engine/types';

export const id = 'awareLine';
export const name = 'A line in the margin';
export const modes: readonly HauntMode[] = ['classic', 'nightmare', 'tooScary'];

let overlay: VisualLayer | null = null;

export function span(plan: ReturnPlan): { startMs: number; endMs: number } | null {
  const { line, behindYou } = plan.rung;
  return line !== null && behindYou === 'none' ? { startMs: 0, endMs: RUNG_EFFECT_MS } : null;
}
export function begin(plan: ReturnPlan, p: ReturnPort): void {
  end();
  const line = plan.rung.line;
  if (line === null) return;
  overlay = p.visual.createOverlay('line');
  overlay.setLine(line);
  overlay.setLabel(line);
  overlay.setOpacity(1, 0);
}
export function end(): void {
  overlay?.remove();
  overlay = null;
}
