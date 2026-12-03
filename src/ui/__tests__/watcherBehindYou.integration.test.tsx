// Feature: the-watcher, Behind You. Run through the real engine, gate, stage and effects with a fake camera.
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PreviewSource } from '../../haunts/engine/ghost/cctv';
import type { HauntMode } from '../../haunts/engine/types';
import { overlays, setupWatcher, type WatcherWorld } from './watcherWorld';

/** A fake camera that counts every frame it is asked to draw. */
function camera(on = true) {
  const state = { on, draws: 0 };
  const source: PreviewSource = {
    isOn: () => state.on,
    draw: () => {
      state.draws += 1;
      return { x: 0.25, y: 0.3, width: 0.2, height: 0.3 };
    },
  };
  return { state, source };
}
let clears: number[] = [];
const realGetContext = HTMLCanvasElement.prototype.getContext;
beforeEach(() => {
  clears = [];
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    return { clearRect: (_x: number, _y: number, w: number) => clears.push(w) } as unknown as CanvasRenderingContext2D;
  } as unknown as typeof realGetContext;
});
let world: WatcherWorld | null = null;
afterEach(() => {
  world?.dispose();
  world = null;
  cleanup();
  HTMLCanvasElement.prototype.getContext = realGetContext;
});
const picture = (): HTMLElement | null => document.querySelector('.haunt-cctv');
const caption = (): string => document.querySelector('.haunt-cctv__caption')?.textContent ?? '';

/** Lives through `count` earlier distractions of 6 s each, letting each moment end. */
function earlier(w: WatcherWorld, count: number): void {
  for (let i = 0; i < count; i++) {
    w.distract(6000);
    w.advance(3500);
  }
}
function start(mode: HauntMode, over: { name?: string | null; optIn?: boolean; cam?: ReturnType<typeof camera> | null } = {}) {
  const cam = over.cam === undefined ? camera() : over.cam;
  world = setupWatcher({
    mode,
    name: over.name === undefined ? 'Ada' : over.name,
    optIn: over.optIn ?? true,
    preview: cam?.source,
  });
  return { w: world, cam };
}

describe('Nightmare, fourth distraction', () => {
  it('shows the reader on CCTV with the ghost and the name, instead of the close-up, then clears the canvas', () => {
    const { w, cam } = start('nightmare');
    earlier(w, 3);
    const before = cam?.state.draws ?? -1;
    expect(before).toBe(0); // no frame was drawn while nothing was showing
    w.distract(6000);
    expect(picture()).not.toBeNull();
    expect(caption()).toBe("Ada… don't turn around.");
    expect(document.querySelector('.haunt-cctv__ghost')).not.toBeNull();
    expect(overlays('jumpscare')).toHaveLength(0);
    w.advance(500);
    expect(cam?.state.draws).toBeGreaterThan(5);
    // The moment ends: the picture is gone, the canvas was cleared and shrunk, and drawing stopped.
    w.advance(3000);
    expect(picture()).toBeNull();
    expect(clears.length).toBeGreaterThan(0);
    const drawn = cam?.state.draws;
    w.advance(5000);
    expect(cam?.state.draws).toBe(drawn);
    expect(w.warnings).toEqual([]);
  });
  it('without a name the caption is "Don\'t turn around."', () => {
    const { w } = start('nightmare', { name: null });
    earlier(w, 3);
    w.distract(6000);
    expect(caption()).toBe("Don't turn around.");
  });
  it('a new look-away ends it at once and clears the canvas', () => {
    const { w, cam } = start('nightmare');
    earlier(w, 3);
    w.distract(6000);
    w.advance(300);
    expect(picture()).not.toBeNull();
    const canvas = document.querySelector<HTMLCanvasElement>('.haunt-cctv__video');
    w.setSignal('away');
    w.advance(100);
    expect(picture()).toBeNull();
    expect(canvas?.width).toBe(0);
    const drawn = cam?.state.draws;
    w.advance(3000);
    expect(cam?.state.draws).toBe(drawn);
  });
});

describe('Behind You is never shown unless everything allows it', () => {
  it('opt-in off: the usual close-up instead, and the camera is never read', () => {
    const { w, cam } = start('nightmare', { optIn: false });
    earlier(w, 3);
    w.distract(6000);
    expect(picture()).toBeNull();
    expect(overlays('jumpscare')).toHaveLength(1);
    w.advance(4000);
    expect(cam?.state.draws).toBe(0);
  });
  it('camera off: the usual close-up instead', () => {
    const { w, cam } = start('nightmare', { cam: camera(false) });
    earlier(w, 3);
    w.distract(6000);
    expect(picture()).toBeNull();
    expect(overlays('jumpscare')).toHaveLength(1);
    expect(cam?.state.draws).toBe(0);
  });
  it('no camera at all: the usual close-up instead', () => {
    const { w } = start('nightmare', { cam: null });
    earlier(w, 3);
    w.distract(6000);
    expect(picture()).toBeNull();
    expect(overlays('jumpscare')).toHaveLength(1);
  });
  it('Gentle: never, however long and however often the reader leaves', () => {
    const { w, cam } = start('gentle');
    for (let i = 0; i < 8; i++) {
      w.distract(30_000);
      expect(picture()).toBeNull();
      w.advance(3500);
    }
    expect(cam?.state.draws).toBe(0);
  });
  it('Classic has no Behind You: its fourth distraction is the close-up even with opt-in and a camera', () => {
    const { w, cam } = start('classic');
    earlier(w, 3);
    w.distract(6000);
    expect(picture()).toBeNull();
    expect(overlays('jumpscare')).toHaveLength(1);
    expect(cam?.state.draws).toBe(0);
  });
  it('a look-away under 5 s is not a distraction, so it never shows Behind You', () => {
    const { w, cam } = start('nightmare');
    earlier(w, 3);
    w.distract(4999);
    expect(picture()).toBeNull();
    expect(cam?.state.draws).toBe(0);
  });
});

describe('Too Scary', () => {
  it('step 2: Behind You with the name, and no second margin line', () => {
    const { w } = start('tooScary');
    earlier(w, 1);
    w.distract(6000);
    expect(picture()).not.toBeNull();
    expect(caption()).toBe("Ada… don't turn around.");
    expect(document.querySelectorAll('.haunt-line')).toHaveLength(0);
    expect(overlays('jumpscare')).toHaveLength(0);
  });
  it('step 2 without a camera: the close-up and the nameless line', () => {
    const { w } = start('tooScary', { optIn: false });
    earlier(w, 1);
    w.distract(6000);
    expect(picture()).toBeNull();
    expect(overlays('jumpscare')).toHaveLength(1);
    expect([...document.querySelectorAll('.haunt-line')].map((p) => p.textContent)).toEqual(["Don't turn around."]);
  });
  it('step 3: Behind You first, then the close-up, all inside 3 s', () => {
    const { w, cam } = start('tooScary');
    earlier(w, 2);
    w.distract(6000);
    expect(picture()).not.toBeNull();
    expect(overlays('jumpscare')).toHaveLength(0);
    w.advance(1450);
    expect(overlays('jumpscare')).toHaveLength(1);
    w.advance(1600);
    expect(picture()).toBeNull();
    expect(overlays('jumpscare')).toHaveLength(0);
    expect(cam?.state.draws).toBeGreaterThan(0);
  });
});
