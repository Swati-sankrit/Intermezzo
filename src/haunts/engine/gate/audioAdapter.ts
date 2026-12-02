/**
 * Audio adapter for the Safety_Gate. The only file in the project that touches
 * `ctx.destination`.
 *
 * Graph: channel GainNode (one per port) -> master GainNode -> DynamicsCompressorNode -> destination.
 * The volume cap is enforced by the gains the gate passes in (plan.ts). The compressor is a
 * safety limiter for filter resonance peaks, not the guarantee.
 */
import { applyGain, attach, buildGraph, newRecord, type ChannelRecord, type Graph } from './audioGraph';
import { valueAt } from './gainSchedule';
import type { AudioAdapter, AudioAdapterDeps, UnlockEvent } from './audioTypes';
import { startJumpPlayback } from './jumpPlayback';
import { startStingPlayback } from './stingPlayback';

export { CAP_RAMP_MS, SOUND_OFF_RAMP_MS, LIMITER } from './audioTypes';
export type {
  AudioAdapter, AudioAdapterDeps, AudioChannel, GainRamp, OpenChannelOptions, RampKind, ReadyCallback, UnlockTarget,
} from './audioTypes';

const UNLOCK_EVENTS: readonly UnlockEvent[] = ['pointerdown', 'keydown', 'click', 'touchend'];

export function createAudioAdapter(deps: AudioAdapterDeps): AudioAdapter {
  let graph: Graph | null = null;
  let ready = false;
  let armed = false;
  let disposed = false;
  const channels = new Set<ChannelRecord>();
  const readyListeners = new Set<(ready: boolean) => void>();
  const contextListeners = new Set<(decode: (bytes: ArrayBuffer) => Promise<AudioBuffer>) => void>();

  function decodeOnGraph(bytes: ArrayBuffer): Promise<AudioBuffer> {
    return graph === null ? Promise.reject(new Error('no audio context')) : graph.ctx.decodeAudioData(bytes);
  }

  function announceContext(): void {
    for (const cb of [...contextListeners]) {
      contextListeners.delete(cb);
      try {
        cb(decodeOnGraph);
      } catch (e) {
        deps.warn?.(`audio context callback threw: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }

  function fireWaiters(): void {
    for (const rec of [...channels]) {
      if (rec.node === null || rec.restricted === null) continue;
      for (const cb of [...rec.waiters]) {
        rec.waiters.delete(cb);
        try {
          cb(rec.restricted);
        } catch (e) {
          deps.warn?.(`audio ready callback threw: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
    }
  }

  function setReady(next: boolean): void {
    if (ready === next) return;
    ready = next;
    for (const cb of [...readyListeners]) cb(next);
    if (next) {
      disarm();
      if (graph !== null) fireWaiters();
    } else if (!disposed) {
      arm(); // e.g. `interrupted`: wait for a later gesture
    }
  }

  function checkState(): void {
    setReady(graph !== null && graph.ctx.state === 'running');
  }

  function unlock(): void {
    if (disposed) return;
    if (graph === null) {
      graph = buildGraph(deps.createAudioContext);
      graph?.ctx.addEventListener('statechange', checkState);
    }
    if (graph === null) return; // cannot be created: stay quiet, try on a later gesture
    const g = graph;
    announceContext();
    for (const rec of channels) if (rec.node === null) attach(g, rec);
    if (g.ctx.state === 'running') {
      checkState();
      return;
    }
    g.ctx.resume().then(checkState, () => {
      // Rejected (blocked or closed): stay locked; the listener is still attached.
    });
  }

  function arm(): void {
    if (armed || deps.eventTarget === null) return;
    armed = true;
    for (const type of UNLOCK_EVENTS) deps.eventTarget.addEventListener(type, unlock, true);
  }

  function disarm(): void {
    if (!armed || deps.eventTarget === null) return;
    armed = false;
    for (const type of UNLOCK_EVENTS) deps.eventTarget.removeEventListener(type, unlock, true);
  }

  arm();
  // The reader already clicked (for example to open the book): do not wait for another gesture.
  if (deps.gestureSeen?.() === true) unlock();

  return {
    openChannel(opts) {
      const jumpSound = opts?.jumpSound === true;
      const sting = opts?.sting === true;
      const rec = newRecord(jumpSound, jumpSound || sting);
      channels.add(rec);
      if (graph !== null) attach(graph, rec);
      let jumpPlayed = false;
      let stopJump: (() => void) | null = null;
      let stingPlayed = false;
      let stopSting: (() => void) | null = null;
      return {
        jumpSound,
        fastAttack: rec.fast,
        whenReady(cb) {
          if (rec.closed) return () => {};
          rec.waiters.add(cb);
          if (ready && graph !== null && rec.node !== null) fireWaiters();
          return () => void rec.waiters.delete(cb);
        },
        setGain(target, ramp) {
          if (rec.closed) return;
          if (graph !== null && rec.node !== null) applyGain(graph.ctx, rec, target, ramp);
          else rec.pending = { target, ramp };
        },
        currentGain() {
          if (rec.closed || graph === null || rec.node === null) return 0;
          return valueAt(rec.sched, graph.ctx.currentTime);
        },
        inFlight() {
          if (rec.closed || graph === null || rec.node === null) return null;
          if (!(graph.ctx.currentTime < rec.sched.endTime)) return null;
          return { target: rec.sched.target, endSec: rec.sched.endTime };
        },
        playJump(buffer, opts) {
          // One playback per channel; a channel lives for one Return_Moment.
          if (rec.closed || jumpPlayed || !rec.jump || !ready || graph === null || rec.node === null) return false;
          jumpPlayed = true;
          try {
            stopJump = startJumpPlayback(graph.ctx, rec.node, buffer, opts);
          } catch (e) {
            deps.warn?.(`jump sound failed: ${e instanceof Error ? e.message : String(e)}`);
          }
          return stopJump !== null;
        },
        playSting(buffer, reduced, onEnd) {
          // One playback per channel; the gate opens a new channel for every Sting.
          if (rec.closed || stingPlayed || !sting || !ready || graph === null || rec.node === null) return false;
          stingPlayed = true;
          try {
            stopSting = startStingPlayback(graph.ctx, rec.node, buffer, reduced, onEnd);
          } catch (e) {
            deps.warn?.(`sting failed: ${e instanceof Error ? e.message : String(e)}`);
          }
          return stopSting !== null;
        },
        close() {
          if (rec.closed) return;
          stopJump?.();
          stopSting?.();
          rec.closed = true;
          rec.waiters.clear();
          rec.pending = null;
          channels.delete(rec);
          if (rec.node !== null && graph !== null) {
            try {
              rec.node.disconnect(graph.master);
            } catch {
              // Already disconnected: nothing to undo.
            }
          }
          rec.node = null;
          rec.restricted = null;
        },
      };
    },
    unlock,
    isReady: () => ready,
    now: () => (graph === null ? 0 : graph.ctx.currentTime),
    onContextReady(cb) {
      if (disposed) return () => {};
      if (graph !== null) {
        cb(decodeOnGraph);
        return () => {};
      }
      contextListeners.add(cb);
      return () => void contextListeners.delete(cb);
    },
    onReadyChange(cb) {
      readyListeners.add(cb);
      return () => void readyListeners.delete(cb);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      disarm();
      readyListeners.clear();
      contextListeners.clear();
      for (const rec of [...channels]) rec.waiters.clear();
      if (graph !== null) {
        graph.ctx.removeEventListener('statechange', checkState);
        graph.compressor.disconnect();
        graph.master.disconnect();
        if (graph.ctx.state !== 'closed') graph.ctx.close().catch(() => {});
      }
      ready = false;
    },
  };
}
