/**
 * The deterministic Jumpscare decision (Requirements 5.4, 20.3, 20.4, 20.13, 20.14), by example:
 * 4999 ms and 5000 ms in each mode, reduced motion, the shake and the close-up range of each mode.
 */
import { describe, expect, it } from 'vitest';
import { planReturn, type ReturnInput, type ReturnRolls } from '../returnPlanner';
import type { HauntMode } from '../mode';

const ROLLS: ReturnRolls = {
  calm: 0, calmLen: 0, jumpLen: 0, glitchLen: 0, flickers: 0, evidence: 0, evidenceMsg: 0, evidenceRun: 0, spoiler: 0,
};

/** Each mode at the ladder step where it shows its ordinary close-up (the-watcher). */
const CLOSE_UP_STEP = { classic: 4, nightmare: 3, tooScary: 2 } as const;
function input(mode: HauntMode, awayMs: number, over: Partial<ReturnInput> = {}, rolls: Partial<ReturnRolls> = {}): ReturnInput {
  return {
    mode, awayMs, rolls: { ...ROLLS, ...rolls }, reducedMotion: false,
    paragraph: 'A quiet paragraph.', lookAwayCount: 0, ladderStep: CLOSE_UP_STEP[mode === 'gentle' ? 'classic' : mode], behindYou: false, name: null, spoiler: null, messages: [], ...over,
  };
}

describe('Jumpscare decision at 4999 and 5000 ms', () => {
  it('Gentle plans none at either time', () => {
    for (const awayMs of [4999, 5000, 60_000]) {
      const plan = planReturn(input('gentle', awayMs));
      expect(plan.jumpscare).toBeNull();
      expect(plan.durationMs).toBe(0);
    }
  });

  it.each(['classic', 'nightmare', 'tooScary'] as const)('%s: none at 4999 ms, a Jumpscare at 5000 ms', (mode) => {
    const below = planReturn(input(mode, 4999));
    expect(below.jumpscare).toBeNull();
    expect(below.qualifying).toBe(false);
    const at = planReturn(input(mode, 5000));
    expect(at.jumpscare).not.toBeNull();
    expect(at.qualifying).toBe(true);
  });

  it.each(['classic', 'nightmare', 'tooScary'] as const)('%s: reduced motion keeps the decision and renders a fade', (mode) => {
    for (const awayMs of [4999, 5000]) {
      const full = planReturn(input(mode, awayMs));
      const reduced = planReturn(input(mode, awayMs, { reducedMotion: true }));
      expect(reduced.jumpscare === null).toBe(full.jumpscare === null);
      expect(reduced.glitch).toBeNull();
      expect(reduced.shake).toBeNull();
      if (reduced.jumpscare !== null) {
        expect(reduced.jumpscare.render).toBe('fade');
        expect(reduced.jumpscare.durationMs).toBeGreaterThanOrEqual(1000);
        expect(reduced.jumpscare.durationMs).toBeLessThanOrEqual(1400);
      }
    }
  });
});

describe('shake', () => {
  it('is planned only for a Too Scary Jumpscare with reduced motion off, at most 300 ms', () => {
    const shake = planReturn(input('tooScary', 5000)).shake;
    expect(shake).not.toBeNull();
    expect(shake!.durationMs).toBeGreaterThan(0);
    expect(shake!.durationMs).toBeLessThanOrEqual(300);
    expect(planReturn(input('tooScary', 5000, { reducedMotion: true })).shake).toBeNull();
    expect(planReturn(input('tooScary', 4999)).shake).toBeNull();
    expect(planReturn(input('classic', 5000)).shake).toBeNull();
    expect(planReturn(input('nightmare', 5000)).shake).toBeNull();
  });
});

describe('close-up range per mode', () => {
  const range: Record<'classic' | 'nightmare' | 'tooScary', [number, number]> = {
    classic: [700, 1200], nightmare: [1200, 1800], tooScary: [2200, 3000],
  };

  it.each(['classic', 'nightmare', 'tooScary'] as const)('%s runs from the lowest to the highest value and ends by 3000 ms', (mode) => {
    const short = planReturn(input(mode, 5000, {}, { jumpLen: 0, calm: 0.99 })).jumpscare!;
    const long = planReturn(input(mode, 5000, {}, { jumpLen: 0.999999, calm: 0.99 })).jumpscare!;
    expect(short.durationMs).toBe(range[mode][0]);
    expect(long.durationMs).toBe(range[mode][1]);
    expect(long.startMs + long.durationMs).toBeLessThanOrEqual(3000);
  });

  it('the longest close-up never has a False_Calm that pushes it past 3000 ms, and Too Scary has none', () => {
    const wild = { calm: 0, calmLen: 0.999999, jumpLen: 0.999999 };
    const nightmare = planReturn(input('nightmare', 5000, {}, wild));
    expect(nightmare.falseCalmMs).toBe(800);
    expect(nightmare.jumpscare).toEqual({ startMs: 800, durationMs: 1800, render: 'full' });
    expect(nightmare.durationMs).toBeLessThanOrEqual(3000);
    const tooScary = planReturn(input('tooScary', 5000, {}, wild));
    expect(tooScary.falseCalmMs).toBeNull();
    expect(tooScary.jumpscare).toEqual({ startMs: 0, durationMs: 3000, render: 'full' });
    expect(tooScary.durationMs).toBe(3000);
  });

  it('for the same rolls the close-up grows from Classic to Nightmare to Too Scary', () => {
    const rolls = { jumpLen: 0.5, calm: 0.99 };
    const lengths = (['classic', 'nightmare', 'tooScary'] as const).map(
      (m) => planReturn(input(m, 5000, {}, rolls)).jumpscare!.durationMs,
    );
    expect(lengths[0]).toBeLessThan(lengths[1]);
    expect(lengths[1]).toBeLessThan(lengths[2]);
  });
});
