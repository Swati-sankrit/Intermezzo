// Feature: ghost-dread, Property 37: The shake plan stays inside its bounds
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { SHAKE_MAX_MS, SHAKE_MAX_PX, planShake, shakeOffset } from '../returnRules';

const NUM_RUNS = 200;

const requestArb = fc.oneof(
  { weight: 6, arbitrary: fc.double({ min: 0, max: 5000, noNaN: true }) },
  { weight: 2, arbitrary: fc.constantFrom(0, -0, -1, 1, 16, 250, 300, 300.0001, 1e9, Infinity, -Infinity, NaN) },
  { weight: 1, arbitrary: fc.constant(undefined) },
);

describe('Property 37: the shake plan stays inside its bounds', () => {
  // **Validates: Requirements 20.15**
  it('is null under reduced motion and otherwise at most 300 ms and 6 px, with every offset inside the amplitude', () => {
    const stats = { reduced: 0, planned: 0, none: 0 };
    fc.assert(
      fc.property(requestArb, fc.boolean(), fc.double({ min: -50, max: 400, noNaN: true }), (ms, reduced, elapsed) => {
        const plan = planShake(ms, reduced);
        if (reduced) {
          stats.reduced++;
          expect(plan).toBeNull();
          return;
        }
        if (plan === null) {
          stats.none++;
          // Without reduced motion only a missing, invalid or zero request gives no shake.
          expect(ms === undefined || !Number.isFinite(ms) || ms <= 0).toBe(true);
          return;
        }
        stats.planned++;
        expect(plan.durationMs).toBeGreaterThan(0);
        expect(plan.durationMs).toBeLessThanOrEqual(SHAKE_MAX_MS);
        expect(plan.amplitudePx).toBeGreaterThan(0);
        expect(plan.amplitudePx).toBeLessThanOrEqual(SHAKE_MAX_PX);
        const o = shakeOffset(plan, elapsed);
        expect(Math.abs(o.x)).toBeLessThanOrEqual(SHAKE_MAX_PX);
        expect(Math.abs(o.y)).toBeLessThanOrEqual(SHAKE_MAX_PX);
        // At rest outside the shake.
        if (elapsed < 0 || elapsed >= plan.durationMs) expect(o).toEqual({ x: 0, y: 0 });
      }),
      { numRuns: NUM_RUNS },
    );
    // Coverage: every branch ran in this process.
    expect(stats.reduced).toBeGreaterThan(20);
    expect(stats.planned).toBeGreaterThan(20);
    expect(stats.none).toBeGreaterThan(0);
  });
});
