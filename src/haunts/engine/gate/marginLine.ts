/**
 * Margin lines (the-watcher): where a short line of text goes, and the element that holds it.
 *
 * `planLineSpot` is pure. `createLineElement` builds a `<p>` with `textContent` only (never HTML) and
 * writes no colour: the stage stylesheet sets `--text` with a faint blood-red glow (a text-shadow).
 */
/** A side region narrower than this cannot hold a line beside the column. */
export const MIN_SIDE_PX = 160;
export type LineSpot = 'left' | 'right' | 'band';

function width(n: number): number {
  return Number.isFinite(n) && n > 0 ? n : 0;
}
/**
 * The wider side region when it is at least 160 px wide (the right one on a tie), otherwise a band at the
 * top edge of the viewport. A line never goes over the reading column.
 */
export function planLineSpot(leftPx: number, rightPx: number): LineSpot {
  const l = width(leftPx);
  const r = width(rightPx);
  const wider = r >= l ? 'right' : 'left';
  return Math.max(l, r) >= MIN_SIDE_PX ? wider : 'band';
}
/** Longest line kept (the longest planned line is 49 characters). */
const MAX_LINE_CHARS = 120;

/** The line element. `inside` is true when it sits inside a side region, false when it is a top band. */
export function createLineElement(doc: Document, text: string, inside: boolean): HTMLParagraphElement {
  const p = doc.createElement('p');
  p.className = inside ? 'haunt-line' : 'haunt-line haunt-line--band';
  p.textContent = typeof text === 'string' ? text.slice(0, MAX_LINE_CHARS) : '';
  return p;
}
/** The blood style (the ghost's escalation lines on return, and the Behind You caption). */
export const BLOOD_MAX_PX = 56; // 3.5rem
export const BLOOD_MIN_PX = 16;
export const BLOOD_MAX_LINES = 3;
/** Nosifer's measured advance is 0.71 to 0.79 em per character (its own font file); 0.8 leaves a margin. */
export const BLOOD_EM_PER_CHAR = 0.8;
/** Side padding kept on each side of the text, in px. */
const BLOOD_SIDE_PAD_PX = 16;
/**
 * The font size (px) that keeps `chars` characters of Nosifer in at most 3 lines across `viewportPx`: as large as
 * 3.5rem on a wide screen, smaller on a phone, never below 16 px. Two lines' worth of room is held back for the
 * space that word wrapping leaves at the end of each line.
 */
export function bloodFontPx(chars: number, viewportPx: number): number {
  const n = Number.isFinite(chars) && chars > 0 ? chars : 1;
  const avail = Math.max(1, (Number.isFinite(viewportPx) && viewportPx > 0 ? viewportPx : 1024) - 2 * BLOOD_SIDE_PAD_PX);
  const fit = ((BLOOD_MAX_LINES - 1) * avail) / (n * BLOOD_EM_PER_CHAR);
  return Math.floor(Math.min(BLOOD_MAX_PX, Math.max(BLOOD_MIN_PX, fit)));
}
/** The drips under the text: thin bars that grow downward. Empty, so they add no text. */
const DRIP_COUNT = 4;
/**
 * A blood-style line: plain text (never HTML), sized for the viewport, with a few drip elements. The look is the
 * stage stylesheet's: Nosifer, blood red, a dark shadow, a top-to-bottom reveal, drips, then a fade; under reduced
 * motion only a slow fade. `className` adds the caller's own class; `durationMs` is how long the line stays.
 */
export function createBloodElement(
  doc: Document,
  text: string,
  opts: { viewportPx: number; durationMs: number; className: string },
): HTMLParagraphElement {
  const p = doc.createElement('p');
  p.className = opts.className;
  const clean = typeof text === 'string' ? text.slice(0, MAX_LINE_CHARS + 40) : '';
  p.textContent = clean;
  p.style.fontSize = `${bloodFontPx(clean.length, opts.viewportPx)}px`;
  p.style.setProperty('--blood-ms', `${Math.max(1, Math.round(opts.durationMs))}ms`);
  for (let i = 0; i < DRIP_COUNT; i++) {
    const d = doc.createElement('span');
    d.className = 'haunt-blood__drip';
    d.setAttribute('aria-hidden', 'true');
    p.appendChild(d);
  }
  return p;
}
/** Widths of the two stage regions inside `root` (left, right). Missing regions count as 0. */
export function regionWidths(root: HTMLElement): { left: number; right: number } {
  const regions = root.querySelectorAll<HTMLElement>('.haunt-stage__region');
  return {
    left: regions[0]?.getBoundingClientRect().width ?? 0,
    right: regions[1]?.getBoundingClientRect().width ?? 0,
  };
}
