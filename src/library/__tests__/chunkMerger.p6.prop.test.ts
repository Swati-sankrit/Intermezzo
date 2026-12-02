import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  isHeadingParagraph,
  mergeIntoChunks,
  MIN_CHUNK_WORDS,
  type ReadingChunk,
} from '../chunkMerger';
import { countWords } from '../../reader/paceCalc';
import { splitIntoParagraphs } from '../../reader/splitter';
import type { Chapter } from '../../reader/types';

/**
 * Feature: library-v2, Property 6: Reading-chunk merging preserves text and respects chapter and
 * size rules
 * **Validates: Requirements 10.1, 10.2, 10.4, 10.5, 10.6, 10.7, 10.8, 10.11, 10.12, 23.3**
 */

const NUM_RUNS = 300;

const word = fc.stringMatching(/^[a-z]{1,8}$/);
const words = (min: number, max: number) =>
  fc.array(word, { minLength: min, maxLength: max }).map((w) => w.join(' '));

// Headings: short, no closing . ! ? or quote.
const heading = words(1, 6);
// Short sentences: closing punctuation, so they are not headings.
const shortSentence = fc
  .tuple(words(1, 25), fc.constantFrom('.', '!', '?', '."', '.\u201D'))
  .map(([w, end]) => w + end);
// Long paragraphs: at least 40 words.
const longParagraph = fc
  .tuple(words(40, 70), fc.constantFrom('.', '!', '?'))
  .map(([w, end]) => w + end);

const paragraphText = fc.oneof(
  { weight: 3, arbitrary: heading },
  { weight: 3, arbitrary: shortSentence },
  { weight: 2, arbitrary: longParagraph },
);

const separator = fc.constantFrom('\n\n', '\r\n\r\n', '\n \n', '\n\t\n', '\n\n\n\n', '\n  \r\n\n');
const padding = fc.constantFrom('', ' ', '\n', '  \n\n', '\t', '\r\n');

const chapterText = fc
  .tuple(
    padding,
    fc.array(fc.tuple(paragraphText, separator), { minLength: 0, maxLength: 30 }),
    padding,
  )
  .map(([lead, items, tail]) => lead + items.map(([t, s]) => t + s).join('') + tail);

// Includes empty and whitespace-only chapters.
const chapter: fc.Arbitrary<Chapter> = fc
  .oneof(
    { weight: 6, arbitrary: chapterText },
    { weight: 1, arbitrary: fc.constantFrom('', ' ', '\n\n', ' \n \n\t\n') },
  )
  .map((text) => ({ title: '', text }));

const book = fc.array(chapter, { minLength: 1, maxLength: 6 });

const chunkWords = (c: ReadingChunk): number =>
  c.paragraphs.reduce((n, p) => n + countWords(p.text), 0);

function byChapter(chapters: Chapter[], chunks: ReadingChunk[]) {
  return chapters.map((ch, i) => ({
    original: splitIntoParagraphs(ch.text),
    chunks: chunks.filter((c) => c.chapterIndex === i),
  }));
}

const run = (fn: (chapters: Chapter[], chunks: ReadingChunk[]) => void) =>
  fc.assert(
    fc.property(book, (chapters) => {
      fn(chapters, mergeIntoChunks(chapters));
    }),
    { numRuns: NUM_RUNS },
  );

describe('Property 6: Chunk_Merger', () => {
  it('generator covers headings, short sentences, long paragraphs and empty chapters', () => {
    const samples = fc.sample(book, 300);
    const paras = samples.flatMap((b) => b.flatMap((c) => splitIntoParagraphs(c.text)));
    expect(paras.some((p) => isHeadingParagraph(p.text))).toBe(true);
    expect(paras.some((p) => !isHeadingParagraph(p.text) && countWords(p.text) < 40)).toBe(true);
    expect(paras.some((p) => countWords(p.text) >= 40)).toBe(true);
    expect(samples.some((b) => b.some((c) => splitIntoParagraphs(c.text).length === 0))).toBe(true);
  });

  it('10.7 round trip: chunks of each chapter join back to its paragraphs, in order, nothing lost', () => {
    run((chapters, chunks) => {
      for (const { original, chunks: cs } of byChapter(chapters, chunks)) {
        const joined = cs.flatMap((c) => c.paragraphs);
        expect(joined).toEqual(original);
      }
    });
  });

  it('10.4 no chunk spans chapters; chunks come in chapter order; firstParagraphIndex is consecutive', () => {
    run((chapters, chunks) => {
      let prevChapter = -1;
      for (const c of chunks) {
        expect(c.chapterIndex).toBeGreaterThanOrEqual(prevChapter);
        expect(c.chapterIndex).toBeLessThan(chapters.length);
        prevChapter = c.chapterIndex;
      }
      for (const { original, chunks: cs } of byChapter(chapters, chunks)) {
        let offset = 0;
        for (const c of cs) {
          expect(c.firstParagraphIndex).toBe(offset);
          // every paragraph of the chunk is the original paragraph at that offset
          c.paragraphs.forEach((p, k) => expect(p).toEqual(original[offset + k]));
          offset += c.paragraphs.length;
        }
        expect(offset).toBe(original.length);
      }
    });
  });

  it('10.2 / 10.8 no paragraph is split; each chunk paragraph is one whole original paragraph', () => {
    run((chapters, chunks) => {
      for (const { original, chunks: cs } of byChapter(chapters, chunks)) {
        const texts = new Set(original.map((p) => p.text));
        for (const c of cs) {
          expect(c.paragraphs.length).toBeGreaterThan(0);
          for (const p of c.paragraphs) {
            expect(texts.has(p.text)).toBe(true);
            expect(p.text).toBe(p.text.trim());
            expect(p.text).not.toMatch(/\n[ \t\r]*\n/);
          }
        }
      }
    });
  });

  it('10.1 / 10.12 every chunk has at least 40 words except a chapter\'s last chunk', () => {
    run((chapters, chunks) => {
      for (const { chunks: cs } of byChapter(chapters, chunks)) {
        cs.slice(0, -1).forEach((c) => expect(chunkWords(c)).toBeGreaterThanOrEqual(MIN_CHUNK_WORDS));
      }
    });
  });

  it('10.5 / 10.6 / 10.12 a last chunk under 40 words exists only when it is the chapter\'s only chunk', () => {
    run((chapters, chunks) => {
      for (const { original, chunks: cs } of byChapter(chapters, chunks)) {
        if (original.length === 0) {
          expect(cs).toHaveLength(0);
          continue;
        }
        const last = cs[cs.length - 1];
        if (cs.length > 1) expect(chunkWords(last)).toBeGreaterThanOrEqual(MIN_CHUNK_WORDS);
        const total = original.reduce((n, p) => n + countWords(p.text), 0);
        if (total < MIN_CHUNK_WORDS) expect(cs).toHaveLength(1);
      }
    });
  });

  it('10.11 no chunk ends with a heading unless it is the chapter\'s last paragraph', () => {
    run((chapters, chunks) => {
      for (const { original, chunks: cs } of byChapter(chapters, chunks)) {
        for (const c of cs) {
          const lastPara = c.paragraphs[c.paragraphs.length - 1];
          if (!isHeadingParagraph(lastPara.text)) continue;
          expect(c.firstParagraphIndex + c.paragraphs.length).toBe(original.length);
        }
      }
    });
  });

  it('10.3 (as implemented) a paragraph of 40+ words closes its chunk; only the chapter\'s short tail can follow it', () => {
    run((chapters, chunks) => {
      for (const { chunks: cs } of byChapter(chapters, chunks)) {
        cs.forEach((c, ci) => {
          c.paragraphs.forEach((p, k) => {
            if (countWords(p.text) < MIN_CHUNK_WORDS) return;
            const after = c.paragraphs.slice(k + 1);
            if (after.length === 0) return;
            // Something follows the long paragraph: it must be the appended tail
            // of the chapter's last chunk, holding fewer than 40 words in total.
            expect(ci).toBe(cs.length - 1);
            const tailWords = after.reduce((n, q) => n + countWords(q.text), 0);
            expect(tailWords).toBeLessThan(MIN_CHUNK_WORDS);
          });
        });
      }
    });
  });
});
