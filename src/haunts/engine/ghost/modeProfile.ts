/**
 * Per-mode sound values (ghost-dread design, "Per-mode values"). Pure: no DOM, audio, timer, clock
 * or random access. Gains are requested fractions that the Safety_Gate scales under the Volume_Cap;
 * the numbers are tuned by ear, and only their order and the cap are promised.
 */
import type { HauntLevel } from '../types';
import type { HauntMode } from './mode';

type ScaryMode = 'classic' | 'nightmare' | 'tooScary';

const FOOTSTEP_GAIN: Readonly<Record<ScaryMode, Readonly<Record<HauntLevel, number>>>> = {
  classic: { 1: 0.2, 2: 0.3, 3: 0.4 },
  nightmare: { 1: 0.3, 2: 0.45, 3: 0.6 },
  tooScary: { 1: 0.45, 2: 0.65, 3: 0.85 },
};

/** Requested rise length of a layer, in ms. Classic keeps the 300 ms floor. */
const LAYER_ATTACK_MS: Readonly<Record<ScaryMode, number>> = { classic: 300, nightmare: 100, tooScary: 50 };

/** Time from the start of a look-away to the one knock. */
const KNOCK_AT_MS: Readonly<Record<ScaryMode, number>> = { classic: 12000, nightmare: 6000, tooScary: 6000 };

function isScary(mode: HauntMode): mode is ScaryMode {
  return mode === 'classic' || mode === 'nightmare' || mode === 'tooScary';
}

/** Rounded and clamped into 1..3; NaN gives 1. */
function safeLevel(level: HauntLevel): HauntLevel {
  const n = Number(level);
  return (Number.isNaN(n) ? 1 : Math.min(3, Math.max(1, Math.round(n)))) as HauntLevel;
}

/** Requested footsteps gain for a mode and level. 0 in Gentle (no sound layer). */
export function footstepGain(mode: HauntMode, level: HauntLevel): number {
  return isScary(mode) ? FOOTSTEP_GAIN[mode][safeLevel(level)] : 0;
}

/** Requested rise length of a sound layer in ms. Gentle has no sound layer; it gets the Classic value. */
export function layerAttackMs(mode: HauntMode): number {
  return isScary(mode) ? LAYER_ATTACK_MS[mode] : LAYER_ATTACK_MS.classic;
}

/** Knock time in ms after the look-away starts, or null when the mode has no knock (Gentle). */
export function knockAtMs(mode: HauntMode): number | null {
  return isScary(mode) ? KNOCK_AT_MS[mode] : null;
}
