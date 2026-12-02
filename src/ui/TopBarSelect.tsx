import { useId, type ReactNode } from 'react';
import type { ActiveBurn } from './useControlBurn';
import './TopBarSelect.css';
export interface TopBarOption {
  value: string;
  label: string;
}
interface TopBarSelectProps {
  label: string;
  value: string;
  options: readonly TopBarOption[];
  onChange: (value: string) => void;
  /** Shown inside the box beside the selected value (the Camera ember dot). */
  adornment?: ReactNode;
  burn?: ActiveBurn | null;
}
const SPARKS = [0, 1, 2, 3];
/** Shared look for the "Pace Guide", "Haunt" and "Camera" dropdowns: a native select, styled. */
export function TopBarSelect({ label, value, options, onChange, adornment, burn = null }: TopBarSelectProps) {
  const id = useId();
  const cls = `top-bar-select${adornment ? ' top-bar-select--adorned' : ''}${burn ? ` top-bar-select--${burn.kind}` : ''}`;
  return (
    <div className={cls}>
      <label htmlFor={id} className="top-bar-select__label">{label}</label>
      <div className="top-bar-select__box">
        <select id={id} className="top-bar-select__select" value={value} onChange={(e) => onChange(e.target.value)}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <svg className="top-bar-select__chevron" viewBox="0 0 12 8" width="12" height="8" aria-hidden="true" focusable="false">
          <path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {adornment}
        {burn && (
          <span key={burn.run} className="top-bar-select__burn" aria-hidden="true">
            {burn.kind === 'burn' && SPARKS.map((n) => <span key={n} className={`top-bar-select__spark top-bar-select__spark--${n}`} />)}
          </span>
        )}
      </div>
    </div>
  );
}
