/**
 * Geometry for the display-only camera preview (Behind You). Pure: no DOM, clock or camera access.
 *
 * A face box is four numbers in the unit square of the video frame. Mapping puts it into the unit square of
 * the picture drawn on screen, which crops the frame to cover the canvas and mirrors it like a selfie.
 */
import type { FaceBox } from './types';

const unit = (n: number): number => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/** The smallest box that holds every landmark (each x and y in 0..1), or null when there is none. */
export function faceBoxFromLandmarks(points: ReadonlyArray<{ readonly x: number; readonly y: number }>): FaceBox | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  if (!(maxX >= minX) || !(maxY >= minY)) return null;
  const x = unit(minX);
  const y = unit(minY);
  const width = unit(maxX) - x;
  const height = unit(maxY) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : null;
}

export interface CoverCrop {
  /** Source rectangle in video pixels. */
  readonly sx: number;
  readonly sy: number;
  readonly sw: number;
  readonly sh: number;
}
/** The part of a video frame that covers a canvas of the given size without stretching (centred). Null for a size of 0. */
export function coverCrop(videoW: number, videoH: number, canvasW: number, canvasH: number): CoverCrop | null {
  if (!(videoW > 0 && videoH > 0 && canvasW > 0 && canvasH > 0)) return null;
  if (![videoW, videoH, canvasW, canvasH].every(Number.isFinite)) return null;
  const videoAspect = videoW / videoH;
  const canvasAspect = canvasW / canvasH;
  if (videoAspect > canvasAspect) {
    const sw = videoH * canvasAspect;
    return { sx: (videoW - sw) / 2, sy: 0, sw, sh: videoH };
  }
  const sh = videoW / canvasAspect;
  return { sx: 0, sy: (videoH - sh) / 2, sw: videoW, sh };
}
/**
 * The face box as it appears on the mirrored, cropped picture, each value clamped to 0..1. A box that
 * falls outside the crop shrinks to the part that shows, and is null when none of it shows.
 */
export function mapFaceBox(box: FaceBox, videoW: number, videoH: number, crop: CoverCrop): FaceBox | null {
  const left = (box.x * videoW - crop.sx) / crop.sw;
  const right = ((box.x + box.width) * videoW - crop.sx) / crop.sw;
  const top = (box.y * videoH - crop.sy) / crop.sh;
  const bottom = ((box.y + box.height) * videoH - crop.sy) / crop.sh;
  // Mirror left to right.
  const x0 = unit(1 - right);
  const x1 = unit(1 - left);
  const y0 = unit(top);
  const y1 = unit(bottom);
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : null;
}
