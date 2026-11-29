/**
 * Plays the decoded Jump_Sound on a jump channel (ghost-dread task 20.3, Req 16.8, 16.12, 16.14).
 * Gate-only: haunts never get the buffer or the real context. The source feeds the channel gain, so
 * the Volume_Cap and the jump headroom rule still apply; this envelope only shapes the start and end.
 * Only a short segment of the file plays. A new source node is made for every playback.
 */
import { JUMP_ATTACK_MIN_MS, JUMP_ATTACK_REDUCED_MS } from './returnRules';

/*
 * Segment of public/sounds/jumpscare.m4a, from the "Task 20.3" measurement in docs/BUILD_LOG.md:
 * the opening hit starts at 0.04 s (first 10 ms window above -30 dBFS), peaks at -2.4 dBFS at 0.07 s,
 * and the sound stays loud for seconds (never 20 dB down within 4 s), so the clip is cut with a fade.
 */
/** Start inside the file: just before the onset, so there is no dead air before the hit. */
export const JUMP_START_S = 0.03;
/** Longest playback, fade included. */
export const JUMP_PLAY_S = 2.5;
/** Fade-out at the end of the segment (at least 300 ms, haunt-safety). */
export const JUMP_FADE_MS = 500;
/** Shortest fade the gate accepts; a segment too short for it plays nothing. */
const JUMP_FADE_FLOOR_MS = 300;

export interface JumpPlayOptions {
  /** Requested attack in ms. Raised to at least 20 ms (300 ms when `reduced`). */
  readonly attackMs?: number;
  /** Upper bound on the playback length in ms: what is left of the Return_Moment. */
  readonly maxMs: number;
  readonly reduced?: boolean;
}

export interface JumpPlan {
  /** Offset into the buffer, seconds. */
  readonly offsetS: number;
  /** Playback length including the fade, ms. */
  readonly playMs: number;
  readonly attackMs: number;
  readonly fadeMs: number;
}

/** Pure timing. Null when the segment cannot hold an attack plus a fade of at least 300 ms. */
export function planJump(opts: JumpPlayOptions, bufferSeconds: number): JumpPlan | null {
  const minAttack = opts.reduced === true ? JUMP_ATTACK_REDUCED_MS : JUMP_ATTACK_MIN_MS;
  const asked = opts.attackMs !== undefined && Number.isFinite(opts.attackMs) ? opts.attackMs : 0;
  const attackMs = Math.max(minAttack, asked);
  const room = Number.isFinite(bufferSeconds) ? (bufferSeconds - JUMP_START_S) * 1000 : 0;
  const maxMs = Number.isFinite(opts.maxMs) ? opts.maxMs : 0;
  const playMs = Math.min(JUMP_PLAY_S * 1000, maxMs, room);
  if (!(playMs >= attackMs + JUMP_FADE_FLOOR_MS)) return null;
  return { offsetS: JUMP_START_S, playMs, attackMs, fadeMs: Math.min(JUMP_FADE_MS, playMs - attackMs) };
}

/** Starts one playback. Returns a stop function, or null if nothing started. */
export function startJumpPlayback(
  ctx: AudioContext, channelNode: AudioNode, buffer: AudioBuffer, opts: JumpPlayOptions,
): (() => void) | null {
  const plan = planJump(opts, buffer.duration);
  if (plan === null) return null;
  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  const env = ctx.createGain();
  src.buffer = buffer;
  src.loop = false;
  const attackEnd = now + plan.attackMs / 1000;
  const fadeStart = now + (plan.playMs - plan.fadeMs) / 1000;
  env.gain.setValueAtTime(0, now);
  env.gain.linearRampToValueAtTime(1, attackEnd);
  env.gain.setValueAtTime(1, fadeStart);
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
  };
  src.onended = stop;
  return stop;
}
