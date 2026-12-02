import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { suggestedSeconds, updateAveragePace } from '../reader/paceCalc';
import { chunkIndexFor, chunkLastIndex, chunksOfChapter, chunkWords } from '../reader/chunkNav';
import { lastStoryChapter } from '../reader/progress';
import { splitIntoParagraphs } from '../reader/splitter';
import { setPaceGuide } from '../library/profileOps';
import type { Paragraph } from '../reader/types';
import {
  READER_MESSAGES,
  needsProgressRepair,
  progressFor,
  savePositionUpdate,
  type ReaderSession,
} from './bookSession';
import { INITIAL_READER_STATE, type ReaderState } from './readerState';
import { useSessionLoad } from './useSessionLoad';

export type { ReaderState } from './readerState';

/**
 * Without a `session` no book is open (the library, before a book is chosen).
 * With one, it opens `session.bookId`, restores that book's Position and saves progress to the model.
 */
export function useReader(session?: ReaderSession) {
  const [s, setS] = useState<ReaderState>(INITIAL_READER_STATE);
  // When the active paragraph appeared. Set in the load handlers; no book is shown before then.
  const shownAt = useRef(0);

  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  });
  useSessionLoad(session, {
    onLoading: () => setS((prev) => ({ ...prev, book: null, loading: true, failure: null, notice: null })),
    onOpened: (book, saved) => {
      shownAt.current = Date.now();
      // A position saved before chunks (any paragraph) opens the chunk that contains it.
      const openChunks = chunksOfChapter(book, saved.chapterIndex);
      const first = openChunks[chunkIndexFor(openChunks, saved.paragraphIndex)]?.firstParagraphIndex;
      const at = { ...saved, paragraphIndex: first ?? saved.paragraphIndex };
      // A migrated book has a place but progress 0. Work the progress out now; the reader does not move.
      const sess = sessionRef.current;
      if (sess && needsProgressRepair(sess.model.positions[sess.bookId], at)) {
        savePositionUpdate(sess, book, at, false, false);
      }
      setS((prev) => ({
        ...prev,
        book,
        chapterIndex: at.chapterIndex,
        paragraphIndex: at.paragraphIndex,
        chapterComplete: false,
        loading: false,
        failure: null,
        error: null,
        notice: at.malformed ? READER_MESSAGES.positionLost : null,
        averagePace: session?.model.profile.averagePace ?? prev.averagePace,
        paceGuideEnabled: session?.model.profile.paceGuideEnabled ?? prev.paceGuideEnabled,
      }));
    },
    onFailed: (failure) =>
      setS((prev) => ({
        ...prev,
        book: null,
        loading: false,
        failure,
        error: failure === 'text' ? READER_MESSAGES.textMissing : READER_MESSAGES.epubFailed,
      })),
  });

  const paragraphs: Paragraph[] = useMemo(
    () => (s.book ? splitIntoParagraphs(s.book.chapters[s.chapterIndex]?.text ?? '') : []),
    [s.book, s.chapterIndex],
  );

  const chunks = useMemo(() => chunksOfChapter(s.book, s.chapterIndex), [s.book, s.chapterIndex]);
  const activeChunkIndex = chunkIndexFor(chunks, s.paragraphIndex);
  const activeChunk = chunks[activeChunkIndex];

  // One click opens one chunk. The position holds the chunk's first paragraph index.
  const advance = useCallback(() => {
    if (!s.book || s.chapterComplete) return;
    const elapsed = (Date.now() - shownAt.current) / 1000;
    const averagePace = activeChunk
      ? updateAveragePace(s.averagePace, chunkWords(activeChunk), elapsed)
      : s.averagePace;
    const following = chunks[activeChunkIndex + 1];
    const hasNext = !!following;
    shownAt.current = Date.now();
    const next: ReaderState = {
      ...s,
      averagePace,
      paragraphIndex: following ? following.firstParagraphIndex : activeChunk?.firstParagraphIndex ?? s.paragraphIndex,
      chapterComplete: !hasNext,
    };
    setS(next);
    const sess = sessionRef.current;
    if (sess) {
      const lastChapter = s.chapterIndex >= lastStoryChapter(s.book);
      savePositionUpdate(sess, s.book, next, next.chapterComplete, next.chapterComplete && lastChapter);
    }
  }, [s, chunks, activeChunk, activeChunkIndex]);

  const nextChapter = useCallback(() => {
    if (!s.book || s.chapterIndex >= lastStoryChapter(s.book)) return;
    shownAt.current = Date.now();
    const next: ReaderState = {
      ...s,
      chapterIndex: s.chapterIndex + 1,
      paragraphIndex: 0,
      chapterComplete: false,
    };
    setS(next);
    if (sessionRef.current) savePositionUpdate(sessionRef.current, s.book, next, false, false);
  }, [s]);

  // Clears the book from view only. The saved book and position stay on the device.
  const closeBook = useCallback(() => {
    setS((prev) => ({
      ...prev,
      book: null,
      chapterComplete: false,
      error: null,
      loading: false,
      failure: null,
      notice: null,
    }));
  }, []);

  // The Profile is the source of truth for the pace guide, so a change made in The Séance shows here at once.
  const paceGuideEnabled = session?.model.profile.paceGuideEnabled ?? s.paceGuideEnabled;
  const setPaceGuideTo = useCallback((enabled: boolean) => {
    sessionRef.current?.updateModel((m) => setPaceGuide(m, enabled));
    setS((prev) => ({ ...prev, paceGuideEnabled: enabled }));
  }, []);
  const togglePaceGuide = useCallback(() => setPaceGuideTo(!paceGuideEnabled), [setPaceGuideTo, paceGuideEnabled]);

  const derived = useMemo(() => {
    if (!s.book) return { progress: 0, suggestedSecs: 1 };
    // Progress counts story paragraphs; a finished chapter adds its last chunk's paragraphs (see progressFor).
    return {
      progress: progressFor(s.book, s, s.chapterComplete),
      suggestedSecs: suggestedSeconds(chunkWords(activeChunk), s.averagePace),
    };
  }, [s, activeChunk]);

  const lastChapter = !s.book || s.chapterIndex >= lastStoryChapter(s.book);
  const chapterComplete = s.chapterComplete || (!!s.book && paragraphs.length === 0);

  return {
    book: s.book,
    chapterIndex: s.chapterIndex,
    paragraphIndex: s.paragraphIndex,
    /** Last paragraph of the active chunk. */
    lastParagraphIndex: activeChunk ? chunkLastIndex(activeChunk) : s.paragraphIndex,
    chunkParagraphs: activeChunk?.paragraphs ?? [],
    error: s.error,
    loading: s.loading,
    notice: s.notice,
    failure: s.failure,
    averagePace: s.averagePace,
    paceGuideEnabled,
    chapterComplete,
    hasNextChapter: !lastChapter,
    paragraphs,
    ...derived,
    advance,
    nextChapter,
    closeBook,
    togglePaceGuide,
    setPaceGuide: setPaceGuideTo,
  };
}
