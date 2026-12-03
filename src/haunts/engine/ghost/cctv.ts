/**
 * Behind You (the-watcher): the pure part. Where the ghost stands on the reader's own camera picture, and
 * the types of the display-only camera source. No DOM access, clock, timer or random.
 *
 * Every number is a fraction of the picture (0 to 1 across, 0 to 1 down). The ghost is placed from the face
 * box so it stands just behind one shoulder: beside the face on the side with more room, its head about at
 * face height, its feet below the picture.
 */
import { GHOST_IMAGE_GEOMETRY } from './imageFit';

/** A box in the unit square of the picture. */
export interface FaceBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
/**
 * The reader's camera, for display only (filled by the UI from the attention module). `draw` copies the
 * current frame, mirrored like a selfie and cropped to cover the canvas, and returns the face box on that
 * picture, or null when no face was found. It draws nothing when the camera is off.
 */
export interface PreviewSource {
  isOn(): boolean;
  draw(canvas: HTMLCanvasElement): FaceBox | null;
}
/** What Behind You shows: the live picture, a caption, and how long it stays. */
export interface CctvSpec {
  readonly source: PreviewSource;
  readonly caption: string;
  readonly durationMs: number;
}
export interface CctvHandle {
  /** Stops drawing, clears the canvas and removes the picture. Safe to call twice. */
  remove(): void;
}

/** About how long Behind You shows when it has the moment to itself. */
export const CCTV_MS = 2500;
/** Used when no face was found: a face about where a reader sits. */
export const DEFAULT_FACE: FaceBox = { x: 0.38, y: 0.22, width: 0.24, height: 0.36 };
/** How strongly the ghost shows ("partly faded"). */
export const GHOST_OPACITY = 0.5;

export interface GhostSpot {
  readonly side: 'left' | 'right';
  /** Top left corner and size, as fractions of the picture. The ghost may reach past the bottom and an edge. */
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly opacity: number;
}
const MIN_H = 0.45;
const MAX_H = 1;
const MAX_WIDTH = 0.6;
const CENTRE_MIN = 0.2;
const CENTRE_MAX = 0.8;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
/** A usable box: every value finite, a positive size, and the box inside the unit square. Anything else is the default. */
function sane(box: FaceBox | null): FaceBox {
  if (box === null || !finite(box.x) || !finite(box.y) || !finite(box.width) || !finite(box.height)) return DEFAULT_FACE;
  if (box.width <= 0 || box.height <= 0) return DEFAULT_FACE;
  const x = clamp(box.x, 0, 1);
  const y = clamp(box.y, 0, 1);
  return { x, y, width: Math.min(box.width, 1 - x) || DEFAULT_FACE.width, height: Math.min(box.height, 1 - y) || DEFAULT_FACE.height };
}
/**
 * The ghost's place for a face box and a picture of the given width over height. At least half of the ghost
 * stays on the picture, its centre stays in the middle 60%, it is at most 60% of the width, and it never
 * covers the centre of the face.
 */
export function placeGhost(box: FaceBox | null, pictureAspect: number): GhostSpot {
  const face = sane(box);
  const aspect = finite(pictureAspect) && pictureAspect > 0 ? pictureAspect : 16 / 9;
  const { visible } = GHOST_IMAGE_GEOMETRY['ghost-standing.png'];
  const ratio = visible.w / visible.h;
  let height = clamp(face.height * 3.4, MIN_H, MAX_H);
  let width = (height * ratio) / aspect;
  // On a tall, narrow picture the ghost would fill it: keep it under 60% of the width instead.
  if (width > MAX_WIDTH) {
    width = MAX_WIDTH;
    height = (width * aspect) / ratio;
  }
  const faceCx = face.x + face.width / 2;
  const side = faceCx < 0.5 ? 'right' : 'left';
  const offset = face.width * 0.95 + width / 2;
  const cx = clamp(faceCx + (side === 'right' ? offset : -offset), CENTRE_MIN, CENTRE_MAX);
  const top = clamp(face.y + face.height * 0.1, 0, 1 - height * 0.6);
  return { side, left: cx - width / 2, top, width, height, opacity: GHOST_OPACITY };
}
/** The share of the ghost (0 to 1) that lies on the picture. */
export function visibleShare(spot: GhostSpot): number {
  const w = Math.min(1, spot.left + spot.width) - Math.max(0, spot.left);
  const h = Math.min(1, spot.top + spot.height) - Math.max(0, spot.top);
  return w > 0 && h > 0 ? (w * h) / (spot.width * spot.height) : 0;
}
