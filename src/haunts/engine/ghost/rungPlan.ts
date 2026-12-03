/**
 * Timing of one rung inside a Return_Moment (the-watcher). Pure: no DOM, audio, timer, clock or random access.
 * Rolls arrive already clamped to [0, 1).
 */
import type { ReturnPlan } from '../returnTypes';
import { behindYouLine, type Rung } from './ladder';
import { planJumpscare } from './planParts';

/** How long the darken, bleed, distortion and margin line run (ms). The moment ends 300 ms later. */
export const RUNG_EFFECT_MS = 2400;
/** Behind You on its own, and when it is followed by the close-up (Too Scary step 3), in ms. */
export const BEHIND_YOU_MS = 2500;
export const BEHIND_YOU_SHORT_MS = 1400;
/** The close-up that follows the short Behind You, and its reduced-motion fade. */
export const COMBINED_CLOSE_UP_MS = 1300;
export const COMBINED_CLOSE_UP_REDUCED_MS = 1000;

export interface RungParts {
  readonly falseCalmMs: number | null;
  readonly jumpscare: ReturnPlan['jumpscare'];
  readonly behindYou: ReturnPlan['behindYou'];
  /** End of the darken, bleed, distortion and line, or 0 when the rung has none. */
  readonly effectEndMs: number;
}
const NONE: RungParts = { falseCalmMs: null, jumpscare: null, behindYou: null, effectEndMs: 0 };

export function planRungParts(
  mode: 'classic' | 'nightmare' | 'tooScary',
  rung: Rung,
  rolls: { calm: number; calmLen: number; jumpLen: number },
  reducedMotion: boolean,
  name: string | null = null,
): RungParts {
  const hasEffects = rung.darken || rung.bleed !== 'none' || rung.distortion || rung.line !== null;
  const effectEndMs = hasEffects ? RUNG_EFFECT_MS : 0;
  if (rung.behindYou === 'short' && rung.closeUp !== 'none') {
    return {
      falseCalmMs: null,
      behindYou: { startMs: 0, durationMs: BEHIND_YOU_SHORT_MS, caption: behindYouLine(name) },
      jumpscare: {
        startMs: BEHIND_YOU_SHORT_MS,
        durationMs: reducedMotion ? COMBINED_CLOSE_UP_REDUCED_MS : COMBINED_CLOSE_UP_MS,
        render: reducedMotion ? 'fade' : 'full',
      },
      effectEndMs,
    };
  }
  if (rung.behindYou !== 'none') {
    return { ...NONE, behindYou: { startMs: 0, durationMs: BEHIND_YOU_MS, caption: behindYouLine(name) }, effectEndMs };
  }
  if (rung.closeUp === 'none') return { ...NONE, effectEndMs };
  // `longest` takes the top of the mode's range (Too Scary: 3000 ms).
  const jumpLen = rung.closeUp === 'longest' ? 1 : rolls.jumpLen;
  const part = planJumpscare(mode, rolls.calm, rolls.calmLen, jumpLen, reducedMotion);
  return { falseCalmMs: part.falseCalmMs, jumpscare: part.jumpscare, behindYou: null, effectEndMs };
}
