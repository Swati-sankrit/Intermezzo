// Example tests for ghost-dread task 27.1: top-bar dropdowns (Requirements 8.18 to 8.25).
// Real components, stores and reader hook. Only the attention status source is a stub with a
// settable `cameraOn`, because the real controller needs a camera.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AttentionStatus } from '../../attention';
import { CHOICE_KEY } from '../../attention/storage';
import type { DataModel } from '../../library/model';
import { setPaceGuide } from '../../library/profileOps';
import { burnFor } from '../controlBurn';
import { getHauntSettingsStore } from '../hauntSettingsStore';
import { HauntControl } from '../HauntControl';
import { ReaderView } from '../ReaderView';
import { SeanceProfile } from '../shell/SeanceProfile';
import { resetAttention, setAttentionForTests, type AttentionApi } from '../useAttention';
import type { ReaderSession } from '../bookSession';
import { BOOK_ID, storeWithBook } from './libraryBook';

const BASE: AttentionStatus = {
  mode: 'fallback', paused: false, cameraOn: false, cameraAvailable: true, faceFound: false,
  choice: 'no-camera', needsCalibrationOffer: false, calibration: null, notice: null, cameraOffError: null,
};

function stubAttention(initial: Partial<AttentionStatus> = {}) {
  let status: AttentionStatus = { ...BASE, ...initial };
  const listeners = new Set<(s: AttentionStatus) => void>();
  const noop = () => undefined;
  const api: AttentionApi = {
    subscribe: () => noop, start: noop, stop: noop, pause: noop, resume: noop, setIdleLimit: noop,
    getStatus: () => status,
    subscribeStatus: (cb) => {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
    openCamera: async () => undefined, chooseCamera: noop, setCameraOn: async () => undefined,
    startCalibration: noop, cancelCalibration: noop, setDebounce: noop,
    getPreview: () => ({ isOn: () => false, draw: () => null }),
  };
  setAttentionForTests(api);
  return (next: Partial<AttentionStatus>) => {
    status = { ...status, ...next };
    act(() => listeners.forEach((l) => l(status)));
  };
}

const box = (name: string) => screen.getByRole('combobox', { name }).closest('.top-bar-select') as HTMLElement;
const pick = (name: string, value: string) =>
  fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });

beforeEach(() => {
  localStorage.clear();
  getHauntSettingsStore().set({ mode: 'classic', sound: true });
});
afterEach(() => {
  cleanup();
  resetAttention();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('burnFor', () => {
  it('burns only for Nightmare, Too Scary and Camera On, when the value changes', () => {
    expect(burnFor('haunt', 'classic', 'nightmare', false)).toBe('burn');
    expect(burnFor('haunt', 'gentle', 'tooScary', false)).toBe('burn');
    expect(burnFor('camera', 'off', 'on', false)).toBe('burn');
    for (const next of ['gentle', 'classic']) expect(burnFor('haunt', 'nightmare', next, false)).toBeNull();
    expect(burnFor('camera', 'on', 'off', false)).toBeNull();
    expect(burnFor('haunt', 'nightmare', 'nightmare', false)).toBeNull();
    expect(burnFor('camera', 'on', 'on', false)).toBeNull();
  });
  it('gives a glow instead of a burn under reduced motion', () => {
    expect(burnFor('haunt', 'classic', 'nightmare', true)).toBe('glow');
    expect(burnFor('haunt', 'classic', 'tooScary', true)).toBe('glow');
    expect(burnFor('camera', 'off', 'on', true)).toBe('glow');
    expect(burnFor('haunt', 'nightmare', 'classic', true)).toBeNull();
  });
  it('gives nothing on restore (prev undefined)', () => {
    expect(burnFor('haunt', undefined, 'nightmare', false)).toBeNull();
    expect(burnFor('camera', undefined, 'on', true)).toBeNull();
  });
});

describe('burn on the changed control', () => {
  it('marks the Haunt control after a pick of Nightmare, and not the Camera control', () => {
    stubAttention();
    render(<HauntControl />);
    pick('Haunt', 'nightmare');
    expect(box('Haunt')).toHaveClass('top-bar-select--burn');
    expect(box('Camera')).not.toHaveClass('top-bar-select--burn');
    expect(box('Haunt').querySelector('.top-bar-select__burn')).not.toBeNull();
  });
  it('does not mark the control after a pick of Classic or for a restored Too Scary', () => {
    stubAttention();
    getHauntSettingsStore().set({ mode: 'tooScary' });
    render(<HauntControl />);
    expect(box('Haunt')).not.toHaveClass('top-bar-select--burn');
    pick('Haunt', 'classic');
    expect(box('Haunt')).not.toHaveClass('top-bar-select--burn');
  });
  it('marks the Camera control after On, and ends after about 800 ms', () => {
    vi.useFakeTimers();
    try {
      stubAttention();
      localStorage.setItem(CHOICE_KEY, 'no-camera');
      render(<HauntControl />);
      pick('Camera', 'on');
      expect(box('Camera')).toHaveClass('top-bar-select--burn');
      expect(box('Haunt')).not.toHaveClass('top-bar-select--burn');
      act(() => void vi.advanceTimersByTime(800));
      expect(box('Camera')).not.toHaveClass('top-bar-select--burn');
    } finally {
      vi.useRealTimers();
    }
  });
  it('uses the glow class, with no sparks, under reduced motion', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({
      matches: q.includes('reduce'), addEventListener: () => undefined, removeEventListener: () => undefined,
    }));
    stubAttention();
    render(<HauntControl />);
    pick('Haunt', 'tooScary');
    expect(box('Haunt')).toHaveClass('top-bar-select--glow');
    expect(box('Haunt').querySelector('.top-bar-select__spark')).toBeNull();
  });
  it('still shows the Too Scary warning on a pick', () => {
    stubAttention();
    render(<HauntControl />);
    pick('Haunt', 'tooScary');
    expect(screen.getByRole('status')).toHaveTextContent(/Loud, sudden sounds/);
  });
});

describe('Camera ember dot', () => {
  it('shows with the label "Camera is on" inside the Camera control while cameraOn is true', () => {
    const set = stubAttention({ cameraOn: true });
    render(<HauntControl />);
    expect(within(box('Camera')).getByRole('img', { name: 'Camera is on' })).toBeInTheDocument();
    expect(within(box('Haunt')).queryByRole('img')).toBeNull();
    set({ cameraOn: false });
    expect(screen.queryByRole('img', { name: 'Camera is on' })).toBeNull();
  });
  it('follows the actual camera, not the saved choice', () => {
    stubAttention({ cameraOn: true, choice: 'no-camera' });
    localStorage.setItem(CHOICE_KEY, 'no-camera');
    render(<HauntControl />);
    expect(screen.getByRole('img', { name: 'Camera is on' })).toBeInTheDocument();
  });
});

describe('top bar in the reader', () => {
  async function openReader() {
    stubAttention({ cameraOn: true });
    const store = await storeWithBook('Pace Book', ['Chapter 1', 'One.', 'Two.'].join('\n\n'));
    const loaded = await store.load();
    if (!loaded.ok) throw new Error('model must load');
    return { store, model: loaded.value };
  }
  function Harness({ store, model: first }: { store: ReaderSession['store']; model: DataModel }) {
    const [model, setModel] = useState(first);
    const session: ReaderSession = {
      bookId: BOOK_ID, store, model, status: 'ready', updateModel: (fn) => setModel(fn),
    };
    return (
      <>
        <ReaderView session={session} />
        <SeanceProfile
          profile={model.profile}
          actions={{
            changeName: () => null, changeColour: () => undefined, deleteProfile: () => undefined,
            changePaceGuide: (on) => setModel((m) => setPaceGuide(m, on)),
          }}
          saveFailed={false}
          loading={false}
          onClearData={async () => true}
        />
      </>
    );
  }
  it('has no "Camera on" badge, no "Turn camera off" button and no Pace Guide button', async () => {
    const { store, model } = await openReader();
    render(<Harness store={store} model={model} />);
    await screen.findByTestId('active-paragraph');
    expect(screen.queryByText('Camera on')).toBeNull();
    expect(screen.queryByRole('button', { name: /Turn camera off/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Pace Guide/ })).toBeNull();
    expect(screen.getByRole('img', { name: 'Camera is on' })).toBeInTheDocument();
  });
  it('shares the pace guide setting between the Pace Guide dropdown and The Séance', async () => {
    const { store, model } = await openReader();
    render(<Harness store={store} model={model} />);
    await screen.findByTestId('active-paragraph');
    const select = screen.getByRole('combobox', { name: 'Pace Guide' }) as HTMLSelectElement;
    const checkbox = screen.getByRole('checkbox', { name: /pace guide/i }) as HTMLInputElement;
    expect([...select.options].map((o) => o.textContent)).toEqual(['On', 'Off']);
    expect(select.value).toBe('off');
    fireEvent.change(select, { target: { value: 'on' } });
    expect(checkbox.checked).toBe(true);
    fireEvent.click(checkbox);
    expect(select.value).toBe('off');
    fireEvent.click(checkbox);
    expect(select.value).toBe('on');
  });
});
