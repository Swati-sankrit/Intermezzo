import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, MutableRefObject } from 'react';
import type { RevealFocus } from './useRevealInput';
import type { Paragraph } from '../reader/types';
import './ParagraphList.css';

export interface ParagraphListProps {
  paragraphs: Paragraph[];
  /** First paragraph of the active chunk. Earlier paragraphs show dimmed. */
  activeIndex: number;
  /** Last paragraph of the active chunk. Defaults to `activeIndex` (a chunk of one paragraph). */
  activeEnd?: number;
  onAdvance: () => void;
  /** When true (e.g. chapter complete), advancing is suppressed. */
  disabled?: boolean;
  /**
   * Set by the scroll and key reveal. When set, the new chunk does not take focus:
   * 'surface' puts focus back on the chunk if it was there, 'elsewhere' leaves focus alone.
   */
  revealFocus?: MutableRefObject<RevealFocus>;
}

export function ParagraphList({
  paragraphs,
  activeIndex,
  activeEnd,
  onAdvance,
  disabled = false,
  revealFocus,
}: ParagraphListProps) {
  const activeRef = useRef<HTMLDivElement | null>(null);
  const firstRender = useRef(true);
  const [activeInView, setActiveInView] = useState(true);

  const first = Math.min(activeIndex, paragraphs.length - 1);
  const last = Math.min(Math.max(activeEnd ?? first, first), paragraphs.length - 1);
  const earlier = first >= 0 ? paragraphs.slice(0, first) : [];
  const active = first >= 0 ? paragraphs.slice(first, last + 1) : [];

  // Move focus and view to each newly opened chunk (not on first mount).
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const el = activeRef.current;
    if (!el) return;
    const quiet = revealFocus?.current ?? null;
    if (revealFocus) revealFocus.current = null;
    if (quiet !== 'elsewhere') el.focus({ preventScroll: true });
    if (typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'center', behavior: 'auto' });
    }
  }, [activeIndex]);

  // Track whether the active chunk is visible. Skipped where unsupported (jsdom).
  useEffect(() => {
    const el = activeRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setActiveInView(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      const lastEntry = entries[entries.length - 1];
      if (lastEntry) setActiveInView(lastEntry.isIntersecting);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [first]);

  const advance = () => {
    // A click or Enter is a plain reveal: it may move focus as before.
    if (revealFocus) revealFocus.current = null;
    if (!disabled) onAdvance();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Space is handled once, by useRevealInput (it is throttled there). Enter stays here.
    if (e.key === 'Enter') {
      e.preventDefault();
      advance();
    }
  };

  const scrollBack = () => {
    const el = activeRef.current;
    if (!el) return;
    if (typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    el.focus({ preventScroll: true });
  };

  return (
    <>
      <div className="paragraph-list" data-reading-column>
        {earlier.map((p, i) => (
          <p key={i} className="paragraph-list__item">
            {p.text}
          </p>
        ))}
        {active.length > 0 && (
          <div
            key={first}
            ref={activeRef}
            className="paragraph-list__item paragraph-list__item--active"
            role="button"
            tabIndex={0}
            aria-disabled={disabled}
            data-testid="active-paragraph"
            data-reading-surface
            onClick={advance}
            onKeyDown={handleKeyDown}
          >
            {active.length === 1
              ? active[0].text
              : active.map((p, i) => (
                  <p key={first + i} className="paragraph-list__chunk-p">
                    {p.text}
                  </p>
                ))}
          </div>
        )}
      </div>
      {!activeInView && (
        <button type="button" className="paragraph-list__scroll-back" onClick={scrollBack}>
          Back to current paragraph
        </button>
      )}
    </>
  );
}
