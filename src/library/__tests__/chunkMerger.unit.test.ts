import { describe, expect, it } from 'vitest';
import { isHeadingParagraph, mergeIntoChunks } from '../chunkMerger';

const words = (n: number): string => Array.from({ length: n }, (_, i) => `w${i}`).join(' ') + '.';
const chapter = (...paras: string[]) => ({ title: '', text: paras.join('\n\n') });

describe('mergeIntoChunks', () => {
  it('joins a Sherlock-like heading run with the content that follows', () => {
    const chunks = mergeIntoChunks([
      chapter('I', 'Mr. Sherlock Holmes', words(8), words(45), words(50)),
    ]);
    expect(chunks).toHaveLength(2);
    expect(chunks[0].firstParagraphIndex).toBe(0);
    expect(chunks[0].paragraphs.map((p) => p.text.slice(0, 2))).toEqual(['I', 'Mr', 'w0', 'w0']);
    expect(chunks[1].firstParagraphIndex).toBe(4);
  });

  it('appends a short tail to the chapter\'s last chunk', () => {
    const chunks = mergeIntoChunks([chapter(words(45), words(5))]);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].paragraphs).toHaveLength(2);
  });

  it('makes a whole chapter under 40 words one chunk', () => {
    const chunks = mergeIntoChunks([chapter(words(5), words(6))]);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].paragraphs).toHaveLength(2);
  });

  it('keeps a long single paragraph as its own chunk and never spans chapters', () => {
    const chunks = mergeIntoChunks([chapter(words(120), words(41)), chapter(words(3))]);
    expect(chunks.map((c) => [c.chapterIndex, c.firstParagraphIndex])).toEqual([
      [0, 0],
      [0, 1],
      [1, 0],
    ]);
  });

  it('leaves a heading that ends the chapter at the end of the last chunk', () => {
    const chunks = mergeIntoChunks([chapter(words(45), 'THE END')]);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].paragraphs.at(-1)?.text).toBe('THE END');
  });
});

describe('isHeadingParagraph', () => {
  it('detects short lines without closing punctuation only', () => {
    expect(isHeadingParagraph('I')).toBe(true);
    expect(isHeadingParagraph('Mr. Sherlock Holmes')).toBe(true);
    expect(isHeadingParagraph('He left.')).toBe(false);
    expect(isHeadingParagraph('\u201CGo on,\u201D')).toBe(false);
    expect(isHeadingParagraph('one two three four five six seven eight nine ten eleven')).toBe(false);
  });
});
