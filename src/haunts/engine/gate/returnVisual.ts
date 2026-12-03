/**
 * Visual side of a ReturnPort: full-viewport overlays that may cover the Reading_Column.
 * They exist only inside a Return_Moment (the gate hands this out through `openReturn` only).
 * Overlays are `div`s inside the stage root. The adapter writes layout and opacity, never
 * `color` or `background-color`; any colour comes from the haunt's SVG (theme variables).
 * No movement and no sweep, so an overlay cannot flash. Fade-ins use `planOverlayFade`, which
 * applies the reduced-motion floors.
 */
import type { GlitchSpec, OverlayKind, ReturnVisualOut } from '../returnTypes';
import type { VisualLayer, VisualOut } from '../types';
import { planOverlayFade, planShake, shakeOffset, SHAKE_STEP_MS, type FadeKind } from './returnRules';
import type { TickScheduler } from './tickHost';
import { buildGhostPicture } from './ghostPicture';
import { overlayZoom } from '../ghost/imageFit';
import { parseSvgMarkup } from './svgMarkup';
import { createLineElement, planLineSpot, regionWidths } from './marginLine';
import { createCctv } from './cctvOverlay';

export interface ReturnVisualDeps {
  readonly root: HTMLElement;
  readonly scheduler: TickScheduler;
  /** The reader page element the shake moves (not `body`, so fixed overlays and dialogs stay put). */
  page?(): HTMLElement | null;
  reduced(): boolean;
  warn(msg: string): void;
}

export interface ReturnVisual {
  readonly visual: ReturnVisualOut;
  /** Overlays fade to 0 over `ms` and ignore further requests. They stay in the DOM until `removeAll`. */
  fadeAndRemove(ms: number): void;
  /** Fades the overlays that exist to 0 over `ms`. New overlays are still allowed; `removeAll` ends them. */
  fadeOut(ms: number): void;
  /** Removes every overlay now and refuses new ones. Safe to call twice. */
  removeAll(): void;
}

const FADE_KIND: Readonly<Record<OverlayKind, FadeKind>> = {
  ghost: 'ghost',
  jumpscare: 'jumpscare',
  'card-hand': 'card',
  glitch: 'glitch',
  ink: 'ink',
  edge: 'edge',
  line: 'line',
  cctv: 'cctv',
};

function unit(n: number): number {
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
}

const NOOP_LAYER: VisualLayer = {
  setMarkup: () => {},
  setImage: () => {},
  setOpacity: () => {},
  setSweep: () => {},
  setLabel: () => {},
  setLine: () => {},
  remove: () => {},
};

interface OverlayRecord {
  readonly layer: VisualLayer;
  /** The overlay's element. Only `createCctv` adds children to it. */
  readonly el: HTMLElement;
  fade(ms: number): void;
  destroy(): void;
}

function createOverlay(kind: OverlayKind, deps: ReturnVisualDeps, isEnded: () => boolean): OverlayRecord {
  const { root } = deps;
  const doc = root.ownerDocument;
  const el = doc.createElement('div');
  el.className = 'haunt-overlay';
  el.setAttribute('data-overlay-kind', kind);
  el.setAttribute('aria-hidden', 'true');
  for (const [name, value] of [
    ['position', 'absolute'], ['inset', '0'], ['overflow', 'hidden'], ['pointer-events', 'none'], ['opacity', '0'],
    ['transition-property', 'opacity'], ['transition-timing-function', 'linear'],
  ] as const) {
    el.style.setProperty(name, value);
  }
  root.appendChild(el);
  let removed = false;

  const layer: VisualLayer = {
    setMarkup(svg) {
      if (removed || isEnded()) return;
      const parsed = parseSvgMarkup(svg, doc);
      el.replaceChildren();
      if (parsed === null) deps.warn('return overlay markup rejected: not usable SVG');
      else el.appendChild(parsed);
    },
    setImage(name, fit) {
      if (removed || isEnded()) return;
      el.replaceChildren();
      const r = root.getBoundingClientRect();
      const pic = buildGhostPicture(doc, name, fit, { width: r.width, height: r.height }, 'center', overlayZoom(fit.zoom));
      if (pic !== null) el.appendChild(pic);
    },
    setOpacity(next, fadeMs) {
      if (removed || isEnded()) return;
      el.style.transitionDuration = `${planOverlayFade(FADE_KIND[kind], fadeMs, deps.reduced())}ms`;
      el.style.opacity = String(unit(next));
    },
    setLine(text) {
      if (removed || isEnded()) return;
      // A band at the top edge, or beside the column when a side region has room. Never over the column.
      const w = regionWidths(root);
      const spot = planLineSpot(w.left, w.right);
      const p = createLineElement(doc, text, spot !== 'band');
      if (spot !== 'band') {
        // Beside the column: the same left edge and width as the side region it sits in.
        p.setAttribute('data-spot', spot);
        const region = root.querySelectorAll<HTMLElement>('.haunt-stage__region')[spot === 'left' ? 0 : 1];
        const r = region?.getBoundingClientRect();
        if (r !== undefined) {
          p.style.left = `${r.left - root.getBoundingClientRect().left}px`;
          p.style.width = `${r.width}px`;
        }
      }
      el.replaceChildren(p);
    },
    setSweep: () => {}, // Overlays never move: a sweep request is ignored.
    setLabel(text) {
      if (removed || isEnded()) return;
      const label = typeof text === 'string' ? text.trim() : '';
      if (label === '') {
        el.removeAttribute('role');
        el.removeAttribute('aria-label');
        el.setAttribute('aria-hidden', 'true');
        return;
      }
      el.removeAttribute('aria-hidden');
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', label);
    },
    remove: () => destroy(),
  };

  function destroy(): void {
    if (removed) return;
    removed = true;
    el.remove();
  }

  return {
    layer,
    el,
    fade(ms) {
      if (removed) return;
      el.style.transitionDuration = `${Math.max(0, ms)}ms`;
      el.style.opacity = '0';
    },
    destroy,
  };
}

export function createReturnVisual(base: VisualOut, deps: ReturnVisualDeps): ReturnVisual {
  const overlays = new Set<OverlayRecord>();
  let ended = false;
  let shaken = false;
  let stopShake: (() => void) | null = null;

  /** One shake per port: a decaying translate on the page, set step by step on the gate's scheduler. */
  function shake(requestedMs: number): void {
    const plan = planShake(requestedMs, deps.reduced());
    const page = deps.page?.() ?? null;
    if (ended || shaken || plan === null || page === null) return;
    shaken = true;
    const before = page.style.transform;
    let timer: unknown = null;
    let step = 0;
    const stop = (): void => {
      if (stopShake === null) return;
      stopShake = null;
      if (timer !== null) deps.scheduler.clearTimeout(timer);
      page.style.transform = before;
    };
    stopShake = stop;
    const tick = (): void => {
      step += 1;
      const elapsed = step * SHAKE_STEP_MS;
      if (elapsed >= plan.durationMs) return stop();
      const { x, y } = shakeOffset(plan, elapsed);
      page.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
      timer = deps.scheduler.setTimeout(tick, SHAKE_STEP_MS);
    };
    tick();
  }

  const visual: ReturnVisualOut = {
    glow: base.glow,
    createLayer: (side) => base.createLayer(side),
    createOverlay(kind) {
      if (ended) return NOOP_LAYER;
      const rec = createOverlay(kind, deps, () => ended);
      overlays.add(rec);
      return rec.layer;
    },
    // Real Glitch effect: task 8.3. Until then the gate grants no flickers, so nothing flashes.
    runGlitch: (_spec: GlitchSpec) => ({ grantedFlickers: 0 }),
    createCctv(spec) {
      if (ended) return { remove: () => undefined };
      const rec = createOverlay('cctv', deps, () => ended);
      const fadeMs = (): number => planOverlayFade('cctv', 300, deps.reduced());
      const cctv = createCctv(
        { doc: deps.root.ownerDocument, parent: rec.el, scheduler: deps.scheduler, fadeOutMs: fadeMs, warn: deps.warn },
        spec,
      );
      // `removeAll` and `destroy` clear the canvas at once; `fade` stops drawing first.
      overlays.add({
        layer: rec.layer,
        el: rec.el,
        fade(ms) {
          cctv.finish();
          rec.fade(ms);
        },
        destroy() {
          cctv.destroy();
          rec.destroy();
        },
      });
      rec.layer.setOpacity(1, 300);
      return cctv.handle;
    },
    shake: (spec) => shake(spec.durationMs),
  };

  return {
    visual,
    fadeAndRemove(ms) {
      ended = true;
      stopShake?.();
      for (const o of overlays) o.fade(ms);
    },
    fadeOut(ms) {
      stopShake?.();
      for (const o of overlays) o.fade(ms);
    },
    removeAll() {
      ended = true;
      stopShake?.();
      for (const o of overlays) o.destroy();
      overlays.clear();
    },
  };
}
