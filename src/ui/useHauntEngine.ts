import { useEffect, useRef } from 'react';
import {
  createGate,
  createHauntEngine,
  createReducedMotion,
  loadRegistry,
  type AttentionSignalLike,
  type Gate,
  type HauntSettings,
  type Unsubscribe,
  type VisualHosts,
} from '../haunts/engine';
import { gestureSeen } from '../haunts/engine/gate/gestureLatch';
import { behindYouEligible, getPreviewSource } from '../haunts/engine/ghost/behindYouSource';
import type { ReadingContext } from '../haunts/engine/returnTypes';
import { getHauntSettingsStore } from './hauntSettingsStore';
import { measureRegions } from './measureRegions';
import { createRewardLine } from './rewardLine';
import { isDemoMode } from './shell/ghostPlacement';
import { NOOP_EVIDENCE_HOST, NOOP_SPOILER_HOST } from './readingContext';

/** Same time base as attention signal timestamps (src/attention/controllerPorts.ts). */
const now = (): number => performance.timeOrigin + performance.now();

const warn = (msg: string): void => console.warn(msg);

function getStorage(): Pick<Storage, 'getItem'> | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Builds the gate and engine once hosts exist, and tears both down when the
 * hosts change or the component unmounts. Under StrictMode the cleanup runs
 * fully, so the re-run creates fresh instances.
 */
export function useHauntEngine(
  hosts: VisualHosts | null,
  subscribeSignal: (cb: (s: AttentionSignalLike) => void) => Unsubscribe,
  settings: HauntSettings,
  gateRef: { current: Gate | null },
  reading: ReadingContext,
  readerName: string | null = null,
): void {
  // The name is read when a Behind You line is built, so a rename never rebuilds the engine.
  const nameRef = useRef<string | null>(readerName);
  useEffect(() => {
    nameRef.current = readerName;
  }, [readerName]);
  useEffect(() => {
    if (hosts === null) return;
    const hasWindow = typeof window !== 'undefined';
    const reducedMotion = createReducedMotion();
    const { haunts, effects } = loadRegistry(warn);
    const gate = createGate({
      audio: {
        createAudioContext: () => new AudioContext(),
        eventTarget: hasWindow ? window : null,
        // The click that opened the book came before this gate existed; the latch remembers it.
        gestureSeen,
      },
      hosts,
      storage: getStorage(),
      storageEvents: hasWindow ? window : null,
      reducedMotion,
      scheduler: {
        setTimeout: (fn, ms) => setTimeout(fn, ms),
        clearTimeout: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
      },
      warn,
    });
    gate.setSoundEnabled(getHauntSettingsStore().get().sound);
    gateRef.current = gate;
    // A book is open: fetch the recorded jump sound now, so it plays without delay later.
    gate.preloadJumpSound();
    const scheduler = {
      setTimeout: (fn: () => void, ms: number): unknown => setTimeout(fn, ms),
      clearTimeout: (id: unknown): void => clearTimeout(id as ReturnType<typeof setTimeout>),
    };
    const rewardLine = createRewardLine({ gate, scheduler, regions: measureRegions });
    const engine = createHauntEngine({
      subscribeSignal,
      haunts,
      gate,
      settings: getHauntSettingsStore(),
      clock: { now },
      scheduler: {
        setTimeout: (fn, ms) => setTimeout(fn, ms),
        clearTimeout: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
      },
      random: Math.random,
      effects,
      reading,
      // Evidence and spoiler displays arrive with tasks 9.5 and 10.8.
      evidence: NOOP_EVIDENCE_HOST,
      spoiler: NOOP_SPOILER_HOST,
      // The awareness ladder (the-watcher). `?demo=1` shortens the focus reward to 15 s.
      awareness: {
        demo: hasWindow && isDemoMode(window.location.search),
        name: () => nameRef.current,
        // Opted in AND the camera is on right now (Gentle is refused by the engine).
        behindYouEligible: () => behindYouEligible(getHauntSettingsStore().get().behindYou, getPreviewSource()),
        showRewardLine: (line) => rewardLine.show(line),
      },
      reducedMotion: () => reducedMotion.get(),
      // A getter: the column and viewport can change between haunt starts.
      regions: measureRegions,
      extraRandom: Math.random,
      warn,
    });
    engine.start();
    return () => {
      engine.stop();
      rewardLine.dispose();
      gate.dispose();
      if (gateRef.current === gate) gateRef.current = null;
    };
  }, [hosts, subscribeSignal, gateRef, reading]);

  const { sound } = settings;
  useEffect(() => {
    gateRef.current?.setSoundEnabled(sound);
  }, [sound, hosts, gateRef]);
}
