import { useId, useState } from 'react';
import { cameraChoiceStore, useCameraChoice } from './choiceStore';
import { ConsentDialog } from './ConsentDialog';
import { attentionCommands, useAttentionStatus } from './useAttention';

/**
 * Top-bar "Camera" dropdown. The camera is started and stopped only through the
 * attention module. Turning it on before the explanation was seen opens the
 * ConsentDialog first. A denied permission shows Off; picking On again retries.
 */
export function CameraSelect() {
  const id = useId();
  const choice = useCameraChoice();
  const status = useAttentionStatus();
  const [asking, setAsking] = useState(false);

  const apply = (on: boolean) => {
    if (!cameraChoiceStore.set(on ? 'camera' : 'no-camera')) return;
    void attentionCommands.setCameraOn(on);
    attentionCommands.chooseCamera(on);
  };

  const on = choice === 'camera' && status.cameraAvailable;

  return (
    <div className="haunt-control__field">
      <label htmlFor={id} className="haunt-control__label">Camera</label>
      <select
        id={id}
        className="haunt-control__select"
        value={on ? 'on' : 'off'}
        onChange={(e) => {
          if (e.target.value !== 'on') apply(false);
          else if (choice === null) setAsking(true);
          else apply(true);
        }}
      >
        <option value="on">On</option>
        <option value="off">Off</option>
      </select>
      {asking && (
        <ConsentDialog
          onChoose={(use) => {
            setAsking(false);
            apply(use);
          }}
        />
      )}
    </div>
  );
}
