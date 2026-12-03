/**
 * The awareness ladder ("The Watcher"). Pure: no DOM, audio, camera, timer, clock or random access.
 *
 * A Distraction (a return after a look-away of at least the Scare_Threshold) raises the step by one.
 * 60 s of continuous reading (15 s in demo) drops it by one. `rungFor` says what a step does in a mode.
 */
import type { HauntMode } from './mode';

/** The highest step of every mode that escalates. */
export const MAX_STEP = 4;
/** Continuous `present` time that earns a drop, and the demo value (`?demo=1`). */
export const FOCUS_REWARD_MS = 60_000;
export const DEMO_FOCUS_REWARD_MS = 15_000;

export interface LadderState {
  readonly step: number;
}
export const INITIAL_LADDER: LadderState = { step: 0 };

export interface Rung {
  readonly darken: boolean;
  readonly bleed: 'none' | 'quick' | 'full';
  readonly distortion: boolean;
  /** `short` is the Behind You that is followed by the close-up (Too Scary step 3). */
  readonly behindYou: 'none' | 'short' | 'full';
  readonly closeUp: 'none' | 'normal' | 'longest';
  readonly jumpSound: boolean;
  readonly line: string | null;
}
export const EMPTY_RUNG: Rung = Object.freeze({
  darken: false, bleed: 'none', distortion: false, behindYou: 'none', closeUp: 'none', jumpSound: false, line: null,
});

export const LINES = {
  hello: 'Hello? I was just getting to the good part.',
  keepCount: 'You keep leaving. I keep count.',
  seeYou: "I can see you. I've always seen you.",
  slow: "You read so slowly. I don't mind. I have forever.",
  noName: "Don't turn around.",
  gentle: 'The candle flickers. Somewhere, a page turns by itself.',
  reward: "Good. Keep reading. I'll keep watching.",
  rewardTooScary: "I'll wait. I'm very good at waiting.",
} as const;

/** The Behind You caption. The name appears only here; with no name the line has none. */
export function behindYouLine(name: string | null): string {
  const clean = typeof name === 'string' ? name.trim() : '';
  return clean === '' ? LINES.noName : `${clean}… don't turn around.`;
}

export function maxStep(mode: HauntMode): number {
  return mode === 'gentle' ? 0 : MAX_STEP;
}
function clampStep(step: unknown, mode: HauntMode): number {
  const n = typeof step === 'number' && Number.isFinite(step) ? Math.floor(step) : 0;
  return Math.min(maxStep(mode), Math.max(0, n));
}
export function clampToMode(state: LadderState, mode: HauntMode): LadderState {
  const step = clampStep(state.step, mode);
  return step === state.step ? state : { step };
}
/** One Distraction: the step rises by one, never past the mode's maximum. Gentle stays at 0. */
export function onDistraction(state: LadderState, mode: HauntMode): LadderState {
  return { step: clampStep(clampStep(state.step, mode) + 1, mode) };
}
/** The focus reward: the step drops by one when above 0. `rewarded` is true only when it dropped. */
export function onFocusReward(state: LadderState, mode: HauntMode): { state: LadderState; rewarded: boolean } {
  const step = clampStep(state.step, mode);
  if (step <= 0) return { state: { step }, rewarded: false };
  return { state: { step: step - 1 }, rewarded: true };
}
export function focusRewardMs(demo: boolean): number {
  return demo ? DEMO_FOCUS_REWARD_MS : FOCUS_REWARD_MS;
}
export function rewardLine(mode: HauntMode): string | null {
  if (mode === 'gentle') return null;
  return mode === 'tooScary' ? LINES.rewardTooScary : LINES.reward;
}

export interface RungOptions {
  /** Behind You is allowed (camera on, opted in, not Gentle). */
  readonly behindYou: boolean;
  readonly name: string | null;
}
const R = (over: Partial<Rung>): Rung => ({ ...EMPTY_RUNG, ...over });

function classic(step: number): Rung {
  if (step <= 0) return EMPTY_RUNG;
  if (step === 1) return R({ darken: true, line: LINES.hello });
  if (step === 2) return R({ bleed: 'full', line: LINES.keepCount });
  if (step === 3) return R({ distortion: true, line: LINES.seeYou });
  return R({ closeUp: 'normal', jumpSound: true });
}
function nightmare(step: number, o: RungOptions): Rung {
  if (step <= 0) return EMPTY_RUNG;
  if (step === 1) return R({ bleed: 'full', line: LINES.keepCount });
  if (step === 2) return R({ distortion: true, line: LINES.seeYou });
  if (step === 3 || !o.behindYou) return R({ closeUp: 'normal', jumpSound: true });
  return R({ behindYou: 'full', jumpSound: true });
}
function tooScary(step: number, o: RungOptions): Rung {
  if (step <= 0) return EMPTY_RUNG;
  if (step === 1) return R({ distortion: true, bleed: 'quick', line: LINES.seeYou });
  if (step === 2) {
    return o.behindYou
      ? R({ behindYou: 'full', jumpSound: true, line: behindYouLine(o.name) })
      : R({ closeUp: 'normal', jumpSound: true, line: LINES.noName });
  }
  if (step === 3) return R({ behindYou: o.behindYou ? 'short' : 'none', closeUp: 'normal', jumpSound: true });
  return R({ closeUp: 'longest', jumpSound: true, line: LINES.slow });
}
/** What one step does in one mode. Gentle gets only the candle line; every other step is clamped to the mode. */
export function rungFor(mode: HauntMode, step: number, options: RungOptions): Rung {
  if (mode === 'gentle') return R({ line: LINES.gentle });
  const s = clampStep(step, mode);
  const o = { behindYou: options.behindYou === true, name: options.name };
  if (mode === 'classic') return classic(s);
  if (mode === 'nightmare') return nightmare(s, o);
  if (mode === 'tooScary') return tooScary(s, o);
  return EMPTY_RUNG;
}
