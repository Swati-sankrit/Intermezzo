// Feature: the-watcher, Behind You. Cropping and mirroring the camera picture and its face box.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { coverCrop, faceBoxFromLandmarks, mapFaceBox } from '../previewGeometry';

const size = fc.integer({ min: 1, max: 4000 });
const unit = fc.double({ min: 0, max: 1, noNaN: true });

describe('coverCrop', () => {
  it('property: the crop lies inside the video and has the canvas shape', () => {
    fc.assert(
      fc.property(size, size, size, size, (vw, vh, cw, ch) => {
        const c = coverCrop(vw, vh, cw, ch);
        expect(c).not.toBeNull();
        if (c === null) return;
        expect(c.sx).toBeGreaterThanOrEqual(-1e-9);
        expect(c.sy).toBeGreaterThanOrEqual(-1e-9);
        expect(c.sx + c.sw).toBeLessThanOrEqual(vw + 1e-6);
        expect(c.sy + c.sh).toBeLessThanOrEqual(vh + 1e-6);
        expect(c.sw / c.sh).toBeCloseTo(cw / ch, 6);
        // It covers: it takes the whole of one side.
        expect(c.sw === vw || c.sh === vh || Math.abs(c.sw - vw) < 1e-6 || Math.abs(c.sh - vh) < 1e-6).toBe(true);
      }),
      { numRuns: 300 },
    );
  });
  it('gives nothing for a size of zero or a number that is not usable', () => {
    for (const bad of [0, -1, NaN, Infinity]) {
      expect(coverCrop(bad, 100, 100, 100)).toBeNull();
      expect(coverCrop(100, 100, 100, bad)).toBeNull();
    }
  });
});

describe('mapFaceBox', () => {
  it('property: the mapped box is inside the picture, or null when none of it shows', () => {
    fc.assert(
      fc.property(size, size, size, size, unit, unit, unit, unit, (vw, vh, cw, ch, x, y, w, h) => {
        const crop = coverCrop(vw, vh, cw, ch);
        if (crop === null) return;
        const box = { x, y, width: Math.min(w, 1 - x), height: Math.min(h, 1 - y) };
        const m = mapFaceBox(box, vw, vh, crop);
        if (m === null) return;
        for (const n of [m.x, m.y, m.width, m.height]) expect(Number.isFinite(n)).toBe(true);
        expect(m.x).toBeGreaterThanOrEqual(0);
        expect(m.y).toBeGreaterThanOrEqual(0);
        expect(m.x + m.width).toBeLessThanOrEqual(1 + 1e-9);
        expect(m.y + m.height).toBeLessThanOrEqual(1 + 1e-9);
        expect(m.width).toBeGreaterThan(0);
        expect(m.height).toBeGreaterThan(0);
      }),
      { numRuns: 400 },
    );
  });
  it('mirrors left and right like a selfie', () => {
    const crop = coverCrop(1000, 1000, 500, 500);
    expect(crop).not.toBeNull();
    if (crop === null) return;
    const left = mapFaceBox({ x: 0.1, y: 0.4, width: 0.2, height: 0.2 }, 1000, 1000, crop);
    expect(left?.x).toBeCloseTo(0.7, 9); // a face on the video's left shows on the picture's right
    expect(left?.width).toBeCloseTo(0.2, 9);
    expect(left?.y).toBeCloseTo(0.4, 9);
  });
  it('a box wholly outside the crop is null', () => {
    const crop = coverCrop(2000, 1000, 1000, 1000);
    expect(crop).not.toBeNull();
    if (crop === null) return;
    expect(mapFaceBox({ x: 0, y: 0.2, width: 0.1, height: 0.2 }, 2000, 1000, crop)).toBeNull();
  });
});

describe('faceBoxFromLandmarks', () => {
  it('property: the box holds every landmark and stays in 0..1', () => {
    fc.assert(
      fc.property(fc.array(fc.record({ x: unit, y: unit }), { minLength: 2, maxLength: 60 }), (pts) => {
        const box = faceBoxFromLandmarks(pts);
        if (box === null) return; // all landmarks on one line
        for (const p of pts) {
          expect(p.x).toBeGreaterThanOrEqual(box.x - 1e-9);
          expect(p.x).toBeLessThanOrEqual(box.x + box.width + 1e-9);
          expect(p.y).toBeGreaterThanOrEqual(box.y - 1e-9);
          expect(p.y).toBeLessThanOrEqual(box.y + box.height + 1e-9);
        }
        expect(box.x + box.width).toBeLessThanOrEqual(1 + 1e-9);
        expect(box.y + box.height).toBeLessThanOrEqual(1 + 1e-9);
      }),
      { numRuns: 300 },
    );
  });
  it('is null for no landmarks and for landmarks that are not numbers', () => {
    expect(faceBoxFromLandmarks([])).toBeNull();
    expect(faceBoxFromLandmarks([{ x: NaN, y: 0.2 }, { x: 0.3, y: Infinity }])).toBeNull();
  });
});
