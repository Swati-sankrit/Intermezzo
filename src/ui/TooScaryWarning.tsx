import './TooScaryWarning.css';

/** The exact line from haunt-safety.md. */
export const TOO_SCARY_WARNING = 'Loud, sudden sounds. Lower your volume if you use headphones.';

/**
 * One non-blocking line: no focus trap, no overlay. The reader can dismiss it
 * with the button. The parent decides when to show it (each time a pick
 * changes the mode to Too Scary, never on a restore from storage).
 */
export function TooScaryWarning({ onDismiss }: { onDismiss: () => void }) {
  return (
    <p className="too-scary-warning" role="status">
      <span>{TOO_SCARY_WARNING}</span>
      <button type="button" className="too-scary-warning__dismiss" onClick={onDismiss}>
        Dismiss
      </button>
    </p>
  );
}
