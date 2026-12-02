/**
 * chunkMerger.ts — groups a chapter's paragraphs into reading chunks.
 *
 * Pure: no DOM, no storage. Rules (Requirement 10):
 * - a chunk reaches at least MIN_CHUNK_WORDS words, except a chapter's last;
 * - a paragraph is never split, and a chunk never spans chapters;
 * - a heading never closes a chunk; it joins the content that follows;
 * - a short tail joins the chapter's last chunk when one exists;
 * - a whole chapter under the minimum is one chunk.
 */

import { countWords } from '../reader/paceCalc';
import { splitIntoParagraphs } from '../reader/splitter';
import type { Chapter, Paragraph } from '../reader/types';

export const MIN_CHUNK_WORDS = 40;
const MAX_HEADING_WORDS = 10;

export interface ReadingChunk {
  chapterIndex: number;
  /** Index of the chunk's first paragraph within its chapter. */
  firstParagraphIndex: number;
  paragraphs: Paragraph[];
}

/**
 * Heading test. The parser flattens EPUB headings to plain text and keeps no
 * heading marker, so this uses the text rule only: at most 10 words and no
 * closing `.`, `!`, `?` or quote mark.
 */
export function isHeadingParagraph(text: string): boolean {
  const t = text.trim();
  if (t === '') return false;
  if (countWords(t) > MAX_HEADING_WORDS) return false;
  return !/[.!?"'\u201C\u201D\u2018\u2019]$/.test(t);
}

function chunkChapter(
  chapterIndex: number,
  paragraphs: Paragraph[],
): ReadingChunk[] {
  const chunks: ReadingChunk[] = [];
  let start = 0;
  let words = 0;
  let current: Paragraph[] = [];

  paragraphs.forEach((p, i) => {
    if (current.length === 0) start = i;
    current.push(p);
    words += countWords(p.text);
    if (words >= MIN_CHUNK_WORDS && !isHeadingParagraph(p.text)) {
      chunks.push({ chapterIndex, firstParagraphIndex: start, paragraphs: current });
      current = [];
      words = 0;
    }
  });

  if (current.length > 0) {
    if (words < MIN_CHUNK_WORDS && chunks.length > 0) {
      chunks[chunks.length - 1].paragraphs.push(...current);
    } else {
      chunks.push({ chapterIndex, firstParagraphIndex: start, paragraphs: current });
    }
  }
  return chunks;
}

export function mergeIntoChunks(
  chapters: Chapter[],
  splitFn: (text: string) => Paragraph[] = splitIntoParagraphs,
): ReadingChunk[] {
  return chapters.flatMap((chapter, index) =>
    chunkChapter(index, splitFn(chapter.text)),
  );
}
