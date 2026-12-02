// Example tests for library-v2 task 20.2: scroll and keys reveal the next Reading_Chunk through
// the real ReaderView, with the throttle clock controlled by `Date.now` (Requirements 24.2 to 24.8, 24.12).
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DataStore } from '../../library/localStore';
import { showLibrary, storeWithBook } from './libraryBook';

const FILLER = Array.from({ length: 40 }, (_, i) => `word${i}`).join(' ');
const para = (label: string) => `${label} ${FILLER}.`;
const TEXT = ['Chapter 1', para('Alpha one.'), para('Alpha two.'), para('Alpha three.'), para('Alpha four.')].join('\n\n');
const active = () => screen.getByTestId('active-paragraph');

const T0 = 1_000_000;
const at = (ms: number) => vi.setSystemTime(T0 + ms);
const wheel = (deltaY: number, extra: object = {}) =>
  fireEvent.wheel(document.querySelector('main.reader__page') as HTMLElement, { deltaY, ...extra });
const down = (key: string, target: Element = document.body) => fireEvent.keyDown(target, { key });

let saves = 0;
let store: DataStore;

async function openBook() {
  const inner = await storeWithBook('A Known Book', TEXT, { chapterIndex: 0, paragraphIndex: 0, progress: 1 });
  store = {
    ...inner,
    save: async (m) => {
      saves += 1;
      return inner.save(m);
    },
  };
  showLibrary(store);
  fireEvent.click(await screen.findByRole('button', { name: 'Continue reading' }));
  await screen.findByTestId('active-paragraph');
  (document.activeElement as HTMLElement | null)?.blur();
  saves = 0;
  at(0);
}

beforeEach(() => {
  saves = 0;
  vi.useFakeTimers({ toFake: ['Date'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('reveal by wheel', () => {
  it('reveals once for a burst of deltas, and again for a second gesture after a quiet gap', async () => {
    await openBook();
    for (let i = 0; i < 20; i++) {
      at(i * 20);
      wheel(80);
    }
    expect(active()).toHaveTextContent('Alpha two.');

    at(1500);
    wheel(80);
    expect(active()).toHaveTextContent('Alpha three.');
  });

  it('allows at most one reveal per 600 ms across wheel and keys', async () => {
    await openBook();
    wheel(80);
    expect(active()).toHaveTextContent('Alpha two.');
    at(300);
    down('ArrowDown');
    expect(active()).toHaveTextContent('Alpha two.');
    at(600);
    down('ArrowDown');
    expect(active()).toHaveTextContent('Alpha three.');
  });

  it('scroll up reveals nothing and saves nothing', async () => {
    await openBook();
    for (let i = 0; i < 5; i++) {
      at(i * 700);
      wheel(-120);
    }
    expect(active()).toHaveTextContent('Alpha one.');
    expect(saves).toBe(0);
  });

  it('cancels the wheel in both directions so the page never moves', async () => {
    await openBook();
    expect(wheel(80)).toBe(false);
    at(1000);
    expect(wheel(-80)).toBe(false);
  });
  it('does not cancel Ctrl+wheel (pinch zoom) and reveals nothing for it', async () => {
    await openBook();
    expect(wheel(80, { ctrlKey: true })).toBe(true);
    expect(active()).toHaveTextContent('Alpha one.');
  });
  it('reveals regardless of where the chunk is on screen', async () => {
    await openBook();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ bottom: 5000 } as DOMRect);
    wheel(80);
    expect(active()).toHaveTextContent('Alpha two.');
  });
});

describe('reveal by keys', () => {
  it.each([['ArrowDown'], [' '], ['PageDown']])('%j reveals the next chunk and is cancelled', async (key) => {
    await openBook();
    const notCancelled = fireEvent.keyDown(document.body, { key });
    expect(notCancelled).toBe(false);
    expect(active()).toHaveTextContent('Alpha two.');
  });

  it('does not cancel a key that does not reveal (throttled), so the page still scrolls', async () => {
    await openBook();
    down('PageDown');
    at(100);
    expect(fireEvent.keyDown(document.body, { key: 'PageDown' })).toBe(true);
    expect(active()).toHaveTextContent('Alpha two.');
  });

  it('Space on the reading surface advances exactly once', async () => {
    await openBook();
    const notCancelled = fireEvent.keyDown(active(), { key: ' ' });
    expect(notCancelled).toBe(false);
    expect(active()).toHaveTextContent('Alpha two.');
  });

  it('Enter on the reading surface still advances', async () => {
    await openBook();
    fireEvent.keyDown(active(), { key: 'Enter' });
    expect(active()).toHaveTextContent('Alpha two.');
  });

  it('is ignored in a text field, a textarea, a select and a contenteditable', async () => {
    await openBook();
    const input = document.body.appendChild(document.createElement('input'));
    const area = document.body.appendChild(document.createElement('textarea'));
    const select = document.body.appendChild(document.createElement('select'));
    const editable = document.body.appendChild(document.createElement('div'));
    editable.setAttribute('contenteditable', 'true');
    editable.tabIndex = 0;
    for (const el of [input, area, select, editable]) {
      el.focus();
      expect(document.activeElement).toBe(el);
      expect(fireEvent.keyDown(el, { key: ' ' })).toBe(true);
      down('PageDown', el);
      down('ArrowDown', el);
      at(1000 * (1 + [input, area, select, editable].indexOf(el)));
    }
    expect(active()).toHaveTextContent('Alpha one.');
  });

  it('is ignored on a focused button and link', async () => {
    await openBook();
    const back = screen.getByRole('button', { name: 'Back to library' });
    back.focus();
    down(' ', back);
    const link = document.body.appendChild(document.createElement('a'));
    link.href = '#x';
    link.focus();
    at(2000);
    down('ArrowDown', link);
    expect(active()).toHaveTextContent('Alpha one.');
  });

  it('leaves focus where it was: on the page body, and on the reading surface', async () => {
    await openBook();
    down('ArrowDown');
    expect(active()).toHaveTextContent('Alpha two.');
    expect(document.activeElement).toBe(document.body);

    active().focus();
    at(1000);
    down('ArrowDown', active());
    expect(active()).toHaveTextContent('Alpha three.');
    expect(document.activeElement).toBe(active());
  });

  it('does nothing extra once the chapter is complete', async () => {
    await openBook();
    for (let i = 0; i < 4; i++) {
      at(i * 1000);
      down('ArrowDown');
    }
    expect(screen.getByRole('status')).toHaveTextContent(/reached the end of the book|Chapter complete/);
    const before = saves;
    await act(async () => {
      at(10_000);
      expect(fireEvent.keyDown(document.body, { key: ' ' })).toBe(true);
      expect(wheel(80)).toBe(false);
    });
    expect(saves).toBe(before);
    expect(active()).toHaveTextContent('Alpha four.');
  });
});
