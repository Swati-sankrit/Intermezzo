/**
 * Behind You (the-watcher): the Jump_Sound when Behind You has the moment to itself (Nightmare step 4 and
 * above, Too Scary step 2). When a close-up follows (Too Scary step 3) the close-up plays the one sound.
 * The gate plays it through the jump channel: attack of at least 20 ms, never above the Volume_Cap, and it
 * ends inside the Return_Moment.
 */
import type { HauntMode, ReturnPlan, ReturnPort } from './engine/types';

export const id = 'behindYouSound';
export const name = 'A sound behind you';
export const modes: readonly HauntMode[] = ['classic', 'nightmare', 'tooScary'];
/** The engine opens this effect's port as a jump channel (fast attack, headroom rule). */
export const jumpSound = true;

const ATTACK_MS = 20;
const GAIN = 0.9;
const RETURN_MAX_MS = 3000;
/** The sound ends this long before the Return_Moment does, so its fade finishes inside it. */
const END_MARGIN_MS = 100;
let port: ReturnPort | null = null;

export function span(plan: ReturnPlan): { startMs: number; endMs: number } | null {
  const b = plan.behindYou;
  if (b === null || plan.jumpscare !== null || !plan.rung.jumpSound) return null;
  return { startMs: b.startMs, endMs: b.startMs + b.durationMs };
}
export function begin(plan: ReturnPlan, p: ReturnPort): void {
  end();
  const b = plan.behindYou;
  if (b === null) return;
  port = p;
  p.audio.setGain(GAIN);
  // Plays nothing when audio is not unlocked, Sound is off or the file did not load; the picture still shows.
  p.playJump({ attackMs: ATTACK_MS, maxMs: Math.min(RETURN_MAX_MS, plan.durationMs) - b.startMs - END_MARGIN_MS });
}
export function end(): void {
  port?.close();
  port = null;
}
