import { useId, useRef } from 'react';
import { useFocusTrap } from './useFocusTrap';
import { HAUNT_MODE_OPTIONS } from './shell/SeanceHaunt';
import { TOO_SCARY_WARNING } from './TooScaryWarning';
import { useHauntSettings } from './useHauntSettings';
import './SafetyNotice.css';

/**
 * Shown before the first session. Render it only while `noticeSeen` is false
 * (HauntLayer decides); pressing "Begin reading" saves `noticeSeen` and the
 * parent unmounts it. Escape does not close it, as with ConsentDialog.
 */
export function SafetyNotice() {
  const headingId = useId();
  const textId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const { settings, update } = useHauntSettings();
  useFocusTrap(panelRef, true);

  return (
    <div className="notice__backdrop">
      <div
        ref={panelRef}
        className="notice"
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        aria-describedby={textId}
      >
        <h2 id={headingId} className="notice__heading">
          Before the candle burns low
        </h2>
        <div id={textId}>
          <p className="notice__text notice__tagline">
            Stop reading, and something starts reading you.
          </p>
          <p className="notice__text">
            If you look away, the room slowly stirs. The light dims and a shadow moves
            at the edge of the page. Your book stays in view.
          </p>
          <p className="notice__text">
            A few haunts add quiet sound. You can turn sound off, or choose Gentle mode
            to keep the haunting faint. Both are in the top bar.
          </p>
          <p className="notice__text">
            Nothing flashes quickly. Any flicker is slow, and if your device asks for
            reduced motion, the page uses soft fades instead.
          </p>
        </div>
        <fieldset className="notice__modes">
          <legend className="notice__legend">How haunted should it be?</legend>
          {HAUNT_MODE_OPTIONS.map((o) => (
            <div key={o.mode}>
              <label className="notice__option">
                <input
                  type="radio"
                  name="notice-haunt-mode"
                  value={o.mode}
                  checked={settings.mode === o.mode}
                  onChange={() => update({ mode: o.mode })}
                />
                <span>
                  <span className="notice__option-label">{o.label}</span>
                  <span className="notice__option-text">{o.description}</span>
                </span>
              </label>
              {o.mode === 'tooScary' && <p className="notice__warning">{TOO_SCARY_WARNING}</p>}
            </div>
          ))}
        </fieldset>
        <div className="notice__actions">
          <button
            type="button"
            className="notice__button"
            onClick={() => update({ noticeSeen: true })}
          >
            Begin reading
          </button>
        </div>
      </div>
    </div>
  );
}
