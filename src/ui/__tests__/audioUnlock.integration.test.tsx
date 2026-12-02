// Task 24.2 (Req 17.11): a click on the reading surface unlocks audio, and a click that came before
// the haunt layer existed (the one that opened the book) is not lost.
//
// Real: HauntLayer, useHauntEngine, HauntStage, createGate and the real audio adapter, the real
// ParagraphList (the reading surface: role=button, click handler, data-reading-surface) and the
// real gesture latch. Fake: the AudioContext (installed as `globalThis.AudioContext`) and the signal.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installGestureLatch } from '../../haunts/engine/gate/gestureLatch';
import type { ReadingContext } from '../../haunts/engine/returnTypes';
import { createFakeTime, FakeAudioContext } from '../../haunts/engine/__tests__/fakes';
import { HauntLayer } from '../HauntLayer';
import { ParagraphList } from '../ParagraphList';

const contexts: FakeAudioContext[] = [];
const original = (globalThis as { AudioContext?: unknown }).AudioContext;

const READING: ReadingContext = {
  chapterKey: () => 'book#0',
  activeParagraph: () => 'The candle gutters.',
  readSoFar: () => ({ text: 'The candle gutters.', position: 19 }),
  spoilerSource: () => null,
};

const subscribeSignal = () => () => undefined;
const flush = async (): Promise<void> => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
};

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('rod_safety_notice_seen', 'true');
  const { clock } = createFakeTime();
  class StubAudioContext {
    constructor() {
      const ctx = new FakeAudioContext({ clock });
      contexts.push(ctx);
      return ctx as unknown as StubAudioContext;
    }
  }
  (globalThis as { AudioContext?: unknown }).AudioContext = StubAudioContext;
});

afterEach(() => {
  cleanup();
  contexts.length = 0;
  (globalThis as { AudioContext?: unknown }).AudioContext = original;
  localStorage.clear();
});

function Reader() {
  return (
    <>
      <ParagraphList paragraphs={[{ text: 'The candle gutters.' }, { text: 'A page turns.' }] as never} activeIndex={0} onAdvance={() => undefined} />
      <HauntLayer subscribeSignal={subscribeSignal} reading={READING} />
    </>
  );
}

describe('Audio_Unlock in the reader', () => {
  // Runs first: the shared gesture latch is only installed in the last test.
  it('makes no AudioContext before the first gesture', async () => {
    render(<Reader />);
    await flush();
    expect(contexts).toHaveLength(0);
  });

  it('a click on the reading surface creates and resumes the AudioContext', async () => {
    render(<Reader />);
    await flush();
    expect(contexts).toHaveLength(0);
    const surface = screen.getByTestId('active-paragraph');
    expect(surface.getAttribute('role')).toBe('button');

    fireEvent.pointerDown(surface);
    fireEvent.click(surface);
    await act(flush);

    expect(contexts).toHaveLength(1);
    expect(contexts[0].resumeCalls.length).toBeGreaterThanOrEqual(1);
    expect(contexts[0].state).toBe('running');
  });

  it('a key press on the reading surface unlocks audio too', async () => {
    render(<Reader />);
    await flush();
    fireEvent.keyDown(screen.getByTestId('active-paragraph'), { key: ' ' });
    await act(flush);
    expect(contexts[0]?.state).toBe('running');
  });

  it('a wheel event alone does not unlock audio (it is not a user activation)', async () => {
    render(<Reader />);
    await flush();
    fireEvent.wheel(screen.getByTestId('active-paragraph'), { deltaY: 100 });
    await act(flush);
    expect(contexts).toHaveLength(0);
  });

  it('a click made before the reader opened still unlocks audio when the haunt layer mounts', async () => {
    installGestureLatch();
    fireEvent.click(document.body); // the click on the shelf that opens the book: nothing is listening yet
    expect(contexts).toHaveLength(0);

    render(<Reader />);
    await act(flush);

    expect(contexts).toHaveLength(1);
    expect(contexts[0].state).toBe('running');
  });
});
