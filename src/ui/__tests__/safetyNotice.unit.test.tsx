// Example tests for the Safety_Notice mode choice (ghost-dread task 25.1, Requirements 8.1, 20.16).
// Real SafetyNotice and the real shared settings store. Nothing under test is mocked.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getHauntSettingsStore } from '../hauntSettingsStore';
import { SafetyNotice } from '../SafetyNotice';

const LINE = 'Loud, sudden sounds. Lower your volume if you use headphones.';

beforeEach(() => {
  localStorage.clear();
  getHauntSettingsStore().set({ mode: 'classic' });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('Safety_Notice mode choice', () => {
  it('offers four modes with Classic preselected, each description at most 120 characters', () => {
    render(<SafetyNotice />);
    const radios = screen.getAllByRole('radio') as HTMLInputElement[];
    expect(radios.map((r) => r.value)).toEqual(['gentle', 'classic', 'nightmare', 'tooScary']);
    expect(radios.find((r) => r.checked)?.value).toBe('classic');
    for (const r of radios) {
      const text = r.closest('label')?.querySelector('.notice__option-text')?.textContent ?? '';
      expect(text.length).toBeGreaterThan(0);
      expect(text.length).toBeLessThanOrEqual(120);
    }
  });

  it('shows the warning line right with Too Scary, and no other option carries it', () => {
    render(<SafetyNotice />);
    const tooScary = screen.getByRole('radio', { name: /Too Scary/ });
    expect(tooScary.closest('div')).toHaveTextContent(LINE);
    expect(screen.getAllByText(LINE)).toHaveLength(1);
  });

  it('saves Too Scary when picked', () => {
    render(<SafetyNotice />);
    fireEvent.click(screen.getByRole('radio', { name: /Too Scary/ }));
    expect(getHauntSettingsStore().get().mode).toBe('tooScary');
    expect(localStorage.getItem('rod_haunt_mode')).toBe('tooScary');
  });
});
