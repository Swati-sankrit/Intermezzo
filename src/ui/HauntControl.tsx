import type { HauntMode } from '../haunts/engine/types';
import { CameraSelect } from './CameraSelect';
import { HAUNT_MODE_OPTIONS } from './shell/SeanceHaunt';
import { TooScaryWarning } from './TooScaryWarning';
import { TopBarSelect } from './TopBarSelect';
import { useControlBurn } from './useControlBurn';
import { useTooScaryWarning } from './useTooScaryWarning';
import './HauntControl.css';

const OPTIONS = HAUNT_MODE_OPTIONS.map((o) => ({ value: o.mode, label: o.label }));

/** Top-bar dropdowns "Haunt" (same store as The Séance) and "Camera". */
export function HauntControl() {
  const { mode, warningVisible, pick, dismiss } = useTooScaryWarning();
  const { burn, pick: burnPick } = useControlBurn('haunt');
  return (
    <div className="haunt-control">
      <TopBarSelect
        label="Haunt"
        value={mode}
        options={OPTIONS}
        burn={burn}
        onChange={(v) => {
          burnPick(mode, v);
          pick(v as HauntMode);
        }}
      />
      <CameraSelect />
      {warningVisible && <TooScaryWarning onDismiss={dismiss} />}
    </div>
  );
}
