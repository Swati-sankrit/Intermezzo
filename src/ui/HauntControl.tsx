import { useId } from 'react';
import type { HauntMode } from '../haunts/engine/types';
import { CameraSelect } from './CameraSelect';
import { HAUNT_MODE_OPTIONS } from './shell/SeanceHaunt';
import { TooScaryWarning } from './TooScaryWarning';
import { useTooScaryWarning } from './useTooScaryWarning';
import './HauntControl.css';

/** Top-bar dropdowns "Haunt" (same store as The Séance) and "Camera". */
export function HauntControl() {
  const id = useId();
  const { mode, warningVisible, pick, dismiss } = useTooScaryWarning();

  return (
    <div className="haunt-control">
      <div className="haunt-control__field">
        <label htmlFor={id} className="haunt-control__label">Haunt</label>
        <select
          id={id}
          className="haunt-control__select"
          value={mode}
          onChange={(e) => pick(e.target.value as HauntMode)}
        >
          {HAUNT_MODE_OPTIONS.map((o) => (
            <option key={o.mode} value={o.mode}>{o.label}</option>
          ))}
        </select>
      </div>
      <CameraSelect />
      {warningVisible && <TooScaryWarning onDismiss={dismiss} />}
    </div>
  );
}
