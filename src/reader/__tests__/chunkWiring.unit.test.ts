// Task 14.4: chunk wiring on a real bundled EPUB (real loader, real splitter, real merger, no mocks).
// The jsdom ReaderView tests in src/ui/__tests__/ReaderView.integration.test.tsx cover rendering,
// the saved first paragraph index and the legacy mid-chunk Position; this adds the real-book case
// at the chunkNav level.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { chunkIndexFor, chunksOfChapter, chunkWords } from '../chunkNav';
import { buildEpubBook } from '../parser';
import { stripHtml } from '../stripHtml';
import { splitIntoParagraphs } from '../splitter';
import { isHeadingParagraph } from '../../library/chunkMerger';

describe('Sherlock Holmes (real bundled EPUB): first story chunk', () => {
  it('joins the heading lines and the first paragraph into one chunk of at least 40 words', async () => {
    const file = 'the-adventures-of-sherlock-holmes.epub';
    const bytes = readFileSync(join(process.cwd(), 'public', 'books', file));
    const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const r = await buildEpubBook(file, ab, stripHtml);
    if (!r.ok) throw new Error(r.error);
    const book = r.book;
    const start = book.story?.start ?? 0;
    const paras = splitIntoParagraphs(book.chapters[start].text);
    const chunks = chunksOfChapter(book, start);
    const first = chunks[0];

    expect(first.firstParagraphIndex).toBe(0);
    expect(first.paragraphs.length).toBeGreaterThanOrEqual(2);
    // Heading lines lead the chunk, followed by at least one body paragraph.
    expect(isHeadingParagraph(first.paragraphs[0].text)).toBe(true);
    expect(first.paragraphs.some((p) => !isHeadingParagraph(p.text))).toBe(true);
    expect(chunkWords(first)).toBeGreaterThanOrEqual(40);
    // Paragraphs stay separate and in order, exactly as the splitter produced them.
    expect(first.paragraphs.map((p) => p.text)).toEqual(
      paras.slice(0, first.paragraphs.length).map((p) => p.text),
    );
    // A legacy single-paragraph Position inside the chunk opens that chunk.
    for (let i = 0; i < first.paragraphs.length; i++) expect(chunkIndexFor(chunks, i)).toBe(0);
  });
});
