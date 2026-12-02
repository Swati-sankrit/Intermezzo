import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { INITIAL_GATE_STATE, gestureGate, type GateState } from '../reader/gestureGate';

/**
 * The reading surface is the active chunk element, marked `data-reading-surface`
 * (see ParagraphList). Keys pressed while it has focus still reveal.
 */
export const READING_SURFACE = '[data-reading-surface]';

const CONTROLS =
  'input, textarea, select, button, a[href], summary, [contenteditable]:not([contenteditable="false"]), ' +
  '[role="button"], [role="link"], [role="radio"], [role="checkbox"], [role="slider"], [role="textbox"], ' +
  '[role="combobox"], [role="menuitem"], [role="tab"], [role="switch"], [role="spinbutton"]';

/** Where keyboard focus was when a reveal happened, so ParagraphList can leave it alone (Requirement 24.8). */
export type RevealFocus = null | 'surface' | 'elsewhere';

/** True when keys should be left to the focused control. The reading surface is not such a control. */
export function focusIsControl(el: Element | null): boolean {
  if (!el || el === document.body) return false;
  if (el.closest(READING_SURFACE)) return false;
  return el.matches(CONTROLS) || !!el.closest('[contenteditable]:not([contenteditable="false"])');
}

export interface RevealInputOptions {
  /** Opens the next chunk (the action a click uses). */
  advance: () => void;
  /** False when there is no next chunk to open (chapter complete). */
  enabled: boolean;
  /** Written before each reveal so focus is left where it was. */
  focusRef: MutableRefObject<RevealFocus>;
  /** Clock in ms. Defaults to `Date.now`. */
  now?: () => number;
}

/**
 * Reveals the next chunk on a downward wheel gesture or on ArrowDown, Space, PageDown,
 * throttled by the pure `gestureGate`. Click is not routed through here.
 *
 * Wheel: a non-passive listener on the element given to the returned callback ref (ReaderView passes
 * the `<main>` reading area, not the document, so wheel over the top bar or a dropdown is not swallowed).
 * It always cancels the wheel so the page never moves, except Ctrl+wheel (pinch zoom), which is left alone.
 * Down reveals through the gate; up does nothing (Requirements 24.15 to 24.17).
 */
export function useRevealInput({
  advance,
  enabled,
  focusRef,
  now = Date.now,
}: RevealInputOptions): (el: HTMLElement | null) => void {
  const [wheelTarget, setWheelTarget] = useState<HTMLElement | null>(null);
  const wheelRef = useCallback((el: HTMLElement | null) => setWheelTarget(el), []);
  const gate = useRef<GateState>(INITIAL_GATE_STATE);
  const latest = useRef({ advance, enabled, focusRef, now });
  useEffect(() => {
    latest.current = { advance, enabled, focusRef, now };
  });

  useEffect(() => {
    const reveal = () => {
      const l = latest.current;
      const active = document.activeElement;
      l.focusRef.current = active && active.closest(READING_SURFACE) ? 'surface' : 'elsewhere';
      l.advance();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const l = latest.current;
      if (!l.enabled || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (focusIsControl(document.activeElement)) return;
      const r = gestureGate(gate.current, { kind: 'key', key: e.key }, l.now());
      gate.current = r.state;
      if (!r.reveal) return;
      // Only a key that reveals is cancelled, so it does not also scroll the page past the new chunk.
      e.preventDefault();
      reveal();
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!wheelTarget) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return; // pinch zoom: leave to the browser
      e.preventDefault();
      const l = latest.current;
      if (!l.enabled) return;
      const r = gestureGate(gate.current, { kind: 'wheel', deltaY: e.deltaY }, l.now());
      gate.current = r.state;
      if (r.reveal) {
        l.focusRef.current = document.activeElement?.closest(READING_SURFACE) ? 'surface' : 'elsewhere';
        l.advance();
      }
    };
    wheelTarget.addEventListener('wheel', onWheel, { passive: false });
    return () => wheelTarget.removeEventListener('wheel', onWheel);
  }, [wheelTarget]);

  return wheelRef;
}
