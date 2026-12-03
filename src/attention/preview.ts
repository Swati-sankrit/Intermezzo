/**
 * Display-only camera preview for the opt-in "Behind you" effect.
 *
 * It shares the existing camera stream (the <video> the camera adapter opened) and the face box the
 * existing Face Landmarker already produced. It opens no camera of its own and loads no model.
 *
 * Privacy: `draw` copies the current frame into a canvas the caller shows on the reader's own screen,
 * and only while that canvas is visible. Nothing here stores, encodes or sends a frame: the canvas is
 * the only place pixels go, and the caller clears it when the effect ends.
 */
import { coverCrop, mapFaceBox } from './previewGeometry';
import type { FaceBox } from './types';

export type { FaceBox } from './types';

export interface CameraPreview {
  /** True while the camera is on and a frame can be drawn. */
  isOn(): boolean;
  /**
   * Draws the current frame into `canvas`, mirrored like a selfie and cropped to cover it, and returns where
   * the reader's face is on that picture (0..1), or null when no face was found. Draws nothing when off.
   */
  draw(canvas: HTMLCanvasElement): FaceBox | null;
}

/** What the preview needs from the running camera path. */
export interface PreviewSourceDeps {
  video(): HTMLVideoElement | null;
  box(): FaceBox | null;
}

export function createPreview(deps: PreviewSourceDeps): CameraPreview {
  const ready = (v: HTMLVideoElement | null): v is HTMLVideoElement =>
    v !== null && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0;
  return {
    isOn: () => ready(deps.video()),
    draw(canvas) {
      const video = deps.video();
      if (!ready(video)) return null;
      const ctx = canvas.getContext('2d');
      const crop = coverCrop(video.videoWidth, video.videoHeight, canvas.width, canvas.height);
      if (ctx === null || crop === null) return null;
      ctx.save();
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, canvas.width, canvas.height);
      ctx.restore();
      const box = deps.box();
      return box === null ? null : mapFaceBox(box, video.videoWidth, video.videoHeight, crop);
    },
  };
}
