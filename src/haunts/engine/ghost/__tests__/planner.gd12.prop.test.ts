// Feature: ghost-dread, Property 12: The plan does not depend on earlier returns; at most one Jumpscare per plan
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { planReturn, type ReturnInput } from '../returnPlanner';
import type { HauntMode } from '../mode';
import { CLOSE_UP_STEP, plannerInputArb, refAway, refJumps, refScares } from './plannerReference';

const NUM_RUNS = 500;
const TIMEOUT_MS = 30_000;
const SAMPLE_SIZE = 300;

type ScaryMode = 'classic' | 'nightmare' | 'tooScary';
const SCARY_MODES: readonly ScaryMode[] = ['classic', 'nightmare', 'tooScary'];

/** One return in a sequence: the full planner input, built from generated parts. */
interface Step { readonly input: ReturnInput }

const scaryModeArb = fc.constantFrom<ScaryMode>(...SCARY_MODES);

/** Away times: 5000 ms and above (a scare in a scary mode) or below (none). */
const qualifyingAwayArb = fc.oneof(
  { weight: 3, arbitrary: fc.constantFrom(5000, 5001) },
  { weight: 3, arbitrary: fc.integer({ min: 5000, max: 200_000 }) },
  { weight: 1, arbitrary: fc.constantFrom(1e12, Infinity) },
);
const lowAwayArb = fc.oneof(
  { weight: 3, arbitrary: fc.constantFrom(4999, 0, 1) },
  { weight: 2, arbitrary: fc.integer({ min: 0, max: 4999 }) },
  { weight: 1, arbitrary: fc.constantFrom(NaN, -1, -Infinity) },
);

interface StepParts { base: ReturnInput; qualifying: boolean }
const stepPartsArb: fc.Arbitrary<StepParts> = fc.record({
  base: plannerInputArb,
  qualifying: fc.oneof({ weight: 7, arbitrary: fc.constant(true) }, { weight: 3, arbitrary: fc.constant(false) }),
});

const buildStep = (p: StepParts, mode: HauntMode, away: number): Step => ({ input: { ...p.base, mode, awayMs: away } });
/** A return on the mode's close-up step with Behind You off: the Jumpscare then depends on the away time alone. */
const buildScareStep = (p: StepParts, mode: ScaryMode, away: number): Step => ({
  input: { ...p.base, mode, awayMs: away, ladderStep: CLOSE_UP_STEP[mode], behindYou: false },
});

/** Mixed returns, one mode throughout, 1 to 40 returns. */
const steadyForArb = (modeArb: fc.Arbitrary<ScaryMode>): fc.Arbitrary<Step[]> =>
  fc
    .tuple(modeArb, fc.array(fc.tuple(stepPartsArb, qualifyingAwayArb, lowAwayArb), { minLength: 1, maxLength: 40, size: 'large' }))
    .map(([mode, parts]) => parts.map(([p, q, l]) => buildStep(p, mode, p.qualifying ? q : l)));

/** Sequences where the mode changes at least once, including to and from Gentle. */
const switchingArb: fc.Arbitrary<Step[]> = fc
  .array(fc.tuple(stepPartsArb, qualifyingAwayArb, lowAwayArb, fc.constantFrom<HauntMode>('gentle', 'classic', 'nightmare', 'tooScary')), {
    minLength: 4, maxLength: 40, size: 'large',
  })
  .map((parts) => parts.map(([p, q, l, m]) => buildStep(p, m, p.qualifying ? q : l)))
  .filter((steps) => steps.some((s, i) => i > 0 && s.input.mode !== steps[i - 1].input.mode));

/** Every return in one scary mode and 5000 ms or more: a streak of scares. */
const streakRunArb: fc.Arbitrary<Step[]> = fc
  .tuple(scaryModeArb, fc.array(fc.tuple(stepPartsArb, qualifyingAwayArb), { minLength: 4, maxLength: 30 }))
  .map(([mode, parts]) => parts.map(([p, q]) => buildScareStep(p, mode, q)));

/** Blocks of 4 to 6 scares in each of the three scary modes, in random order, with a short return between blocks. */
const tourArb: fc.Arbitrary<Step[]> = fc
  .tuple(
    fc.shuffledSubarray([...SCARY_MODES], { minLength: 3, maxLength: 3 }),
    fc.array(fc.tuple(stepPartsArb, qualifyingAwayArb), { minLength: 18, maxLength: 18 }),
    fc.array(fc.tuple(stepPartsArb, lowAwayArb), { minLength: 2, maxLength: 2 }),
    fc.tuple(fc.integer({ min: 4, max: 6 }), fc.integer({ min: 4, max: 6 }), fc.integer({ min: 4, max: 6 })),
  )
  .map(([modes, run, gaps, lens]) => {
    const steps: Step[] = [];
    let k = 0;
    modes.forEach((mode, b) => {
      for (let j = 0; j < lens[b]; j += 1, k += 1) steps.push(buildScareStep(run[k][0], mode, run[k][1]));
      if (b < 2) steps.push(buildStep(gaps[b][0], mode, gaps[b][1]));
    });
    return steps;
  });

export const sequenceArb: fc.Arbitrary<Step[]> = fc.oneof(
  { weight: 4, arbitrary: steadyForArb(scaryModeArb) },
  { weight: 3, arbitrary: switchingArb },
  { weight: 3, arbitrary: streakRunArb },
  { weight: 3, arbitrary: tourArb },
);

const isStreakRun = (steps: readonly Step[]): boolean =>
  steps.length >= 4 && steps[0].input.mode !== 'gentle' &&
  steps.every((s) => s.input.mode === steps[0].input.mode && refAway(s.input.awayMs) >= 5000);

/** True when `steps` hold three consecutive returns in `mode`, each of 5000 ms or more. */
const hasStreak = (steps: readonly Step[], mode: ScaryMode): boolean =>
  steps.some((_, i) => i >= 2 && [steps[i - 2], steps[i - 1], steps[i]].every((s) => s.input.mode === mode && refScares(s.input)));

/** Labels for the coverage floors. */
export function sequenceTags(steps: readonly Step[]): readonly string[] {
  const tags: string[] = [];
  for (const mode of SCARY_MODES) if (hasStreak(steps, mode)) tags.push(`streak:${mode}`);
  if (steps.length >= 12) tags.push('long');
  const qIdx = steps.map((s, i) => (refScares(s.input) ? i : -1)).filter((i) => i >= 0);
  if (qIdx.some((a, k) => k > 0 && a - qIdx[k - 1] > 1 && steps.slice(qIdx[k - 1] + 1, a).some((s) => refAway(s.input.awayMs) < 5000))) {
    tags.push('interleaved');
  }
  if (steps.some((s, i) => i > 0 && s.input.mode !== steps[i - 1].input.mode)) tags.push('mode-change');
  if (isStreakRun(steps)) tags.push('zero-run');
  return tags;
}

/** 300 sequences placed by position: half are tours (a streak in every scary mode), the rest steady, switching or one-mode streaks. */
function coverageSample(): Step[][] {
  const kinds = [tourArb, steadyForArb(scaryModeArb), switchingArb, streakRunArb];
  return Array.from({ length: SAMPLE_SIZE }, (_, i) => {
    const kind = i % 2 === 0 ? kinds[0] : kinds[1 + (Math.floor(i / 2) % 3)];
    return fc.sample(kind, 1)[0];
  });
}

/**
 * Floors per 300 sequences. `streak:*` replace `bind:classic` (114) and `bind:nightmare` (67) with the same
 * values, and `streak:tooScary` takes the larger one (114). The other floors are unchanged. The sample is
 * placed by position (150 tours, 50 each of steady, switching and one-mode streaks). Measured counts are
 * recorded in docs/BUILD_LOG.md (task 25.3).
 */
export const FLOORS: Record<string, number> = {
  'streak:classic': 114,
  'streak:nightmare': 67,
  'streak:tooScary': 114,
  long: 63,
  interleaved: 87,
  'mode-change': 55,
  'zero-run': 42,
};

describe('planReturn does not depend on earlier returns (ghost-dread)', () => {
  // Feature: ghost-dread, Property 12: The plan does not depend on earlier returns; at most one Jumpscare per plan
  // **Validates: Requirements 5.4, 11.7, 11.8, 11.9, 20.3, 20.4**
  it('Property 12: each plan is the same alone, after any other returns and in reverse order, and has at most one Jumpscare', () => {
    fc.assert(
      fc.property(sequenceArb, (steps) => {
        const inOrder = steps.map((s) => planReturn(s.input));
        const reversed = [...steps].reverse().map((s) => planReturn(s.input)).reverse();
        steps.forEach((s, i) => {
          expect(inOrder[i], `step ${i} alone`).toEqual(planReturn(s.input));
          expect(reversed[i], `step ${i} in reverse order`).toEqual(inOrder[i]);
          const plan = inOrder[i];
          // The rung table, step by step, whatever came before.
          expect(plan.jumpscare !== null, `scare at ${i}`).toBe(refJumps(s.input));
          // Req 11.9: one Jumpscare value per plan; False_Calm none or 300 to 800 ms and only with a Jumpscare.
          if (plan.jumpscare === null) expect(plan.falseCalmMs).toBeNull();
          else if (plan.falseCalmMs !== null) {
            expect(plan.falseCalmMs).toBeGreaterThanOrEqual(300);
            expect(plan.falseCalmMs).toBeLessThanOrEqual(800);
          }
          if (s.input.mode === 'gentle') expect(plan.jumpscare, `gentle at ${i}`).toBeNull();
        });
      }),
      { numRuns: NUM_RUNS },
    );
  }, TIMEOUT_MS);

  // Feature: ghost-dread, Property 12: The plan does not depend on earlier returns; at most one Jumpscare per plan
  // **Validates: Requirements 5.4, 20.3, 20.4**
  it('Property 12: a run of returns of 5000 ms or more at the close-up step of one scary mode scares every time, with no gaps', () => {
    fc.assert(
      fc.property(streakRunArb, (steps) => {
        expect(planSequenceScares(steps)).toEqual(steps.map(() => true));
      }),
      { numRuns: NUM_RUNS },
    );
  }, TIMEOUT_MS);

  // Feature: ghost-dread, Property 12: The plan does not depend on earlier returns; at most one Jumpscare per plan
  // **Validates: Requirements 5.4, 20.3**
  it('Property 12: Gentle returns plan no Jumpscare, whatever the away time', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(stepPartsArb, qualifyingAwayArb), { minLength: 1, maxLength: 20 }), (parts) => {
        const steps = parts.map(([p, q]) => buildStep(p, 'gentle', q));
        for (const plan of steps.map((s) => planReturn(s.input))) {
          expect(plan.jumpscare).toBeNull();
          expect(plan.qualifying).toBe(false);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  }, TIMEOUT_MS);

  // Coverage of the input space: the generator must reach each shape often enough.
  it('Property 12 coverage: sequences reach a streak in each scary mode, run long, interleave, switch mode and run one mode', () => {
    const counts = new Map<string, number>();
    for (const steps of coverageSample()) {
      for (const tag of sequenceTags(steps)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    for (const [tag, floor] of Object.entries(FLOORS)) {
      expect(counts.get(tag) ?? 0, tag).toBeGreaterThanOrEqual(floor);
    }
  }, TIMEOUT_MS);
});

function planSequenceScares(steps: readonly Step[]): boolean[] {
  return steps.map((s) => planReturn(s.input).jumpscare !== null);
}
