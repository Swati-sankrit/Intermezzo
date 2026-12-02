/**
 * Plays the away Sting: a segment of the decoded jumpscare.m4a buffer (ghost-dread task 25.4, Req 20.6 to 20.9).
 * Gate-only. The source feeds a gate-owned fast-attack channel, so the Volume_Cap and the headroom rule
 * still apply; this envelope only shapes the start and the end. A new source node is made every time.
 */
import { JUMP_PLAY_S, JUMP_START_S } from './jumpPlayback';
import { planJumpAttack } from './returnRules';

/*
 * Offsets from the "Task 25.4" measurement in docs/BUILD_LOG.md (not guesses). The file has no second
 * onset after the jump segment, so the Sting is the loudest 1.2 s after it; the 20 ms attack makes the onset.
 */
/** Start inside the file, in seconds. At or after the end of the jump segment (0.03 s + 2.5 s = 2.53 s). */
export const STING_START_S = 2.55;
/** Longest playback, fade included, in seconds (at most 1.5 s). */
export const STING_PLAY_S = 1.2;
/** Fade-out at the end of the segment (at least 300 ms, haunt-safety). */
export const STING_FADE_MS = 400;
const STING_FADE_FLOOR_MS = 300;

/** The two segments of the file never overlap. */
export const JUMP_SEGMENT_END_S = JUMP_START_S + JUMP_PLAY_S;

export interface StingPlan {
  readonly offsetS: number;
  readonly playMs: number;
  readonly attackMs: number;
  readonly fadeMs: number;
}

/** Pure timing. Null when the buffer is too short to hold an attack plus a fade of at least 300 ms. */
export function planSting(bufferSeconds: number, reduced: boolean): StingPlan | null {
  const attackMs = planJumpAttack(undefined, reduced);
  const room = Number.isFinite(bufferSeconds) ? (bufferSeconds - STING_START_S) * 1000 : 0;
  const playMs = Math.min(STING_PLAY_S * 1000, room);
  if (!(playMs >= attackMs + STING_FADE_FLOOR_MS)) return null;
  return { offsetS: STING_START_S, playMs, attackMs, fadeMs: Math.min(STING_FADE_MS, playMs - attackMs) };
}

/** Starts one playback. Returns a stop function, or null if nothing started. `onEnd` runs when it ends or is stopped. */
export function startStingPlayback(
  ctx: AudioContext, channelNode: AudioNode, buffer: AudioBuffer, reduced: boolean, onEnd: () => void,
): (() => void) | null {
  const plan = planSting(buffer.duration, reduced);
  if (plan === null) return null;
  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  const env = ctx.createGain();
  src.buffer = buffer;
  src.loop = false;
  env.gain.setValueAtTime(0, now);
  env.gain.linearRampToValueAtTime(1, now + plan.attackMs / 1000);
  env.gain.setValueAtTime(1, now + (plan.playMs - plan.fadeMs) / 1000);
  env.gain.linearRampToValueAtTime(0, now + plan.playMs / 1000);
  src.connect(env);
  env.connect(channelNode);
  src.start(now, plan.offsetS, plan.playMs / 1000);
  let stopped = false;
  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    try {
      src.stop();
    } catch {
      // Already ended.
    }
    src.disconnect();
    env.disconnect();
    onEnd();
  };
  src.onended = stop;
  return stop;
}
