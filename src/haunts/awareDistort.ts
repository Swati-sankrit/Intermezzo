/**
 * Awareness ladder: the page edges warp and distort for a moment (Classic 3, Nightmare 2, Too Scary 1).
 * Dark, ragged bands in the outer 9% of each side, roughened with a displacement filter, that breathe
 * slightly wider and narrower (a transform, set in the stage stylesheet). Under reduced motion the
 * stylesheet drops the movement and the same bands only fade. One rise and fall per 2 s: no flashing.
 * The centre, where the active paragraph sits, stays clear.
 */
import type { HauntMode, ReturnPlan, ReturnPort, VisualLayer } from './engine/types';

export const id = 'awareDistort';
export const name = 'The page edges warp';
export const modes: readonly HauntMode[] = ['classic', 'nightmare', 'tooScary'];

const DURATION_MS = 2000;
let overlay: VisualLayer | null = null;

/** The SVG. Every x is within 0 to 9 or 91 to 100 (the filter may roughen the edge by a few units). */
export function edgeMarkup(): string {
  const stop = (offset: number, alpha: number): string =>
    `<stop offset="${offset}" style="stop-color: var(--bg); stop-opacity: ${alpha}"/>`;
  return [
    '<svg viewBox="0 0 100 100" preserveAspectRatio="none">',
    '<defs>',
    '<filter id="edgeWarp" x="-20%" y="-5%" width="140%" height="110%">',
    '<feTurbulence type="fractalNoise" baseFrequency="0.02 0.09" numOctaves="2" seed="4" result="noise"/>',
    '<feDisplacementMap in="SourceGraphic" in2="noise" scale="5" xChannelSelector="R" yChannelSelector="G"/>',
    '</filter>',
    `<linearGradient id="edgeL" x1="0" y1="0" x2="1" y2="0">${stop(0, 0.85)}${stop(1, 0)}</linearGradient>`,
    `<linearGradient id="edgeR" x1="1" y1="0" x2="0" y2="0">${stop(0, 0.85)}${stop(1, 0)}</linearGradient>`,
    '</defs>',
    '<g filter="url(#edgeWarp)">',
    '<rect x="0" y="0" width="9" height="100" fill="url(#edgeL)"/>',
    '<rect x="91" y="0" width="9" height="100" fill="url(#edgeR)"/>',
    '</g>',
    '</svg>',
  ].join('');
}
export function span(plan: ReturnPlan): { startMs: number; endMs: number } | null {
  return plan.rung.distortion ? { startMs: 0, endMs: DURATION_MS } : null;
}
export function begin(_plan: ReturnPlan, p: ReturnPort): void {
  end();
  overlay = p.visual.createOverlay('edge');
  overlay.setMarkup(edgeMarkup());
  overlay.setOpacity(1, 0);
}
export function end(): void {
  overlay?.remove();
  overlay = null;
}
