/**
 * Task 25.6 (Req 20.4, 20.14, 20.15, 20.19): the Jumpscare per mode and the Too Scary shake, run through the
 * real engine, gate, audio and visual adapters, return controller and haunts (candle, footsteps, sting,
 * jumpscare). Only the browser is replaced: the fake AudioContext and scheduler, a fetch that answers with
 * bytes, and a `decodeAudioData` that gives a buffer as long as the real file (11.58 s).
 */
import { afterEach, describe, expect, it } from 'vitest';
import * as candle from '../candle';
import * as footsteps from '../footsteps';
import * as jumpscare from '../jumpscare';
import * as sting from '../sting';
import { createHauntEngine } from '../engine/engine';
import { createGate } from '../engine/gate/gate';
import { JUMP_START_S } from '../engine/gate/jumpPlayback';
import { createJumpSoundLoader, type FetchFn } from '../engine/gate/jumpSoundLoader';
import { createReducedMotion } from '../engine/gate/reducedMotion';
import { SHAKE_MAX_MS, SHAKE_MAX_PX } from '../engine/gate/returnRules';
import { KEYS, createSettingsStore } from '../engine/settings';
import type { AttentionSignalLike, HauntMode, ReturnEffect } from '../engine/types';
import {
  FakeAudioBuffer, FakeBufferSourceNode, createFakeAudioContextFactory, createFakeMatchMedia, createFakeStorage,
  createFakeTime, type FakeAudioContext,
} from '../engine/__tests__/fakes';
import { CLOSE_UP_STEP } from '../engine/__tests__/ghostHarness';

const CAP = 0.8;
const flush = async (): Promise<void> => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};
const sized = (el: HTMLElement, w: number, h: number): void => {
  el.getBoundingClientRect = () => ({ width: w, height: h, x: 0, y: 0, top: 0, left: 0, right: w, bottom: h, toJSON: () => ({}) });
};

class Rig {
  readonly time = createFakeTime(1_000_000);
  readonly unlockTarget = new EventTarget();
  readonly contexts: FakeAudioContext[] = [];
  readonly warnings: string[] = [];
  readonly root = document.createElement('div');
  readonly page = document.createElement('main');
  pageGone = false;
  readonly gate;
  readonly engine;
  private listener: ((s: AttentionSignalLike) => void) | null = null;

  constructor(mode: HauntMode, reduced: boolean, withSting = true) {
    const factory = createFakeAudioContextFactory(this.time.clock);
    const left = document.createElement('div');
    const right = document.createElement('div');
    this.root.append(left, right);
    sized(this.root, 1000, 700);
    sized(left, 300, 600);
    sized(right, 300, 600);
    document.body.append(this.root, this.page);
    const fetchFn: FetchFn = () => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) });
    this.gate = createGate({
      audio: {
        createAudioContext: () => {
          const ctx = factory.create();
          (ctx as unknown as { decodeAudioData: () => Promise<unknown> }).decodeAudioData = () =>
            Promise.resolve(new FakeAudioBuffer(1, Math.round(8000 * 11.58), 8000));
          this.contexts.push(ctx as unknown as FakeAudioContext);
          return ctx;
        },
        eventTarget: this.unlockTarget,
      },
      hosts: { root: this.root, left, right, page: () => (this.pageGone ? null : this.page) },
      storage: createFakeStorage({ [KEYS.volumeCap]: String(CAP) }),
      storageEvents: null,
      reducedMotion: createReducedMotion(createFakeMatchMedia(reduced).matchMedia),
      scheduler: this.time.scheduler,
      jumpSound: createJumpSoundLoader({ fetchFn }),
      warn: (m) => void this.warnings.push(m),
    });
    const settings = createSettingsStore(null);
    settings.set({ mode, noticeSeen: true });
    this.engine = createHauntEngine({
      subscribeSignal: (cb) => {
        this.listener = cb;
        cb({ value: 'present', timestamp: this.time.clock.now() });
        return () => void (this.listener = null);
      },
      haunts: withSting ? [candle, footsteps, sting] : [candle, footsteps],
      effects: [jumpscare as unknown as ReturnEffect],
      gate: this.gate,
      settings,
      clock: this.time.clock,
      scheduler: this.time.scheduler,
      random: () => 0.5,
      extraRandom: () => 0.9,
      reducedMotion: () => reduced,
      warn: (m) => void this.warnings.push(m),
    });
    this.engine.start();
  }
  async ready(): Promise<void> {
    this.gate.preloadJumpSound();
    await flush();
    this.unlockTarget.dispatchEvent(new Event('pointerdown'));
    await flush();
  }
  get ctx(): FakeAudioContext {
    return this.contexts[0];
  }
  away(): void {
    this.listener?.({ value: 'away', timestamp: this.time.clock.now() });
  }
  present(): void {
    this.listener?.({ value: 'present', timestamp: this.time.clock.now() });
  }
  advance(ms: number): void {
    this.time.scheduler.advance(ms);
  }
  closeUp(): HTMLElement | null {
    return this.root.querySelector<HTMLElement>('.haunt-overlay[data-overlay-kind="jumpscare"]');
  }
  /** The recorded Jump_Sound's source (the one that starts at the jump segment). */
  jumpSources(): FakeBufferSourceNode[] {
    return this.ctx.createdNodes.filter(
      (n): n is FakeBufferSourceNode => n instanceof FakeBufferSourceNode && n.startArgs.some((a) => a.offset === JUMP_START_S),
    );
  }
  /**
   * Sound reaching the speakers while time runs for `spanMs`: the Jump_Sound alone and every source together,
   * read at the current time every 5 ms (a stopped source is disconnected, so it cannot be read afterwards).
   */
  peaks(spanMs: number): { jump: number; all: number; jumpAt: number[] } {
    let jump = 0;
    let sum = 0;
    const jumpAt: number[] = [];
    for (let ms = 0; ms <= spanMs; ms += 5) {
      const t = this.ctx.currentTime;
      const jumps = new Set(this.jumpSources());
      let j = 0;
      let a = 0;
      for (const s of this.ctx.createdNodes) {
        if (!(s instanceof FakeBufferSourceNode)) continue;
        const g = this.ctx.effectiveGainAt(s, t);
        a += g;
        if (jumps.has(s)) j += g;
      }
      jumpAt.push(j);
      jump = Math.max(jump, j);
      sum = Math.max(sum, a);
      this.advance(5);
    }
    return { jump, all: sum, jumpAt };
  }
  /** A 12 s look-away (footsteps and Sting active), then the return. */
  async awayThenReturn(awayMs = 8000): Promise<number> {
    this.away();
    this.advance(awayMs);
    const at = this.ctx.currentTime;
    this.present();
    return at;
  }
  /** Page transform at every 8 ms for `spanMs`, plus the other inline styles the shake must not touch. */
  watchPage(spanMs: number): { transforms: string[]; otherStyle: string[] } {
    const transforms: string[] = [];
    const otherStyle: string[] = [];
    for (let t = 0; t <= spanMs; t += 8) {
      transforms.push(this.page.style.transform);
      for (const p of ['opacity', 'filter', 'color', 'background-color']) {
        if (this.page.style.getPropertyValue(p) !== '') otherStyle.push(`${p}@${t}`);
      }
      this.advance(8);
    }
    return { transforms, otherStyle };
  }
  dispose(): void {
    this.engine.stop();
    this.gate.dispose();
    this.root.remove();
    this.page.remove();
  }
}

let rig: Rig | null = null;
afterEach(() => {
  rig?.dispose();
  rig = null;
});
/**
 * The close-up now belongs to a ladder step (the-watcher), so each rig first lives through the earlier
 * Distractions of its mode. The test's own look-away is then the one that shows the ordinary close-up.
 */
async function ready(mode: HauntMode, reduced = false, withSting = true): Promise<Rig> {
  rig = new Rig(mode, reduced, withSting);
  await rig.ready();
  const earlier = mode === 'gentle' ? 0 : CLOSE_UP_STEP[mode] - 1;
  for (let i = 0; i < earlier; i++) {
    await rig.awayThenReturn(6000);
    rig.advance(3500);
  }
  return rig;
}

const px = (transform: string): number[] => [...transform.matchAll(/-?\d+(?:\.\d+)?(?=px)/g)].map((m) => Number(m[0]));

describe('the Too Scary shake', () => {
  it('shakes the reader page once, at most 300 ms and 6 px, moves nothing else and ends with the page at rest', async () => {
    const r = await ready('tooScary');
    await r.awayThenReturn();
    expect(r.closeUp()).not.toBeNull();
    const { transforms, otherStyle } = r.watchPage(1000);
    const moving = transforms.filter((t) => t !== '');
    expect(moving.length).toBeGreaterThan(5);
    // Only a translate, never beyond 6 px.
    for (const t of moving) {
      expect(t).toMatch(/^translate\(/);
      for (const v of px(t)) expect(Math.abs(v)).toBeLessThanOrEqual(SHAKE_MAX_PX);
    }
    // Contiguous from the start of the Return_Moment, at most 300 ms (8 ms samples), then at rest for good.
    const last = transforms.map((t) => t !== '').lastIndexOf(true);
    expect(transforms.slice(0, last + 1).every((t) => t !== '')).toBe(true);
    expect((last + 1) * 8).toBeLessThanOrEqual(SHAKE_MAX_MS + 16);
    expect(r.page.style.transform).toBe('');
    // Decaying: the swings at the end are smaller than at the start.
    const size = (t: string): number => Math.max(...px(t).map(Math.abs));
    expect(size(moving[moving.length - 1])).toBeLessThan(size(moving[0]) + 1e-9);
    // No opacity, filter or colour change on the page, and the close-up fades by opacity only.
    expect(otherStyle).toEqual([]);
    expect(r.root.style.transform).toBe('');
    expect(r.warnings).toEqual([]);
    // One shake per Return_Moment: nothing moves again during the rest of it.
    r.advance(100);
    expect(r.watchPage(1500).transforms.every((t) => t === '')).toBe(true);
  });

  it('is removed at once when the reader looks away again during the shake', async () => {
    const r = await ready('tooScary');
    await r.awayThenReturn();
    r.advance(80);
    expect(r.page.style.transform).not.toBe('');
    r.away();
    expect(r.page.style.transform).toBe('');
    r.advance(500);
    expect(r.page.style.transform).toBe('');
  });

  it.each(['classic', 'nightmare'] as const)('%s never shakes', async (mode) => {
    const r = await ready(mode);
    await r.awayThenReturn();
    expect(r.closeUp()).not.toBeNull(); // the Jumpscare happens
    expect(r.watchPage(3200).transforms.every((t) => t === '')).toBe(true);
  });

  it('under reduced motion the Jumpscare is a slow fade with its sound, and nothing shakes', async () => {
    const r = await ready('tooScary', true);
    await r.awayThenReturn();
    const closeUp = r.closeUp();
    expect(closeUp).not.toBeNull();
    expect(parseFloat(closeUp?.style.transitionDuration ?? '0')).toBeGreaterThanOrEqual(1000);
    expect(r.jumpSources()).toHaveLength(1); // the sound still plays
    expect(r.watchPage(3200).transforms.every((t) => t === '')).toBe(true);
  });

  it('does nothing when the page element is missing', async () => {
    const r = await ready('tooScary');
    r.pageGone = true; // the getter finds no `.reader__page`
    await expect(r.awayThenReturn()).resolves.toBeGreaterThan(0);
    expect(r.closeUp()).not.toBeNull();
    expect(r.page.style.transform).toBe('');
  });
});

describe('the Too Scary Jump_Sound', () => {
  it('peaks at the cap, never above it, with the Sting and footsteps active before the return', async () => {
    const r = await ready('tooScary');
    const at = await r.awayThenReturn();
    expect(r.jumpSources()).toHaveLength(1);
    expect(at).toBeGreaterThan(0);
    const { jump, all, jumpAt } = r.peaks(3000);
    expect(all).toBeLessThanOrEqual(CAP + 1e-9);
    expect(jump).toBeGreaterThan(CAP - 1e-6);
    expect(jump).toBeLessThanOrEqual(CAP + 1e-9);
    // Gain rule 5 (task 26.1): the footsteps are cut to 0 when the jump rise begins, but the Sting is a fast-attack
    // channel and still counts in the jump's headroom. It is still fading (300 ms) at the return, so the jump holds
    // the cap once that fade ends. (Without a Sting it reaches the cap within 30 ms: see the next describe.)
    const atCap = jumpAt.findIndex((g) => g > CAP - 1e-6);
    expect(atCap).toBeGreaterThan(-1);
    expect(atCap * 5).toBeLessThanOrEqual(400);
  });

  it('plays and stays at or below the cap in Nightmare too', async () => {
    const r = await ready('nightmare');
    await r.awayThenReturn();
    const { jump, all } = r.peaks(3000);
    expect(jump).toBeGreaterThan(0);
    expect(jump).toBeLessThanOrEqual(CAP + 1e-9);
    expect(all).toBeLessThanOrEqual(CAP + 1e-9);
  });
});

describe('the jump onset cuts the ambient layers (task 26.1, Requirement 20.22)', () => {
  // The Sting and the Jump_Sound both play slices of the recorded file (a buffer of this length); every other buffer
  // source (footsteps) is an ambient layer.
  const RECORDED_LENGTH = Math.round(8000 * 11.58);

  it.each(['classic', 'nightmare', 'tooScary'] as const)(
    '%s return with footsteps and candle active: the jump reaches the cap within 30 ms, the ambient layers are 0 from that instant, the sum never passes the cap',
    async (mode) => {
      const r = await ready(mode, false, false); // footsteps and candle, no Sting (a fast-attack channel counts in the headroom)
      // Footsteps are really sounding at the moment of the return (so there is something to cut).
      r.away();
      r.advance(8000);
      const ambientBefore = r.ctx.createdNodes
        .filter((n): n is FakeBufferSourceNode => n instanceof FakeBufferSourceNode && n.buffer?.length !== RECORDED_LENGTH)
        .reduce((a, n) => a + r.ctx.effectiveGainAt(n, r.ctx.currentTime), 0);
      expect(ambientBefore).toBeGreaterThan(0.01);
      r.present();
      let atCap = -1;
      let peakAll = 0;
      let ambientAfterStart = 0;
      for (let ms = 0; ms <= 400; ms += 5) {
        const t = r.ctx.currentTime;
        let jump = 0;
        let all = 0;
        let ambient = 0;
        const jumps = new Set(r.jumpSources());
        for (const n of r.ctx.createdNodes) {
          if (!(n instanceof FakeBufferSourceNode)) continue;
          const g = r.ctx.effectiveGainAt(n, t);
          all += g;
          if (jumps.has(n)) jump += g;
          else if (n.buffer?.length !== RECORDED_LENGTH) ambient += g;
        }
        if (atCap < 0 && jump > CAP - 1e-6) atCap = ms;
        peakAll = Math.max(peakAll, all);
        ambientAfterStart = Math.max(ambientAfterStart, ambient);
        r.advance(5);
      }
      expect(atCap).toBeGreaterThanOrEqual(0);
      expect(atCap).toBeLessThanOrEqual(30);
      expect(ambientAfterStart).toBeLessThanOrEqual(1e-9);
      expect(peakAll).toBeLessThanOrEqual(CAP + 1e-9);
    },
  );
});
