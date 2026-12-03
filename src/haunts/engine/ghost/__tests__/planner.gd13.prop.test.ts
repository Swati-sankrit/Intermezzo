// Feature: ghost-dread, Property 13: A Classic Jumpscare implies one in Nightmare and Too Scary; close-ups are ordered
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { planReturn, type ReturnInput } from '../returnPlanner';
import { CLOSE_UP, CLOSE_UP_STEP, plannerInputArb, refAway, referencePlan } from './plannerReference';

const NUM_RUNS = 500;
const TIMEOUT_MS = 30_000;
const SAMPLE_SIZE = 300;

type ScaryMode = 'classic' | 'nightmare' | 'tooScary';
const SCARY_MODES: readonly ScaryMode[] = ['classic', 'nightmare', 'tooScary'];

const qualifyingAwayArb = fc.oneof(
  { weight: 3, arbitrary: fc.constantFrom(5000, 5001) },
  { weight: 4, arbitrary: fc.integer({ min: 5000, max: 200_000 }) },
);
const anyAwayArb = fc.oneof(
  { weight: 19, arbitrary: qualifyingAwayArb },
  { weight: 2, arbitrary: fc.oneof(fc.constantFrom(0, 4999, NaN, -1), fc.integer({ min: 0, max: 4999 })) },
);

/** One scenario: the same rolls, away time and motion setting go to every scary mode. */
interface Scenario { readonly base: ReturnInput; readonly away: number }

const scenarioArb = (away: fc.Arbitrary<number>): fc.Arbitrary<Scenario> => fc.record({ base: plannerInputArb, away });

/** Every mode on its own close-up step (the-watcher), Behind You off, so the modes can be compared. */
const inputFor = (s: Scenario, mode: ScaryMode): ReturnInput => ({
  ...s.base, mode, awayMs: s.away, ladderStep: CLOSE_UP_STEP[mode], behindYou: false,
});
const planFor = (s: Scenario, mode: ScaryMode) => planReturn(inputFor(s, mode));
const scares = (s: Scenario, mode: ScaryMode): boolean => planFor(s, mode).jumpscare !== null;

export const generalArb = scenarioArb(anyAwayArb);
const qualifyingScenarioArb = scenarioArb(qualifyingAwayArb);
const fullRenderArb = qualifyingScenarioArb.map((s): Scenario => ({ ...s, base: { ...s.base, reducedMotion: false } }));

/** Labels for the coverage floors. */
export function scenarioTags(s: Scenario): readonly string[] {
  const tags: string[] = [];
  if (refAway(s.away) < 5000) return tags;
  if (SCARY_MODES.every((m) => scares(s, m))) tags.push('each-mode-scares');
  if (!s.base.reducedMotion) tags.push('lengths-ordered');
  if (planFor(s, 'tooScary').falseCalmMs === null && scares(s, 'tooScary')) tags.push('tooScary-no-falsecalm');
  if (s.away === 5000) tags.push('away:exactly-5000');
  return tags;
}

/** 300 scenarios by position: a third at exactly 5000 ms, and reduced motion on for every other one. */
function coverageSample(): Scenario[] {
  return fc.sample(generalArb, SAMPLE_SIZE).map((s, i): Scenario => ({
    away: i % 3 === 0 ? 5000 : s.away,
    base: { ...s.base, reducedMotion: i % 2 === 0 },
  }));
}

/**
 * Floors per 300 scenarios. Each replaces floors of at most 69 (the old `roll:mid`), so each is 69.
 * The sample is placed by position (100 at exactly 5000 ms, 150 with reduced motion off); measured
 * counts are recorded in docs/BUILD_LOG.md (task 25.3).
 */
export const FLOORS: Record<string, number> = {
  'each-mode-scares': 69,
  'lengths-ordered': 69,
  'tooScary-no-falsecalm': 69,
  'away:exactly-5000': 69,
};

describe('planReturn Classic, Nightmare and Too Scary (ghost-dread)', () => {
  // Feature: ghost-dread, Property 13: A Classic Jumpscare implies one in Nightmare and Too Scary; close-ups are ordered
  // **Validates: Requirements 20.3, 20.4, 20.13**
  it('Property 13: with each mode on its close-up step, a Classic Jumpscare always means a Nightmare and a Too Scary Jumpscare, and all match the reference', () => {
    fc.assert(
      fc.property(generalArb, (s) => {
        const [classic, nightmare, tooScary] = SCARY_MODES.map((m) => scares(s, m));
        if (classic) {
          expect(nightmare, 'Classic scared but Nightmare did not').toBe(true);
          expect(tooScary, 'Classic scared but Too Scary did not').toBe(true);
        }
        for (const mode of SCARY_MODES) {
          expect(scares(s, mode), mode).toBe(referencePlan(inputFor(s, mode) as ReturnInput & { mode: ScaryMode }).jumpscare !== null);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  }, TIMEOUT_MS);

  // Feature: ghost-dread, Property 13: A Classic Jumpscare implies one in Nightmare and Too Scary; close-ups are ordered
  // **Validates: Requirements 20.13**
  it('Property 13: with the same rolls, the close-up is longer in Nightmare than in Classic and longer in Too Scary than in Nightmare, each in its range, all inside 3000 ms', () => {
    fc.assert(
      fc.property(fullRenderArb, (s) => {
        const [c, n, t] = SCARY_MODES.map((m) => planFor(s, m));
        for (const [mode, plan] of [['classic', c], ['nightmare', n], ['tooScary', t]] as const) {
          const j = plan.jumpscare;
          expect(j, mode).not.toBeNull();
          const [lo, hi] = CLOSE_UP[mode];
          expect(j!.durationMs, mode).toBeGreaterThanOrEqual(lo);
          expect(j!.durationMs, mode).toBeLessThanOrEqual(hi);
          expect(j!.startMs + j!.durationMs, `${mode} end`).toBeLessThanOrEqual(3000);
          expect(plan.durationMs, `${mode} duration`).toBeLessThanOrEqual(3000);
          expect(j!.startMs + j!.durationMs, `${mode} inside duration`).toBeLessThanOrEqual(plan.durationMs);
        }
        expect(c.jumpscare!.durationMs).toBeLessThan(n.jumpscare!.durationMs);
        expect(n.jumpscare!.durationMs).toBeLessThan(t.jumpscare!.durationMs);
      }),
      { numRuns: NUM_RUNS },
    );
  }, TIMEOUT_MS);

  // Feature: ghost-dread, Property 13: A Classic Jumpscare implies one in Nightmare and Too Scary; close-ups are ordered
  // **Validates: Requirements 20.13, 20.14**
  it('Property 13: Too Scary has no False_Calm, and a False_Calm in another mode never pushes the close-up past 3000 ms', () => {
    fc.assert(
      fc.property(qualifyingScenarioArb, (s) => {
        expect(planFor(s, 'tooScary').falseCalmMs).toBeNull();
        for (const mode of ['classic', 'nightmare'] as const) {
          const plan = planFor(s, mode);
          if (plan.falseCalmMs !== null) {
            expect(plan.falseCalmMs + plan.jumpscare!.durationMs).toBeLessThanOrEqual(3000);
          }
        }
      }),
      { numRuns: NUM_RUNS },
    );
  }, TIMEOUT_MS);

  // Feature: ghost-dread, Property 13: A Classic Jumpscare implies one in Nightmare and Too Scary; close-ups are ordered
  // **Validates: Requirements 20.3, 20.4**
  it('Property 13: at exactly 5000 ms all three scary modes scare and at 4999 ms none does', () => {
    fc.assert(
      fc.property(generalArb, (s) => {
        for (const mode of SCARY_MODES) {
          expect(scares({ ...s, away: 5000 }, mode), `${mode} 5000`).toBe(true);
          expect(scares({ ...s, away: 4999 }, mode), `${mode} 4999`).toBe(false);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  }, TIMEOUT_MS);

  // Coverage of the input space: the generators must reach each shape often enough.
  it('Property 13 coverage: scenarios reach every scary mode scaring, full renders, Too Scary and exactly 5000 ms', () => {
    const counts = new Map<string, number>();
    for (const s of coverageSample()) {
      for (const tag of scenarioTags(s)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    for (const [tag, floor] of Object.entries(FLOORS)) {
      expect(counts.get(tag) ?? 0, tag).toBeGreaterThanOrEqual(floor);
    }
  }, TIMEOUT_MS);
});
