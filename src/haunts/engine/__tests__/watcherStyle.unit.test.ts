// Feature: the-watcher. Margin line placement, ink and edge shapes, the colour rule, and the focus timer.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { inkMarkup } from '../../awareBleed';
import { edgeMarkup } from '../../awareDistort';
import { createLadderTracker } from '../engineLadder';
import { MIN_SIDE_PX, planLineSpot } from '../gate/marginLine';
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
    const reduced = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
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
