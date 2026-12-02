import { useHauntSettings } from '../useHauntSettings';

/** Haunt sound on/off. Same store and `rod_haunt_sound` key the top-bar button used. */
export function SeanceSound() {
  const { settings, update } = useHauntSettings();
  return (
    <div className="seance__group">
      <label className="seance__option" htmlFor="seance-sound">
        <input
          id="seance-sound"
          type="checkbox"
          checked={settings.sound}
          aria-describedby="seance-sound-note"
          onChange={(e) => update({ sound: e.target.checked })}
        />
        <span>
          <span className="seance__option-label">Haunt sound</span>
          <span id="seance-sound-note" className="seance__option-text">
            Quiet sounds that play with haunts. Turn off for silence.
          </span>
        </span>
      </label>
    </div>
  );
}
