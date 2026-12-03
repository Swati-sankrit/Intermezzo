/**
 * A small real-engine world for the awareness ladder tests (the-watcher): the real stage, gate, engine,
 * haunt registry and reward line, with a fake clock, scheduler and audio. Sound is off; the tests look at
 * what the reader sees (overlays, margin lines, the candle dim).
 */
import { render } from '@testing-library/react';
import { createHauntEngine } from '../../haunts/engine/engine';
import { createGate } from '../../haunts/engine/gate/gate';
import { createReducedMotion } from '../../haunts/engine/gate/reducedMotion';
import { loadRegistry } from '../../haunts/engine/registry';
import { createSettingsStore } from '../../haunts/engine/settings';
import type { Gate, HauntEngine, VisualHosts } from '../../haunts/engine';
import type { AttentionSignalLike, HauntMode } from '../../haunts/engine/types';
import {
  createFakeAudioContextFactory, createFakeMatchMedia, createFakeTime, type FakeScheduler,
} from '../../haunts/engine/__tests__/fakes';
import { behindYouEligible, setPreviewSource } from '../../haunts/engine/ghost/behindYouSource';
import type { PreviewSource } from '../../haunts/engine/ghost/cctv';
import { HauntStage } from '../HauntStage';
import { measureRegions } from '../measureRegions';
import { createRewardLine } from '../rewardLine';

const VIEWPORT = { width: 1000, height: 800 };
const COLUMN = { left: 300, right: 700, top: 100, bottom: 700 };

interface Box { left: number; right: number; top: number; bottom: number }
const toRect = (b: Box): DOMRect =>
  ({ ...b, x: b.left, y: b.top, width: b.right - b.left, height: b.bottom - b.top, toJSON: () => b }) as DOMRect;

function boxOf(el: HTMLElement, viewport: { width: number; height: number }, column: Box): Box {
  if (el.hasAttribute('data-reading-column')) return column;
  if (el.classList.contains('haunt-stage__region')) {
    const left = parseFloat(el.style.left) || 0;
    const width = parseFloat(el.style.width) || 0;
    return { left, right: left + width, top: 0, bottom: viewport.height };
  }
  if (el.classList.contains('haunt-layer') && el.parentElement) return boxOf(el.parentElement, viewport, column);
  return { left: 0, right: 0, top: 0, bottom: 0 };
}

export interface WatcherOptions {
  mode: HauntMode;
  demo?: boolean;
  name?: string | null;
  /** Viewport width in px. Default 1000 (a 400 px column leaves 300 px on each side). */
  width?: number;
  /** The reader's opt-in to Behind You. Default false. */
  optIn?: boolean;
  /** The camera preview: absent means no camera. */
  preview?: PreviewSource;
}
export interface WatcherWorld {
  engine: HauntEngine;
  gate: Gate;
  scheduler: FakeScheduler;
  hosts: VisualHosts;
  column: HTMLElement;
  warnings: string[];
  setSignal(value: 'present' | 'away'): void;
  advance(ms: number): void;
  /** A look-away of `awayMs`, then the return. */
  distract(awayMs: number): void;
  dispose(): void;
}

export function setupWatcher(o: WatcherOptions): WatcherWorld {
  localStorage.clear();
  const width = o.width ?? VIEWPORT.width;
  const viewport = { width, height: VIEWPORT.height };
  const column: Box = width >= 1000 ? COLUMN : { left: 0, right: width, top: 100, bottom: 700 };
  const proto = HTMLElement.prototype;
  const originalRect = proto.getBoundingClientRect;
  const sizes = { w: Object.getOwnPropertyDescriptor(window, 'innerWidth'), h: Object.getOwnPropertyDescriptor(window, 'innerHeight') };
  Object.defineProperty(window, 'innerWidth', { value: viewport.width, configurable: true, writable: true });
  Object.defineProperty(window, 'innerHeight', { value: viewport.height, configurable: true, writable: true });
  proto.getBoundingClientRect = function rect(this: HTMLElement): DOMRect {
    return toRect(boxOf(this, viewport, column));
  };

  const columnEl = document.createElement('div');
  columnEl.setAttribute('data-reading-column', '');
  columnEl.innerHTML = '<p>The candle gutters. A page turns by itself.</p><p>Nobody is reading it.</p>';
  document.body.append(columnEl);
  let hosts: VisualHosts | null = null;
  const view = render(<HauntStage hostsRef={(h) => { if (h !== null) hosts = h; }} />);
  if (hosts === null) throw new Error('HauntStage did not expose its hosts');

  const { clock, scheduler } = createFakeTime(1_000_000);
  const gate = createGate({
    audio: { createAudioContext: createFakeAudioContextFactory(clock).create, eventTarget: new EventTarget() },
    hosts,
    storage: null,
    storageEvents: null,
    reducedMotion: createReducedMotion(createFakeMatchMedia(false).matchMedia),
    scheduler,
  });
  gate.setSoundEnabled(false);
  const settings = createSettingsStore(null);
  settings.set({ mode: o.mode, noticeSeen: true });
  let listener: ((s: AttentionSignalLike) => void) | null = null;
  const warnings: string[] = [];
  const { haunts, effects } = loadRegistry((m) => warnings.push(m));
  setPreviewSource(o.preview ?? null);
  const rewardLine = createRewardLine({ gate, scheduler, regions: measureRegions });
  const engine = createHauntEngine({
    subscribeSignal(cb) {
      listener = cb;
      cb({ value: 'present', timestamp: clock.now() });
      return () => void (listener = null);
    },
    haunts,
    effects,
    gate,
    settings,
    clock,
    scheduler,
    random: () => 0.5,
    extraRandom: () => 0.9,
    reducedMotion: () => false,
    regions: measureRegions,
    awareness: {
      demo: o.demo === true,
      name: () => o.name ?? null,
      behindYouEligible: () => behindYouEligible(o.optIn === true, o.preview ?? null),
      showRewardLine: (line) => rewardLine.show(line),
    },
    warn: (m) => warnings.push(m),
  });
  engine.start();
  const world: WatcherWorld = {
    engine, gate, scheduler, hosts, column: columnEl, warnings,
    setSignal: (value) => listener?.({ value, timestamp: clock.now() }),
    advance: (ms) => scheduler.advance(ms),
    distract(awayMs) {
      world.setSignal('away');
      world.advance(awayMs);
      world.setSignal('present');
    },
    dispose() {
      setPreviewSource(null);
      engine.stop();
      rewardLine.dispose();
      gate.dispose();
      view.unmount();
      columnEl.remove();
      proto.getBoundingClientRect = originalRect;
      if (sizes.w) Object.defineProperty(window, 'innerWidth', sizes.w);
      if (sizes.h) Object.defineProperty(window, 'innerHeight', sizes.h);
      localStorage.clear();
    },
  };
  return world;
}

export const overlays = (kind: string): HTMLElement[] =>
  [...document.querySelectorAll<HTMLElement>(`.haunt-overlay[data-overlay-kind="${kind}"]`)];
/** The text of every margin line on screen: in a return overlay or in a side layer. */
export const marginLines = (): string[] =>
  [...document.querySelectorAll('.haunt-line')].map((p) => p.textContent ?? '');
export const glowDim = (): string => {
  const root = document.querySelector<HTMLElement>('.haunt-stage');
  return root?.style.getPropertyValue('--glow-dim') ?? '';
};
