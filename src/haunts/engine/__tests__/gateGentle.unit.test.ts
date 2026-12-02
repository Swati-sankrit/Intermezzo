/**
 * From the haunt-safety-reviewer custom agent: the gate itself refuses the away Sting and any
 * Return_Moment overlay or jump channel in Gentle, whatever a haunt file checks. Real gate and
 * adapters; classic is the control, so the refusal can only come from the Gentle guard.
 */
import { describe, expect, it } from 'vitest';
import { createGate } from '../gate/gate';
import { createJumpSoundLoader, type FetchFn } from '../gate/jumpSoundLoader';
import { createReducedMotion } from '../gate/reducedMotion';
import { KEYS } from '../settings';
import type { HauntMode } from '../types';
import {
  FakeAudioBuffer, createFakeAudioContextFactory, createFakeMatchMedia, createFakeStorage, createFakeTime,
} from './fakes';

const flush = async (): Promise<void> => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};

async function makeGate(mode: HauntMode) {
  const { clock, scheduler } = createFakeTime(1_000_000);
  const factory = createFakeAudioContextFactory(clock);
  const unlockTarget = new EventTarget();
  const root = document.createElement('div');
  const left = document.createElement('div');
  const right = document.createElement('div');
  root.append(left, right);
  document.body.append(root);
  const fetchFn: FetchFn = () => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) });
  const gate = createGate({
    audio: {
      createAudioContext: () => {
        const ctx = factory.create();
        (ctx as unknown as { decodeAudioData: () => Promise<unknown> }).decodeAudioData = () =>
          Promise.resolve(new FakeAudioBuffer(1, Math.round(8000 * 11.58), 8000));
        return ctx;
      },
      eventTarget: unlockTarget,
    },
    hosts: { root, left, right },
    storage: createFakeStorage({ [KEYS.volumeCap]: '0.8' }),
    storageEvents: null,
    reducedMotion: createReducedMotion(createFakeMatchMedia(false).matchMedia),
    scheduler,
    jumpSound: createJumpSoundLoader({ fetchFn }),
  });
  gate.setHauntMode(mode);
  gate.preloadJumpSound();
  await flush();
  unlockTarget.dispatchEvent(new Event('pointerdown'));
  await flush();
  return gate;
}

describe('gate refuses Sting and Return_Moment in Gentle', () => {
  it('plays the Sting and opens a return port in Classic', async () => {
    const gate = await makeGate('classic');
    expect(gate.open('sting').audio.playSting({ gain: 0.5 })).toBe(true);
    gate.beginReturnMoment();
    expect(gate.openReturn('ghost')).not.toBeNull();
  });

  it('plays no Sting and opens no return port in Gentle', async () => {
    const gate = await makeGate('gentle');
    expect(gate.open('sting').audio.playSting({ gain: 0.5 })).toBe(false);
    gate.beginReturnMoment();
    expect(gate.openReturn('ghost')).toBeNull();
    expect(gate.openReturn('jumpscare', { jumpSound: true })).toBeNull();
  });
});
