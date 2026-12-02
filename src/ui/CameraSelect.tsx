import { useState } from 'react';
import { cameraChoiceStore, useCameraChoice } from './choiceStore';
import { ConsentDialog } from './ConsentDialog';
import { TopBarSelect } from './TopBarSelect';
import { attentionCommands, useAttentionStatus } from './useAttention';
import { useControlBurn } from './useControlBurn';

const OPTIONS = [
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
] as const;

/**
 * Top-bar "Camera" dropdown. The camera is started and stopped only through the
 * attention module. Turning it on before the explanation was seen opens the
 * ConsentDialog first. A denied permission shows Off; picking On again retries.
 */
export function CameraSelect() {
  const choice = useCameraChoice();
  const status = useAttentionStatus();
  const [asking, setAsking] = useState(false);
  const { burn, pick } = useControlBurn('camera');

  const on = choice === 'camera' && status.cameraAvailable;
  const value = on ? 'on' : 'off';
  const apply = (turnOn: boolean) => {
    if (!cameraChoiceStore.set(turnOn ? 'camera' : 'no-camera')) return;
    pick(value, turnOn ? 'on' : 'off');
    void attentionCommands.setCameraOn(turnOn);
    attentionCommands.chooseCamera(turnOn);
  };


  return (
    <>
      <TopBarSelect
        label="Camera"
        value={value}
        options={OPTIONS}
        burn={burn}
        adornment={status.cameraOn ? <CameraDot /> : undefined}
        onChange={(v) => {
          if (v !== 'on') apply(false);
          else if (choice === null) setAsking(true);
          else apply(true);
        }}
      />
      {asking && (
        <ConsentDialog
          onChoose={(use) => {
            setAsking(false);
            apply(use);
          }}
        />
      )}
    </>
  );
}

/** Glowing ember dot: the visible indicator that the camera is on (Requirement 8.19). */
function CameraDot() {
  return (
    <svg
      className="top-bar-select__dot"
      role="img"
      aria-label="Camera is on"
      viewBox="0 0 12 12"
      width="12"
      height="12"
      fill="currentColor"
      focusable="false"
    >
      <circle cx="6" cy="6" r="5" />
    </svg>
  );
}
