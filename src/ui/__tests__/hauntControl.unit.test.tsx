// Example tests for the top-bar Haunt mode control and the Séance Haunt sound checkbox
// (ghost-dread task 24.1; Requirements 8.4, 8.5, 8.11, 8.13, 8.14).
// Real components and the real shared store. Nothing under test is mocked.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAttention } from '../../attention';
import { fakePorts } from '../../attention/__tests__/fakes';
import { CHOICE_KEY } from '../../attention/storage';
import { resetAttention, setAttentionForTests } from '../useAttention';
import { SeanceCamera } from '../shell/SeanceCamera';
import { getHauntSettingsStore } from '../hauntSettingsStore';
import { HauntControl } from '../HauntControl';
import { SeanceHaunt } from '../shell/SeanceHaunt';
import { SeanceSound } from '../shell/SeanceSound';

const hauntSelect = () => screen.getByRole('combobox', { name: 'Haunt' }) as HTMLSelectElement;
const cameraSelect = () => screen.getByRole('combobox', { name: 'Camera' }) as HTMLSelectElement;
const seanceRadio = (re: RegExp) => screen.getByRole('radio', { name: re }) as HTMLInputElement;
const pickHaunt = (v: string) => fireEvent.change(hauntSelect(), { target: { value: v } });
const pickCamera = (v: string) => fireEvent.change(cameraSelect(), { target: { value: v } });

beforeEach(() => {
  localStorage.clear();
  getHauntSettingsStore().set({ mode: 'classic', sound: true });
});
afterEach(() => {
  cleanup();
  resetAttention();
  localStorage.clear();
});

describe('top-bar Haunt and Camera dropdowns', () => {
  it('has two labelled selects, no radios, and the four modes in order', () => {
    render(<HauntControl />);
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Haunt mode' })).toBeNull();
    expect([...hauntSelect().options].map((o) => o.textContent)).toEqual(['Gentle', 'Classic', 'Nightmare', 'Too Scary']);
    expect([...cameraSelect().options].map((o) => o.textContent)).toEqual(['On', 'Off']);
    expect(hauntSelect().value).toBe('classic');
  });

  it('applies a Haunt change at once and saves it', () => {
    render(<HauntControl />);
    pickHaunt('nightmare');
    expect(hauntSelect().value).toBe('nightmare');
    expect(getHauntSettingsStore().get().mode).toBe('nightmare');
    expect(localStorage.getItem('rod_haunt_mode')).toBe('nightmare');
  });

  it('shows the Too Scary warning on a pick but not on a restored mode', () => {
    getHauntSettingsStore().set({ mode: 'tooScary' });
    render(<HauntControl />);
    expect(screen.queryByRole('status')).toBeNull();
    pickHaunt('classic');
    pickHaunt('tooScary');
    expect(screen.getByRole('status')).toHaveTextContent(/Loud, sudden sounds/);
  });

  it('saves camera for On and no-camera for Off', () => {
    localStorage.setItem(CHOICE_KEY, 'no-camera');
    render(<HauntControl />);
    expect(cameraSelect().value).toBe('off');
    pickCamera('on');
    expect(localStorage.getItem(CHOICE_KEY)).toBe('camera');
    expect(cameraSelect().value).toBe('on');
    pickCamera('off');
    expect(localStorage.getItem(CHOICE_KEY)).toBe('no-camera');
    expect(cameraSelect().value).toBe('off');
  });

  it('asks with the plain-words explanation first when the camera question was never answered', () => {
    render(<HauntControl />);
    pickCamera('on');
    expect(screen.getByRole('dialog')).toHaveTextContent(/never leaves it/);
    expect(localStorage.getItem(CHOICE_KEY)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Turn on camera' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(localStorage.getItem(CHOICE_KEY)).toBe('camera');
  });

  it('leaves the dropdown on Off when the browser denies the camera', async () => {
    const fake = fakePorts();
    fake.store.saveChoice('no-camera');
    localStorage.setItem(CHOICE_KEY, 'no-camera');
    fake.camera.rejectWith('denied');
    const attention = createAttention(fake.ports);
    setAttentionForTests(attention);
    attention.start();
    render(<HauntControl />);
    pickCamera('on');
    await waitFor(() => expect(attention.getStatus().cameraAvailable).toBe(false));
    expect(cameraSelect().value).toBe('off');
  });
});

describe('top bar and The Séance agree', () => {
  it('shows a top-bar mode change in The Séance and the reverse', () => {
    render(
      <>
        <HauntControl />
        <SeanceHaunt />
      </>,
    );
    pickHaunt('nightmare');
    expect(seanceRadio(/^Nightmare/).checked).toBe(true);
    fireEvent.click(seanceRadio(/^Gentle/));
    expect(hauntSelect().value).toBe('gentle');
  });

  it('shows a camera change in either place in the other', () => {
    localStorage.setItem(CHOICE_KEY, 'no-camera');
    render(
      <>
        <HauntControl />
        <SeanceCamera />
      </>,
    );
    pickCamera('on');
    expect(seanceRadio(/^Camera on$/).checked).toBe(true);
    fireEvent.click(seanceRadio(/^Camera off$/));
    expect(cameraSelect().value).toBe('off');
  });

  it('agrees when the mode is Nightmare and the old gentle flag is still stored (the reported case)', () => {
    localStorage.setItem('rod_haunt_gentle', 'true');
    localStorage.setItem('rod_haunt_mode', 'nightmare');
    getHauntSettingsStore().set({ mode: 'classic' });
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'rod_haunt_mode' }));
    });
    render(
      <>
        <HauntControl />
        <SeanceHaunt />
      </>,
    );
    expect(hauntSelect().value).toBe('nightmare');
    expect(seanceRadio(/^Nightmare/).checked).toBe(true);
  });

  it('follows a change written by another tab while both views are mounted', () => {
    render(
      <>
        <HauntControl />
        <SeanceHaunt />
      </>,
    );
    localStorage.setItem('rod_haunt_mode', 'gentle');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'rod_haunt_mode', newValue: 'gentle' }));
    });
    expect(hauntSelect().value).toBe('gentle');
    expect(seanceRadio(/^Gentle/).checked).toBe(true);
  });
});

describe('Haunt sound checkbox in The Séance', () => {
  it('is labelled, on by default, and writes rod_haunt_sound', () => {
    render(<SeanceSound />);
    const box = screen.getByRole('checkbox', { name: /Haunt sound/ }) as HTMLInputElement;
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    expect(box.checked).toBe(false);
    expect(localStorage.getItem('rod_haunt_sound')).toBe('false');
    expect(getHauntSettingsStore().get().sound).toBe(false);
    fireEvent.click(box);
    expect(localStorage.getItem('rod_haunt_sound')).toBe('true');
  });
});
