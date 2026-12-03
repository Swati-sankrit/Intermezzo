import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { EMPTY_PLAN, planReturn, type ReturnInput } from '../returnPlanner';
import { ghostDistance } from '../ghostDistance';
import type { HauntMode } from '../mode';
import type { ReturnPlan } from '../../returnTypes';
import { classify, CLOSE_UP, refCaption, plannerInputArb, referencePlan, refScares } from './plannerReference';
import { returnRollsArb } from './arbitraries';

const NUM_RUNS = 300;
const TIMEOUT_MS = 20_000;
const SAMPLE_SIZE = NUM_RUNS;
/**
 * Floors per 300 inputs (Req 20 replacement table in the design; none lowered, each replacement at least the
 * value it replaces). Measured counts are recorded in docs/BUILD_LOG.md (task 25.3).
 * Mode, reduced motion and the boundary away values are set by position, so those counts have SD 0.
 * `scare:each-scary-mode` counts inputs in Classic, Nightmare or Too Scary (the three modes that can scare).
 */
const FLOORS: Record<string, number> = {
  'mode:gentle': 65,
  'mode:classic': 63,
  'mode:nightmare': 74,
  'mode:tooScary': 83,
  'scare:each-scary-mode': 168,
  'reduced:on': 108,
  'reduced:off': 104,
  qualifying: 78,
  'not-qualifying': 119,
  'away:4999': 42,
  'away:5000': 36,
  'away:5001': 39,
  'jump:classic': 8,
  'jump:nightmare': 29,
  'jump:reduced': 8,
  'falsecalm:present': 7,
  'falsecalm:absent': 13,
  dirty: 169,
};
/** 100 mode slots (22 Gentle, 22 Classic, 25 Nightmare, 31 Too Scary), spread by a stride coprime with 100. */
const MODE_SLOTS: readonly HauntMode[] = [
  ...Array<HauntMode>(22).fill('gentle'),
  ...Array<HauntMode>(22).fill('classic'),
  ...Array<HauntMode>(25).fill('nightmare'),
  ...Array<HauntMode>(31).fill('tooScary'),
];
/** The ladder step at which each mode shows its ordinary close-up (Gentle has none). */
const MODE_CLOSE_UP_STEP: Partial<Record<HauntMode, number>> = { classic: 4, nightmare: 3, tooScary: 2 };
/** Ten away slots: 4999 x3, 5000 x2, 5001 x2, and three drawn from the generator. null means "use the drawn value". */
const AWAY_SLOTS = [4999, 4999, 4999, 5000, 5000, 5001, 5001, null, null, null] as const;
/** Calm rolls with more values at or above 0.75, so a Jumpscare without a False_Calm is common enough. */
const calmCoverageArb: fc.Arbitrary<number> = fc.oneof(
  { weight: 3, arbitrary: fc.constantFrom(0.75, 0.999999, 0.9, 0.8) },
  { weight: 3, arbitrary: fc.double({ min: 0, max: 0.999999, noNaN: true }) },
  { weight: 2, arbitrary: fc.constantFrom(NaN, -1, 1, 1.5, Infinity, -Infinity) },
);

/** SAMPLE_SIZE inputs. Mode, reduced motion and the boundary away values are set by position to cut variance. */
function coverageSample(): ReturnInput[] {
  const drawn = fc.sample(fc.tuple(plannerInputArb, calmCoverageArb), SAMPLE_SIZE);
  return drawn.map(([input, calm], i): ReturnInput => ({
    ...input,
    mode: MODE_SLOTS[(i * 37) % 100],
    awayMs: AWAY_SLOTS[i % AWAY_SLOTS.length] ?? input.awayMs,
    reducedMotion: Math.floor(i / 3) % 2 === 0,
    // Three inputs in four sit on the step where the mode shows its ordinary close-up (the-watcher), so the
    // Jumpscare shapes stay as common as before the ladder; the fourth keeps the drawn step.
    ladderStep: i % 4 === 3 ? input.ladderStep : MODE_CLOSE_UP_STEP[MODE_SLOTS[(i * 37) % 100]] ?? input.ladderStep,
    rolls: { ...input.rolls, calm: i % 4 === 0 ? input.rolls.calm : calm },
  }));
}
type ReturnMode = 'classic' | 'nightmare' | 'tooScary';
const isReturnMode = (input: ReturnInput): input is ReturnInput & { mode: ReturnMode } => input.mode !== 'gentle';

/** Classic, Nightmare and Too Scary inputs only. */
const returnInputArb = plannerInputArb.filter(isReturnMode);
const gentleInputArb = plannerInputArb.map((input): ReturnInput => ({ ...input, mode: 'gentle' }));

/** The plan fields the reference model covers. */
const view = (plan: ReturnPlan) => ({
  durationMs: plan.durationMs,
  qualifying: plan.qualifying,
  ambientFadeMs: plan.ambientFadeMs,
  falseCalmMs: plan.falseCalmMs,
  jumpscare: plan.jumpscare,
  behindYou: plan.behindYou,
  fade: plan.fade,
  glitch: plan.glitch,
  shake: plan.shake,
  evidence: plan.evidence,
  spoiler: plan.spoiler,
});

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

/** Every timed part of a plan as [name, start, end]. */
function parts(plan: ReturnPlan): Array<[string, number, number]> {
  const out: Array<[string, number, number]> = [];
  if (plan.falseCalmMs !== null) out.push(['falseCalm', 0, plan.falseCalmMs]);
  if (plan.jumpscare !== null) out.push(['jumpscare', plan.jumpscare.startMs, plan.jumpscare.startMs + plan.jumpscare.durationMs]);
  if (plan.behindYou !== null) out.push(['behindYou', plan.behindYou.startMs, plan.behindYou.startMs + plan.behindYou.durationMs]);
  if (plan.fade !== null) out.push(['fade', plan.fade.startMs, plan.fade.startMs + plan.fade.durationMs]);
  return out;
}

describe('planReturn (ghost-dread)', () => {
  // Feature: ghost-dread, Property 8: Return plan bounds and determinism
  // **Validates: Requirements 3.2, 3.3, 5.8, 11.4, 11.9, 11.16, 20.13, 20.14**
  it('Property 8: Classic, Nightmare and Too Scary plans keep every duration and part inside its bounds, and Too Scary has no False_Calm', () => {
    fc.assert(
      fc.property(returnInputArb, (input) => {
        const plan = planReturn(input);
        expect(plan.durationMs).toBeGreaterThanOrEqual(2000);
        expect(plan.durationMs).toBeLessThanOrEqual(3000);
        for (const [name, start, end] of parts(plan)) {
          expect(start, name).toBeGreaterThanOrEqual(0);
          expect(end, name).toBeLessThanOrEqual(plan.durationMs);
          expect(end, name).toBeLessThanOrEqual(3000);
        }
        if (plan.falseCalmMs !== null) {
          expect(plan.falseCalmMs).toBeGreaterThanOrEqual(300);
          expect(plan.falseCalmMs).toBeLessThanOrEqual(800);
        }
        if (plan.jumpscare !== null) {
          const j = plan.jumpscare;
          if (plan.behindYou !== null) {
            // Behind You, then the close-up (Too Scary step 3): fixed lengths, no False_Calm.
            expect(plan.behindYou).toEqual({ startMs: 0, durationMs: 1400, caption: refCaption(input.name) });
            expect(j.startMs).toBe(1400);
            expect(j.durationMs).toBe(input.reducedMotion ? 1000 : 1300);
            expect(plan.falseCalmMs).toBeNull();
          } else {
            const [min, max] = input.reducedMotion ? [1000, 1400] : CLOSE_UP[input.mode];
            expect(j.durationMs).toBeGreaterThanOrEqual(min);
            expect(j.durationMs).toBeLessThanOrEqual(max);
            expect(j.startMs).toBe(plan.falseCalmMs ?? 0);
          }
          expect(j.render).toBe(input.reducedMotion ? 'fade' : 'full');
          expect(plan.ambientFadeMs).toBe(300);
          expect(plan.qualifying).toBe(true);
          if (input.mode === 'tooScary') expect(plan.falseCalmMs).toBeNull();
          // The shake: Too Scary with reduced motion off only, short.
          if (input.mode === 'tooScary' && !input.reducedMotion) {
            expect(plan.shake).not.toBeNull();
            expect(plan.shake?.durationMs).toBeLessThanOrEqual(300);
          } else {
            expect(plan.shake).toBeNull();
          }
        } else {
          expect(plan.shake).toBeNull();
          expect(plan.ambientFadeMs).toBe(600);
        }
        expect(plan.ghostLingerMs).toBeLessThanOrEqual(plan.durationMs);
        // Reduced motion: one 600 ms fade that starts where the Jumpscare ends, or at 0.
        if (input.reducedMotion) {
          const jumpEnd = plan.jumpscare === null ? 0 : plan.jumpscare.startMs + plan.jumpscare.durationMs;
          expect(plan.fade).toEqual({ startMs: jumpEnd, durationMs: 600 });
          expect(plan.durationMs).toBeGreaterThanOrEqual(Math.min(3000, jumpEnd + 600 + 300));
        } else {
          expect(plan.fade).toBeNull();
        }
      }),
      { numRuns: NUM_RUNS },
    );
  }, TIMEOUT_MS);

  // Feature: ghost-dread, Property 8: Return plan bounds and determinism
  // **Validates: Requirements 5.8, 11.2, 11.4, 11.9, 11.16**
  it('Property 8: the plan equals the independent reference model (the decision table), including for sanitised inputs', () => {
    fc.assert(
      fc.property(returnInputArb, (input) => {
        const plan = planReturn(input);
        const expected = referencePlan(input);
        expect(view(plan)).toEqual(expected);
        expect(plan.qualifying).toBe(refScares(input));
        expect(plan.ghostStep).toBe(ghostDistance(input.lookAwayCount));
        expect(plan.glitch).toBeNull();
        expect(plan.evidence).toBeNull();
        expect(plan.spoiler).toBeNull();
      }),
      { numRuns: NUM_RUNS },
    );
  }, TIMEOUT_MS);

  // Feature: ghost-dread, Property 8: Return plan bounds and determinism
  // **Validates: Requirements 11.2, 11.4**
  it('Property 8: equal inputs give deep-equal plans and the input is not changed', () => {
    fc.assert(
      fc.property(plannerInputArb, (input) => {
        const snapshot = structuredClone(input);
        const frozen = deepFreeze(structuredClone(input));
        const a = planReturn(frozen);
        const b = planReturn(frozen);
        const c = planReturn(structuredClone(input));
        expect(b).toEqual(a);
        expect(c).toEqual(a);
        expect(frozen).toEqual(snapshot);
      }),
      { numRuns: NUM_RUNS },
    );
  }, TIMEOUT_MS);

  // Feature: ghost-dread, Property 8: Return plan bounds and determinism
  // **Validates: Requirements 3.2, 11.4**
  it('Property 8: Gentle gives the empty plan, with no Return_Moment and no optional parts', () => {
    fc.assert(
      fc.property(gentleInputArb, (input) => {
        const plan = planReturn(input);
        expect(plan).toEqual(EMPTY_PLAN);
        expect(plan.durationMs).toBe(0);
        expect(plan.ambientFadeMs).toBe(600);
        expect(plan.jumpscare).toBeNull();
      }),
      { numRuns: NUM_RUNS },
    );
  }, TIMEOUT_MS);

  // Feature: ghost-dread, Property 8: Return plan bounds and determinism
  // **Validates: Requirements 5.8, 11.4**
  it('Property 8: qualifying and the Jumpscare flip exactly at 5000 ms away in each scary mode', () => {
    const base = (mode: ReturnMode, awayMs: number): ReturnInput => ({
      mode,
      awayMs,
      rolls: { calm: 0, calmLen: 0, jumpLen: 0, glitchLen: 0, flickers: 0, evidence: 0, evidenceMsg: 0, evidenceRun: 0, spoiler: 0 },
      reducedMotion: false,
      paragraph: 'A quiet paragraph.',
      lookAwayCount: 0, ladderStep: 4, behindYou: false, name: null,
      spoiler: null,
      messages: [],
    });
    for (const mode of ['classic', 'nightmare', 'tooScary'] as const) {
      expect(planReturn(base(mode, 4999)).qualifying).toBe(false);
      expect(planReturn(base(mode, 4999)).jumpscare).toBeNull();
      expect(planReturn(base(mode, 5000)).qualifying).toBe(true);
      expect(planReturn(base(mode, 5000)).jumpscare).not.toBeNull();
      expect(planReturn(base(mode, 5001)).jumpscare).not.toBeNull();
      expect(planReturn(base(mode, NaN)).qualifying).toBe(false);
      expect(planReturn(base(mode, -20_000)).qualifying).toBe(false);
      expect(planReturn(base(mode, Number.MAX_VALUE)).qualifying).toBe(true);
    }
  });
  // Feature: ghost-dread, Property 8: Return plan bounds and determinism
  // **Validates: Requirements 3.2, 11.4**
  it('Property 8: sanitised rolls give a valid plan for any numbers', () => {
    const anyNumber = fc.oneof(fc.double({ noNaN: false }), fc.constantFrom(0, -0, 1, Infinity, -Infinity, NaN));
    fc.assert(
      fc.property(
        returnRollsArb,
        fc.record({ calm: anyNumber, calmLen: anyNumber, jumpLen: anyNumber }),
        fc.boolean(),
        anyNumber,
        fc.constantFrom<ReturnMode>('classic', 'nightmare', 'tooScary'),
        (clean, wild, reduced, away, mode) => {
          const input: ReturnInput = {
            mode,
            awayMs: away,
            rolls: { ...clean, ...wild },
            reducedMotion: reduced,
            paragraph: '',
            lookAwayCount: 0, ladderStep: 4, behindYou: false, name: null,
            spoiler: null,
            messages: [],
          };
          const plan = planReturn(input);
          expect(view(plan)).toEqual(referencePlan({ ...input, mode }));
          expect(plan.durationMs).toBeGreaterThanOrEqual(2000);
          expect(plan.durationMs).toBeLessThanOrEqual(3000);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  }, TIMEOUT_MS);

  // Coverage of the input space: the generator must reach each case often enough.
  it('Property 8 coverage: the generator reaches every mode, boundary and plan shape', () => {
    const counts = new Map<string, number>();
    for (const input of coverageSample()) {
      for (const tag of classify(input, planReturn(input))) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    for (const [tag, floor] of Object.entries(FLOORS)) {
      expect(counts.get(tag) ?? 0, tag).toBeGreaterThanOrEqual(floor);
    }
  }, TIMEOUT_MS);
});
