/**
 * Return-moment rules for the Safety_Gate. Pure functions only: no DOM, audio, clock or storage.
 * Adapters and the gain plan apply these numbers; nothing else decides them.
 * Every function returns a finite number that is never negative and never -0.
 */
export const RETURN_MAX_MS = 3000;
export const JUMP_ATTACK_MIN_MS = 20;
/** Reduced motion: no startle, a normal fade-in. */
export const JUMP_ATTACK_REDUCED_MS = 300;

export type FadeKind = 'ghost' | 'jumpscare' | 'glitch' | 'card' | 'evidence' | 'ink' | 'edge' | 'line' | 'cctv';

/** Shortest overlay fade under reduced motion, per kind (haunt-safety: slow fades, no sudden change). */
const REDUCED_FADE_MIN_MS: Readonly<Record<FadeKind, number>> = {
  ghost: 1000,
  jumpscare: 1000,
  glitch: 500,
  card: 300,
  evidence: 500,
  ink: 1000,
  edge: 1000,
  line: 1000,
  cctv: 1000,
};

/** Non-finite and negative values become 0; -0 becomes 0. */
function nonNegative(n: number): number {
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Attack of a jump channel: at least 20 ms, at least 300 ms under reduced motion. Missing or invalid input gives the minimum. */
export function planJumpAttack(requestedMs: number | undefined, reduced: boolean): number {
  const min = reduced ? JUMP_ATTACK_REDUCED_MS : JUMP_ATTACK_MIN_MS;
  if (requestedMs === undefined || !Number.isFinite(requestedMs)) return min;
  return Math.max(min, requestedMs);
}

/** Largest gain the jump channel may target: cap (at most 1) minus the other channels' current gains, never below 0. */
export function jumpHeadroom(cap: number, othersCurrent: readonly number[]): number {
  const limit = Math.min(1, nonNegative(cap));
  const others = othersCurrent.reduce((sum, g) => sum + nonNegative(g), 0);
  return nonNegative(limit - others);
}

/** The Too Scary shake never lasts longer than this (haunt-safety, Req 20.14, 20.15). */
export const SHAKE_MAX_MS = 300;
/** ...and never moves the page further than this. */
export const SHAKE_MAX_PX = 6;
/** Time between two positions of the shake. */
export const SHAKE_STEP_MS = 16;
const SHAKE_SWINGS = 3;

export interface ShakePlan {
  readonly durationMs: number;
  readonly amplitudePx: number;
}

/**
 * The shake the gate renders. `null` under reduced motion, and also for a missing, invalid or
 * zero request. Otherwise at most 300 ms long and at most 6 px.
 */
export function planShake(requestedMs: number | undefined, reduced: boolean): ShakePlan | null {
  if (reduced || requestedMs === undefined) return null;
  const durationMs = Math.min(SHAKE_MAX_MS, nonNegative(requestedMs));
  return durationMs > 0 ? { durationMs, amplitudePx: SHAKE_MAX_PX } : null;
}

/**
 * Page offset (px) `elapsedMs` into a shake: three swings whose size decays linearly to 0 at the end.
 * Each axis stays within the plan's amplitude; outside [0, duration] the offset is 0.
 */
export function shakeOffset(plan: ShakePlan, elapsedMs: number): { x: number; y: number } {
  // Tested on the elapsed time itself: a tiny negative time divides to -0, which a test on the ratio would let through.
  if (!(elapsedMs >= 0) || !(elapsedMs < plan.durationMs)) return { x: 0, y: 0 };
  const p = elapsedMs / plan.durationMs;
  const size = plan.amplitudePx * (1 - p);
  return { x: size * Math.sin(2 * Math.PI * SHAKE_SWINGS * p), y: 0.5 * size * Math.sin(2 * Math.PI * (SHAKE_SWINGS + 1) * p + 1) };
}

/**
 * Fade length the gate applies. Missing or invalid input counts as 0, negative counts as 0.
 * Under reduced motion the result is at least the per-kind floor; otherwise it is the request.
 */
export function planOverlayFade(kind: FadeKind, requestedMs: number | undefined, reduced: boolean): number {
  const requested = requestedMs === undefined ? 0 : nonNegative(requestedMs);
  return reduced ? Math.max(REDUCED_FADE_MIN_MS[kind], requested) : requested;
}
