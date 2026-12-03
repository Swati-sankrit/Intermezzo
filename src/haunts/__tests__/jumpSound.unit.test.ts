/**
 * Task 20.4 (Req 16.8, 16.12, 16.14): the recorded Jump_Sound, played through the real Safety_Gate by the
 * real jumpscare haunt. Only the browser is replaced: the fake AudioContext and scheduler from
 * `engine/__tests__/fakes.ts`, a fetch that answers with bytes, and a `decodeAudioData` that gives a
 * 5 s buffer (jsdom has no decoder). The loader, gate, audio adapter and haunt are the real ones.
 */
import { afterEach, describe, expect, it } from 'vitest';
import * as jumpscare from '../jumpscare';
import { createGate } from '../engine/gate/gate';
import { createJumpSoundLoader, type FetchFn } from '../engine/gate/jumpSoundLoader';
import { createReducedMotion } from '../engine/gate/reducedMotion';
import { createReturnDriver } from '../engine/__tests__/ghostHarness';
import { KEYS } from '../engine/settings';
import type { ReturnEffect } from '../engine/types';
import {
  FakeAudioBuffer, FakeAudioContext, FakeBufferSourceNode, FakeGainNode, createFakeAudioContextFactory,
  createFakeMatchMedia, createFakeStorage, createFakeTime,
} from '../engine/__tests__/fakes';
import { plan } from './ghostWorld';

const CAP = 0.5;
const flush = async (): Promise<void> => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};
const sized = (el: HTMLElement, w: number, h: number): void => {
  el.getBoundingClientRect = () => ({ width: w, height: h, x: 0, y: 0, top: 0, left: 0, right: w, bottom: h, toJSON: () => ({}) });
};

interface RigOptions {
  readonly reduced?: boolean;
  readonly fetch?: 'ok' | 'fails' | 'not-ok';
  readonly decode?: 'ok' | 'fails';
}

const JUMP_PLAN = plan({ jumpscare: { startMs: 500, durationMs: 1500, render: 'full' } });

class Rig {
  readonly root = document.createElement('div');
  readonly unlockTarget = new EventTarget();
  readonly time = createFakeTime();
  readonly contexts: FakeAudioContext[] = [];
  readonly gate;

  constructor(o: RigOptions = {}) {
    const factory = createFakeAudioContextFactory(this.time.clock);
    const left = document.createElement('div');
    const right = document.createElement('div');
    this.root.append(left, right);
    sized(this.root, 1000, 700);
    sized(left, 300, 600);
    sized(right, 300, 600);
    document.body.append(this.root);
    const fetchFn: FetchFn = () => {
      if (o.fetch === 'fails') return Promise.reject(new Error('offline'));
      return Promise.resolve({ ok: o.fetch !== 'not-ok', arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) });
    };
    this.gate = createGate({
      audio: {
        createAudioContext: () => {
          const ctx = factory.create();
          (ctx as unknown as { decodeAudioData: (b: ArrayBuffer) => Promise<unknown> }).decodeAudioData = () =>
            o.decode === 'fails'
              ? Promise.reject(new Error('EncodingError'))
              : Promise.resolve(new FakeAudioBuffer(1, 44100 * 5, 44100));
          this.contexts.push(ctx as unknown as FakeAudioContext);
          return ctx;
        },
        eventTarget: this.unlockTarget,
      },
      hosts: { root: this.root, left, right },
      storage: createFakeStorage({ [KEYS.volumeCap]: String(CAP) }),
      storageEvents: null,
      reducedMotion: createReducedMotion(createFakeMatchMedia(o.reduced ?? false).matchMedia),
      scheduler: this.time.scheduler,
      jumpSound: createJumpSoundLoader({ fetchFn }),
    });
  }

  /** The book opens: the file is fetched. */
  async preload(): Promise<void> {
    this.gate.preloadJumpSound();
    await flush();
  }
  /** The first click: the context is made and the file decoded. */
  async click(): Promise<void> {
    this.unlockTarget.dispatchEvent(new Event('pointerdown'));
    await flush();
  }
  get ctx(): FakeAudioContext {
    const c = this.contexts[0];
    if (c === undefined) throw new Error('audio is not unlocked');
    return c;
  }
  advance(ms: number): void {
    this.time.scheduler.advance(ms);
  }
  /** A Return_Moment in which the jumpscare begins `startMs` after the moment began. */
  beginMoment(mode: 'classic' | 'nightmare' | 'tooScary' | 'gentle', startMs = 500, p = JUMP_PLAN): { began: number } {
    const began = this.contexts.length > 0 ? this.ctx.currentTime : 0;
    this.gate.beginReturnMoment();
    this.advance(startMs);
    const port = this.gate.openReturn(jumpscare.id, { jumpSound: true });
    if (port === null) throw new Error('no port inside a Return_Moment');
    jumpscare.begin(p, port, mode);
    return { began };
  }
  endMoment(): void {
    jumpscare.end();
    this.gate.endReturnMoment();
    this.advance(200);
  }
  sources(): FakeBufferSourceNode[] {
    return this.contexts.length === 0
      ? []
      : this.ctx.createdNodes.filter((n): n is FakeBufferSourceNode => n instanceof FakeBufferSourceNode);
  }
  /** Envelope gain node and channel gain node a source was wired to. */
  wiring(src: FakeBufferSourceNode): { env: FakeGainNode; channel: FakeGainNode } {
    const connects = this.ctx.log.flatMap((e) => (e.op === 'connect' ? [e] : []));
    const env = connects.find((e) => e.from === src)?.to;
    if (!(env instanceof FakeGainNode)) throw new Error('source is not wired to an envelope gain');
    const channel = connects.find((e) => e.from === env)?.to;
    if (!(channel instanceof FakeGainNode)) throw new Error('envelope is not wired to a channel gain');
    return { env, channel };
  }
  closeUp(): HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>('.haunt-overlay[data-overlay-kind="jumpscare"]')];
  }
  dispose(): void {
    jumpscare.end();
    this.gate.dispose();
    this.root.remove();
  }
}

let rig: Rig | null = null;
afterEach(() => {
  rig?.dispose();
  rig = null;
});
async function ready(o: RigOptions = {}): Promise<Rig> {
  rig = new Rig(o);
  await rig.preload();
  await rig.click();
  return rig;
}

describe.each(['classic', 'nightmare', 'tooScary'] as const)('Jump_Sound in %s', (mode) => {
  it('plays once, from 0.03 s, with an attack of 20 ms or more, under the cap, and fades out inside 3 s', async () => {
    const r = await ready();
    expect(r.gate.jumpBuffer()).not.toBeNull();
    const { began } = r.beginMoment(mode);
    const startedAt = r.ctx.currentTime;
    const sources = r.sources();
    expect(sources).toHaveLength(1);
    const [src] = sources;
    expect(src.startArgs).toHaveLength(1);
    const { when, offset, duration } = src.startArgs[0];
    expect(when).toBeCloseTo(startedAt, 6);
    expect(offset).toBeCloseTo(0.03, 6);
    // 3000 - startMs 500 - 100 ms margin.
    expect(duration).toBeCloseTo(2.4, 6);

    const { env, channel } = r.wiring(src);
    const ramps = env.gain.calls.filter((c) => c.type === 'linearRampToValueAtTime');
    expect(ramps).toHaveLength(2);
    const [attack, fade] = ramps;
    expect(attack.value).toBe(1);
    expect(attack.time - startedAt).toBeGreaterThanOrEqual(0.02 - 1e-9);
    const hold = env.gain.calls.find((c) => c.type === 'setValueAtTime' && c.value === 1);
    expect(hold).toBeDefined();
    expect(fade.value).toBe(0);
    expect(fade.time - (hold?.time ?? Infinity)).toBeGreaterThanOrEqual(0.3 - 1e-9);
    expect(fade.time).toBeLessThanOrEqual(began + 3 + 1e-9);

    // The sound goes through the channel gain, and that gain never rises above the Volume_Cap.
    expect(channel.gain.maxValueOver(startedAt, began + 3)).toBeLessThanOrEqual(CAP + 1e-9);
    r.advance(100);
    expect(r.sources()).toHaveLength(1);
    expect(src.stopCalls).toHaveLength(0); // still playing; stopped when the Return_Moment ends
  });

  it('shows the close-up while it plays', async () => {
    const r = await ready();
    r.beginMoment(mode);
    expect(r.closeUp()).toHaveLength(1);
  });
});

describe('Jump_Sound under reduced motion', () => {
  it('uses an attack of 300 ms or more', async () => {
    const r = await ready({ reduced: true });
    const fadePlan = plan({ jumpscare: { startMs: 500, durationMs: 1200, render: 'fade' } });
    r.beginMoment('classic', 500, fadePlan);
    const startedAt = r.ctx.currentTime;
    const [src] = r.sources();
    const attack = r.wiring(src).env.gain.calls.find((c) => c.type === 'linearRampToValueAtTime');
    expect(attack?.time).toBeDefined();
    expect((attack?.time ?? 0) - startedAt).toBeGreaterThanOrEqual(0.3 - 1e-9);
  });
});

describe('Jump_Sound in Gentle', () => {
  it('creates no source and plays nothing: the controller runs no Return_Moment', async () => {
    const r = await ready();
    const driver = createReturnDriver({
      gate: r.gate, effects: [jumpscare as unknown as ReturnEffect], scheduler: r.time.scheduler, warn: () => undefined,
    });
    const planned = driver.begin(
      { mode: 'gentle' as unknown as 'classic', awayMs: 30_000, lookAwayCount: 2, onCloseUp: true, step: 0, calm: 0.5, rest: 0.5 },
      false,
      () => undefined,
    );
    r.advance(3500);
    expect(planned).toBeNull();
    expect(r.sources()).toHaveLength(0);
    expect(r.closeUp()).toHaveLength(0);
  });

  it('the haunt itself is not listed for Gentle', () => {
    expect(jumpscare.modes).not.toContain('gentle');
  });
});

describe('Jump_Sound that cannot play: the close-up still shows and nothing throws', () => {
  it('before the first click (no audio context)', async () => {
    rig = new Rig();
    await rig.preload();
    expect(rig.contexts).toHaveLength(0);
    expect(() => rig?.beginMoment('classic')).not.toThrow();
    expect(rig.contexts).toHaveLength(0);
    expect(rig.sources()).toHaveLength(0);
    expect(rig.closeUp()).toHaveLength(1);
  });

  it('with Sound off', async () => {
    const r = await ready();
    r.gate.setSoundEnabled(false);
    expect(() => r.beginMoment('nightmare')).not.toThrow();
    expect(r.sources()).toHaveLength(0);
    expect(r.closeUp()).toHaveLength(1);
  });

  it.each([
    ['the fetch fails', { fetch: 'fails' }],
    ['the server answers with an error', { fetch: 'not-ok' }],
    ['the decode fails', { decode: 'fails' }],
  ] as const)('when %s (jumpBuffer is null)', async (_name, o) => {
    const r = await ready(o);
    expect(r.gate.jumpBuffer()).toBeNull();
    expect(() => r.beginMoment('classic')).not.toThrow();
    expect(r.sources()).toHaveLength(0);
    expect(r.closeUp()).toHaveLength(1);
  });
});

describe('Jump_Sound only during a Return_Moment', () => {
  it('never plays when the reader did not look away (no Return_Moment, no port)', async () => {
    const r = await ready();
    expect(r.gate.openReturn(jumpscare.id, { jumpSound: true })).toBeNull();
    r.advance(5000);
    expect(r.sources()).toHaveLength(0);
  });

  it('plays nothing for a return whose plan has no jumpscare', async () => {
    const r = await ready();
    r.beginMoment('classic', 0, plan({ jumpscare: null }));
    expect(r.sources()).toHaveLength(0);
    expect(r.closeUp()).toHaveLength(0);
  });

  it('a port from a finished Return_Moment cannot start the sound', async () => {
    const r = await ready();
    r.gate.beginReturnMoment();
    const port = r.gate.openReturn(jumpscare.id, { jumpSound: true });
    r.gate.endReturnMoment();
    r.advance(200);
    expect(port?.playJump({ maxMs: 2000 })).toBe(false);
    expect(r.sources()).toHaveLength(0);
  });

  it('stops the source at once when the Return_Moment ends early', async () => {
    const r = await ready();
    r.beginMoment('classic');
    r.advance(300);
    const [src] = r.sources();
    expect(src.stopCalls).toHaveLength(0);
    r.gate.endReturnMoment(80); // the reader looks away again
    r.advance(80);
    expect(src.stopCalls.length).toBeGreaterThanOrEqual(1);
    expect(r.ctx.connections.some((e) => e.from === src)).toBe(false);
  });

  it('keeps the source playing when only the haunt ends, and stops it at once when the moment ends', async () => {
    const r = await ready();
    r.beginMoment('classic');
    const [src] = r.sources();
    jumpscare.end(); // the close-up is over; the Jump_Sound belongs to the moment
    expect(r.closeUp()).toHaveLength(0);
    expect(src.stopCalls).toHaveLength(0);
    r.gate.endReturnMoment(0);
    expect(src.stopCalls).toHaveLength(1);
    expect(r.ctx.connections.some((e) => e.from === src)).toBe(false);
  });

  it('stops the source at once when the engine is disposed while the close-up has ended', async () => {
    const r = await ready();
    r.beginMoment('classic');
    const [src] = r.sources();
    jumpscare.end();
    r.gate.dispose();
    expect(src.stopCalls.length).toBeGreaterThanOrEqual(1);
  });

  it('gives a second Return_Moment a new source, and the first stays stopped', async () => {
    const r = await ready();
    r.beginMoment('classic');
    const [first] = r.sources();
    r.endMoment();
    r.beginMoment('nightmare');
    const all = r.sources();
    expect(all).toHaveLength(2);
    const second = all[1];
    expect(second).not.toBe(first);
    expect(second.startArgs).toHaveLength(1);
    expect(second.stopCalls).toHaveLength(0);
    expect(first.startArgs).toHaveLength(1);
    expect(first.stopCalls.length).toBeGreaterThanOrEqual(1);
  });
});

describe('Jump_Sound through the real return controller (Task 20.4)', () => {
  const ARGS = { mode: 'classic' as const, awayMs: 30_000, lookAwayCount: 2, onCloseUp: true, step: 0, calm: 0.5, rest: 0.5 };
  async function running(): Promise<{ r: Rig; driver: ReturnType<typeof createReturnDriver>; began: number; startMs: number; durationMs: number }> {
    const r = await ready();
    const driver = createReturnDriver({
      gate: r.gate, effects: [jumpscare as unknown as ReturnEffect], scheduler: r.time.scheduler, warn: () => undefined,
    });
    const began = r.ctx.currentTime;
    const planned = driver.begin(ARGS, false, () => undefined);
    const j = planned?.jumpscare;
    if (j === null || j === undefined) throw new Error('the plan has no jumpscare');
    r.advance(j.startMs);
    return { r, driver, began, startMs: j.startMs, durationMs: j.durationMs };
  }

  it('lets the fade-out finish after the effect span ends, then stops the source, inside 3 s', async () => {
    const { r, began, startMs, durationMs } = await running();
    const [src] = r.sources();
    const { env, channel } = r.wiring(src);
    const hold = env.gain.calls.find((c) => c.type === 'setValueAtTime' && c.value === 1);
    const fade = env.gain.calls.filter((c) => c.type === 'linearRampToValueAtTime')[1];
    expect(hold).toBeDefined();
    expect(fade.value).toBe(0);
    expect(fade.time - (hold?.time ?? Infinity)).toBeGreaterThanOrEqual(0.3 - 1e-9);
    expect(fade.time).toBeLessThanOrEqual(began + 3 + 1e-9);

    // The effect's span ends (controller calls end() and close()) before the planned end of the sound.
    r.advance(durationMs + 1);
    expect(r.closeUp()).toHaveLength(0);
    expect(r.ctx.currentTime).toBeLessThan(fade.time);
    expect(src.stopCalls).toHaveLength(0);
    expect(r.ctx.connections.some((e) => e.from === src)).toBe(true);
    expect(env.gain.valueAt(r.ctx.currentTime)).toBeGreaterThan(0);

    // Not stopped before the fade ends.
    r.advance(Math.max(0, (fade.time - r.ctx.currentTime) * 1000 - 1));
    expect(src.stopCalls).toHaveLength(0);
    expect(env.gain.valueAt(fade.time)).toBe(0);
    expect(channel.gain.maxValueOver(began + startMs / 1000, began + 3)).toBeLessThanOrEqual(CAP + 1e-9);

    // The moment ends at or before 3000 ms: the source is stopped and disconnected, and stays so.
    r.advance(3000 - (r.ctx.currentTime - began) * 1000 + 1);
    expect(r.ctx.currentTime - began).toBeLessThanOrEqual(3.01);
    expect(src.stopCalls.length).toBeGreaterThanOrEqual(1);
    expect(r.ctx.connections.some((e) => e.from === src)).toBe(false);
  });

  it('stops the source at once when the moment is aborted after the effect span ended', async () => {
    const { r, driver, durationMs } = await running();
    const [src] = r.sources();
    r.advance(durationMs + 1);
    expect(src.stopCalls).toHaveLength(0);
    driver.abort('stop');
    expect(src.stopCalls).toHaveLength(1);
    expect(r.ctx.connections.some((e) => e.from === src)).toBe(false);
  });

  it('stops the source within the 100 ms end fade when the reader looks away again mid-sound', async () => {
    const { r, driver } = await running();
    const [src] = r.sources();
    r.advance(100);
    expect(src.stopCalls).toHaveLength(0);
    driver.abort('away');
    r.advance(100);
    expect(src.stopCalls.length).toBeGreaterThanOrEqual(1);
    expect(r.ctx.connections.some((e) => e.from === src)).toBe(false);
  });

  it('silences the channel (a fade, not a click) when Sound is turned off after the effect span ended', async () => {
    const { r, durationMs } = await running();
    const [src] = r.sources();
    const { channel } = r.wiring(src);
    r.advance(durationMs + 1);
    expect(channel.gain.valueAt(r.ctx.currentTime)).toBeGreaterThan(0);
    r.gate.setSoundEnabled(false);
    r.advance(500);
    expect(channel.gain.valueAt(r.ctx.currentTime)).toBe(0);
  });
});
