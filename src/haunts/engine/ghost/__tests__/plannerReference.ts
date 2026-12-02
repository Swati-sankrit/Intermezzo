/**
 * Independent reference model and input generator for the Return_Planner properties (ghost-dread).
 * The model is written from design rules 4 to 6 and does not import `planParts.ts`.
 */
import fc from 'fast-check';
import type { ReturnInput, ReturnRolls } from '../returnPlanner';
import type { HauntMode } from '../mode';
import type { ReturnPlan } from '../../returnTypes';
import { messagePoolArb, paragraphArb, spoilerSourceArb, unitFractionArb, edgeFractionArb } from './arbitraries';

/** What the design says a plan is, for a Classic, Nightmare or Too Scary input, built from the input alone. */
export type ReferencePlan = Pick<
  ReturnPlan,
  'durationMs' | 'qualifying' | 'ambientFadeMs' | 'falseCalmMs' | 'jumpscare' | 'fade' | 'glitch' | 'shake' | 'evidence' | 'spoiler'
>;

type ScaryMode = 'classic' | 'nightmare' | 'tooScary';
/** Close-up length range (ms) per mode, full render (Req 20.13). */
export const CLOSE_UP: Readonly<Record<ScaryMode, readonly [number, number]>> = {
  classic: [700, 1200],
  nightmare: [1200, 1800],
  tooScary: [2200, 3000],
};

/** Rolls live in [0, 1): NaN and negatives become 0; 1 or more becomes the largest double below 1. */
export const refRoll = (x: number): number => (x > 0 ? Math.min(x, 1 - Number.EPSILON / 2) : 0);
/** Away time: NaN and negatives become 0. */
export const refAway = (x: number): number => (x > 0 ? x : 0);

/** The decision table (Req 20.3, 20.4): a scary mode and at least 5000 ms away. Nothing else matters. */
export function refScares(input: ReturnInput): boolean {
  const scary = input.mode === 'classic' || input.mode === 'nightmare' || input.mode === 'tooScary';
  return scary && refAway(input.awayMs) >= 5000;
}

export function referencePlan(input: ReturnInput & { mode: ScaryMode }): ReferencePlan {
  const { mode, rolls, reducedMotion: reduced } = input;
  const qualifying = refScares(input);

  let falseCalmMs: number | null = null;
  let jumpscare: ReturnPlan['jumpscare'] = null;
  if (qualifying) {
    const [lo, hi] = CLOSE_UP[mode];
    const length = reduced
      ? 1000 + Math.round(refRoll(rolls.jumpLen) * 400)
      : lo + Math.round(refRoll(rolls.jumpLen) * (hi - lo));
    if (mode !== 'tooScary' && refRoll(rolls.calm) < 0.75) {
      const calm = 300 + Math.round(refRoll(rolls.calmLen) * 500);
      if (calm + length <= 3000) falseCalmMs = calm;
    }
    jumpscare = { startMs: falseCalmMs ?? 0, durationMs: length, render: reduced ? 'fade' : 'full' };
  }
  const jumpEnd = jumpscare === null ? 0 : jumpscare.startMs + jumpscare.durationMs;
  const fade = reduced ? { startMs: jumpEnd, durationMs: 600 } : null;
  const lastEnd = fade === null ? jumpEnd : fade.startMs + fade.durationMs;
  return {
    durationMs: Math.min(3000, Math.max(2000, lastEnd + 300)),
    qualifying,
    ambientFadeMs: jumpscare === null ? 600 : 300,
    falseCalmMs,
    jumpscare,
    fade,
    glitch: null,
    shake: jumpscare !== null && mode === 'tooScary' && !reduced ? { durationMs: 250 } : null,
    evidence: null,
    spoiler: null,
  };
}

/** Values the planner must tolerate in a numeric input. */
const DIRTY_NUMBERS = [NaN, -1, -0.5, -1e9, 1, 1.5, 1e9, Infinity, -Infinity] as const;

const dirtyNumberArb = fc.constantFrom<number>(...DIRTY_NUMBERS);
/** A roll that is clean most of the time and sometimes outside [0, 1) or NaN. */
const rollArb = (clean: fc.Arbitrary<number>): fc.Arbitrary<number> =>
  fc.oneof({ weight: 5, arbitrary: clean }, { weight: 1, arbitrary: dirtyNumberArb });

const calmRollArb = rollArb(
  fc.oneof(
    { weight: 2, arbitrary: unitFractionArb },
    { weight: 1, arbitrary: fc.constantFrom(0, 0.749999, 0.75, 0.999999) },
  ),
);
const lengthRollArb = rollArb(
  fc.oneof({ weight: 3, arbitrary: unitFractionArb }, { weight: 1, arbitrary: fc.constantFrom(0, 0.999999) }),
);

/** All four modes, evenly. */
export const plannerModeArb: fc.Arbitrary<HauntMode> = fc.constantFrom<HauntMode>('gentle', 'classic', 'nightmare', 'tooScary');

export const plannerRollsArb: fc.Arbitrary<ReturnRolls> = fc.record({
  calm: calmRollArb,
  calmLen: lengthRollArb,
  jumpLen: lengthRollArb,
  glitchLen: rollArb(unitFractionArb),
  flickers: rollArb(unitFractionArb),
  evidence: rollArb(edgeFractionArb),
  evidenceMsg: rollArb(unitFractionArb),
  evidenceRun: rollArb(unitFractionArb),
  spoiler: rollArb(unitFractionArb),
});

/** Away times: the 5 s and 10 s boundaries, ordinary values, large values, and values that need sanitising. */
export const plannerAwayArb: fc.Arbitrary<number> = fc.oneof(
  { weight: 14, arbitrary: fc.constantFrom(4999, 5000, 5001, 9999, 10_000, 10_001) },
  { weight: 1, arbitrary: fc.constantFrom(0, 20_000, 60_000) },
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 30_000 }) },
  { weight: 2, arbitrary: fc.integer({ min: 10_000, max: 120_000 }) },
  { weight: 1, arbitrary: fc.constantFrom(1e12, Number.MAX_SAFE_INTEGER, Number.MAX_VALUE, Infinity) },
  { weight: 1, arbitrary: fc.constantFrom(NaN, -1, -10_000, -1e9, -Infinity) },
);

const lookAwayArb = fc.oneof(
  { weight: 5, arbitrary: fc.integer({ min: 0, max: 10 }) },
  { weight: 1, arbitrary: fc.constantFrom(1.5, 3.9, 1e9, Infinity, NaN, -1, -Infinity) },
);

export const plannerInputArb: fc.Arbitrary<ReturnInput> = fc.record({
  mode: plannerModeArb,
  awayMs: plannerAwayArb,
  rolls: plannerRollsArb,
  reducedMotion: fc.boolean(),
  paragraph: paragraphArb,
  lookAwayCount: lookAwayArb,
  spoiler: fc.oneof({ weight: 1, arbitrary: fc.constant(null) }, { weight: 3, arbitrary: spoilerSourceArb }),
  messages: messagePoolArb,
});

const isClean = (x: number): boolean => x >= 0 && x < 1;

/** Labels for the coverage floors. */
export function classify(input: ReturnInput, plan: ReturnPlan): readonly string[] {
  const tags: string[] = [`mode:${input.mode}`, input.reducedMotion ? 'reduced:on' : 'reduced:off'];
  tags.push(plan.qualifying ? 'qualifying' : 'not-qualifying');
  if ([4999, 5000, 5001].includes(input.awayMs)) tags.push(`away:${input.awayMs}`);
  if (input.mode === 'classic' || input.mode === 'nightmare' || input.mode === 'tooScary') tags.push('scare:each-scary-mode');
  if (plan.jumpscare !== null) {
    tags.push(`jump:${input.mode}`);
    tags.push(plan.falseCalmMs === null ? 'falsecalm:absent' : 'falsecalm:present');
    if (input.reducedMotion) tags.push('jump:reduced');
  }
  const away = input.awayMs;
  const dirty =
    !(Number.isFinite(away) && away >= 0) || !Object.values(input.rolls).every(isClean);
  if (dirty) tags.push('dirty');
  return tags;
}
