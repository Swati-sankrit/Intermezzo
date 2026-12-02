/**
 * Task 25.4 (Req 20.6 to 20.9, 20.19): the away Sting, run through the real engine, gate, audio adapter
 * and haunts (candle, footsteps, sting). Only the browser is replaced: the fake AudioContext and scheduler,
 * a fetch that answers with bytes, and a `decodeAudioData` that gives a buffer as long as the real file
 * (11.58 s; jsdom has no decoder).
 */
import { afterEach, describe, expect, it } from 'vitest';
import * as candle from '../../candle';
import * as footsteps from '../../footsteps';
import * as sting from '../../sting';
import { createHauntEngine } from '../engine';
import { JUMP_PLAY_S, JUMP_START_S } from '../gate/jumpPlayback';
import { createGate } from '../gate/gate';
import { createJumpSoundLoader, type FetchFn } from '../gate/jumpSoundLoader';
import { createReducedMotion } from '../gate/reducedMotion';
import { STING_FADE_MS, STING_PLAY_S, STING_START_S } from '../gate/stingPlayback';
import { KEYS, createSettingsStore } from '../settings';
import type { AttentionSignalLike, HauntMode } from '../types';
import {
  FakeAudioBuffer, FakeBufferSourceNode, FakeGainNode, createFakeAudioContextFactory, createFakeMatchMedia,
  createFakeReading, createFakeStorage, createFakeTime, type FakeAudioContext,
} from './fakes';

const FILE_SECONDS = 11.58;
const flush = async (): Promise<void> => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};

interface RigOptions {
  readonly mode: HauntMode;
  readonly cap?: number;
  readonly reduced?: boolean;
  readonly fetch?: 'ok' | 'fails';
  readonly decode?: 'ok' | 'fails';
}

class Rig {
  readonly time = createFakeTime(1_000_000);
  readonly unlockTarget = new EventTarget();
  readonly contexts: FakeAudioContext[] = [];
  readonly warnings: string[] = [];
  fetches = 0;
  readonly gate;
  readonly engine;
  readonly settings = createSettingsStore(null);
  private listener: ((s: AttentionSignalLike) => void) | null = null;
  private readonly root = document.createElement('div');

  constructor(o: RigOptions) {
    const factory = createFakeAudioContextFactory(this.time.clock);
    const left = document.createElement('div');
    const right = document.createElement('div');
    this.root.append(left, right);
    document.body.append(this.root);
    const fetchFn: FetchFn = () => {
      this.fetches += 1;
      if (o.fetch === 'fails') return Promise.reject(new Error('offline'));
      return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) });
    };
    this.gate = createGate({
      audio: {
        createAudioContext: () => {
          const ctx = factory.create();
          (ctx as unknown as { decodeAudioData: () => Promise<unknown> }).decodeAudioData = () =>
            o.decode === 'fails'
              ? Promise.reject(new Error('EncodingError'))
              : Promise.resolve(new FakeAudioBuffer(1, Math.round(8000 * FILE_SECONDS), 8000));
          this.contexts.push(ctx as unknown as FakeAudioContext);
          return ctx;
        },
        eventTarget: this.unlockTarget,
      },
      hosts: { root: this.root, left, right },
      storage: createFakeStorage({ [KEYS.volumeCap]: String(o.cap ?? 0.8) }),
      storageEvents: null,
      reducedMotion: createReducedMotion(createFakeMatchMedia(o.reduced ?? false).matchMedia),
      scheduler: this.time.scheduler,
      jumpSound: createJumpSoundLoader({ fetchFn }),
      warn: (m) => void this.warnings.push(m),
    });
    this.settings.set({ mode: o.mode, noticeSeen: true });
    this.engine = createHauntEngine({
      subscribeSignal: (cb) => {
        this.listener = cb;
        cb({ value: 'present', timestamp: this.time.clock.now() });
        return () => void (this.listener = null);
      },
      haunts: [candle, footsteps, sting],
      gate: this.gate,
      settings: this.settings,
      clock: this.time.clock,
      scheduler: this.time.scheduler,
      random: () => 0.5,
      extraRandom: () => 0.25,
      warn: (m) => void this.warnings.push(m),
      reading: createFakeReading({ chapterKey: 'A' }),
    });
    this.engine.start();
  }
  /** The book opens and the first click unlocks audio. */
  async ready(): Promise<void> {
    this.gate.preloadJumpSound();
    await flush();
    await this.click();
  }
  async click(): Promise<void> {
    this.unlockTarget.dispatchEvent(new Event('pointerdown'));
    await flush();
  }
  get ctx(): FakeAudioContext {
    const c = this.contexts[0];
    if (c === undefined) throw new Error('audio is not unlocked');
    return c;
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
  /** Every source that plays the Sting segment (offset at the Sting start). */
  stings(): FakeBufferSourceNode[] {
    if (this.contexts.length === 0) return [];
    return this.ctx.createdNodes.filter(
      (n): n is FakeBufferSourceNode => n instanceof FakeBufferSourceNode && n.startArgs.some((a) => a.offset === STING_START_S),
    );
  }
  allSources(): FakeBufferSourceNode[] {
    return this.contexts.length === 0 ? [] : this.ctx.createdNodes.filter((n): n is FakeBufferSourceNode => n instanceof FakeBufferSourceNode);
  }
  /** Source -> envelope gain -> channel gain, as wired by the gate. */
  wiring(src: FakeBufferSourceNode): { env: FakeGainNode; channel: FakeGainNode } {
    const connects = this.ctx.log.flatMap((e) => (e.op === 'connect' ? [e] : []));
    const env = connects.find((e) => e.from === src)?.to;
    if (!(env instanceof FakeGainNode)) throw new Error('source is not wired to an envelope gain');
    const channel = connects.find((e) => e.from === env)?.to;
    if (!(channel instanceof FakeGainNode)) throw new Error('envelope is not wired to a channel gain');
    return { env, channel };
  }
  /** Sum over every source of its effective gain to the speakers, sampled every 5 ms from now for `spanMs`. */
  peakOutput(spanMs: number, t0 = this.ctx.currentTime): number {
    let peak = 0;
    for (let t = t0; t <= t0 + spanMs / 1000; t += 0.005) {
      let sum = 0;
      for (const s of this.allSources()) sum += this.ctx.effectiveGainAt(s, t);
      peak = Math.max(peak, sum);
    }
    return peak;
  }
  dispose(): void {
    this.engine.stop();
    this.gate.dispose();
    this.root.remove();
  }
}

let rig: Rig | null = null;
afterEach(() => {
  rig?.dispose();
  rig = null;
});
async function ready(o: RigOptions): Promise<Rig> {
  rig = new Rig(o);
  await rig.ready();
  return rig;
}

describe('Sting segment', () => {
  it('starts after the jump segment, is at most 1.5 s, has a fade of 300 ms or more, and fits the file', () => {
    expect(STING_START_S).toBeGreaterThanOrEqual(JUMP_START_S + JUMP_PLAY_S);
    expect(STING_PLAY_S).toBeLessThanOrEqual(1.5);
    expect(STING_FADE_MS).toBeGreaterThanOrEqual(300);
    expect(STING_START_S + STING_PLAY_S).toBeLessThanOrEqual(FILE_SECONDS);
  });
});

describe.each([
  ['classic', 1000],
  ['nightmare', 1000],
  ['tooScary', 100],
] as const)('Sting in %s', (mode, withinMs) => {
  it(`starts within ${withinMs} ms of away, from the Sting segment, with a 20 ms attack, under the cap`, async () => {
    const r = await ready({ mode, cap: 0.8 });
    const awayAt = r.ctx.currentTime;
    r.away();
    const [src, ...rest] = r.stings();
    expect(rest).toEqual([]);
    expect(src).toBeDefined();
    const { when, offset, duration } = src.startArgs[0];
    expect(((when ?? Infinity) - awayAt) * 1000).toBeLessThanOrEqual(withinMs);
    expect(offset).toBe(STING_START_S);
    expect(duration ?? Infinity).toBeLessThanOrEqual(1.5 + 1e-9);

    const { env, channel } = r.wiring(src);
    const envRamps = env.gain.calls.filter((c) => c.type === 'linearRampToValueAtTime');
    expect(envRamps).toHaveLength(2);
    expect(envRamps[0].time - (when ?? 0)).toBeGreaterThanOrEqual(0.02 - 1e-9);
    const hold = env.gain.calls.find((c) => c.type === 'setValueAtTime' && c.value === 1);
    expect(envRamps[1].time - (hold?.time ?? Infinity)).toBeGreaterThanOrEqual(0.3 - 1e-9);
    const rise = channel.gain.calls.find((c) => c.type === 'linearRampToValueAtTime' && (c.value ?? 0) > 0);
    expect(rise).toBeDefined();
    expect((rise?.time ?? 0) - (when ?? 0)).toBeGreaterThanOrEqual(0.02 - 1e-9);

    // Whatever else is playing, the sound that reaches the speakers never goes above the cap.
    expect(r.peakOutput(3000, awayAt)).toBeLessThanOrEqual(0.8 + 1e-9);
    expect(channel.gain.maxValueOver(awayAt, awayAt + 3)).toBeLessThanOrEqual(0.8 + 1e-9);
  });

  it('plays once per look-away, however long the reader stays away', async () => {
    const r = await ready({ mode });
    r.away();
    r.advance(5000);
    r.advance(8000);
    expect(r.stings()).toHaveLength(1);
    r.present();
    r.advance(2000);
    r.away();
    expect(r.stings()).toHaveLength(2);
    expect(r.fetches).toBe(1); // the preloaded buffer is reused, never fetched again
    expect(r.warnings).toEqual([]);
  });

  it('plays under reduced motion, with an attack of 300 ms or more', async () => {
    const r = await ready({ mode, reduced: true });
    r.away();
    const [src] = r.stings();
    expect(src).toBeDefined();
    const { env } = r.wiring(src);
    const attack = env.gain.calls.find((c) => c.type === 'linearRampToValueAtTime');
    expect((attack?.time ?? 0) - (src.startArgs[0].when ?? 0)).toBeGreaterThanOrEqual(0.3 - 1e-9);
  });
});

describe('Sting gain order and the cap', () => {
  it('peaks lower in Classic than in Nightmare, and at the cap in Too Scary', async () => {
    const peaks: number[] = [];
    for (const mode of ['classic', 'nightmare', 'tooScary'] as const) {
      const r = await ready({ mode, cap: 0.8 });
      const t0 = r.ctx.currentTime;
      r.away();
      const [src] = r.stings();
      peaks.push(r.wiring(src).channel.gain.maxValueOver(t0, t0 + 0.1));
      r.dispose();
      rig = null;
    }
    expect(peaks[0]).toBeLessThan(peaks[1]);
    expect(peaks[1]).toBeLessThan(peaks[2]);
    expect(peaks[2]).toBeCloseTo(0.8, 9);
  });

  it('a lower saved cap lowers the Too Scary peak to that cap', async () => {
    const r = await ready({ mode: 'tooScary', cap: 0.3 });
    const t0 = r.ctx.currentTime;
    r.away();
    const [src] = r.stings();
    expect(r.wiring(src).channel.gain.maxValueOver(t0, t0 + 0.1)).toBeCloseTo(0.3, 9);
    expect(r.peakOutput(3000, t0)).toBeLessThanOrEqual(0.3 + 1e-9);
  });
});

describe('Sting is silent when it must be', () => {
  it('plays nothing in Gentle', async () => {
    const r = await ready({ mode: 'gentle' });
    r.away();
    r.advance(15000);
    expect(r.stings()).toHaveLength(0);
    expect(r.allSources()).toHaveLength(0);
  });

  it('plays nothing before the unlock, and does not play late when the first click comes', async () => {
    rig = new Rig({ mode: 'classic' });
    const r = rig;
    r.gate.preloadJumpSound();
    await flush();
    r.away();
    expect(r.contexts).toHaveLength(0);
    await r.click();
    expect(r.stings()).toHaveLength(0);
  });

  it('plays nothing with Sound off', async () => {
    const r = await ready({ mode: 'nightmare' });
    r.settings.set({ sound: false });
    r.gate.setSoundEnabled(false);
    r.away();
    expect(r.stings()).toHaveLength(0);
  });

  it('is cut within the sound-off ramp when Sound turns off while it plays', async () => {
    const r = await ready({ mode: 'classic' });
    r.away();
    const [src] = r.stings();
    r.advance(100);
    r.gate.setSoundEnabled(false);
    r.advance(200);
    expect(r.ctx.effectiveGainAt(src, r.ctx.currentTime)).toBe(0);
    expect(r.peakOutput(1000)).toBe(0);
  });

  it('stops when the gate is disposed', async () => {
    const r = await ready({ mode: 'tooScary' });
    r.away();
    const [src] = r.stings();
    r.gate.dispose();
    expect(r.ctx.effectiveGainAt(src, r.ctx.currentTime)).toBe(0);
  });

  it.each([
    ['the fetch fails', { fetch: 'fails' }],
    ['the decode fails', { decode: 'fails' }],
  ] as const)('gives silence, no throw and no warning when %s', async (_n, extra) => {
    const r = await ready({ mode: 'tooScary', ...extra });
    expect(r.gate.jumpBuffer()).toBeNull();
    expect(() => r.away()).not.toThrow();
    r.advance(15000);
    expect(r.stings()).toHaveLength(0);
    expect(r.warnings).toEqual([]);
  });
});

describe('the jump channel stays return-only', () => {
  it('rejects a jump channel and a jump playback while the reader is away', async () => {
    const r = await ready({ mode: 'tooScary' });
    r.away();
    const nodes = r.ctx.createdNodes.length;
    expect(r.gate.openReturn('jumpscare', { jumpSound: true })).toBeNull();
    const port = r.gate.open('plain');
    expect(port.playJump({ maxMs: 2000 })).toBe(false);
    const before = r.allSources().length;
    r.advance(1000);
    expect(r.allSources().length).toBe(before);
    expect(r.ctx.createdNodes.length).toBeGreaterThanOrEqual(nodes);
    expect(r.allSources().every((s) => s.startArgs.every((a) => a.offset !== JUMP_START_S))).toBe(true);
  });
});
