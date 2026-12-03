/**
 * Generators for the ghost-dread property tests.
 *
 * `ReturnRolls` and `ReturnInput` belong to `ghost/returnPlanner.ts`; they are imported as types.
 */
import fc from 'fast-check';
import type { HauntMode } from '../mode';
import type { ReturnInput, ReturnRolls } from '../returnPlanner';
import { messagePoolArb, paragraphArb, spoilerSourceArb } from './textArbitraries';

export * from './textArbitraries';
export * from './scriptArbitraries';

export type { ReturnInput, ReturnRolls };

/** A unit fraction in [0, 1): n / 1_000_000 for n in 0..999_999. */
export const unitFractionArb: fc.Arbitrary<number> = fc
  .integer({ min: 0, max: 999_999 })
  .map((n) => n / 1_000_000);

/** Fractions near the edges of [0, 1) as well as the middle. */
export const edgeFractionArb: fc.Arbitrary<number> = fc.oneof(
  { weight: 4, arbitrary: unitFractionArb },
  { weight: 1, arbitrary: fc.constantFrom(0, 0.349999, 0.35, 0.599999, 0.6, 0.749999, 0.75, 0.999999) },
);

export const returnRollsArb: fc.Arbitrary<ReturnRolls> = fc.record({
  calm: edgeFractionArb,
  calmLen: unitFractionArb,
  jumpLen: unitFractionArb,
  glitchLen: unitFractionArb,
  flickers: unitFractionArb,
  evidence: edgeFractionArb,
  evidenceMsg: unitFractionArb,
  evidenceRun: unitFractionArb,
  spoiler: unitFractionArb,
});

/** Boundary values around the 5 s, 10 s and 20 s thresholds and the 60 s legibility ceiling. */
export const BOUNDARY_AWAY_MS: readonly number[] = [0, 4999, 5000, 5001, 9999, 10_000, 20_000, 20_001, 59_999, 60_000];

/** awayMs: the boundary values, an ordinary range, and very large values. */
export const awayMsArb: fc.Arbitrary<number> = fc.oneof(
  { weight: 3, arbitrary: fc.constantFrom(...BOUNDARY_AWAY_MS) },
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 120_000 }) },
  { weight: 1, arbitrary: fc.constantFrom(1e9, 1e12, Number.MAX_SAFE_INTEGER) },
);

/** A `ReturnInput` for one fixed mode. */
export function returnInputArb(mode: HauntMode): fc.Arbitrary<ReturnInput> {
  return fc.record({
    mode: fc.constant(mode),
    awayMs: awayMsArb,
    rolls: returnRollsArb,
    reducedMotion: fc.boolean(),
    paragraph: paragraphArb,
    lookAwayCount: fc.integer({ min: 0, max: 10 }),
    ladderStep: fc.integer({ min: 0, max: 5 }),
    behindYou: fc.boolean(),
    name: fc.option(fc.string({ maxLength: 12 }), { nil: null }),
    spoiler: fc.oneof({ weight: 1, arbitrary: fc.constant(null) }, { weight: 3, arbitrary: spoilerSourceArb }),
    messages: messagePoolArb,
  });
}

export const gentleInputArb = returnInputArb('gentle');
export const classicInputArb = returnInputArb('classic');
export const nightmareInputArb = returnInputArb('nightmare');
export const tooScaryInputArb = returnInputArb('tooScary');

/** A `ReturnInput` in any mode, chosen evenly. */
export const returnInputAnyModeArb: fc.Arbitrary<ReturnInput> = fc
  .constantFrom<HauntMode>('gentle', 'classic', 'nightmare', 'tooScary')
  .chain(returnInputArb);
