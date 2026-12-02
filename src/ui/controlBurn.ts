// Pure rule for the Control_Burn on the top-bar dropdowns (ghost-dread Requirement 8.22 to 8.25).
export type BurnControl = 'haunt' | 'camera';
export type BurnKind = 'burn' | 'glow';
/** Length of one burn in milliseconds (Requirement 8.22). */
export const BURN_MS = 800;
/**
 * `prev` is undefined when a saved value is restored, so a restore never burns.
 * Haunt values are mode names ('nightmare', 'tooScary'); Camera values are 'on' and 'off'.
 */
export function burnFor(
  control: BurnControl,
  prev: string | undefined,
  next: string,
  reducedMotion: boolean,
): BurnKind | null {
  if (prev === undefined || prev === next) return null;
  const hit = control === 'haunt' ? next === 'nightmare' || next === 'tooScary' : next === 'on' && prev === 'off';
  if (!hit) return null;
  return reducedMotion ? 'glow' : 'burn';
}
