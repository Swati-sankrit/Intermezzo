// Feature: the-watcher. Margin line placement, ink and edge shapes, the colour rule, and the focus timer.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { inkMarkup } from '../../awareBleed';
import { edgeMarkup } from '../../awareDistort';
import { createLadderTracker } from '../engineLadder';
import { behindYouLine, LINES } from '../ghost/ladder';
import {
  BLOOD_EM_PER_CHAR, BLOOD_MAX_LINES, BLOOD_MAX_PX, BLOOD_MIN_PX, bloodFontPx, MIN_SIDE_PX, planLineSpot,
} from '../gate/marginLine';
import { createFakeTime } from './fakes';

describe('planLineSpot', () => {
  it('uses the wider side when it has 160 px, the right one on a tie, else the top band', () => {
    expect(planLineSpot(300, 200)).toBe('left');
    expect(planLineSpot(200, 300)).toBe('right');
    expect(planLineSpot(200, 200)).toBe('right');
    expect(planLineSpot(159, 159)).toBe('band');
    expect(planLineSpot(MIN_SIDE_PX, 0)).toBe('left');
    expect(planLineSpot(0, 0)).toBe('band');
  });
  it('property: a side is chosen only when that side is at least 160 px wide, whatever the numbers', () => {
    const any = fc.oneof(fc.double({ noNaN: false }), fc.integer({ min: -50, max: 600 }));
    fc.assert(
      fc.property(any, any, (l, r) => {
        const spot = planLineSpot(l, r);
        const wide = (n: number): boolean => Number.isFinite(n) && n >= MIN_SIDE_PX;
        if (spot === 'left') expect(wide(l)).toBe(true);
        if (spot === 'right') expect(wide(r)).toBe(true);
        if (spot === 'band') expect(wide(l) || wide(r)).toBe(false);
      }),
      { numRuns: 300 },
    );
  });
});

/** The x values of an SVG path made of M, H, C, L and Z commands (all the ladder's paths). */
function pathXs(d: string): number[] {
  const xs: number[] = [];
  for (const m of d.matchAll(/([MHCLZ])([^MHCLZ]*)/g)) {
    const n = m[2].trim().split(/[\s,]+/).filter(Boolean).map(Number);
    if (m[1] === 'H') xs.push(...n);
    else if (m[1] === 'M' || m[1] === 'L' || m[1] === 'C') for (let i = 0; i < n.length; i += 2) xs.push(n[i]);
  }
  return xs;
}
/** Every x the markup draws (viewBox 0 to 100): rect edges and path points. */
function drawnXs(markup: string): number[] {
  const xs: number[] = [];
  for (const m of markup.matchAll(/<rect x="([\d.]+)"[^>]* width="([\d.]+)"/g)) xs.push(Number(m[1]), Number(m[1]) + Number(m[2]));
  for (const m of markup.matchAll(/<path d="([^"]+)"/g)) xs.push(...pathXs(m[1]));
  return xs;
}
describe('ink and edge shapes keep the reading column clear', () => {
  it('the bleed stays in the outer 12% of each side', () => {
    const xs = drawnXs(inkMarkup(2400));
    expect(xs.length).toBeGreaterThan(6);
    for (const x of xs) expect(x <= 12 || x >= 88, `x=${x}`).toBe(true);
  });
  it('the warp bands stay in the outer 9% of each side', () => {
    const xs = drawnXs(edgeMarkup());
    expect(xs.length).toBe(4);
    for (const x of xs) expect(x <= 9 || x >= 91, `x=${x}`).toBe(true);
  });
  it('colours come from theme variables, never from a literal', () => {
    for (const m of [inkMarkup(1200), edgeMarkup()]) {
      expect(m).toContain('var(--');
      expect(m).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    }
  });
});

describe('margin line style', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/ui/HauntStage.css'), 'utf8');
  const theme = readFileSync(resolve(process.cwd(), 'src/ui/theme.css'), 'utf8');
  const block = (selector: string): string => {
    const start = css.indexOf(`${selector} {`);
    expect(start, selector).toBeGreaterThanOrEqual(0);
    return css.slice(start, css.indexOf('}', start));
  };
  it('the text is the warm paper colour with a faint blood-red glow, not red text', () => {
    const rule = block('.haunt-stage .haunt-line');
    expect(rule).toMatch(/\bcolor:\s*var\(--text\);/);
    expect(rule).toMatch(/text-shadow:[^;]*var\(--ink-glow\)/);
    expect(rule).not.toMatch(/(^|[\s;])color:[^;]*ink/);
    expect(rule).toMatch(/font-family:\s*'Cormorant Garamond'/);
  });
  it('the glow is made from --ink-red in the theme', () => {
    expect(theme).toMatch(/--ink-glow:\s*color-mix\([^;]*var\(--ink-red\)/);
  });
  it('the ink and edge effects animate opacity or a small scale only, and the warp loses its movement under reduced motion', () => {
    expect(css).toMatch(/@keyframes haunt-edge-fade/);
    const reduced = css.split('@media (prefers-reduced-motion: reduce)').filter((b) => b.includes("data-overlay-kind='edge'")).join('');
    expect(reduced).toMatch(/data-overlay-kind='edge'\] > svg\s*{[^}]*haunt-edge-fade[^}]*transform:\s*none/);
  });
});

describe('the focus timer', () => {
  function rig(demo: boolean) {
    const { scheduler } = createFakeTime(0);
    const rewards: string[] = [];
    const t = createLadderTracker(scheduler, demo, (mode) => void rewards.push(mode));
    return { t, scheduler, rewards };
  }
  it('drops one step after 60 s, and again after another 60 s', () => {
    const { t, scheduler, rewards } = rig(false);
    t.distraction('classic');
    t.distraction('classic');
    t.startFocus('classic');
    scheduler.advance(59_999);
    expect(t.step()).toBe(2);
    scheduler.advance(1);
    expect(t.step()).toBe(1);
    expect(rewards).toEqual(['classic']);
    scheduler.advance(60_000);
    expect(t.step()).toBe(0);
    scheduler.advance(120_000);
    expect(rewards).toHaveLength(2); // nothing left to earn
  });
  it('demo needs 15 s', () => {
    const { t, scheduler } = rig(true);
    t.distraction('nightmare');
    t.startFocus('nightmare');
    scheduler.advance(14_999);
    expect(t.step()).toBe(1);
    scheduler.advance(1);
    expect(t.step()).toBe(0);
  });
  it('a look-away cancels it, and Gentle never starts it', () => {
    const { t, scheduler, rewards } = rig(false);
    t.distraction('classic');
    t.startFocus('classic');
    scheduler.advance(50_000);
    t.cancelFocus();
    scheduler.advance(100_000);
    expect(t.step()).toBe(1);
    t.setMode('gentle');
    expect(t.step()).toBe(0);
    t.startFocus('gentle');
    scheduler.advance(100_000);
    expect(rewards).toEqual([]);
  });
});

describe('blood text style', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/ui/HauntStage.css'), 'utf8');
  const theme = readFileSync(resolve(process.cwd(), 'src/ui/theme.css'), 'utf8');
  const block = (selector: string, from = 0): string => {
    const start = css.indexOf(`${selector} {`, from);
    expect(start, selector).toBeGreaterThanOrEqual(0);
    return css.slice(start, css.indexOf('}', start));
  };
  it('uses Nosifer, large and centred, in blood red with a dark red-black shadow, from theme variables', () => {
    const rule = block('.haunt-stage .haunt-blood');
    expect(rule).toMatch(/font-family:\s*'Nosifer'/);
    expect(rule).toMatch(/\bcolor:\s*var\(--blood\);/);
    expect(rule).toMatch(/text-align:\s*center/);
    expect(rule).toMatch(/text-shadow:[^;]*var\(--blood-shadow\)/);
    expect(theme).toMatch(/--blood:\s*#[0-9a-f]{6};/i);
    expect(theme).toMatch(/--blood-shadow:\s*#[0-9a-f]{6};/i);
  });
  it('the blood rule comes after the margin-line rule, so it wins for the escalation lines only', () => {
    expect(css.indexOf('.haunt-stage .haunt-blood {')).toBeGreaterThan(css.indexOf('.haunt-stage .haunt-line {'));
    // The reward and Gentle lines have no haunt-blood class (checked in the integration test), so the margin rule keeps them.
    expect(block('.haunt-stage .haunt-line')).toMatch(/\bcolor:\s*var\(--text\);/);
  });
  it('reveals from the top down, with drips, once: no infinite or repeating animation, so nothing flashes', () => {
    const rule = block('.haunt-stage .haunt-blood');
    expect(rule).toMatch(/animation:\s*haunt-blood-in-out/);
    expect(rule).toMatch(/clip-path:/);
    const keyframes = css.slice(css.indexOf('@keyframes haunt-blood-in-out'), css.indexOf('@keyframes haunt-blood-drip'));
    expect(keyframes).toMatch(/clip-path:\s*inset\(0 0 100% 0\)/);
    for (const name of ['.haunt-stage .haunt-blood', '.haunt-stage .haunt-blood__drip']) {
      expect(block(name)).not.toMatch(/infinite/);
    }
    expect(css.slice(css.indexOf('/* Blood text'))).not.toMatch(/infinite/);
  });
  it('under reduced motion: no drips, no reveal, only a slow fade of the same text', () => {
    const reduced = css.split('@media (prefers-reduced-motion: reduce)').filter((b) => b.includes('haunt-blood')).join('');
    expect(reduced).toMatch(/\.haunt-blood\s*{[^}]*clip-path:\s*none/);
    expect(reduced).toMatch(/\.haunt-blood\s*{[^}]*animation:\s*haunt-blood-fade/);
    expect(reduced).toMatch(/\.haunt-blood__drip\s*{[^}]*display:\s*none/);
    expect(reduced).toMatch(/\.haunt-blood__drip\s*{[^}]*animation:\s*none/);
    const fade = css.slice(css.indexOf('@keyframes haunt-blood-fade'));
    expect(fade.slice(0, fade.indexOf('@media'))).not.toMatch(/transform|clip-path/);
  });
});

describe('bloodFontPx', () => {
  // The escalation lines and the Behind You captions, with the longest and a one-word name.
  const names = ['Ada', 'Bartholomew-Alexander', 'Mina Okonkwo-Fitzgerald', 'X'.repeat(40)];
  const texts = [
    LINES.hello, LINES.keepCount, LINES.seeYou, LINES.slow, LINES.noName,
    ...names.map((n) => behindYouLine(n)),
  ];
  /** Greedy wrap at `emPerChar` of the font size, breaking inside a word that is longer than a line. */
  function lineCount(text: string, px: number, widthPx: number): number {
    const cap = Math.max(1, Math.floor((widthPx - 32) / (px * BLOOD_EM_PER_CHAR)));
    let lines = 1;
    let used = 0;
    for (const word of text.split(' ')) {
      let rest = word.length;
      if (used > 0 && used + 1 + rest <= cap) {
        used += 1 + rest;
        continue;
      }
      if (used > 0) {
        lines += 1;
        used = 0;
      }
      while (rest > cap) {
        rest -= cap;
        lines += 1;
      }
      used = rest;
    }
    return lines;
  }
  it('is at most 3.5rem, at least 16 px, and never grows when the text gets longer or the screen narrower', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 120 }), fc.integer({ min: 1, max: 80 }), fc.integer({ min: 320, max: 3000 }), (chars, extra, vw) => {
        const px = bloodFontPx(chars, vw);
        expect(px).toBeGreaterThanOrEqual(BLOOD_MIN_PX);
        expect(px).toBeLessThanOrEqual(BLOOD_MAX_PX);
        expect(bloodFontPx(chars + extra, vw)).toBeLessThanOrEqual(px);
        expect(bloodFontPx(chars, Math.max(320, vw - extra))).toBeLessThanOrEqual(px);
      }),
      { numRuns: 400 },
    );
  });
  it('keeps every ghost line and caption within 3 lines at every width from 360 px up', () => {
    const tooMany: string[] = [];
    for (let vw = 360; vw <= 2560; vw += 8) {
      for (const text of texts) {
        const lines = lineCount(text, bloodFontPx(text.length, vw), vw);
        if (lines > BLOOD_MAX_LINES) tooMany.push(`${vw}px ${lines} lines: ${text}`);
      }
    }
    expect(tooMany).toEqual([]);
  });
  it('is 3.5rem for the longest ghost line on a desktop screen, and smaller on a phone', () => {
    expect(bloodFontPx(LINES.hello.length, 1440)).toBe(56);
    expect(bloodFontPx(LINES.slow.length, 1440)).toBeGreaterThanOrEqual(48);
    expect(bloodFontPx(LINES.slow.length, 360)).toBeLessThan(24);
  });
});
