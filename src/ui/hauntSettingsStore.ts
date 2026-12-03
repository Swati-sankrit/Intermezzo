import { createSettingsStore, KEYS, parseSettings } from '../haunts/engine/settings';
import type { SettingsStore } from '../haunts/engine';

const GLOBAL_SLOT = '__rodHauntSettingsStore';
type Slot = { [GLOBAL_SLOT]?: SettingsStore };

function getStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  // Accessing localStorage can throw (blocked cookies, private mode).
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

const WATCHED_KEYS: readonly string[] = [KEYS.sound, KEYS.mode, KEYS.gentleLegacy, KEYS.noticeSeen, KEYS.headphonesTipSeen, KEYS.behindYou];

/** Another tab wrote a setting: take its values, so every view here agrees with storage. */
function followOtherTabs(target: SettingsStore): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('storage', (e) => {
    if (e.key !== null && !WATCHED_KEYS.includes(e.key)) return;
    const storage = getStorage();
    if (storage === null) return;
    target.set(parseSettings((key) => {
      try {
        return storage.getItem(key);
      } catch {
        return null;
      }
    }));
  });
}

/**
 * The one settings store for the app. HauntLayer, HauntControl, The Séance and the
 * engine all call this. The instance is kept on `globalThis`, so a second copy of
 * this module (hot reload, duplicated chunk) reuses it instead of making its own.
 */
export function getHauntSettingsStore(): SettingsStore {
  const slot = globalThis as Slot;
  if (slot[GLOBAL_SLOT] === undefined) {
    const created = createSettingsStore(getStorage());
    followOtherTabs(created);
    slot[GLOBAL_SLOT] = created;
  }
  return slot[GLOBAL_SLOT];
}
