// Feature: the-watcher. The awareness ladder, run through the real engine, gate, stage and haunt registry.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup } from '@testing-library/react';
import { glowDim, marginLines, overlays, setupWatcher, type WatcherWorld } from './watcherWorld';
import type { HauntMode } from '../../haunts/engine/types';

let world: WatcherWorld | null = null;
afterEach(() => {
  world?.dispose();
  world = null;
  cleanup();
});
function start(mode: HauntMode, over: { demo?: boolean; name?: string | null; width?: number } = {}): WatcherWorld {
  world = setupWatcher({ mode, ...over });
  return world;
}
const HELLO = 'Hello? I was just getting to the good part.';
const COUNT = 'You keep leaving. I keep count.';
const SEEN = "I can see you. I've always seen you.";

describe('step 1 of each mode', () => {
  it('Classic: the page darkens and the margin says "Hello?", with no ink, no warp and no close-up', () => {
    const w = start('classic');
    w.distract(6000);
    expect(Number(glowDim())).toBeGreaterThan(0);
    expect(marginLines()).toEqual([HELLO]);
    expect(overlays('ink')).toHaveLength(0);
    expect(overlays('edge')).toHaveLength(0);
    expect(overlays('jumpscare')).toHaveLength(0);
    expect(w.warnings).toEqual([]);
  });
  it('Nightmare: ink bleeds in from the margin, with "You keep leaving", and the page does not darken', () => {
    const w = start('nightmare');
    w.distract(6000);
    expect(overlays('ink')).toHaveLength(1);
    expect(marginLines()).toEqual([COUNT]);
    expect(Number(glowDim() || 0)).toBe(0);
    expect(overlays('jumpscare')).toHaveLength(0);
  });
  it('Too Scary: warp plus a quick ink bleed, with "I can see you"', () => {
    const w = start('tooScary');
    w.distract(6000);
    expect(overlays('edge')).toHaveLength(1);
    const ink = overlays('ink');
    expect(ink).toHaveLength(1);
    expect(ink[0].innerHTML).toContain('--ink-ms: 1200ms'); // the quick bleed
    expect(marginLines()).toEqual([SEEN]);
    expect(overlays('jumpscare')).toHaveLength(0);
  });
  it('Gentle: only the candle dims, with its own line; no return overlay and no scare', () => {
    const w = start('gentle');
    w.setSignal('away');
    expect(marginLines()).toEqual(['The candle flickers. Somewhere, a page turns by itself.']);
    expect(Number(glowDim())).toBeGreaterThan(0);
    w.advance(6000);
    w.setSignal('present');
    for (const kind of ['ink', 'edge', 'line', 'jumpscare', 'ghost']) expect(overlays(kind)).toHaveLength(0);
    w.advance(1000);
    expect(marginLines()).toEqual([]); // the room calms within a second
  });
});

describe('the ladder climbs', () => {
  it('Classic: each distraction is one step, and the close-up comes on the fourth', () => {
    const w = start('classic');
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      w.distract(6000);
      seen.push(
        overlays('jumpscare').length > 0 ? 'closeUp' : overlays('edge').length > 0 ? 'edge' : overlays('ink').length > 0 ? 'ink' : marginLines()[0] === HELLO ? 'dark' : '?',
      );
      w.advance(3500);
    }
    expect(seen).toEqual(['dark', 'ink', 'edge', 'closeUp']);
  });
  it('a look-away under 5 s is not a distraction', () => {
    const w = start('classic');
    w.distract(4999);
    expect(marginLines()).toEqual([]);
    w.advance(3500);
    w.distract(5000);
    expect(marginLines()).toEqual([HELLO]); // this was the first distraction
  });
  it('every rung ends inside the 3 s return moment, and a new look-away ends it at once', () => {
    const w = start('nightmare');
    w.distract(6000);
    expect(overlays('ink')).toHaveLength(1);
    w.setSignal('away');
    w.advance(100);
    expect(overlays('ink')).toHaveLength(0);
    expect(marginLines().filter((l) => l === COUNT)).toEqual([]);
    w.setSignal('present');
    w.advance(3000);
    for (const kind of ['ink', 'edge', 'line', 'jumpscare', 'ghost']) expect(overlays(kind)).toHaveLength(0);
  });
});

describe('the focus reward', () => {
  it('60 s of continuous reading drops one step and fades in the reward line, which is gone within 4 s', () => {
    const w = start('classic');
    for (let i = 0; i < 3; i++) {
      w.distract(6000);
      w.advance(3500);
    }
    w.advance(60_000 - 3500);
    expect(marginLines()).toEqual(["Good. Keep reading. I'll keep watching."]);
    w.advance(4200);
    expect(marginLines()).toEqual([]);
    // Step 3 became 2, so the next distraction is step 3 again (the warp), not the close-up.
    w.distract(6000);
    expect(overlays('edge')).toHaveLength(1);
    expect(overlays('jumpscare')).toHaveLength(0);
  });
  it('Too Scary uses its own reward line', () => {
    const w = start('tooScary');
    w.distract(6000);
    w.advance(60_000);
    expect(marginLines()).toEqual(["I'll wait. I'm very good at waiting."]);
  });
  it('59 s is not enough, and a look-away restarts the count', () => {
    const w = start('classic');
    w.distract(6000);
    w.advance(3500);
    w.advance(40_000);
    w.setSignal('away');
    w.advance(1000);
    w.setSignal('present');
    w.advance(59_000);
    expect(marginLines()).toEqual([]);
    w.advance(1000);
    expect(marginLines()).toHaveLength(1);
  });
  it('there is nothing to reward at step 0, and Gentle never shows it', () => {
    const w = start('classic');
    w.advance(120_000);
    expect(marginLines()).toEqual([]);
    w.dispose();
    const g = start('gentle');
    g.distract(30_000);
    g.advance(120_000);
    expect(marginLines()).toEqual([]);
  });
});

describe('?demo=1', () => {
  it('the focus reward needs only 15 s', () => {
    const w = start('classic', { demo: true });
    w.distract(6000);
    w.advance(3500);
    w.advance(11_000);
    expect(marginLines()).toEqual([]);
    w.advance(1000);
    expect(marginLines()).toEqual(["Good. Keep reading. I'll keep watching."]);
  });
  it('each look-away of 5 s or more advances one step, 4999 ms does not', () => {
    const w = start('classic', { demo: true });
    w.distract(4999);
    expect(marginLines()).toEqual([]);
    w.advance(3500);
    w.distract(5000);
    expect(marginLines()).toEqual([HELLO]);
    w.advance(3500);
    w.distract(5000);
    expect(overlays('ink')).toHaveLength(1);
  });
  it('without demo the same 15 s earns nothing', () => {
    const w = start('classic');
    w.distract(6000);
    w.advance(3500);
    w.advance(20_000);
    expect(marginLines()).toEqual([]);
  });
});

describe('margin lines stay beside the column', () => {
  it('on a wide screen the line sits in a side region and never overlaps the column', () => {
    const w = start('classic');
    w.distract(6000);
    const p = document.querySelector<HTMLElement>('.haunt-overlay[data-overlay-kind="line"] .haunt-line');
    expect(p).not.toBeNull();
    expect(p?.getAttribute('data-spot')).toBe('right');
    const left = parseFloat(p?.style.left ?? 'NaN');
    const width = parseFloat(p?.style.width ?? 'NaN');
    expect(left).toBeGreaterThanOrEqual(700); // the column ends at 700
    expect(left + width).toBeLessThanOrEqual(1000);
  });
  it('on a phone there is no side room, so the line goes to a band at the top edge', () => {
    const w = start('classic', { width: 360 });
    w.distract(6000);
    const p = document.querySelector('.haunt-overlay[data-overlay-kind="line"] .haunt-line');
    expect(p?.classList.contains('haunt-line--band')).toBe(true);
  });
});
