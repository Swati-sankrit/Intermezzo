import { TopBarSelect } from './TopBarSelect';
const OPTIONS = [
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
] as const;
/** Top-bar "Pace Guide" dropdown. It reads and writes the same profile setting as The Séance. */
export function PaceSelect({ enabled, onChange }: { enabled: boolean; onChange: (enabled: boolean) => void }) {
  return (
    <TopBarSelect
      label="Pace Guide"
      value={enabled ? 'on' : 'off'}
      options={OPTIONS}
      onChange={(v) => onChange(v === 'on')}
    />
  );
}
