// Feature: the-watcher, Property: ladder step bounds, rise, drop and Gentle
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  INITIAL_LADDER, MAX_STEP, clampToMode, focusRewardMs, maxStep, onDistraction, onFocusReward, rungFor,
  type LadderState,
} from '../ladder';
import { HAUNT_MODES, type HauntMode } from '../mode';

const modeArb = fc.constantFrom<HauntMode>(...HAUNT_MODES);
type Event = 'distraction' | 'reward';
const eventsArb = fc.array(fc.constantFrom<Event>('distraction', 'reward'), { maxLength: 60 });

function run(mode: HauntMode, events: readonly Event[]): LadderState[] {
  let state = INITIAL_LADDER;
  const trail = [state];
  for (const e of events) {
    state = e === 'distraction' ? onDistraction(state, mode) : onFocusReward(state, mode).state;
    trail.push(state);
  }
  return trail;
}

describe('ladder properties', () => {
  it('the step never exceeds its mode maximum and never goes below 0', () => {
    fc.assert(
      fc.property(modeArb, eventsArb, (mode, events) => {
        for (const s of run(mode, events)) {
          expect(s.step).toBeGreaterThanOrEqual(0);
          expect(s.step).toBeLessThanOrEqual(maxStep(mode));
        }
      }),
      { numRuns: 300 },
    );
  });

  it('a distraction raises the step by at most one', () => {
    fc.assert(
      fc.property(modeArb, fc.integer({ min: 0, max: MAX_STEP }), (mode, step) => {
        const next = onDistraction(clampToMode({ step }, mode), mode);
        const before = clampToMode({ step }, mode).step;
        expect(next.step - before).toBeGreaterThanOrEqual(0);
        expect(next.step - before).toBeLessThanOrEqual(1);
      }),
      { numRuns: 300 },
    );
  });

  it('a focus reward drops the step by exactly one when it is above 0, else changes nothing', () => {
    fc.assert(
      fc.property(
        fc.constantFrom<HauntMode>('classic', 'nightmare', 'tooScary'),
        fc.integer({ min: 0, max: MAX_STEP }),
        (mode, step) => {
          const out = onFocusReward({ step }, mode);
          expect(out.state.step).toBe(step > 0 ? step - 1 : 0);
          expect(out.rewarded).toBe(step > 0);
        },
      ),
      { numRuns: 300 },
    );
  });

  it('Gentle never escalates, whatever happens and whatever step it is handed', () => {
    fc.assert(
      fc.property(eventsArb, fc.integer({ min: -5, max: 20 }), (events, start) => {
        expect(onDistraction({ step: start }, 'gentle').step).toBe(0);
        for (const s of run('gentle', events)) expect(s.step).toBe(0);
      }),
      { numRuns: 300 },
    );
  });

  it('a mode change clamps the step into the new mode', () => {
    fc.assert(
      fc.property(modeArb, fc.integer({ min: 0, max: 40 }), (mode, step) => {
        expect(clampToMode({ step }, mode).step).toBe(Math.min(step, maxStep(mode)));
      }),
      { numRuns: 300 },
    );
  });

  it('rungFor in Gentle never has a scare, and Behind You needs the option on', () => {
    fc.assert(
      fc.property(modeArb, fc.integer({ min: -2, max: 12 }), fc.option(fc.string(), { nil: null }), (mode, step, name) => {
        const gentle = rungFor('gentle', step, { behindYou: true, name });
        expect(gentle).toMatchObject({
          darken: false, bleed: 'none', distortion: false, behindYou: 'none', closeUp: 'none', jumpSound: false,
        });
        const off = rungFor(mode, step, { behindYou: false, name });
        expect(off.behindYou).toBe('none');
      }),
      { numRuns: 300 },
    );
  });

  it('the jump sound plays exactly when a close-up or a full Behind You is planned', () => {
    fc.assert(
      fc.property(modeArb, fc.integer({ min: 0, max: 8 }), fc.boolean(), (mode, step, behindYou) => {
        const r = rungFor(mode, step, { behindYou, name: 'Ada' });
        const expected = mode !== 'gentle' && (r.closeUp !== 'none' || r.behindYou === 'full');
        expect(r.jumpSound).toBe(expected);
      }),
      { numRuns: 300 },
    );
  });
});

describe('focus reward timing', () => {
  it('is 60 s normally and 15 s in demo', () => {
    expect(focusRewardMs(false)).toBe(60_000);
    expect(focusRewardMs(true)).toBe(15_000);
  });
});
