// Feature: the-watcher, Behind You. The picture itself: drawn only while visible, cleared when it ends.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clockText, createCctv, FRAME_MS } from '../gate/cctvOverlay';
import type { FaceBox, PreviewSource } from '../ghost/cctv';
import { createFakeTime } from './fakes';

/** A canvas whose 2D context only records what it is asked to do. */
let log: string[] = [];
const realGetContext = HTMLCanvasElement.prototype.getContext;
beforeEach(() => {
  log = [];
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    return { clearRect: (...a: number[]) => log.push(`clear:${a.join(',')}`) } as unknown as CanvasRenderingContext2D;
  } as unknown as typeof realGetContext;
});
afterEach(() => {
  HTMLCanvasElement.prototype.getContext = realGetContext;
  document.body.innerHTML = '';
});

function rig(over: { box?: FaceBox | null; throwAt?: number } = {}) {
  const { scheduler } = createFakeTime(0);
  const parent = document.createElement('div');
  document.body.append(parent);
  const warnings: string[] = [];
  let frames = 0;
  const source: PreviewSource = {
    isOn: () => true,
    draw(canvas) {
      frames += 1;
      if (over.throwAt !== undefined && frames === over.throwAt) throw new Error('boom');
      log.push(`draw:${canvas.width}x${canvas.height}`);
      return over.box === undefined ? { x: 0.2, y: 0.3, width: 0.2, height: 0.3 } : over.box;
    },
  };
  const cctv = createCctv(
    { doc: document, parent, scheduler, fadeOutMs: () => 300, now: () => new Date(2026, 0, 2, 3, 4, 5), warn: (m) => warnings.push(m) },
    { source, caption: 'Ada… don\'t turn around.', durationMs: 2500 },
  );
  const q = <T extends Element>(sel: string): T => parent.querySelector(sel) as T;
  return { cctv, parent, scheduler, warnings, frames: () => frames, q };
}

describe('the picture', () => {
  it('draws at once and then every frame time, and puts the ghost beside the face on the side with room', () => {
    const r = rig();
    expect(r.frames()).toBe(1);
    r.scheduler.advance(FRAME_MS * 3);
    expect(r.frames()).toBe(4);
    const ghost = r.q<HTMLElement>('.haunt-cctv__ghost');
    expect(parseFloat(ghost.style.left)).toBeGreaterThan(40); // the face is on the left, so the ghost is on the right
    expect(Number(ghost.style.opacity)).toBeLessThan(1);
    expect(Number(ghost.style.opacity)).toBeGreaterThan(0);
  });
  it('shows the caption as plain text, a faint timestamp, and a ghost image from the app\'s own origin', () => {
    const r = rig();
    expect(r.q('.haunt-cctv__caption').textContent).toBe("Ada… don't turn around.");
    const cap = r.q<HTMLElement>('.haunt-cctv__caption');
    expect(cap.classList.contains('haunt-blood')).toBe(true); // the Behind You caption is blood text
    expect(cap.querySelectorAll('.haunt-blood__drip').length).toBeGreaterThanOrEqual(3);
    expect(cap.style.getPropertyValue('--blood-ms')).toBe('2500ms'); // as long as the picture
    expect(parseFloat(cap.style.fontSize)).toBeLessThanOrEqual(56);
    expect(r.q('.haunt-cctv__time').textContent).toBe('CAM 01  03:04:05');
    expect(clockText(new Date(2026, 5, 6, 23, 9, 7))).toBe('CAM 01  23:09:07');
    const src = r.q<HTMLImageElement>('.haunt-cctv__ghost img').getAttribute('src');
    expect(src).toBe('/ghosts/ghost-standing.png');
  });
  it('treats caption text as text, never as markup', () => {
    const { scheduler } = createFakeTime(0);
    const parent = document.createElement('div');
    document.body.append(parent);
    createCctv(
      { doc: document, parent, scheduler, fadeOutMs: () => 0, warn: () => undefined },
      { source: { isOn: () => true, draw: () => null }, caption: '<img src=x onerror=alert(1)>', durationMs: 2500 },
    );
    expect(parent.querySelector('.haunt-cctv__caption img')).toBeNull();
    expect(parent.querySelector('.haunt-cctv__caption')?.textContent).toBe('<img src=x onerror=alert(1)>');
  });
  it('uses the default place for the ghost when no face was found', () => {
    const r = rig({ box: null });
    expect(r.q<HTMLElement>('.haunt-cctv__ghost').style.left).not.toBe('');
  });
});

describe('it ends cleanly', () => {
  it('finish stops drawing at once, fades, then clears the canvas, gives its bitmap back and leaves nothing', () => {
    const r = rig();
    r.scheduler.advance(FRAME_MS * 2);
    const drawn = r.frames();
    const canvas = r.q<HTMLCanvasElement>('canvas');
    const { width, height } = canvas;
    expect(width).toBeGreaterThan(0);
    r.cctv.handle.remove();
    r.scheduler.advance(FRAME_MS); // inside the 300 ms fade
    expect(r.frames()).toBe(drawn); // nothing is drawn once it is ending
    expect(r.q('.haunt-cctv')).not.toBeNull(); // still fading
    expect(log.some((l) => l.startsWith('clear:'))).toBe(false);
    r.scheduler.advance(300);
    expect(log).toContain(`clear:0,0,${width},${height}`);
    expect(canvas.width).toBe(0);
    expect(canvas.height).toBe(0);
    expect(r.parent.querySelector('.haunt-cctv')).toBeNull();
  });
  it('destroy clears and removes at once, mid-picture, and nothing is drawn afterwards', () => {
    const r = rig();
    r.scheduler.advance(FRAME_MS);
    const canvas = r.q<HTMLCanvasElement>('canvas');
    r.cctv.destroy();
    expect(log.filter((l) => l.startsWith('clear:'))).toHaveLength(1);
    expect(canvas.width).toBe(0);
    expect(r.parent.querySelector('.haunt-cctv')).toBeNull();
    const drawn = r.frames();
    r.scheduler.advance(5000);
    expect(r.frames()).toBe(drawn);
    r.cctv.destroy(); // safe twice
    expect(log.filter((l) => l.startsWith('clear:'))).toHaveLength(1);
  });
  it('finish and then destroy (the moment ends first) clear once', () => {
    const r = rig();
    r.cctv.handle.remove();
    r.cctv.destroy();
    expect(log.filter((l) => l.startsWith('clear:'))).toHaveLength(1);
    r.scheduler.advance(1000);
    expect(log.filter((l) => l.startsWith('clear:'))).toHaveLength(1);
  });
  it('a frame that fails ends the drawing, says so once, and the picture still ends cleanly', () => {
    const r = rig({ throwAt: 3 });
    r.scheduler.advance(FRAME_MS * 10);
    expect(r.frames()).toBe(3);
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toContain('boom');
    r.cctv.destroy();
    expect(r.parent.querySelector('.haunt-cctv')).toBeNull();
  });
});
