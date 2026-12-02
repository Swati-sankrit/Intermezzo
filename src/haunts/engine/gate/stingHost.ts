/**
 * Gate-owned Sting channels (ghost-dread task 25.4). `AudioOut.playSting` lands here. Each Sting gets
 * its own fast-attack channel and a new source node, so a haunt never holds the buffer, the context
 * or a fast-attack channel of its own. The channel's gain goes through the same plan as every other
 * port (cap, headroom rule 5), and the channel is closed when the source ends, the owner's port closes
 * or fades, Sound turns off, or the gate is disposed.
 */
import type { StingSpec } from '../types';
import { SOUND_OFF_RAMP_MS, type AudioAdapter } from './audioTypes';
import type { PortRecord } from './portRecord';
import { planFadeOut } from './plan';
import { planJumpAttack } from './returnRules';
import type { TickScheduler } from './tickHost';

type StingRecord = Pick<PortRecord, 'id' | 'channel' | 'requested' | 'sent' | 'faded' | 'fadeMs' | 'fadeEndSec'> & {
  readonly owner: string;
  timer: unknown;
  /** Pass that follows the rise, so rises held during it are planned again. */
  rise: unknown;
};

export interface StingHostDeps {
  readonly audio: AudioAdapter;
  readonly scheduler: TickScheduler;
  /** The decoded jumpscare.m4a, or null. */
  buffer(): AudioBuffer | null;
  reduced(): boolean;
  /** Runs one audio planning pass of the gate. */
  plan(kind: 'fade' | 'soundOff'): void;
}

export interface StingHost {
  /** The records the gate plans with, next to its ports. */
  records(): readonly StingRecord[];
  /** False, and silent, when the buffer is missing or the channel cannot play. Never throws. */
  play(owner: string, spec: StingSpec): boolean;
  /** Fades and then closes the owner's Stings. */
  fadeOwner(owner: string, ms: number): void;
  /** Closes the owner's Stings at once. */
  closeOwner(owner: string): void;
  /** Sound turned off: fade over the sound-off ramp, then close. */
  soundOff(): void;
  dispose(): void;
}

export function createStingHost(deps: StingHostDeps): StingHost {
  const recs = new Set<StingRecord>();
  let next = 1;
  let disposed = false;

  function finish(rec: StingRecord): void {
    if (!recs.delete(rec)) return;
    if (rec.timer !== null) deps.scheduler.clearTimeout(rec.timer);
    rec.timer = null;
    if (rec.rise !== null) deps.scheduler.clearTimeout(rec.rise);
    rec.rise = null;
    rec.requested = 0;
    rec.channel.close();
    if (!disposed) deps.plan('fade'); // gives back the headroom and lets held rises go
  }

  function fade(rec: StingRecord, ms: number, kind: 'fade' | 'soundOff'): void {
    if (rec.faded) return;
    rec.faded = true;
    rec.fadeMs = ms;
    rec.fadeEndSec = deps.audio.now() + ms / 1000;
    rec.timer = deps.scheduler.setTimeout(() => finish(rec), ms);
    deps.plan(kind);
  }

  return {
    records: () => [...recs],
    play(owner, spec) {
      const buffer = deps.buffer();
      if (disposed || buffer === null || !deps.audio.isReady()) return false;
      const asked = Number.isFinite(spec.gain) ? spec.gain : 0;
      const channel = deps.audio.openChannel({ sting: true });
      const rec: StingRecord = {
        id: `sting:${next++}:${owner}`, channel, owner, requested: Math.min(1, Math.max(0, asked)), sent: 0,
        faded: false, timer: null, rise: null,
      };
      recs.add(rec);
      deps.plan('fade');
      if (channel.playSting(buffer, deps.reduced(), () => finish(rec))) {
        const riseMs = planJumpAttack(undefined, deps.reduced()) + 10;
        rec.rise = deps.scheduler.setTimeout(() => {
          rec.rise = null;
          if (recs.has(rec)) deps.plan('fade');
        }, riseMs);
        return true;
      }
      finish(rec);
      return false;
    },
    fadeOwner(owner, ms) {
      for (const r of [...recs]) if (r.owner === owner) fade(r, planFadeOut(ms), 'fade');
    },
    closeOwner(owner) {
      for (const r of [...recs]) if (r.owner === owner) finish(r);
    },
    soundOff() {
      for (const r of [...recs]) fade(r, SOUND_OFF_RAMP_MS, 'soundOff');
    },
    dispose() {
      disposed = true;
      for (const r of [...recs]) finish(r);
    },
  };
}
