// Integration tests: the real LibraryShell, ReaderView and useReader hook over the in-memory
// store, which holds one uploaded book and its saved Position (the library path).
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import fc from 'fast-check';
import { existsSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { restoreBook } from '../../reader/bookCodec';
import { absoluteIndex, calculateProgress, countTotalParagraphs } from '../../reader/progress';
import { splitIntoParagraphs } from '../../reader/splitter';
import type { DataStore } from '../../library/localStore';
import type { Book } from '../../reader/types';
import { BOOK_ID, showLibrary, storeWithBook } from './libraryBook';

const FILE = 'known-book.txt';
const TITLE = 'A Known Book';
// Each body paragraph is 40+ words, so every paragraph is its own Reading_Chunk (one click, one paragraph).
const FILLER = Array.from({ length: 40 }, (_, i) => `word${i}`).join(' ');
const para = (label: string) => `${label} ${FILLER}.`;
const TEXT = [
  'Chapter 1',
  para('Alpha one.'),
  para('Alpha two.'),
  para('Alpha three.'),
  'Chapter 2',
  para('Beta one.'),
  para('Beta two.'),
].join('\n\n');

function knownBook(): Book {
  const r = restoreBook(FILE, TEXT, TITLE);
  if (!r.ok) throw new Error('fixture book must parse');
  return r.book;
}

/** Expected progress from the pure formula, for a position in the known book. */
function expectedProgress(chapterIndex: number, paragraphIndex: number, complete: boolean): number {
  const book = knownBook();
  const total = countTotalParagraphs(book, splitIntoParagraphs);
  const abs = absoluteIndex(book, { chapterIndex, paragraphIndex }, splitIntoParagraphs);
  return calculateProgress(abs + (complete ? 1 : 0), total);
}

const progress = () => Number(screen.getByRole('progressbar').getAttribute('aria-valuenow'));
const active = () => screen.getByTestId('active-paragraph');
const nextButton = () => screen.queryByRole('button', { name: 'Next chapter' });

type Place = { chapterIndex: number; paragraphIndex: number; progress: number };

/** Opens the known book from the Continue card. Without a saved place it starts at the beginning. */
async function openKnownBook(position: Place = { chapterIndex: 0, paragraphIndex: 0, progress: 1 }, store?: DataStore) {
  const used = store ?? (await storeWithBook(TITLE, TEXT, position));
  const view = showLibrary(used);
  fireEvent.click(await screen.findByRole('button', { name: 'Continue reading' }));
  await screen.findByTestId('active-paragraph');
  return { view, store: used };
}

const savedPosition = async (store: DataStore) => {
  const r = await store.load();
  return r.ok ? r.value.positions[BOOK_ID] : undefined;
};

beforeEach(() => {
  cleanup();
});

describe('ReaderView integration: advancing', () => {
  it('advances paragraph by paragraph by click and by keyboard, with progress matching calculateProgress', async () => {
    await openKnownBook();
    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(active()).toHaveTextContent('Alpha one.');
    expect(progress()).toBe(expectedProgress(0, 0, false));

    fireEvent.click(active());
    expect(active()).toHaveTextContent('Alpha two.');
    expect(progress()).toBe(expectedProgress(0, 1, false));

    fireEvent.keyDown(active(), { key: ' ' });
    expect(active()).toHaveTextContent('Alpha three.');
    expect(progress()).toBe(expectedProgress(0, 2, false));
    // Earlier paragraphs stay on the page.
    expect(screen.getByText(/Alpha one\./)).toBeInTheDocument();
    expect(screen.getByText(/Alpha two\./)).toBeInTheDocument();
  });

  it('advances with Enter as well', async () => {
    await openKnownBook();
    fireEvent.keyDown(active(), { key: 'Enter' });
    expect(active()).toHaveTextContent('Alpha two.');
  });

  it('shows the completion indicator at chapter end and suppresses further advance', async () => {
    await openKnownBook();
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.click(active());
    fireEvent.click(active());
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.click(active()); // past the last paragraph of chapter 1

    expect(screen.getByRole('status')).toHaveTextContent('Chapter complete.');
    expect(active()).toHaveTextContent('Alpha three.');
    const done = progress();
    expect(done).toBe(expectedProgress(0, 2, true));

    fireEvent.click(active());
    fireEvent.keyDown(active(), { key: ' ' });
    fireEvent.keyDown(active(), { key: 'Enter' });
    expect(active()).toHaveTextContent('Alpha three.');
    expect(progress()).toBe(done);
    expect(screen.getByRole('status')).toBeInTheDocument();
  });
});

describe('ReaderView integration: chapters', () => {
  it('shows Next chapter only when a later chapter exists, and it opens that chapter', async () => {
    await openKnownBook();
    expect(nextButton()).toBeNull();
    for (let i = 0; i < 3; i++) fireEvent.click(active());
    expect(nextButton()).not.toBeNull();

    fireEvent.click(nextButton()!);
    expect(screen.getByRole('heading', { name: 'Chapter 2' })).toBeInTheDocument();
    expect(active()).toHaveTextContent('Beta one.');
    expect(screen.queryByRole('status')).toBeNull();
    expect(nextButton()).toBeNull();
    expect(progress()).toBe(expectedProgress(1, 0, false));
  });

  it('has no Next chapter button on the last chapter', async () => {
    await openKnownBook();
    for (let i = 0; i < 3; i++) fireEvent.click(active());
    fireEvent.click(nextButton()!);
    fireEvent.click(active());
    fireEvent.click(active()); // chapter 2 complete

    expect(screen.getByRole('status')).toHaveTextContent('You have reached the end of the book.');
    expect(nextButton()).toBeNull();
    expect(progress()).toBe(100);
  });
});

describe('ReaderView integration: no chapter title outside the column', () => {
  it('names the chapter only in a visually hidden heading', async () => {
    await openKnownBook();
    const headings = screen.getAllByRole('heading', { name: 'Chapter 1' });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveClass('reader__sr-only');
    expect(document.querySelector('.reader__chapter')).toBeNull();
  });
});

describe('ReaderView integration: restore after reload', () => {
  it('shows the saved paragraph as active with no user action', async () => {
    await openKnownBook({ chapterIndex: 1, paragraphIndex: 1, progress: 50 });
    expect(screen.getByRole('heading', { name: 'Chapter 2' })).toBeInTheDocument();
    expect(active()).toHaveTextContent('Beta two.');
    expect(progress()).toBe(expectedProgress(1, 1, false));
  });

  it('restores the position the previous session saved by itself', async () => {
    const first = await openKnownBook();
    fireEvent.click(active());
    fireEvent.click(active());
    await waitFor(async () => expect(await savedPosition(first.store)).toMatchObject({ chapterIndex: 0, paragraphIndex: 2 }));
    first.view.unmount();

    await openKnownBook(undefined, first.store);
    expect(active()).toHaveTextContent('Alpha three.');
    expect(progress()).toBe(expectedProgress(0, 2, false));
  });

  it.each([
    ['chapter past the end', 9, 0, 'Chapter 2', 'Beta two.', 1, 1],
    ['paragraph past the end', 0, 99, 'Chapter 1', 'Alpha three.', 0, 2],
  ])('opens at the last paragraph that exists when the saved place is outside the book (%s)', async (_n, c, p, heading, text, rc, rp) => {
    await openKnownBook({ chapterIndex: c, paragraphIndex: p, progress: 50 });
    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
    expect(active()).toHaveTextContent(text);
    expect(progress()).toBe(expectedProgress(rc, rp, false));
  });

  it('works out the progress of a migrated place (progress 0, place not at the start) without moving the reader', async () => {
    const store = await storeWithBook(TITLE, TEXT, { chapterIndex: 1, paragraphIndex: 1, progress: 0 });
    showLibrary(store);
    fireEvent.click(await screen.findByRole('button', { name: /Start reading/ }));
    await screen.findByTestId('active-paragraph');
    expect(active()).toHaveTextContent('Beta two.');
    await waitFor(async () => expect((await savedPosition(store))?.progress).toBe(expectedProgress(1, 1, false)));
    expect(await savedPosition(store)).toMatchObject({ chapterIndex: 1, paragraphIndex: 1 });
    expect(active()).toHaveTextContent('Beta two.');
  });
});

describe('ReaderView integration: Reading_Chunks', () => {
  // Chapter 1 paragraphs: three of 15 words (one chunk, paragraphs 0..2) then one of 45 words (chunk at 3).
  const fifteen = (label: string) => `${label} ${Array.from({ length: 14 }, (_, i) => `w${i}`).join(' ')}.`;
  const CHUNK_TEXT = [
    'Chapter 1',
    fifteen('Merged one.'),
    fifteen('Merged two.'),
    fifteen('Merged three.'),
    para('Solo four.'),
    'Chapter 2',
    para('Beta one.'),
  ].join('\n\n');

  it('opens a merged chunk as separate paragraphs, one click per chunk, saving the first paragraph index', async () => {
    const store = await storeWithBook(TITLE, CHUNK_TEXT, { chapterIndex: 0, paragraphIndex: 0, progress: 1 });
    showLibrary(store);
    fireEvent.click(await screen.findByRole('button', { name: 'Continue reading' }));
    await screen.findByTestId('active-paragraph');
    expect(active().querySelectorAll('p')).toHaveLength(3);
    expect(active()).toHaveTextContent('Merged one.');
    expect(active()).toHaveTextContent('Merged three.');
    expect(progress()).toBe(0);

    fireEvent.click(active());
    expect(active()).toHaveTextContent('Solo four.');
    expect(screen.getByText(/Merged two\./)).toBeInTheDocument(); // the earlier chunk stays, dimmed
    expect(progress()).toBe(60); // 3 of 5 story paragraphs before the active chunk
    await waitFor(async () => expect(await savedPosition(store)).toMatchObject({ chapterIndex: 0, paragraphIndex: 3, progress: 60 }));
  });

  it('opens the chunk that contains a position saved mid-chunk', async () => {
    await openKnownBookWith(CHUNK_TEXT, { chapterIndex: 0, paragraphIndex: 2, progress: 40 });
    expect(active().querySelectorAll('p')).toHaveLength(3);
    expect(active()).toHaveTextContent('Merged one.');
  });

  async function openKnownBookWith(text: string, position: Place) {
    const store = await storeWithBook(TITLE, text, position);
    showLibrary(store);
    fireEvent.click(await screen.findByRole('button', { name: 'Continue reading' }));
    await screen.findByTestId('active-paragraph');
    return store;
  }
});

describe('ReaderView integration: properties', () => {
  // Feature: reader-core, Property 20: UI progress stays in 0..100, never decreases, and matches the formula
  // **Validates: Requirements 5.2, 5.3**
  it('Property 20: any sequence of advances and chapter changes keeps progress valid and non-decreasing', async () => {
    const ops = fc.array(fc.constantFrom('advance', 'next'), { maxLength: 12 });
    await fc.assert(
      fc.asyncProperty(ops, async (sequence) => {
        cleanup();
        const { store } = await openKnownBook();

        let last = progress();
        for (const op of sequence) {
          if (op === 'advance') fireEvent.click(active());
          else if (nextButton()) fireEvent.click(nextButton()!);
          const now = progress();
          expect(now).toBeGreaterThanOrEqual(0);
          expect(now).toBeLessThanOrEqual(100);
          expect(now).toBeGreaterThanOrEqual(last);
          last = now;
        }
        // Any advance raises progress above 0; the saved Position then carries the same value.
        if (last > 0) {
          await waitFor(async () => expect((await savedPosition(store))?.progress).toBe(last));
        }
      }),
      { numRuns: 30 },
    );
    // 30 runs each mount the whole shell (about 130 ms per run, 3.6 to 4.3 s in total), so the
    // default 5 s limit leaves too little room when the full suite runs files in parallel.
  }, 30_000);
});

describe('ReaderView integration: chapter-complete block placement (Requirement 24.14, 24.18, 24.19)', () => {
  const scrollSpy = vi.fn();
  beforeEach(() => {
    scrollSpy.mockClear();
    Element.prototype.scrollIntoView = scrollSpy;
  });
  afterEach(() => {
    // @ts-expect-error remove the stub so other tests see jsdom's default
    delete Element.prototype.scrollIntoView;
  });

  it('puts the block right after the last chunk and never scrolls it into view', async () => {
    await openKnownBook();
    fireEvent.click(active());
    fireEvent.click(active());
    scrollSpy.mockClear();
    fireEvent.click(active()); // chapter complete

    const block = screen.getByRole('status');
    const column = document.querySelector('[data-reading-column]')!;
    expect(column.nextElementSibling).toBe(block);
    expect(column.contains(active())).toBe(true);
    expect(column.className).not.toContain('paragraph-list--complete');
    expect(scrollSpy.mock.contexts.some((c) => c === block)).toBe(false);
    expect(scrollSpy).not.toHaveBeenCalledWith({ block: 'nearest', behavior: 'smooth' });
  });
  it('sets overflow hidden on the reader with no scrollbar, and no reader code scrolls the block', () => {
    const css = readFileSync('src/ui/ReaderView.css', 'utf8');
    const rule = css.match(/\n\.reader \{([^}]*)\}/)![1];
    expect(rule).toMatch(/overflow:\s*hidden/);
    expect(css).toMatch(/\.reader::-webkit-scrollbar\s*\{\s*display:\s*none/);
    expect(readFileSync('src/ui/ReaderView.tsx', 'utf8')).not.toContain('scrollIntoView');
    expect(existsSync('src/ui/useChapterEndScroll.ts')).toBe(false);
    expect(readFileSync('src/ui/ParagraphList.css', 'utf8')).not.toContain('paragraph-list--complete');
  });

  it('keyboard: Enter on the last chunk moves focus to Next chapter without scrolling', async () => {
    await openKnownBook();
    fireEvent.click(active());
    fireEvent.click(active());
    active().focus();
    fireEvent.keyDown(active(), { key: 'Enter' });
    expect(nextButton()).toHaveFocus();
  });

  it('leaves focus alone when it was not on the reading surface', async () => {
    await openKnownBook();
    fireEvent.click(active());
    fireEvent.click(active());
    (document.activeElement as HTMLElement | null)?.blur();
    fireEvent.click(active());
    expect(nextButton()).not.toHaveFocus();
  });

  it('shows the finish variant in the same place on the last chapter, with no Next chapter', async () => {
    await openKnownBook({ chapterIndex: 1, paragraphIndex: 1, progress: 1 });
    fireEvent.click(active());
    const block = screen.getByRole('status');
    expect(document.querySelector('[data-reading-column]')!.nextElementSibling).toBe(block);
    expect(block).toHaveTextContent('You have reached the end of the book.');
    expect(nextButton()).toBeNull();
  });
});
