import { useCameraChoice } from '../choiceStore';
import { useHauntSettings } from '../useHauntSettings';

/**
 * The opt-in for "Behind you" (the-watcher). Off by default. It needs the camera, so it is disabled while the
 * camera choice is "Camera off". The switch only saves the choice; the scare checks it every time.
 */
export function SeanceBehindYou() {
  const { settings, update } = useHauntSettings();
  const choice = useCameraChoice();
  const cameraOff = choice === 'no-camera';
  return (
    <fieldset className="seance__group" aria-describedby="seance-behind-you-note">
      <legend className="settings__label">Behind you</legend>
      <label className="seance__option">
        <input
          type="checkbox"
          checked={settings.behindYou}
          disabled={cameraOff}
          onChange={(e) => update({ behindYou: e.target.checked })}
        />
        <span className="seance__option-label">
          Behind you: let the ghost use your camera image for a scare. Shown only on your screen, never saved or sent.
        </span>
      </label>
      <p id="seance-behind-you-note" className="settings__hint">
        {cameraOff
          ? 'Turn the camera on above to use this. It is never used in Gentle mode.'
          : 'Your own image appears for about two seconds, as a grainy black and white picture, only in the scarier modes.'}
      </p>
    </fieldset>
  );
}
