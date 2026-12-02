import { describe, expect, it } from 'vitest';
import {
  GESTURE_GAP_MS,
  INITIAL_GATE_STATE,
  MIN_REVEAL_INTERVAL_MS,
  gestureGate,
  type GateEvent,
  type GateState,
} from '../gestureGate';

const wheel = (deltaY = 100): GateEvent => ({ kind: 'wheel', deltaY });
const key = (k: string): GateEvent => ({ kind: 'key', key: k });

/** Feeds timed events through the gate and returns the times at which it revealed. */
function run(events: Array<[number, GateEvent]>, start: GateState = INITIAL_GATE_STATE): number[] {
  let state = start;
  const out: number[] = [];
  for (const [t, e] of events) {
    const r = gestureGate(state, e, t);
    state = r.state;
    if (r.reveal) out.push(t);
  }
  return out;
}

describe('gestureGate', () => {
  it('reveals once for a burst of wheel deltas', () => {
    const burst: Array<[number, GateEvent]> = Array.from({ length: 30 }, (_, i) => [1000 + i * 20, wheel()]);
    expect(run(burst)).toEqual([1000]);
  });

  it('keeps one gesture going while events arrive within the gap, even past 600 ms', () => {
    const slow: Array<[number, GateEvent]> = Array.from({ length: 20 }, (_, i) => [i * (GESTURE_GAP_MS - 10), wheel()]);
    expect(run(slow)).toEqual([0]);
  });

  it('reveals again for a second gesture after a quiet gap and the 600 ms interval', () => {
    const quietEnd = 1000 + GESTURE_GAP_MS;
    expect(run([[0, wheel()], [50, wheel()], [quietEnd + MIN_REVEAL_INTERVAL_MS, wheel()]])).toEqual([
      0,
      quietEnd + MIN_REVEAL_INTERVAL_MS,
    ]);
  });

  it('limits reveals to one per 600 ms, wheel and keys together', () => {
    expect(run([[0, wheel()], [300, wheel()], [599, key('ArrowDown')], [600, key('ArrowDown')]])).toEqual([0, 600]);
    // A new gesture 300 ms later is still inside the interval.
    expect(run([[0, key('PageDown')], [400, wheel()], [500, wheel()]])).toEqual([0]);
    // The same gesture that was throttled does not reveal later in its run.
    expect(run([[0, key(' ')], [400, wheel()], [640, wheel()]])).toEqual([0]);
  });

  it.each(['ArrowDown', ' ', 'PageDown'])('reveals on key %j', (k) => {
    expect(run([[10, key(k)]])).toEqual([10]);
  });

  it('ignores other keys', () => {
    expect(run([[10, key('ArrowUp')], [20, key('Enter')], [30, key('a')]])).toEqual([]);
  });

  it('never reveals on upward or zero wheel deltas and leaves the state alone', () => {
    const r = gestureGate(INITIAL_GATE_STATE, wheel(-120), 5);
    expect(r).toEqual({ state: INITIAL_GATE_STATE, reveal: false });
    expect(run([[0, wheel(-1)], [1000, wheel(0)], [2000, wheel(-300)]])).toEqual([]);
    // Scrolling up then down still starts a fresh gesture.
    expect(run([[0, wheel(-100)], [10, wheel(100)]])).toEqual([10]);
  });

  it('reveals on a downward wheel whatever the position, and the key interval still applies', () => {
    expect(run([[0, wheel(100)], [10, key('ArrowDown')]])).toEqual([0]);
    expect(run([[0, wheel(100)], [600, key('ArrowDown')]])).toEqual([0, 600]);
  });
});
