/**
 * The awareness ladder for the engine (the-watcher): the step for this reading session and the
 * focus-reward timer. No DOM, audio, camera or `src/attention/` access. Time comes from the scheduler.
 */
import type { HauntMode } from './ghost/mode';
import {
  INITIAL_LADDER, clampToMode, focusRewardMs, onDistraction, onFocusReward, type LadderState,
} from './ghost/ladder';
import type { EngineDeps } from './types';

export interface LadderTracker {
  /** The current step. */
  step(): number;
  /** A return after a look-away of at least the Scare_Threshold. Returns the new step. */
  distraction(mode: HauntMode): number;
  /** A mode change: clamps the step to the new mode's maximum. */
  setMode(mode: HauntMode): void;
  /** The reader is present: starts the focus timer. A running timer is replaced. */
  startFocus(mode: HauntMode): void;
  /** The reader looked away, or the engine stopped: cancels the focus timer. */
  cancelFocus(): void;
  /** Clears the step and the timer (a new reading session). */
  reset(): void;
}

export function createLadderTracker(
  scheduler: EngineDeps['scheduler'],
  demo: boolean,
  onReward: (mode: HauntMode) => void,
): LadderTracker {
  let state: LadderState = INITIAL_LADDER;
  let timer: unknown = null;
  let hasTimer = false;
  const cancelFocus = (): void => {
    if (hasTimer) scheduler.clearTimeout(timer);
    hasTimer = false;
    timer = null;
  };
  function startFocus(mode: HauntMode): void {
    cancelFocus();
    // Gentle never escalates, so it has nothing to reward; at step 0 there is nothing to drop either.
    if (mode === 'gentle' || state.step <= 0) return;
    hasTimer = true;
    timer = scheduler.setTimeout(() => {
      hasTimer = false;
      timer = null;
      const out = onFocusReward(state, mode);
      state = out.state;
      if (!out.rewarded) return;
      onReward(mode);
      startFocus(mode); // Continuous reading keeps earning drops.
    }, focusRewardMs(demo));
  }
  return {
    step: () => state.step,
    distraction(mode) {
      state = onDistraction(state, mode);
      return state.step;
    },
    setMode(mode) {
      state = clampToMode(state, mode);
    },
    startFocus,
    cancelFocus,
    reset() {
      cancelFocus();
      state = INITIAL_LADDER;
    },
  };
}
