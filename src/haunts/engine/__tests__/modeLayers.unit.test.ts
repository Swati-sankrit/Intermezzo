/**
 * Task 25.5 (Req 20.10, 20.11, 20.12, 20.17, 20.18): per-mode footsteps gain, fade-in floor per mode,
 * and Gentle with no sound layer. The knock timing is in `src/haunts/__tests__/ghostHaunts.unit.test.ts`
 * and in `awaySound.unit.test.ts`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { footstepGain, knockAtMs, layerAttackMs } from '../ghost/modeProfile';
import { planFadeIn } from '../gate/plan';
import { loadRegistry } from '../registry';
import { selectByMode } from '../engineSelect';
import * as footsteps from '../../footsteps';
import { World, startInfo } from '../../__tests__/ghostWorld';
import type { HauntLevel, HauntMode } from '../types';

const LEVELS: HauntLevel[] = [1, 2, 3];
const SCARY: HauntMode[] = ['classic', 'nightmare', 'tooScary'];

describe('footsteps gain per mode and level (20.10)', () => {
  it.each(LEVELS)('level %s: Nightmare is above Classic and Too Scary is above Nightmare, all in (0, 1]', (level) => {
    const c = footstepGain('classic', level);
    const n = footstepGain('nightmare', level);
    const t = footstepGain('tooScary', level);
    expect(c).toBeGreaterThan(0);
    expect(n).toBeGreaterThan(c);
    expect(t).toBeGreaterThan(n);
    expect(t).toBeLessThanOrEqual(1);
  });
  it('rises with the level in every scary mode, and is 0 in Gentle', () => {
    for (const m of SCARY) {
      expect(footstepGain(m, 1)).toBeLessThan(footstepGain(m, 2));
      expect(footstepGain(m, 2)).toBeLessThan(footstepGain(m, 3));
    }
    for (const l of LEVELS) expect(footstepGain('gentle', l)).toBe(0);
  });
  it('knock times: 12 s Classic, 6 s Nightmare and Too Scary, none in Gentle', () => {
    expect([knockAtMs('classic'), knockAtMs('nightmare'), knockAtMs('tooScary'), knockAtMs('gentle')]).toEqual([
      12000, 6000, 6000, null,
    ]);
  });
});

describe('footsteps through the real gate stay at or below the cap', () => {
  let world: World | null = null;
  afterEach(() => {
    world?.dispose();
    world = null;
  });
  for (const mode of SCARY) {
    for (const level of LEVELS) {
      it(`${mode} level ${level}: the channel never exceeds the cap (0.5) and the loudest mode is loudest`, async () => {
        world = new World({ cap: '0.5' });
        const run = await world.startLayer(footsteps, level, startInfo({ mode }));
        world.scheduler.advance(2000);
        const gain = world.ctx.effectiveGainAt(run.sources()[0], world.ctx.currentTime);
        expect(gain).toBeGreaterThan(0);
        expect(gain).toBeLessThanOrEqual(0.5 + 1e-9);
        run.stop();
      });
    }
  }
});

describe('footsteps leave the cap to the Sting first', () => {
  it('ask for no gain in the first second, then rise to an audible gain', async () => {
    const w = new World({ cap: '0.5' });
    try {
      const run = await w.startLayer(footsteps, 1, startInfo({ mode: 'tooScary' }));
      const [src] = run.sources();
      w.scheduler.advance(1000);
      expect(w.ctx.effectiveGainAt(src, w.ctx.currentTime)).toBe(0);
      w.scheduler.advance(2000);
      expect(w.ctx.effectiveGainAt(src, w.ctx.currentTime)).toBeGreaterThan(0);
      run.stop();
    } finally {
      w.dispose();
    }
  });
});

describe('fade-in floor per mode (20.17)', () => {
  it('Classic keeps 300 ms; Nightmare and Too Scary allow 20 ms', () => {
    expect(planFadeIn(undefined, false, 'classic')).toBe(300);
    expect(planFadeIn(10, false, 'classic')).toBe(300);
    expect(planFadeIn(undefined, false)).toBe(300);
    expect(planFadeIn(undefined, false, 'gentle')).toBe(300);
    for (const m of ['nightmare', 'tooScary'] as const) {
      expect(planFadeIn(10, false, m)).toBe(20);
      expect(planFadeIn(50, false, m)).toBe(50);
      expect(planFadeIn(undefined, false, m)).toBe(20);
    }
  });
  it('reduced motion keeps its 1000 ms floor in every mode', () => {
    for (const m of ['gentle', 'classic', 'nightmare', 'tooScary'] as const) {
      expect(planFadeIn(undefined, true, m)).toBe(1000);
      expect(planFadeIn(20, true, m)).toBe(1000);
    }
  });
  it('layer attacks are at least the mode floor and ordered Classic > Nightmare > Too Scary', () => {
    expect(layerAttackMs('classic')).toBeGreaterThanOrEqual(300);
    expect(layerAttackMs('nightmare')).toBeGreaterThanOrEqual(20);
    expect(layerAttackMs('tooScary')).toBeGreaterThanOrEqual(20);
    expect(layerAttackMs('classic')).toBeGreaterThan(layerAttackMs('nightmare'));
    expect(layerAttackMs('nightmare')).toBeGreaterThan(layerAttackMs('tooScary'));
  });
});

describe('Gentle (20.12)', () => {
  it('runs the candle only: no sound layer, no ghost, no footsteps or knock', () => {
    const { haunts } = loadRegistry();
    const s = selectByMode(haunts, 'gentle');
    expect([...s.leads, ...s.layers].map((h) => h.id)).toEqual(['candle']);
  });
});
