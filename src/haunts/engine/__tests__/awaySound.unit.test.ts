/**
 * Task 24.2 (Req 17.11, 9.1): sound while away, with the real engine, gate, audio adapter and the
 * real haunts from `loadRegistry`. Only the AudioContext, the clock and the signal source are fakes.
 *
 * After the first gesture, with Sound on and a cap above 0, a layer is audible at level 2 and 3 in
 * Classic, Nightmare and Too Scary: its channel gain stays at or below the cap and rises over at least
 * the mode's fade-in floor (300 ms in Classic, 20 ms in Nightmare and Too Scary, task 25.5). The knock
 * is one layer from level 1 that plays once, at 12 s (Classic) or 6 s (Nightmare, Too Scary) into the
 * look-away. Before the first gesture nothing is scheduled.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { createHauntEngine } from '../engine';
import { createGate } from '../gate/gate';
import { createReducedMotion } from '../gate/reducedMotion';
import { loadRegistry } from '../registry';
import { createSettingsStore, KEYS } from '../settings';
import type { Gate, HauntEngine } from '../types';
import type { AttentionSignalLike, HauntMode } from '../types';
import {
  createFakeAudioContextFactory, createFakeMatchMedia, createFakeStorage, createFakeTime, FakeBufferSourceNode,
  FakeGainNode, type FakeAudioContext, type FakeAudioContextFactory, type FakeScheduler,
} from './fakes';

const CAP = 0.4;

interface Rig {
  readonly engine: HauntEngine;
  readonly gate: Gate;
  readonly scheduler: FakeScheduler;
  readonly factory: FakeAudioContextFactory;
  readonly unlockTarget: EventTarget;
  readonly warnings: string[];
  setSignal(value: 'present' | 'away'): void;
}

const rigs: Rig[] = [];
const flush = async (): Promise<void> => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
};

function makeRig(mode: HauntMode, opts: { sound?: boolean; cap?: string } = {}): Rig {
  const { clock, scheduler } = createFakeTime(1_000_000);
  const factory = createFakeAudioContextFactory(clock);
  const unlockTarget = new EventTarget();
  const root = document.createElement('div');
  const left = document.createElement('div');
  const right = document.createElement('div');
  root.append(left, right);
  document.body.append(root);
  const warnings: string[] = [];
  const storage = createFakeStorage({
    [KEYS.volumeCap]: opts.cap ?? String(CAP),
    [KEYS.sound]: String(opts.sound ?? true),
    [KEYS.mode]: mode,
    [KEYS.noticeSeen]: 'true',
  });
  const settings = createSettingsStore(storage);
  const gate = createGate({
    audio: { createAudioContext: factory.create, eventTarget: unlockTarget },
    hosts: { root, left, right },
    storage,
    storageEvents: null,
    reducedMotion: createReducedMotion(createFakeMatchMedia(false).matchMedia),
    scheduler,
    warn: (m) => void warnings.push(m),
  });
  gate.setSoundEnabled(settings.get().sound);
  let listener: ((s: AttentionSignalLike) => void) | null = null;
  const { haunts, effects } = loadRegistry((m) => warnings.push(m));
  const engine = createHauntEngine({
    subscribeSignal(cb) {
      listener = cb;
      cb({ value: 'present', timestamp: clock.now() });
      return () => void (listener = null);
    },
    haunts, effects, gate, settings, clock, scheduler,
    random: () => 0.5,
    extraRandom: () => 0.9,
    reducedMotion: () => false,
    warn: (m) => void warnings.push(m),
  });
  engine.start();
  const rig: Rig = {
    engine, gate, scheduler, factory, unlockTarget, warnings,
    setSignal: (value) => listener?.({ value, timestamp: clock.now() }),
  };
  rigs.push(rig);
  return rig;
}

afterEach(() => {
  for (const r of rigs.splice(0)) {
    r.engine.stop();
    r.gate.dispose();
  }
});

/** Channel gain nodes: gain nodes that feed the master gain (the first gain node the adapter makes). */
function channelGains(ctx: FakeAudioContext): FakeGainNode[] {
  const gains = ctx.nodesOfKind('gain') as FakeGainNode[];
  const master = gains[0];
  return gains.slice(1).filter((g) => ctx.connections.some((e) => e.from === g && e.to === master));
}

interface Layer {
  readonly gain: FakeGainNode;
  /** Highest target a ramp on the channel gain reaches. */
  readonly peakTarget: number;
  /** Shortest rise: seconds from the ramp's start to its end, over every rising ramp. */
  readonly shortestRiseSec: number;
}

/** Channels that rise above zero, with their highest ramp target and the shortest rising ramp. */
function audibleLayers(ctx: FakeAudioContext): Layer[] {
  const out: Layer[] = [];
  for (const gain of channelGains(ctx)) {
    const calls = gain.gain.calls;
    let peak = 0;
    let shortest = Infinity;
    let from = 0;
    let startAt = 0;
    for (const c of calls) {
      if (c.type === 'setValueAtTime') {
        from = c.value ?? 0;
        startAt = c.effectiveTime;
      } else if (c.type === 'linearRampToValueAtTime' && (c.value ?? 0) > from) {
        peak = Math.max(peak, c.value ?? 0);
        shortest = Math.min(shortest, c.effectiveTime - startAt);
      }
    }
    if (peak > 0) out.push({ gain, peakTarget: peak, shortestRiseSec: shortest });
  }
  return out;
}

function playingSources(ctx: FakeAudioContext): FakeBufferSourceNode[] {
  return (ctx.nodesOfKind('bufferSource') as FakeBufferSourceNode[]).filter((s) => ctx.pathsToDestination(s).length > 0);
}

const MODES: HauntMode[] = ['classic', 'nightmare', 'tooScary'];
/** Shortest allowed rise in seconds: Classic keeps 300 ms; Nightmare and Too Scary may use 20 ms (Req 20.17). */
const minRise = (mode: HauntMode): number => (mode === 'classic' ? 0.3 : 0.02) - 1e-9;
const KNOCK_AT_MS: Partial<Record<HauntMode, number>> = { classic: 12_000, nightmare: 6_000, tooScary: 6_000 };

describe('sound while away (Req 17.11, 9.1)', () => {
  for (const mode of MODES) {
    it(`${mode}: after the first gesture, level 2 plays an audible layer under the cap with the mode's fade-in floor`, async () => {
      const r = makeRig(mode);
      r.unlockTarget.dispatchEvent(new Event('pointerdown'));
      await flush();
      const ctx = r.factory.contexts[0];
      expect(ctx.state).toBe('running');

      r.setSignal('away');
      r.scheduler.advance(5_000);
      expect(r.engine.getState().level).toBe(2);
      r.scheduler.advance(2_000); // let the fade-in finish

      const layers = audibleLayers(ctx);
      expect(layers.length).toBeGreaterThanOrEqual(1);
      for (const l of layers) {
        expect(l.peakTarget).toBeLessThanOrEqual(CAP + 1e-9);
        expect(l.shortestRiseSec).toBeGreaterThanOrEqual(minRise(mode));
      }
      expect(playingSources(ctx).length).toBeGreaterThanOrEqual(1);
      const t = ctx.currentTime;
      const total = playingSources(ctx).reduce((sum, s) => sum + ctx.effectiveGainAt(s, t), 0);
      expect(total).toBeGreaterThan(0);
      expect(total).toBeLessThanOrEqual(CAP + 1e-9);
      expect(r.warnings).toEqual([]);
    });

    it(`${mode}: the knock is one layer that plays once at its mode time, under the cap`, async () => {
      const r = makeRig(mode);
      r.unlockTarget.dispatchEvent(new Event('pointerdown'));
      await flush();
      const ctx = r.factory.contexts[0];
      const knockMs = KNOCK_AT_MS[mode] as number;

      r.setSignal('away');
      r.scheduler.advance(2_000);
      const oneShots = (): FakeBufferSourceNode[] =>
        (ctx.nodesOfKind('bufferSource') as FakeBufferSourceNode[]).filter((s) => !s.loop);
      expect(oneShots()).toHaveLength(1); // scheduled at level 1, not yet sounding
      const [knockSrc] = oneShots();
      expect(knockSrc.startCalls).toHaveLength(1);
      expect((knockSrc.startCalls[0] as number) * 1000).toBeCloseTo(knockMs, 0);
      r.scheduler.advance(knockMs + 2_000);

      const layers = audibleLayers(ctx);
      for (const l of layers) {
        expect(l.peakTarget).toBeLessThanOrEqual(CAP + 1e-9);
        expect(l.shortestRiseSec).toBeGreaterThanOrEqual(minRise(mode));
      }
      expect(oneShots()).toHaveLength(1);
      expect(knockSrc.startCalls).toHaveLength(1);
      const t = ctx.currentTime;
      const total = playingSources(ctx).reduce((sum, s) => sum + ctx.effectiveGainAt(s, t), 0);
      expect(total).toBeLessThanOrEqual(CAP + 1e-9);
      expect(r.warnings).toEqual([]);
    });

    it(`${mode}: before the first gesture nothing is scheduled, at level 2 or 3`, async () => {
      const r = makeRig(mode);
      r.setSignal('away');
      r.scheduler.advance(13_000);
      expect(r.engine.getState().level).toBe(3);
      expect(r.factory.contexts).toHaveLength(0); // no AudioContext, so no node, no gain, no source
      expect(r.warnings).toEqual([]);
    });
  }

  it('a gesture that comes while away starts the layers at once, under the cap', async () => {
    const r = makeRig('classic');
    r.setSignal('away');
    r.scheduler.advance(6_000);
    r.unlockTarget.dispatchEvent(new Event('pointerdown'));
    await flush();
    r.scheduler.advance(2_000);
    const ctx = r.factory.contexts[0];
    const layers = audibleLayers(ctx);
    expect(layers.length).toBeGreaterThanOrEqual(1);
    for (const l of layers) {
      expect(l.peakTarget).toBeLessThanOrEqual(CAP + 1e-9);
      expect(l.shortestRiseSec).toBeGreaterThanOrEqual(0.3 - 1e-9);
    }
  });

  it('Sound off keeps every layer at zero after unlock; a cap of 0 does the same', async () => {
    for (const opts of [{ sound: false }, { cap: '0' }]) {
      const r = makeRig('classic', opts);
      r.unlockTarget.dispatchEvent(new Event('pointerdown'));
      await flush();
      r.setSignal('away');
      r.scheduler.advance(13_000);
      r.scheduler.advance(2_000);
      expect(audibleLayers(r.factory.contexts[0])).toEqual([]);
    }
  });

  it('Gentle plays no layer while away', async () => {
    const r = makeRig('gentle');
    r.unlockTarget.dispatchEvent(new Event('pointerdown'));
    await flush();
    r.setSignal('away');
    r.scheduler.advance(13_000);
    const ctx = r.factory.contexts[0];
    expect(playingSources(ctx).filter((s) => s.loop === false)).toEqual([]); // no knock
    expect(ctx.nodesOfKind('panner')).toEqual([]); // no footsteps
  });
});
