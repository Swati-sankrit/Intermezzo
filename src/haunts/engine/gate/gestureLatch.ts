/**
 * Remembers that the reader has already used the page (a click, a tap or a key). The audio
 * adapter listens for a gesture too, but the haunt gate is only built when a book opens, which
 * is after the click that opened it. Without this latch that click is lost, and a reader who
 * then only scrolls or looks away would hear nothing until the next click or key.
 *
 * The latch never touches audio. It only sets a flag, and it is installed once at app start.
 */
import type { UnlockEvent, UnlockTarget } from './audioTypes';

/** Gestures that count as user activation in browsers. `wheel` and `pointermove` do not. */
export const GESTURE_EVENTS: readonly UnlockEvent[] = ['pointerdown', 'keydown', 'click', 'touchend'];

export interface GestureLatch {
  /** True once a gesture was heard, or the browser reports that the page has been activated. */
  seen(): boolean;
  /** Removes the listeners. */
  dispose(): void;
}

export interface ActivationSource {
  readonly userActivation?: { readonly hasBeenActive: boolean };
}

export function createGestureLatch(target: UnlockTarget | null, nav: ActivationSource | null = null): GestureLatch {
  let heard = false;
  const onGesture = (): void => {
    heard = true;
    off();
  };
  function off(): void {
    if (target === null) return;
    for (const type of GESTURE_EVENTS) target.removeEventListener(type, onGesture, true);
  }
  if (target !== null) for (const type of GESTURE_EVENTS) target.addEventListener(type, onGesture, true);
  return {
    seen: () => heard || nav?.userActivation?.hasBeenActive === true,
    dispose: off,
  };
}

let shared: GestureLatch | null = null;

/** Installs the one app-wide latch on `window` (idempotent). A no-op without a window. */
export function installGestureLatch(): void {
  if (shared !== null || typeof window === 'undefined') return;
  shared = createGestureLatch(window, typeof navigator === 'undefined' ? null : navigator);
}

/** True when the app-wide latch has heard a gesture. False if it was never installed. */
export function gestureSeen(): boolean {
  return shared?.seen() ?? false;
}
