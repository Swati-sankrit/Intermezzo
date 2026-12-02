import { useState } from 'react';
import type { HauntMode } from '../haunts/engine/types';
import { useHauntSettings } from './useHauntSettings';

/**
 * Picks a mode through the shared settings store and tracks whether the Too Scary
 * warning is showing. A pick of Too Scary shows it (again); any other pick hides it.
 * A mode restored from storage never calls `pick`, so it shows no warning.
 */
export function useTooScaryWarning(): {
  mode: HauntMode;
  warningVisible: boolean;
  pick: (mode: HauntMode) => void;
  dismiss: () => void;
} {
  const { settings, update } = useHauntSettings();
  const [warningVisible, setWarningVisible] = useState(false);
  return {
    mode: settings.mode,
    warningVisible,
    pick: (mode) => {
      update({ mode });
      setWarningVisible(mode === 'tooScary');
    },
    dismiss: () => setWarningVisible(false),
  };
}
