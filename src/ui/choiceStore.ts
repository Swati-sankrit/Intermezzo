import { useSyncExternalStore } from 'react';
import { loadChoice, saveChoice, type CameraChoice } from '../attention/storage';

/**
 * A small subscribable view of the saved camera choice, so the top-bar "Camera"
 * dropdown and The Séance agree at once. Subscribers are told synchronously after
 * a successful write, and when another tab changes the stored value.
 */
const listeners = new Set<() => void>();
const notify = (): void => listeners.forEach((l) => l());

export const cameraChoiceStore = {
  get: (): CameraChoice | null => loadChoice(),
  /** Saves the choice and tells subscribers. Returns false (nothing changes) when the write fails. */
  set(choice: CameraChoice): boolean {
    const ok = saveChoice(choice);
    if (ok) notify();
    return ok;
  },
  subscribe(cb: () => void): () => void {
    listeners.add(cb);
    window.addEventListener('storage', cb);
    return () => {
      listeners.delete(cb);
      window.removeEventListener('storage', cb);
    };
  },
};

export function useCameraChoice(): CameraChoice | null {
  return useSyncExternalStore(cameraChoiceStore.subscribe, cameraChoiceStore.get, () => null);
}
