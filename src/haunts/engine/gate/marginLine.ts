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
/** Widths of the two stage regions inside `root` (left, right). Missing regions count as 0. */
export function regionWidths(root: HTMLElement): { left: number; right: number } {
  const regions = root.querySelectorAll<HTMLElement>('.haunt-stage__region');
  return {
    left: regions[0]?.getBoundingClientRect().width ?? 0,
    right: regions[1]?.getBoundingClientRect().width ?? 0,
  };
}
