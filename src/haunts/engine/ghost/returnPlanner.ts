/**
 * Return_Planner: every decision about a Return_Moment, as one pure function.
 * No DOM, audio, timer, clock or random access. Time and random numbers are inputs.
 *
 * This part plans the Ghost, False_Calm, Jumpscare and the reduced-motion fade.
 * `glitch`, `evidence` and `spoiler` are null until later tasks add them.
 * The Jumpscare is decided by the rung of the ladder (the-watcher; amends Req 20.3, 20.4): the mode, the
 * ladder step and a qualifying return (`awayMs` at least 5000). The rung is empty when the return does not qualify.
 */

import type { ReturnPlan } from '../returnTypes';
import { ghostDistance } from './ghostDistance';
import { EMPTY_RUNG, rungFor } from './ladder';
import { planRungParts } from './rungPlan';
import type { HauntMode } from './mode';
import {
  EMPTY_PLAN,
  SCARE_AWAY_MS,
  SHAKE_MS,
  REDUCED_FADE_MS,
  AMBIENT_FADE_JUMP_MS,
  AMBIENT_FADE_PLAIN_MS,
  clampRoll,
  jumpscareEndMs,
  returnDuration,
  sanitiseAway,
} from './planParts';

export { EMPTY_PLAN };

export interface ReturnRolls {
  calm: number; calmLen: number; jumpLen: number;
  glitchLen: number; flickers: number;
  evidence: number; evidenceMsg: number; evidenceRun: number; spoiler: number;
}

export interface ReturnInput {
  readonly mode: HauntMode;
  /** 0 or greater; NaN and negative become 0. */
  readonly awayMs: number;
  /** Each in [0, 1); anything else is clamped. */
  readonly rolls: ReturnRolls;
  readonly reducedMotion: boolean;
  /** The active paragraph. */
  readonly paragraph: string;
  /** Earlier look-aways in the chapter, before the one that just ended. */
  readonly lookAwayCount: number;
  /** The awareness ladder step after this return's Distraction (0 when none yet). */
  readonly ladderStep: number;
  /** Behind You is allowed: camera on, opted in, not Gentle. */
  readonly behindYou: boolean;
  /** The reader's name for the Behind You line, or null. */
  readonly name: string | null;
  readonly spoiler: {
    readonly finalChapterSentences: readonly string[];
    readonly otherChapterSentences: readonly string[];
  } | null;
  /** Evidence pool: fixed messages plus filled taunts. */
  readonly messages: readonly string[];
}

function isReturnMode(mode: unknown): mode is 'classic' | 'nightmare' | 'tooScary' {
  return mode === 'classic' || mode === 'nightmare' || mode === 'tooScary';
}

export function planReturn(input: ReturnInput): ReturnPlan {
  // Gentle, and any mode that is not a known one at runtime, gets no Return_Moment (Req 11.5).
  if (!isReturnMode(input.mode)) return EMPTY_PLAN;
  const mode = input.mode;
  const rolls = (input.rolls ?? {}) as Partial<ReturnRolls>;
  const reduced = input.reducedMotion === true;

  // A Distraction is a return after at least 5000 ms away. The rung for the mode and ladder step decides
  // what greets the reader. Reduced motion does not change the decision (the Jumpscare is a fade).
  const qualifying = sanitiseAway(input.awayMs) >= SCARE_AWAY_MS;
  const rung = qualifying
    ? rungFor(mode, input.ladderStep, { behindYou: input.behindYou === true, name: input.name ?? null })
    : EMPTY_RUNG;
  const part = planRungParts(
    mode, rung, { calm: clampRoll(rolls.calm), calmLen: clampRoll(rolls.calmLen), jumpLen: clampRoll(rolls.jumpLen) }, reduced,
    input.name ?? null,
  );
  const jumpscare = part.jumpscare;
  const jumpEnd = jumpscareEndMs(jumpscare);
  // Reduced motion replaces the Glitch with a fade at the Glitch's start: 0, or the Jumpscare end.
  const fade = reduced ? { startMs: jumpEnd, durationMs: REDUCED_FADE_MS } : null;
  const behindEnd = part.behindYou === null ? 0 : part.behindYou.startMs + part.behindYou.durationMs;
  const endMs = Math.max(jumpEnd, behindEnd, part.effectEndMs, fade === null ? 0 : fade.startMs + fade.durationMs);
  const durationMs = returnDuration(endMs);

  return {
    durationMs,
    qualifying,
    ambientFadeMs: jumpscare === null ? AMBIENT_FADE_PLAIN_MS : AMBIENT_FADE_JUMP_MS,
    ghostStep: ghostDistance(input.lookAwayCount),
    ghostLingerMs: durationMs,
    falseCalmMs: part.falseCalmMs,
    jumpscare,
    rung,
    behindYou: part.behindYou,
    glitch: null,
    shake: jumpscare !== null && mode === 'tooScary' && !reduced ? { durationMs: SHAKE_MS } : null,
    fade,
    evidence: null,
    spoiler: null,
  };
}
