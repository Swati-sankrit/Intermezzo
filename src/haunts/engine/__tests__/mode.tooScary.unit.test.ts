// Example tests for the four Haunt_Modes and the default Volume_Cap (ghost-dread task 25.1,
// Requirements 20.1, 20.2, 20.5). Real parsing and the real settings store over a fake Storage.
import { describe, expect, it } from 'vitest';
import { DEFAULT_VOLUME_CAP, parseVolumeCap } from '../gate/plan';
import { resolveMode } from '../ghost/mode';
import { createSettingsStore, KEYS } from '../settings';

function memoryStorage(initial: Record<string, string> = {}): Storage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k: string) => (k in data ? data[k] : null),
    setItem: (k: string, v: string) => void (data[k] = v),
  } as unknown as Storage & { data: Record<string, string> };
}

describe('Haunt_Mode values', () => {
  it('stores tooScary and reads it back', () => {
    const storage = memoryStorage();
    createSettingsStore(storage).set({ mode: 'tooScary' });
    expect(storage.data[KEYS.mode]).toBe('tooScary');
    expect(createSettingsStore(storage).get().mode).toBe('tooScary');
  });

  it.each(['gentle', 'classic', 'nightmare'] as const)('keeps %s valid', (mode) => {
    expect(resolveMode(mode, null)).toBe(mode);
    expect(createSettingsStore(memoryStorage({ [KEYS.mode]: mode })).get().mode).toBe(mode);
  });

  it.each(['TooScary', 'too scary', 'scary', '', 'true'])('gives Classic for the unknown value %j', (raw) => {
    expect(resolveMode(raw, 'true')).toBe('classic');
    expect(createSettingsStore(memoryStorage({ [KEYS.mode]: raw })).get().mode).toBe('classic');
  });

  it('still migrates the legacy gentle flag when no mode is saved', () => {
    expect(resolveMode(null, 'true')).toBe('gentle');
    expect(resolveMode(null, 'false')).toBe('classic');
  });
});

describe('default Volume_Cap', () => {
  it('is 0.8 when no valid cap is saved, and a saved valid cap is unchanged', () => {
    expect(DEFAULT_VOLUME_CAP).toBe(0.8);
    expect(parseVolumeCap(null)).toBe(0.8);
    expect(parseVolumeCap('abc')).toBe(0.8);
    expect(parseVolumeCap('0.4')).toBe(0.4);
  });
});
