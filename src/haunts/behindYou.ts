/**
 * Behind You (the-watcher): the reader's own camera image as grainy black and white CCTV for about 2.5 s,
 * with the ghost just behind one shoulder and the caption "<Name>… don't turn around." Then it fades.
 *
 * It is planned only when the reader opted in, the camera is on and the mode is not Gentle (the ladder
 * decides; see `ghost/ladder.ts`). The picture is display-only: it is drawn to a canvas while visible,
 * never stored or sent, and cleared when it ends (`gate/cctvOverlay.ts`). The camera is reached only
 * through the preview source the UI put in `ghost/behindYouSource.ts`.
 */
import { getPreviewSource } from './engine/ghost/behindYouSource';
import type { CctvHandle } from './engine/ghost/cctv';
import type { HauntMode, ReturnPlan, ReturnPort } from './engine/types';

export const id = 'behindYou';
export const name = 'Behind you';
export const modes: readonly HauntMode[] = ['classic', 'nightmare', 'tooScary'];

let picture: CctvHandle | null = null;

export function span(plan: ReturnPlan): { startMs: number; endMs: number } | null {
  const b = plan.behindYou;
  return b === null ? null : { startMs: b.startMs, endMs: b.startMs + b.durationMs };
}
export function begin(plan: ReturnPlan, port: ReturnPort): void {
  end();
  const b = plan.behindYou;
  const source = getPreviewSource();
  // The camera may have gone off since the plan was made: then there is nothing to show.
  if (b === null || source === null || !source.isOn()) return;
  picture = port.visual.createCctv({ source, caption: b.caption, durationMs: b.durationMs });
}
export function end(): void {
  picture?.remove();
  picture = null;
}
