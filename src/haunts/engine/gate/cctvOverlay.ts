/**
 * Behind You (the-watcher): the picture. It lives inside one return overlay and shows the reader's own
 * camera image as grainy black and white CCTV, with the standing ghost behind one shoulder, a faint
 * timestamp and a caption.
 *
 * Privacy: frames go only to the canvas inside this overlay, and only while it is visible. Nothing is
 * stored, encoded or sent. The canvas is cleared and shrunk to nothing when the picture ends. The ghost
 * file comes from `assetUrl` (same origin, allowlisted). Black and white, dark and grain are set by the
 * stage stylesheet; this file writes layout only and never a colour.
 */
import { assetUrl } from '../ghost/assets';
import { placeGhost, type CctvHandle, type CctvSpec, type FaceBox } from '../ghost/cctv';
import { GHOST_IMAGE_GEOMETRY } from '../ghost/imageFit';
import { createBloodElement } from './marginLine';
import { parseSvgMarkup } from './svgMarkup';
import type { TickScheduler } from './tickHost';

/** About 15 frames a second is plenty for a grainy security picture. */
export const FRAME_MS = 67;
/** Fallback canvas size when the stage has no size yet. The canvas follows the stage's shape. */
const FALLBACK = { width: 640, height: 360 };
const MAX_CANVAS_WIDTH = 640;
/** Static grain: one noise picture that never changes, so nothing flickers. */
const GRAIN_SVG =
  '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><defs><filter id="cctvGrain">' +
  '<feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" result="n"/>' +
  '<feColorMatrix in="n" type="saturate" values="0"/></filter></defs>' +
  '<rect width="100" height="100" filter="url(#cctvGrain)"/></svg>';

export interface CctvDeps {
  readonly doc: Document;
  /** The return overlay element the picture lives in. */
  readonly parent: HTMLElement;
  readonly scheduler: TickScheduler;
  /** Fade length for the end of the picture (already raised to the reduced-motion floor by the caller). */
  fadeOutMs(): number;
  /** The current time, for the timestamp. Default: the clock. */
  now?(): Date;
  warn(msg: string): void;
}
export interface Cctv {
  readonly handle: CctvHandle;
  /** Stops drawing and starts the fade; the picture is cleared when the fade ends or `destroy` runs. */
  finish(): void;
  /** Stops drawing, clears the canvas and removes everything at once. */
  destroy(): void;
}
const pad = (n: number): string => String(n).padStart(2, '0');
export const clockText = (d: Date): string => `CAM 01  ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

function ghostFrame(doc: Document): { frame: HTMLElement } | null {
  const url = assetUrl('ghost', 'ghost-standing.png');
  if (url === null) return null;
  const { visible, natural } = GHOST_IMAGE_GEOMETRY['ghost-standing.png'];
  const frame = doc.createElement('div');
  frame.className = 'haunt-cctv__ghost';
  frame.style.position = 'absolute';
  frame.style.overflow = 'hidden';
  frame.style.opacity = '0';
  const img = doc.createElement('img');
  img.alt = '';
  img.draggable = false;
  img.setAttribute('aria-hidden', 'true');
  img.style.position = 'absolute';
  img.style.maxWidth = 'none';
  img.style.width = `${(natural.w / visible.w) * 100}%`;
  img.style.height = `${(natural.h / visible.h) * 100}%`;
  img.style.left = `${(-visible.x / visible.w) * 100}%`;
  img.style.top = `${(-visible.y / visible.h) * 100}%`;
  img.addEventListener('error', () => frame.remove());
  img.src = url;
  frame.appendChild(img);
  return { frame };
}

export function createCctv(deps: CctvDeps, spec: CctvSpec): Cctv {
  const { doc, parent } = deps;
  const root = doc.createElement('div');
  root.className = 'haunt-cctv';
  const stage = parent.getBoundingClientRect();
  const hasSize = stage.width > 0 && stage.height > 0;
  const aspect = hasSize ? stage.width / stage.height : FALLBACK.width / FALLBACK.height;
  const canvas = doc.createElement('canvas');
  canvas.className = 'haunt-cctv__video';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = hasSize ? Math.min(MAX_CANVAS_WIDTH, Math.round(stage.width)) : FALLBACK.width;
  canvas.height = Math.max(1, Math.round(canvas.width / aspect));
  root.appendChild(canvas);
  const ghost = ghostFrame(doc);
  if (ghost !== null) root.appendChild(ghost.frame);
  const grain = parseSvgMarkup(GRAIN_SVG, doc);
  if (grain !== null) {
    grain.setAttribute('class', 'haunt-cctv__grain');
    root.appendChild(grain);
  }
  const shade = doc.createElement('div');
  shade.className = 'haunt-cctv__shade';
  root.appendChild(shade);
  const time = doc.createElement('p');
  time.className = 'haunt-cctv__time';
  root.appendChild(time);
  // The caption is blood text too, with the same bleed-in, drips and fade, and it lasts as long as the picture.
  root.appendChild(
    createBloodElement(doc, spec.caption, {
      viewportPx: hasSize ? stage.width : (doc.defaultView?.innerWidth ?? 0),
      durationMs: spec.durationMs,
      className: 'haunt-blood haunt-cctv__caption',
    }),
  );
  parent.appendChild(root);

  let timer: unknown = null;
  let hasTimer = false;
  let fadeTimer: unknown = null;
  let hasFadeTimer = false;
  let drawing = true;
  let gone = false;

  function placeGhostAt(box: FaceBox | null): void {
    if (ghost === null) return;
    const spot = placeGhost(box, aspect);
    const s = ghost.frame.style;
    s.left = `${spot.left * 100}%`;
    s.top = `${spot.top * 100}%`;
    s.width = `${spot.width * 100}%`;
    s.height = `${spot.height * 100}%`;
    s.opacity = String(spot.opacity);
  }
  function stopLoop(): void {
    drawing = false;
    if (hasTimer) deps.scheduler.clearTimeout(timer);
    hasTimer = false;
    timer = null;
  }
  function tick(): void {
    hasTimer = false;
    if (!drawing || gone) return;
    let box: FaceBox | null = null;
    try {
      box = spec.source.draw(canvas);
    } catch (error) {
      // One bad frame ends the picture; the moment carries on with what is already shown.
      deps.warn(`Behind You frame failed: ${error instanceof Error ? error.message : String(error)}`);
      stopLoop();
      return;
    }
    placeGhostAt(box);
    time.textContent = clockText(deps.now?.() ?? new Date());
    hasTimer = true;
    timer = deps.scheduler.setTimeout(tick, FRAME_MS);
  }
  function destroy(): void {
    if (gone) return;
    gone = true;
    stopLoop();
    if (hasFadeTimer) deps.scheduler.clearTimeout(fadeTimer);
    hasFadeTimer = false;
    // Clear the picture and give the bitmap back: nothing of the reader's image stays behind.
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    canvas.width = 0;
    canvas.height = 0;
    root.remove();
  }
  function finish(): void {
    if (gone || !drawing) return;
    stopLoop();
    root.style.transitionProperty = 'opacity';
    root.style.transitionDuration = `${deps.fadeOutMs()}ms`;
    root.style.opacity = '0';
    hasFadeTimer = true;
    fadeTimer = deps.scheduler.setTimeout(destroy, deps.fadeOutMs());
  }
  tick();
  return { handle: { remove: finish }, finish, destroy };
}
