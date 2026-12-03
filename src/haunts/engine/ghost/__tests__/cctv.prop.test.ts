// Feature: the-watcher, Behind You. Where the ghost stands on the reader's own picture.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { behindYouEligible, getPreviewSource, setPreviewSource } from '../behindYouSource';
import { DEFAULT_FACE, GHOST_OPACITY, placeGhost, visibleShare, type PreviewSource } from '../cctv';

const num = fc.oneof(
  fc.double({ min: -0.5, max: 1.5, noNaN: true }),
  fc.constantFrom(NaN, Infinity, -Infinity, 0, 1, -1e9, 1e9),
);
const boxArb = fc.oneof(
  fc.constant(null),
  fc.record({ x: num, y: num, width: num, height: num }),
  // Realistic boxes: inside the picture.
  fc.record({
    x: fc.double({ min: 0, max: 0.8, noNaN: true }),
    y: fc.double({ min: 0, max: 0.8, noNaN: true }),
    width: fc.double({ min: 0.05, max: 0.5, noNaN: true }),
    height: fc.double({ min: 0.05, max: 0.6, noNaN: true }),
  }),
);
const aspectArb = fc.oneof(fc.double({ min: 0.3, max: 3, noNaN: true }), fc.constantFrom(NaN, 0, -1, Infinity, 16 / 9, 9 / 16));

describe('placeGhost', () => {
  it('property: for any box and picture shape the ghost is finite, partly faded, at least half on the picture and in the middle 60%', () => {
    fc.assert(
      fc.property(boxArb, aspectArb, (box, aspect) => {
        const g = placeGhost(box, aspect);
        for (const n of [g.left, g.top, g.width, g.height]) expect(Number.isFinite(n)).toBe(true);
        expect(g.width).toBeGreaterThan(0);
        expect(g.height).toBeGreaterThan(0);
        expect(g.width).toBeLessThanOrEqual(0.6 + 1e-9);
        expect(g.opacity).toBe(GHOST_OPACITY);
        expect(g.opacity).toBeLessThan(1);
        const cx = g.left + g.width / 2;
        expect(cx).toBeGreaterThanOrEqual(0.2 - 1e-9);
        expect(cx).toBeLessThanOrEqual(0.8 + 1e-9);
        expect(visibleShare(g)).toBeGreaterThanOrEqual(0.5 - 1e-9);
      }),
      { numRuns: 500 },
    );
  });
  it('property: the ghost never covers the centre of the face and stands on the side with more room', () => {
    fc.assert(
      fc.property(boxArb, aspectArb, (box, aspect) => {
        const g = placeGhost(box, aspect);
        const face = box !== null && [box.x, box.y, box.width, box.height].every(Number.isFinite) && box.width > 0 && box.height > 0 ? box : DEFAULT_FACE;
        const faceCx = Math.min(1, Math.max(0, face.x)) + Math.min(face.width, 1 - Math.min(1, Math.max(0, face.x)) || face.width) / 2;
        const inside = faceCx > g.left + 1e-9 && faceCx < g.left + g.width - 1e-9;
        expect(inside).toBe(false);
        expect(g.side).toBe(faceCx < 0.5 ? 'right' : 'left');
      }),
      { numRuns: 500 },
    );
  });
  it('a larger face (the reader closer) gives a ghost that is not smaller', () => {
    const small = placeGhost({ x: 0.4, y: 0.3, width: 0.1, height: 0.15 }, 16 / 9);
    const large = placeGhost({ x: 0.35, y: 0.2, width: 0.25, height: 0.4 }, 16 / 9);
    expect(large.height).toBeGreaterThanOrEqual(small.height);
  });
  it('with no face it uses the default place, and a face on the left puts the ghost on the right', () => {
    expect(placeGhost(null, 16 / 9)).toEqual(placeGhost(DEFAULT_FACE, 16 / 9));
    expect(placeGhost({ x: 0.1, y: 0.3, width: 0.2, height: 0.3 }, 16 / 9).side).toBe('right');
    expect(placeGhost({ x: 0.7, y: 0.3, width: 0.2, height: 0.3 }, 16 / 9).side).toBe('left');
  });
});

describe('Behind You eligibility', () => {
  const on: PreviewSource = { isOn: () => true, draw: () => null };
  const off: PreviewSource = { isOn: () => false, draw: () => null };
  it('needs the opt-in and a camera that is on; never otherwise', () => {
    expect(behindYouEligible(true, on)).toBe(true);
    expect(behindYouEligible(false, on)).toBe(false);
    expect(behindYouEligible(true, off)).toBe(false);
    expect(behindYouEligible(true, null)).toBe(false);
    expect(behindYouEligible(false, null)).toBe(false);
  });
  it('the source slot holds what the UI put there and can be emptied', () => {
    setPreviewSource(on);
    expect(getPreviewSource()).toBe(on);
    setPreviewSource(null);
    expect(getPreviewSource()).toBeNull();
  });
});
