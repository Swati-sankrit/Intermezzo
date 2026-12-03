// Feature: the-watcher, Behind You. The opt-in switch in The Séance: off by default, saved, and never forced on.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CHOICE_KEY } from '../../attention/storage';
import { KEYS } from '../../haunts/engine/settings';
import { getHauntSettingsStore } from '../hauntSettingsStore';
import { SeanceBehindYou } from '../shell/SeanceBehindYou';

const LABEL =
  'Behind you: let the ghost use your camera image for a scare. Shown only on your screen, never saved or sent.';
beforeEach(() => {
  localStorage.clear();
  getHauntSettingsStore().set({ behindYou: false });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('the Behind you switch', () => {
  it('is off by default and says exactly what it does', () => {
    render(<SeanceBehindYou />);
    const box = screen.getByRole('checkbox', { name: LABEL });
    expect((box as HTMLInputElement).checked).toBe(false);
    expect(getHauntSettingsStore().get().behindYou).toBe(false);
  });
  it('saves the choice when switched on, and off again', () => {
    render(<SeanceBehindYou />);
    const box = screen.getByRole('checkbox', { name: LABEL }) as HTMLInputElement;
    fireEvent.click(box);
    expect(getHauntSettingsStore().get().behindYou).toBe(true);
    expect(localStorage.getItem(KEYS.behindYou)).toBe('true');
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    expect(getHauntSettingsStore().get().behindYou).toBe(false);
    expect(localStorage.getItem(KEYS.behindYou)).toBe('false');
  });
  it('is disabled while the camera choice is "Camera off", with a plain note', () => {
    localStorage.setItem(CHOICE_KEY, 'no-camera');
    render(<SeanceBehindYou />);
    const box = screen.getByRole('checkbox', { name: LABEL }) as HTMLInputElement;
    expect(box.disabled).toBe(true);
    expect(screen.getByText(/Turn the camera on above/)).toBeTruthy();
  });
  it('can be reached and used with the keyboard alone (a native checkbox with a visible label)', () => {
    render(<SeanceBehindYou />);
    const box = screen.getByRole('checkbox', { name: LABEL });
    expect(box.tagName).toBe('INPUT');
    expect(box.getAttribute('tabindex')).not.toBe('-1');
  });
});
