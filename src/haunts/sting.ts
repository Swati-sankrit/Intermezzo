import type { AudioOut, HauntLevel, HauntMode, StartInfo, VisualOut } from './engine/types';

export const id = 'sting';
export const name = 'Sting';
export const role = 'layer' as const;
export const modes: readonly HauntMode[] = ['classic', 'nightmare', 'tooScary'];
export const minLevel: HauntLevel = 1;

/**
 * Requested gain per mode, as a fraction of the Volume_Cap that the gate then scales (design table
 * "Per-mode values"). The gate sets the attack (at least 20 ms), the headroom and the cap.
 */
export const STING_GAIN: Readonly<Record<'classic' | 'nightmare' | 'tooScary', number>> = {
  classic: 0.5,
  nightmare: 0.75,
  tooScary: 1,
};

/**
 * Plays the away Sting once. The roster starts a layer once per look-away, so `start` runs once and
 * the Sting begins on the `away` signal (level 1 is immediate): inside 1000 ms in Classic and Nightmare
 * and inside 100 ms in Too Scary, because the gate plays it at once and the channel rises in 20 ms.
 */
export function start(_level: HauntLevel, audio: AudioOut, _visual: VisualOut, info?: StartInfo): void {
  const mode = info?.mode;
  if (mode !== 'classic' && mode !== 'nightmare' && mode !== 'tooScary') return;
  audio.playSting({ gain: STING_GAIN[mode] });
}

export function setLevel(_level: HauntLevel): void {
  // The Sting plays once per look-away; a higher level adds nothing.
}

export function stop(): void {
  // The gate stops the Sting when this layer's port fades or closes.
}
