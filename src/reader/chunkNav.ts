// Reading-chunk navigation for the reader: pure helpers over `mergeIntoChunks`.
import { mergeIntoChunks, type ReadingChunk } from '../library/chunkMerger';
import { countWords } from './paceCalc';
import type { Book } from './types';

/** Chunks of one chapter. Empty with no book or an out-of-range chapter. */
export function chunksOfChapter(book: Book | null, chapterIndex: number): ReadingChunk[] {
  const chapter = book?.chapters[chapterIndex];
  return chapter ? mergeIntoChunks([chapter]).map((c) => ({ ...c, chapterIndex })) : [];
}

/**
 * Index of the chunk that contains `paragraphIndex`: the last chunk starting at or before it.
 * A position saved before chunks existed (any paragraph) opens the chunk holding that paragraph.
 * Returns 0 when there are no chunks or the index is below the first.
 */
export function chunkIndexFor(chunks: readonly ReadingChunk[], paragraphIndex: number): number {
  let found = 0;
  for (let i = 0; i < chunks.length; i++) {
    if (chunks[i].firstParagraphIndex <= paragraphIndex) found = i;
    else break;
  }
  return found;
}

/** Total words in a chunk. */
export function chunkWords(chunk: ReadingChunk | undefined): number {
  return chunk ? chunk.paragraphs.reduce((sum, p) => sum + countWords(p.text), 0) : 0;
}

/** Index of the chunk's last paragraph within the chapter. */
export function chunkLastIndex(chunk: ReadingChunk): number {
  return chunk.firstParagraphIndex + chunk.paragraphs.length - 1;
}
