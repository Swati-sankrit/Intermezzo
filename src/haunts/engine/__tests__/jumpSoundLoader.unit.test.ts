// Task 20.2 (Req 16.1, 16.13, 16.15): the recorded Jump_Sound is fetched when a book opens and
// decoded once a real AudioContext exists. Real loader and real gate; only the network and the
// browser's decoder are replaced, because jsdom has neither.
import { describe, expect, it, vi } from 'vitest';
import { createGate } from '../gate/gate';
import { createJumpSoundLoader, type FetchFn } from '../gate/jumpSoundLoader';
import { createReducedMotion } from '../gate/reducedMotion';
import { KEYS } from '../settings';
import {
  createFakeAudioContextFactory, createFakeMatchMedia, createFakeStorage, createFakeTime,
} from './fakes';

const URL_EXPECTED = '/sounds/jumpscare.m4a';
const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};
const okResponse = (): ReturnType<FetchFn> =>
  Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) });
const FAKE_BUFFER = { duration: 1 } as unknown as AudioBuffer;

function makeGate(fetchFn: FetchFn, decode: (b: ArrayBuffer) => Promise<AudioBuffer>) {
  const { clock, scheduler } = createFakeTime();
  const factory = createFakeAudioContextFactory(clock);
  const unlock = new EventTarget();
  const root = document.createElement('div');
  const left = document.createElement('div');
  const right = document.createElement('div');
  root.append(left, right);
  const decodeSpy = vi.fn(decode);
  const loader = createJumpSoundLoader({ fetchFn });
  const gate = createGate({
    audio: {
      createAudioContext: () => {
        const ctx = factory.create();
        (ctx as unknown as { decodeAudioData: typeof decodeSpy }).decodeAudioData = decodeSpy;
        return ctx;
      },
      eventTarget: unlock,
    },
    hosts: { root, left, right },
    storage: createFakeStorage({ [KEYS.volumeCap]: '1' }),
    storageEvents: null,
    reducedMotion: createReducedMotion(createFakeMatchMedia(false).matchMedia),
    scheduler,
    jumpSound: loader,
  });
  return { gate, unlock, decodeSpy };
}

describe('jump sound preload', () => {
  it('fetches the same-origin URL once on book open, and decodes only after unlock', async () => {
    const fetchFn = vi.fn<FetchFn>(okResponse);
    const { gate, unlock, decodeSpy } = makeGate(fetchFn, () => Promise.resolve(FAKE_BUFFER));
    gate.preloadJumpSound();
    await flush();
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledWith(URL_EXPECTED);
    expect(decodeSpy).not.toHaveBeenCalled();
    expect(gate.jumpBuffer()).toBeNull();
    unlock.dispatchEvent(new Event('pointerdown'));
    await flush();
    expect(decodeSpy).toHaveBeenCalledTimes(1);
    expect(gate.jumpBuffer()).toBe(FAKE_BUFFER);
  });

  it('decodes at once when the context already exists before the bytes arrive', async () => {
    const fetchFn = vi.fn<FetchFn>(okResponse);
    const { gate, unlock, decodeSpy } = makeGate(fetchFn, () => Promise.resolve(FAKE_BUFFER));
    unlock.dispatchEvent(new Event('pointerdown'));
    await flush();
    expect(decodeSpy).not.toHaveBeenCalled();
    gate.preloadJumpSound();
    await flush();
    expect(decodeSpy).toHaveBeenCalledTimes(1);
    expect(gate.jumpBuffer()).toBe(FAKE_BUFFER);
  });

  it('does not fetch or decode again on a second book open', async () => {
    const fetchFn = vi.fn<FetchFn>(okResponse);
    const { gate, unlock, decodeSpy } = makeGate(fetchFn, () => Promise.resolve(FAKE_BUFFER));
    gate.preloadJumpSound();
    gate.preloadJumpSound(); // while the first fetch is in flight
    await flush();
    unlock.dispatchEvent(new Event('pointerdown'));
    await flush();
    gate.preloadJumpSound();
    unlock.dispatchEvent(new Event('keydown'));
    await flush();
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(decodeSpy).toHaveBeenCalledTimes(1);
  });

  it('gives null for an HTTP error, without decoding or throwing', async () => {
    const fetchFn = vi.fn<FetchFn>(() => Promise.resolve({ ok: false, arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) }));
    const { gate, unlock, decodeSpy } = makeGate(fetchFn, () => Promise.resolve(FAKE_BUFFER));
    expect(() => gate.preloadJumpSound()).not.toThrow();
    unlock.dispatchEvent(new Event('pointerdown'));
    await flush();
    expect(decodeSpy).not.toHaveBeenCalled();
    expect(gate.jumpBuffer()).toBeNull();
  });

  it('gives null for a network error, and a later book open may try the fetch again', async () => {
    const fetchFn = vi.fn<FetchFn>().mockRejectedValueOnce(new Error('offline')).mockImplementation(okResponse);
    const { gate, unlock } = makeGate(fetchFn, () => Promise.resolve(FAKE_BUFFER));
    gate.preloadJumpSound();
    await flush();
    expect(gate.jumpBuffer()).toBeNull();
    gate.preloadJumpSound();
    unlock.dispatchEvent(new Event('pointerdown'));
    await flush();
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(gate.jumpBuffer()).toBe(FAKE_BUFFER);
  });

  it('gives null when decoding fails, and does not decode again', async () => {
    const fetchFn = vi.fn<FetchFn>(okResponse);
    const { gate, unlock, decodeSpy } = makeGate(fetchFn, () => Promise.reject(new Error('EncodingError')));
    gate.preloadJumpSound();
    unlock.dispatchEvent(new Event('pointerdown'));
    await flush();
    gate.preloadJumpSound();
    unlock.dispatchEvent(new Event('keydown'));
    await flush();
    expect(gate.jumpBuffer()).toBeNull();
    expect(decodeSpy).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('gives null when fetch itself throws synchronously', () => {
    const loader = createJumpSoundLoader({
      fetchFn: () => {
        throw new Error('blocked');
      },
    });
    expect(() => loader.preload()).not.toThrow();
    expect(loader.buffer()).toBeNull();
  });
});
