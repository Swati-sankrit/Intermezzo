import { knockAtMs } from './engine/ghost/modeProfile';
import { buildPulseTrain } from './engine/ghost/pulses';
import type {
  AudioOut, HauntAudioContext, HauntBufferSource, HauntLevel, HauntMode, HauntNode, StartInfo, Unsubscribe,
  VisualOut,
} from './engine/types';

export const id = 'knock';
export const name = 'Knock';
export const role = 'layer' as const;
export const modes: readonly HauntMode[] = ['classic', 'nightmare', 'tooScary'];
export const minLevel: HauntLevel = 1;

/** Three knocks in a short buffer that plays once (no loop). */
const KNOCK_SECONDS = 1.2;
const KNOCKS = 3;
/** Pulse attack. 20 ms is allowed for a pulse inside a running layer. */
const ATTACK_MS = 20;
/** Below 1, so a pulse stays under the layer's gain target. */
const PEAK = 0.8;
/** Requested gain. The gate clamps and scales it, so the cap holds. */
const GAIN = 0.5;
/**
 * The layer asks for its gain this long before the knock, so a silent layer holds no headroom
 * while the reader is only starting to drift. It is longer than the longest layer fade-in (1000 ms under reduced motion).
 */
const GAIN_LEAD_S = 1.5;
const TICK_MS = 100;

let audio: AudioOut | null = null;
let cancelReady: Unsubscribe | null = null;
let cancelTick: Unsubscribe | null = null;
let nodes: HauntNode[] = [];
let source: HauntBufferSource | null = null;
let ctxRef: HauntAudioContext | null = null;
let knockAtS = 0;
let gainRaised = false;
let knockDelayS = 0;

function raiseGain(): void {
  if (gainRaised) return;
  gainRaised = true;
  audio?.setGain(GAIN);
}

/** Raises the gain once the knock is within `GAIN_LEAD_S`. Runs on the gate's tick. */
function tick(): void {
  if (ctxRef && ctxRef.currentTime >= knockAtS - GAIN_LEAD_S) raiseGain();
}

function build(ctx: HauntAudioContext): void {
  ctxRef = ctx;
  const samples = buildPulseTrain(ctx.sampleRate, KNOCK_SECONDS, {
    kind: 'knock', pulsesPerLoop: KNOCKS, attackMs: ATTACK_MS, peak: PEAK,
  });
  const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
  buffer.getChannelData(0).set(samples);

  const src = ctx.createBufferSource();
  nodes.push(src);
  src.buffer = buffer;
  src.loop = false;
  src.connect(ctx.input);
  knockAtS = ctx.currentTime + knockDelayS;
  src.start(knockAtS);
  source = src;
  tick();
}

/** Plays one knock `knockAtMs(mode)` after the look-away starts, on the audio clock (Classic without start info). */
export function start(_level: HauntLevel, a: AudioOut, _v: VisualOut, info?: StartInfo): void {
  audio = a;
  nodes = [];
  source = null;
  ctxRef = null;
  gainRaised = false;
  const atMs = knockAtMs(info?.mode ?? 'classic');
  if (atMs === null) return;
  knockDelayS = atMs / 1000;
  a.setGain(0);
  cancelReady = a.whenReady(build);
  cancelTick = a.onTick(tick, TICK_MS);
}

export function setLevel(_level: HauntLevel): void {
  // The knock plays once per look-away; a higher level adds nothing.
}

export function stop(): void {
  cancelTick?.();
  cancelTick = null;
  cancelReady?.();
  cancelReady = null;
  source?.stop();
  for (const n of nodes) n.disconnect();
  nodes = [];
  source = null;
  ctxRef = null;
  audio = null;
}
