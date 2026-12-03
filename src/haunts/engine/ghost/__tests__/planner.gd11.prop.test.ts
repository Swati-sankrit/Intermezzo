// Feature: ghost-dread, Property 11: A return qualifies exactly when the mode is scary and awayMs >= 5000; the rung decides the Jumpscare
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { planReturn, type ReturnInput } from '../returnPlanner';
import type { HauntMode } from '../mode';
import { EMPTY_RUNG } from '../ladder';
import { CLOSE_UP_STEP, plannerInputArb, plannerModeArb, refAway, refScares } from './plannerReference';

const NUM_RUNS = 500;
const TIMEOUT_MS = 30_000;
const SAMPLE_SIZE = 300;

type ScaryMode = 'classic' | 'nightmare' | 'tooScary';
const SCARY_MODES: readonly ScaryMode[] = ['classic', 'nightmare', 'tooScary'];
const scaryModeArb = fc.constantFrom<ScaryMode>(...SCARY_MODES);

/** Away times whose sanitised value is below 5000: just below, NaN, negative, 0, and ordinary. */
const lowAwayArb: fc.Arbitrary<number> = fc.oneof(
  { weight: 16, arbitrary: fc.constantFrom(4999, 4999.5, 4999.999) },
  { weight: 3, arbitrary: fc.constantFrom(0, -0, 1, 2500) },
  { weight: 3, arbitrary: fc.constantFrom(NaN, -1, -10_000, -1e9, -Infinity, -0.5) },
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 4999 }) },
);

/** Away times at or above 5000, including the exact boundary and very large values. */
const highAwayArb: fc.Arbitrary<number> = fc.oneof(
  { weight: 8, arbitrary: fc.constant(5000) },
  { weight: 2, arbitrary: fc.constantFrom(5001, 5000.5, 10_000, 60_000) },
  { weight: 3, arbitrary: fc.integer({ min: 5000, max: 200_000 }) },
  { weight: 1, arbitrary: fc.constantFrom(1e12, Number.MAX_VALUE, Infinity) },
);

/** A Distraction at the step where the mode shows its ordinary close-up (the-watcher), Behind You off. */
const atCloseUp = (b: ReturnInput, mode: ScaryMode, away: number): ReturnInput => ({
  ...b, mode, awayMs: away, ladderStep: CLOSE_UP_STEP[mode], behindYou: false,
});
/** Inputs whose sanitised `awayMs` is below 5000, in any mode, with any rolls and either motion setting. */
export const nonQualifyingArb: fc.Arbitrary<ReturnInput> = fc
  .tuple(plannerInputArb, plannerModeArb, lowAwayArb)
  .map(([b, mode, away]): ReturnInput => ({ ...b, mode, awayMs: away }));

/** Inputs in a scary mode whose sanitised `awayMs` is 5000 or more. */
export const qualifyingArb: fc.Arbitrary<ReturnInput> = fc
  .tuple(plannerInputArb, scaryModeArb, highAwayArb)
  .map(([b, mode, away]): ReturnInput => atCloseUp(b, mode, away));

/**
 * Floors per 300 inputs. Each new floor is at least the largest value it replaces (74, the old
 * `away:exactly-10000`); `qualifying:scares` (56) stays. The sample is set by position, so every
 * count below is exact (SD 0): 75 inputs at 4999 ms (any mode), 75 at exactly 5000 ms and 150 at
 * other times of 5000 ms or more, the 225 scary-mode inputs split evenly over the three scary modes.
 * Measured counts are recorded in docs/BUILD_LOG.md (task 25.3).
 */
export const FLOORS: Record<string, number> = {
  'jumpscare:at-exactly-5000': 74,
  'none:at-4999': 74,
  'scares:classic': 74,
  'scares:nightmare': 74,
  'scares:tooScary': 74,
  'qualifying:scares': 56,
};

/** Labels for the coverage floors, taken from the input and its plan. */
export function caseTags(input: ReturnInput): readonly string[] {
  const tags: string[] = [];
  const plan = planReturn(input);
  if (plan.jumpscare === null && input.awayMs === 4999) tags.push('none:at-4999');
  if (plan.jumpscare !== null) {
    tags.push('qualifying:scares', `scares:${input.mode}`);
    if (input.awayMs === 5000) tags.push('jumpscare:at-exactly-5000');
  }
  return tags;
}

/** 300 inputs placed by position: 4999 ms, exactly 5000 ms, and two slots of 5000 ms or more per four. */
function coverageSample(): ReturnInput[] {
  const drawn = fc.sample(fc.tuple(plannerInputArb, plannerModeArb, highAwayArb.filter((a) => a !== 5000)), SAMPLE_SIZE);
  return drawn.map(([base, anyMode, other], i): ReturnInput => {
    const slot = i % 4;
    if (slot === 0) return { ...base, mode: anyMode, awayMs: 4999 };
    const mode = SCARY_MODES[(Math.floor(i / 4) * 3 + slot - 1) % 3];
    return atCloseUp(base, mode, slot === 1 ? 5000 : other);
  });
}

describe('planReturn Jumpscare decision (ghost-dread)', () => {
  // Feature: ghost-dread, Property 11: A Jumpscare is planned exactly when the mode is scary and awayMs >= 5000
  // **Validates: Requirements 5.4, 20.3, 20.4**
  it('Property 11: sanitised awayMs below 5000 gives no Jumpscare and qualifying false, in every mode', () => {
    fc.assert(
      fc.property(nonQualifyingArb, (input) => {
        expect(refAway(input.awayMs)).toBeLessThan(5000);
        for (const mode of ['gentle', ...SCARY_MODES] as HauntMode[]) {
          const plan = planReturn({ ...input, mode });
          expect(plan.jumpscare, mode).toBeNull();
          expect(plan.qualifying, mode).toBe(false);
          // Not a Distraction: no rung, and never Behind You, whatever the step.
          expect(plan.rung, mode).toEqual(EMPTY_RUNG);
          expect(plan.behindYou, mode).toBeNull();
        }
      }),
      { numRuns: NUM_RUNS },
    );
  }, TIMEOUT_MS);

  // Feature: ghost-dread, Property 11: A Jumpscare is planned exactly when the mode is scary and awayMs >= 5000
  // **Validates: Requirements 5.4, 20.3, 20.4**
  it('Property 11: at its close-up step, each scary mode plans a Jumpscare for awayMs of 5000 or more, whatever the rolls and motion setting', () => {
    fc.assert(
      fc.property(qualifyingArb, (input) => {
        expect(refAway(input.awayMs)).toBeGreaterThanOrEqual(5000);
        const plan = planReturn(input);
        expect(plan.qualifying).toBe(true);
        expect(plan.jumpscare).not.toBeNull();
        expect(refScares(input)).toBe(true);
        // Gentle plans none from the same input.
        expect(planReturn({ ...input, mode: 'gentle' }).jumpscare).toBeNull();
      }),
      { numRuns: NUM_RUNS },
    );
  }, TIMEOUT_MS);

  // Feature: ghost-dread, Property 11: A Jumpscare is planned exactly when the mode is scary and awayMs >= 5000
  // **Validates: Requirements 5.4, 20.3, 20.4**
  it('Property 11: at the close-up step, the same rolls scare at 5000 ms and not at 4999 ms', () => {
    fc.assert(
      fc.property(qualifyingArb, (input) => {
        expect(planReturn({ ...input, awayMs: 5000 }).jumpscare).not.toBeNull();
        const below = planReturn({ ...input, awayMs: 4999 });
        expect(below.jumpscare).toBeNull();
        expect(below.qualifying).toBe(false);
      }),
      { numRuns: NUM_RUNS },
    );
  }, TIMEOUT_MS);

  // Feature: ghost-dread, Property 11: A Jumpscare is planned exactly when the mode is scary and awayMs >= 5000
  // **Validates: Requirements 5.4, 20.3, 20.4**
  it('Property 11: fixed boundary examples in each scary mode, with reduced motion off and on', () => {
    for (const mode of SCARY_MODES) {
      for (const reducedMotion of [false, true]) {
        const input: ReturnInput = atCloseUp({ ...fc.sample(plannerInputArb, 1)[0], reducedMotion }, mode, 0);
        for (const awayMs of [NaN, -1, 0, 1, 4999]) {
          const plan = planReturn({ ...input, awayMs });
          expect(plan.jumpscare, `${mode} ${awayMs}`).toBeNull();
          expect(plan.qualifying, `${mode} ${awayMs}`).toBe(false);
        }
        for (const awayMs of [5000, 5001, 10_000]) {
          const plan = planReturn({ ...input, awayMs });
          expect(plan.jumpscare, `${mode} ${awayMs}`).not.toBeNull();
          expect(plan.qualifying, `${mode} ${awayMs}`).toBe(true);
        }
      }
    }
  });

  // Coverage of the input space: the generator must reach each shape often enough.
  it('Property 11 coverage: inputs reach both sides of 5000 and a Jumpscare in each scary mode', () => {
    const counts = new Map<string, number>();
    for (const input of coverageSample()) {
      for (const tag of caseTags(input)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    for (const [tag, floor] of Object.entries(FLOORS)) {
      expect(counts.get(tag) ?? 0, tag).toBeGreaterThanOrEqual(floor);
    }
  }, TIMEOUT_MS);
});
