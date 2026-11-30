import { GHOST_IMAGE_GEOMETRY } from './engine/ghost/imageFit';
import type { HauntMode, ReturnPlan, ReturnPort, VisualLayer } from './engine/types';

export const id = 'jumpscare';
export const name = 'The ghost lunges';
export const modes: readonly HauntMode[] = ['classic', 'nightmare'];
/** The engine opens this effect's port as a jump channel (fast attack, headroom rule). */
export const jumpSound = true;

const LABEL = 'A ghost lunges at the screen';
/** Nightmare: the face at the closest Ghost step. Classic: the standing ghost, one step smaller. */
const NIGHTMARE_IMAGE = 'ghost-face.png';
const NIGHTMARE_STEP = 4;
const CLASSIC_IMAGE = 'ghost-standing.png';
const CLASSIC_STEP = 3;
/** Opacity rise of the full jumpscare. */
const FULL_FADE_IN_MS = 40;
/** Slowest-allowed fade under reduced motion; the gate also enforces this floor. */
const REDUCED_FADE_MIN_MS = 1000;
/** The Return_Moment lasts at most this long (haunt-safety). */
const RETURN_MAX_MS = 3000;
/** The sound must end this long before the Return_Moment does, so its fade finishes inside it. */
const END_MARGIN_MS = 100;
/** Sound attack. 20 ms is the shortest allowed; reduced motion uses the slow attack the gate plans. */
const FULL_ATTACK_MS = 20;
const REDUCED_ATTACK_MS = 300;
/** Below 1. The gate applies the volume cap and the headroom rule on top. */
const GAIN = 0.9;

let port: ReturnPort | null = null;
let overlay: VisualLayer | null = null;

export function span(plan: ReturnPlan): { startMs: number; endMs: number } | null {
  const j = plan.jumpscare;
  return j === null ? null : { startMs: j.startMs, endMs: j.startMs + j.durationMs };
}

export function begin(plan: ReturnPlan, p: ReturnPort, mode?: HauntMode): void {
  end();
  const j = plan.jumpscare;
  if (j === null) return;
  const reduced = j.render === 'fade';
  port = p;

  overlay = p.visual.createOverlay('jumpscare');
  const image = mode === 'nightmare' ? NIGHTMARE_IMAGE : CLASSIC_IMAGE;
  overlay.setImage(image, { step: mode === 'nightmare' ? NIGHTMARE_STEP : CLASSIC_STEP, ...GHOST_IMAGE_GEOMETRY[image] });
  overlay.setLabel(LABEL);
  overlay.setOpacity(1, reduced ? Math.max(REDUCED_FADE_MIN_MS, j.durationMs) : FULL_FADE_IN_MS);

  // The gate plays the recorded Jump_Sound (cap, attack and fade included). It plays nothing when audio
  // is not unlocked, Sound is off or the file did not load; the close-up above still shows.
  // The sound belongs to the Return_Moment, not to this close-up: it has to end inside the moment (which
  // lasts `plan.durationMs`, at most 3000), `j.startMs` after it began. The gate lets it finish its fade
  // when this effect ends first, and stops it when the moment ends.
  p.audio.setGain(GAIN);
  p.playJump({ attackMs: reduced ? REDUCED_ATTACK_MS : FULL_ATTACK_MS, maxMs: Math.min(RETURN_MAX_MS, plan.durationMs) - j.startMs - END_MARGIN_MS });
}

export function end(): void {
  overlay?.remove();
  overlay = null;
  port?.close();
  port = null;
}
