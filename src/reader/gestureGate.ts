// Pure throttle for revealing the next Reading_Chunk by scroll or key (Requirement 24.5, 24.6, 24.13).
// No DOM and no clock: the caller passes `now` in milliseconds.

/** Downward wheel events closer together than this belong to one gesture. */
export const GESTURE_GAP_MS = 250;
/** At most one reveal per this long, whatever the input. */
export const MIN_REVEAL_INTERVAL_MS = 600;

/** Keys that reveal the next chunk. */
export const REVEAL_KEYS: readonly string[] = ['ArrowDown', ' ', 'Spacebar', 'PageDown'];

export interface GateState {
  /** True while a downward wheel gesture is running. */
  gestureOpen: boolean;
  /** When the last downward wheel event arrived. */
  lastWheelAt: number;
  /** When the gate last allowed a reveal. */
  lastRevealAt: number;
}

export type GateEvent =
  | { kind: 'wheel'; deltaY: number }
  | { kind: 'key'; key: string };

export const INITIAL_GATE_STATE: GateState = {
  gestureOpen: false,
  lastWheelAt: -Infinity,
  lastRevealAt: -Infinity,
};

export function gestureGate(
  state: GateState,
  event: GateEvent,
  now: number,
): { state: GateState; reveal: boolean } {
  const quiet = now - state.lastRevealAt >= MIN_REVEAL_INTERVAL_MS;

  if (event.kind === 'key') {
    if (!REVEAL_KEYS.includes(event.key) || !quiet) return { state, reveal: false };
    return { state: { ...state, lastRevealAt: now }, reveal: true };
  }

  // Upward and sideways wheel events never reveal and never join a gesture.
  if (!(event.deltaY > 0)) return { state, reveal: false };

  const open = state.gestureOpen && now - state.lastWheelAt < GESTURE_GAP_MS;
  const next: GateState = { ...state, gestureOpen: true, lastWheelAt: now };
  if (open) return { state: next, reveal: false };

  // First downward event of a new gesture.
  const reveal = quiet;
  return { state: reveal ? { ...next, lastRevealAt: now } : next, reveal };
}
