/**
 * Demo switch (ghost-dread task 23, Requirement 18). Real planner and, for the last case, the real
 * return controller, gate and Jumpscare effect on the fake scheduler. Nothing under test is mocked.
 */
import { describe, expect, it } from 'vitest';
import * as jumpscare from '../../../jumpscare';
import { createReturnController } from '../../returnMoment';
import { createFakeEvidenceHost, createFakeReading, createFakeSpoilerHost } from '../../__tests__/fakes';
import { makeEnv, noRetire } from '../../__tests__/returnMomentEnv';
import { DEMO_AWAY_MS } from '../planParts';
import { EMPTY_PLAN, planReturn, type ReturnInput, type ReturnRolls } from '../returnPlanner';

const ROLL_KEYS: readonly (keyof ReturnRolls)[] = [
  'jump', 'calm', 'calmLen', 'jumpLen', 'glitchLen', 'flickers', 'evidence', 'evidenceMsg', 'evidenceRun', 'spoiler',
];

/** Small seeded generator (mulberry32), so every roll set is reproducible. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rolls with the jump roll high, so the normal odds give no Jumpscare. */
function rollsFor(seed: number): ReturnRolls {
  const next = seeded(seed);
  const rolls = {} as Record<keyof ReturnRolls, number>;
  for (const key of ROLL_KEYS) rolls[key] = next();
  rolls.jump = 0.999;
  return rolls;
}

function input(over: Partial<ReturnInput>, seed = 1): ReturnInput {
  return {
    mode: 'classic', awayMs: 8000, history: [], rolls: rollsFor(seed), reducedMotion: false,
    paragraph: 'The candle burned low.', lookAwayCount: 0, spoiler: null, messages: [], ...over,
  };
}

const SEEDS = [1, 7, 42, 1234, 99999];
const withoutDemo = (i: ReturnInput): ReturnInput => {
  const { demo: _demo, ...rest } = i;
  return rest;
};

describe('planReturn with demo (Requirement 18)', () => {
  it('has the 8000 ms threshold', () => {
    expect(DEMO_AWAY_MS).toBe(8000);
  });

  it.each(['classic', 'nightmare'] as const)('plans a Jumpscare at 8000 ms in %s, at several roll sets', (mode) => {
    for (const seed of SEEDS) {
      const base = input({ mode }, seed);
      expect(planReturn(withoutDemo(base)).jumpscare).toBeNull();
      expect(planReturn({ ...base, demo: true }).jumpscare).not.toBeNull();
    }
  });

  it('ignores the frequency limit: a Jumpscare is planned right after one', () => {
    for (const mode of ['classic', 'nightmare'] as const) {
      for (const history of [[true], [true, true], [false, true]]) {
        const plan = planReturn(input({ mode, history, awayMs: 9000, demo: true }, 5));
        expect(plan.jumpscare).not.toBeNull();
      }
    }
  });

  it('7999 ms gives the same plan as without demo', () => {
    for (const mode of ['classic', 'nightmare'] as const) {
      for (const seed of SEEDS) {
        const base = input({ mode, awayMs: 7999 }, seed);
        expect(planReturn({ ...base, demo: true })).toEqual(planReturn(withoutDemo(base)));
      }
    }
  });

  it('Gentle with demo gives the empty plan', () => {
    for (const awayMs of [8000, 20_000]) {
      expect(planReturn(input({ mode: 'gentle', awayMs, demo: true }))).toEqual(EMPTY_PLAN);
    }
  });

  it('reduced motion with demo adds nothing and plans no Jumpscare', () => {
    for (const mode of ['classic', 'nightmare'] as const) {
      for (const awayMs of [8000, 12_000]) {
        const base = input({ mode, awayMs, reducedMotion: true }, 3);
        const plan = planReturn({ ...base, demo: true });
        expect(plan).toEqual(planReturn(withoutDemo(base)));
        expect(plan.jumpscare).toBeNull();
      }
    }
  });

  it('demo false or missing gives the plan for the same input without the field', () => {
    for (const mode of ['classic', 'nightmare'] as const) {
      for (const awayMs of [0, 7999, 8000, 9000, 12_000]) {
        for (const seed of SEEDS) {
          const base = input({ mode, awayMs, history: [false] }, seed);
          expect(planReturn({ ...base, demo: false })).toEqual(planReturn(withoutDemo(base)));
        }
      }
    }
  });
});

describe('return controller with demo', () => {
  function run(demo: boolean) {
    const env = makeEnv(seeded(11));
    // The test DOM has no layout; give the hosts a size so the close-up picture can be fitted.
    const sized = (el: Element, width: number, height: number): void => {
      el.getBoundingClientRect = () => ({ width, height, x: 0, y: 0, top: 0, left: 0, right: width, bottom: height, toJSON: () => ({}) });
    };
    sized(env.root, 1000, 700);
    for (const side of env.root.children) sized(side, 300, 600);
    const c = createReturnController({
      gate: env.gate, effects: [jumpscare], scheduler: env.scheduler, random: () => 0.999, demo,
      reading: createFakeReading({ activeParagraph: 'The candle burned low in the quiet hall.' }),
      evidence: createFakeEvidenceHost(), spoiler: createFakeSpoilerHost(),
      warn: (m) => void env.warnings.push(m),
    });
    const plan = c.begin({ mode: 'classic', awayMs: 9000, lookAwayCount: 0, reducedMotion: false }, noRetire);
    return { env, c, plan };
  }
  const closeUps = (env: ReturnType<typeof makeEnv>): HTMLElement[] =>
    env.overlays().filter((o) => o.getAttribute('data-overlay-kind') === 'jumpscare' && o.querySelector('img') !== null);

  it('a 9000 ms look-away in Classic shows the close-up inside the Return_Moment', () => {
    const { env, c, plan } = run(true);
    if (plan === null || plan.jumpscare === null) throw new Error('expected a Jumpscare plan from the controller');
    expect(plan.qualifying).toBe(false);
    // With these rolls there is no False_Calm, so the close-up begins with the moment.
    if (plan.jumpscare.startMs > 0) expect(closeUps(env)).toHaveLength(0);
    env.scheduler.advance(plan.jumpscare.startMs);
    expect(closeUps(env)).toHaveLength(1);
    expect(plan.jumpscare.startMs + plan.jumpscare.durationMs).toBeLessThanOrEqual(3000);
    env.scheduler.advance(3000);
    expect(c.running()).toBe(false);
    expect(env.overlays()).toHaveLength(0);
    expect(env.warnings).toEqual([]);
  });

  it('without demo the same look-away shows no close-up', () => {
    const { env, plan } = run(false);
    expect(plan?.jumpscare).toBeNull();
    env.scheduler.advance(3000);
    expect(closeUps(env)).toHaveLength(0);
  });
});
