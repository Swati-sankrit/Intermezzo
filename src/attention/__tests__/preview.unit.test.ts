// Feature: the-watcher, Behind You. The display-only camera preview: it draws into the caller's canvas only.
import { describe, expect, it } from 'vitest';
import { createPreview } from '../preview';
import type { FaceBox } from '../types';

function fakeVideo(over: Partial<{ readyState: number; videoWidth: number; videoHeight: number }> = {}): HTMLVideoElement {
  return { readyState: 4, videoWidth: 1280, videoHeight: 720, ...over } as unknown as HTMLVideoElement;
}
function fakeCanvas(width = 640, height = 360) {
  const calls: string[] = [];
  let contexts = 0;
  const ctx = {
    save: () => calls.push('save'),
    restore: () => calls.push('restore'),
    translate: (x: number, y: number) => calls.push(`translate:${x},${y}`),
    scale: (x: number, y: number) => calls.push(`scale:${x},${y}`),
    drawImage: (_v: unknown, ...a: number[]) => calls.push(`drawImage:${a.join(',')}`),
  };
  const canvas = { width, height, getContext: () => (contexts++, ctx) } as unknown as HTMLCanvasElement;
  return { canvas, calls, contexts: () => contexts };
}

describe('createPreview', () => {
  it('is off, and draws nothing, without a video that has a frame', () => {
    for (const video of [null, fakeVideo({ readyState: 1 }), fakeVideo({ videoWidth: 0 }), fakeVideo({ videoHeight: 0 })]) {
      const p = createPreview({ video: () => video, box: () => ({ x: 0.1, y: 0.1, width: 0.2, height: 0.2 }) });
      const c = fakeCanvas();
      expect(p.isOn()).toBe(false);
      expect(p.draw(c.canvas)).toBeNull();
      expect(c.contexts()).toBe(0);
      expect(c.calls).toEqual([]);
    }
  });
  it('draws the frame mirrored and cropped to cover the canvas, and nowhere else', () => {
    const p = createPreview({ video: () => fakeVideo({ videoWidth: 1280, videoHeight: 720 }), box: () => null });
    const c = fakeCanvas(360, 640); // a tall canvas: the wide video is cropped at the sides
    expect(p.isOn()).toBe(true);
    p.draw(c.canvas);
    const sw = 720 * (360 / 640);
    expect(c.calls).toEqual([
      'save',
      'translate:360,0',
      'scale:-1,1',
      `drawImage:${(1280 - sw) / 2},0,${sw},720,0,0,360,640`,
      'restore',
    ]);
  });
  it('returns the face box on the picture as the reader sees it (mirrored), and null with no face', () => {
    let box: FaceBox | null = { x: 0.1, y: 0.4, width: 0.2, height: 0.2 };
    const p = createPreview({ video: () => fakeVideo({ videoWidth: 1000, videoHeight: 1000 }), box: () => box });
    const c = fakeCanvas(500, 500);
    const got = p.draw(c.canvas);
    expect(got?.x).toBeCloseTo(0.7, 9);
    expect(got?.y).toBeCloseTo(0.4, 9);
    box = null;
    expect(p.draw(c.canvas)).toBeNull();
  });
  it('reads the video again each time, so it is off when the camera goes off', () => {
    let video: HTMLVideoElement | null = fakeVideo();
    const p = createPreview({ video: () => video, box: () => null });
    expect(p.isOn()).toBe(true);
    video = null;
    expect(p.isOn()).toBe(false);
  });
});
