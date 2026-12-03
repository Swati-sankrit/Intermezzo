/**
 * The focus-reward line (the-watcher): "Good. Keep reading. I'll keep watching." fades in beside the column,
 * stays a moment, fades out, and is gone within 4 s. It is quiet: no sound, no movement, never over the
 * reading column (a side region, or a band at the top edge on a phone). It is not a Return_Moment.
 */
import type { Gate, Regions } from '../haunts/engine';

/** Fade in, hold, fade out. The whole line is visible for at most 4000 ms. */
export const REWARD_FADE_IN_MS = 1500;
export const REWARD_HOLD_MS = 1000;
export const REWARD_FADE_OUT_MS = 1500;
export const REWARD_TOTAL_MS = REWARD_FADE_IN_MS + REWARD_HOLD_MS + REWARD_FADE_OUT_MS;
/** The port is released a moment after the fade-out ends. */
const CLOSE_AFTER_MS = REWARD_TOTAL_MS + 100;

export interface RewardLineDeps {
  gate: Pick<Gate, 'open'>;
  scheduler: { setTimeout(fn: () => void, ms: number): unknown; clearTimeout(id: unknown): void };
  regions(): Regions;
}
export interface RewardLine {
  /** Shows `line`. A line still showing is replaced. */
  show(line: string): void;
  /** Removes the line and cancels its timers. Safe to call twice. */
  dispose(): void;
}
export function createRewardLine(deps: RewardLineDeps): RewardLine {
  let timers: unknown[] = [];
  let current: { close(): void } | null = null;
  function clear(): void {
    for (const t of timers) deps.scheduler.clearTimeout(t);
    timers = [];
    current?.close();
    current = null;
  }
  return {
    show(line) {
      clear();
      const r = deps.regions();
      const side = r.left.right - r.left.left > r.right.right - r.right.left ? 'left' : 'right';
      const port = deps.gate.open('watcherReward');
      current = port;
      const layer = port.visual.createLayer(side);
      layer.setLine(line);
      layer.setLabel(line);
      layer.setOpacity(1, REWARD_FADE_IN_MS);
      timers.push(deps.scheduler.setTimeout(() => layer.setOpacity(0, REWARD_FADE_OUT_MS), REWARD_FADE_IN_MS + REWARD_HOLD_MS));
      timers.push(deps.scheduler.setTimeout(clear, CLOSE_AFTER_MS));
    },
    dispose: clear,
  };
}
