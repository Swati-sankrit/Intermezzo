// Feature: the-watcher, Behind You. The two effects against the real planner: when each runs, and what it asks of the gate.
import { afterEach, describe, expect, it } from 'vitest';
import * as behindYou from '../behindYou';
import * as behindYouSound from '../behindYouSound';
import * as jumpscare from '../jumpscare';
import { setPreviewSource } from '../engine/ghost/behindYouSource';
import type { CctvSpec, PreviewSource } from '../engine/ghost/cctv';
import { planReturn, type ReturnInput } from '../engine/ghost/returnPlanner';
import type { HauntMode, ReturnPlan, ReturnPort } from '../engine/types';

const ROLLS = { calm: 0.9, calmLen: 0, jumpLen: 0.5, glitchLen: 0, flickers: 0, evidence: 0, evidenceMsg: 0, evidenceRun: 0, spoiler: 0 };
function planFor(mode: HauntMode, ladderStep: number, behind: boolean): ReturnPlan {
  const input: ReturnInput = {
    mode, awayMs: 8000, rolls: ROLLS, reducedMotion: false, paragraph: 'A quiet paragraph.', lookAwayCount: 0,
    ladderStep, behindYou: behind, name: 'Ada', spoiler: null, messages: [],
  };
  return planReturn(input);
}
function fakePort() {
  const log = { cctv: [] as CctvSpec[], removed: 0, jumps: [] as { attackMs?: number; maxMs: number }[], gains: [] as number[], closed: 0 };
  const port = {
    audio: { setGain: (g: number) => log.gains.push(g) },
    playJump: (o: { attackMs?: number; maxMs: number }) => (log.jumps.push(o), true),
    visual: { createCctv: (s: CctvSpec) => (log.cctv.push(s), { remove: () => void (log.removed += 1) }) },
    close: () => void (log.closed += 1),
  } as unknown as ReturnPort;
  return { port, log };
}
const on: PreviewSource = { isOn: () => true, draw: () => null };
afterEach(() => {
  setPreviewSource(null);
  behindYou.end();
  behindYouSound.end();
  jumpscare.end();
});

describe('when each effect runs', () => {
  it('Nightmare step 4 with Behind You: the picture and its sound for 2.5 s, and no close-up', () => {
    const plan = planFor('nightmare', 4, true);
    expect(behindYou.span(plan)).toEqual({ startMs: 0, endMs: 2500 });
    expect(behindYouSound.span(plan)).toEqual({ startMs: 0, endMs: 2500 });
    expect(jumpscare.span(plan)).toBeNull();
    expect(plan.durationMs).toBeLessThanOrEqual(3000);
  });
  it('Too Scary step 3: the picture for 1.4 s, then the close-up with the one sound', () => {
    const plan = planFor('tooScary', 3, true);
    expect(behindYou.span(plan)).toEqual({ startMs: 0, endMs: 1400 });
    expect(behindYouSound.span(plan)).toBeNull(); // the close-up plays the sound
    expect(jumpscare.span(plan)).toEqual({ startMs: 1400, endMs: 2700 });
    expect(plan.durationMs).toBeLessThanOrEqual(3000);
  });
  it('not eligible: neither effect runs and the close-up takes its place', () => {
    for (const [mode, step] of [['nightmare', 4], ['tooScary', 2], ['tooScary', 3]] as const) {
      const plan = planFor(mode, step, false);
      expect(behindYou.span(plan), `${mode} ${step}`).toBeNull();
      expect(behindYouSound.span(plan), `${mode} ${step}`).toBeNull();
      expect(jumpscare.span(plan), `${mode} ${step}`).not.toBeNull();
    }
  });
  it('Gentle and Classic never plan Behind You, even when allowed', () => {
    for (const step of [0, 1, 2, 3, 4, 9]) {
      expect(planFor('gentle', step, true).behindYou).toBeNull();
      expect(planFor('classic', step, true).behindYou).toBeNull();
    }
  });
});

describe('what each effect asks of the gate', () => {
  it('the picture takes the source from the slot, with the planned caption', () => {
    setPreviewSource(on);
    const { port, log } = fakePort();
    behindYou.begin(planFor('nightmare', 4, true), port);
    expect(log.cctv).toHaveLength(1);
    expect(log.cctv[0].source).toBe(on);
    expect(log.cctv[0].caption).toBe("Ada… don't turn around.");
    behindYou.end();
    expect(log.removed).toBe(1);
  });
  it('shows nothing when the camera has gone off since the plan was made, or there is no source', () => {
    const { port, log } = fakePort();
    behindYou.begin(planFor('nightmare', 4, true), port);
    setPreviewSource({ isOn: () => false, draw: () => null });
    behindYou.begin(planFor('nightmare', 4, true), port);
    expect(log.cctv).toEqual([]);
  });
  it('the sound is one Jump_Sound with an attack of at least 20 ms that ends inside the moment', () => {
    const plan = planFor('nightmare', 4, true);
    const { port, log } = fakePort();
    behindYouSound.begin(plan, port);
    expect(log.jumps).toHaveLength(1);
    expect(log.jumps[0].attackMs).toBeGreaterThanOrEqual(20);
    expect(log.jumps[0].maxMs).toBeLessThanOrEqual(plan.durationMs - 100);
    expect(log.gains.every((g) => g <= 1)).toBe(true);
    behindYouSound.end();
    expect(log.closed).toBe(1);
  });
  it('the effects are declared for the three scary modes only, and only the sound opens the jump channel', () => {
    for (const fx of [behindYou, behindYouSound]) expect(fx.modes).toEqual(['classic', 'nightmare', 'tooScary']);
    expect((behindYouSound as { jumpSound?: boolean }).jumpSound).toBe(true);
    expect((behindYou as { jumpSound?: boolean }).jumpSound).toBeUndefined();
  });
});
