// Feature: the-watcher. The rung table, row by row, as the requirements give it.
import { describe, expect, it } from 'vitest';
import { behindYouLine, EMPTY_RUNG, LINES, rewardLine, rungFor } from '../ladder';

const off = { behindYou: false, name: 'Ada' };
const on = { behindYou: true, name: 'Ada' };

describe('Classic', () => {
  it('step 1 darkens, 2 bleeds, 3 distorts, 4 and above show the close-up with the jump sound', () => {
    expect(rungFor('classic', 1, off)).toEqual({ ...EMPTY_RUNG, darken: true, line: LINES.hello });
    expect(rungFor('classic', 2, off)).toEqual({ ...EMPTY_RUNG, bleed: 'full', line: LINES.keepCount });
    expect(rungFor('classic', 3, off)).toEqual({ ...EMPTY_RUNG, distortion: true, line: LINES.seeYou });
    for (const step of [4, 5, 99]) {
      expect(rungFor('classic', step, on)).toEqual({ ...EMPTY_RUNG, closeUp: 'normal', jumpSound: true });
    }
  });
  it('step 0 is empty', () => {
    expect(rungFor('classic', 0, off)).toEqual(EMPTY_RUNG);
  });
});

describe('Nightmare', () => {
  it('steps 1 and 2 are the bleed and the distortion, step 3 the close-up', () => {
    expect(rungFor('nightmare', 1, off)).toEqual({ ...EMPTY_RUNG, bleed: 'full', line: LINES.keepCount });
    expect(rungFor('nightmare', 2, off)).toEqual({ ...EMPTY_RUNG, distortion: true, line: LINES.seeYou });
    expect(rungFor('nightmare', 3, on)).toEqual({ ...EMPTY_RUNG, closeUp: 'normal', jumpSound: true });
  });
  it('step 4 and above is Behind You when eligible, else the close-up, both with the jump sound', () => {
    expect(rungFor('nightmare', 4, on)).toEqual({ ...EMPTY_RUNG, behindYou: 'full', jumpSound: true });
    expect(rungFor('nightmare', 7, off)).toEqual({ ...EMPTY_RUNG, closeUp: 'normal', jumpSound: true });
  });
});

describe('Too Scary', () => {
  it('step 1 is the distortion with a quick bleed', () => {
    expect(rungFor('tooScary', 1, on)).toEqual({ ...EMPTY_RUNG, distortion: true, bleed: 'quick', line: LINES.seeYou });
  });
  it('step 2 is Behind You with the name, or the close-up with the nameless line', () => {
    expect(rungFor('tooScary', 2, on)).toEqual({
      ...EMPTY_RUNG, behindYou: 'full', jumpSound: true, line: "Ada… don't turn around.",
    });
    expect(rungFor('tooScary', 2, off)).toEqual({ ...EMPTY_RUNG, closeUp: 'normal', jumpSound: true, line: "Don't turn around." });
  });
  it('step 3 is Behind You then the close-up, or the close-up alone, with one jump sound and no line', () => {
    expect(rungFor('tooScary', 3, on)).toEqual({ ...EMPTY_RUNG, behindYou: 'short', closeUp: 'normal', jumpSound: true });
    expect(rungFor('tooScary', 3, off)).toEqual({ ...EMPTY_RUNG, closeUp: 'normal', jumpSound: true });
  });
  it('step 4 and above is the longest close-up with its line', () => {
    for (const step of [4, 9]) {
      expect(rungFor('tooScary', step, on)).toEqual({ ...EMPTY_RUNG, closeUp: 'longest', jumpSound: true, line: LINES.slow });
    }
  });
});

describe('Gentle', () => {
  it('only the candle line, at every step, whatever else is allowed', () => {
    for (const step of [0, 1, 4, 50]) {
      expect(rungFor('gentle', step, on)).toEqual({ ...EMPTY_RUNG, line: LINES.gentle });
    }
  });
});

describe('lines', () => {
  it('the name appears only in Behind You lines, and a missing or blank name is left out', () => {
    expect(behindYouLine('Ada')).toBe("Ada… don't turn around.");
    expect(behindYouLine('  Ada ')).toBe("Ada… don't turn around.");
    for (const none of [null, '', '   ']) expect(behindYouLine(none)).toBe("Don't turn around.");
    const named = [LINES.hello, LINES.keepCount, LINES.seeYou, LINES.slow, LINES.gentle, LINES.reward, LINES.rewardTooScary];
    for (const line of named) expect(line).not.toContain('Ada');
  });
  it('the reward line is per mode, and Gentle has none', () => {
    expect(rewardLine('classic')).toBe("Good. Keep reading. I'll keep watching.");
    expect(rewardLine('nightmare')).toBe("Good. Keep reading. I'll keep watching.");
    expect(rewardLine('tooScary')).toBe("I'll wait. I'm very good at waiting.");
    expect(rewardLine('gentle')).toBeNull();
  });
});
