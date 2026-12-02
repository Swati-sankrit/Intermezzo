/**
 * From the haunt-safety-reviewer custom agent: the camera dot must stay at full opacity while the top
 * bar fades. jsdom does not apply imported CSS, so this reads the stylesheet rules. Opacity multiplies
 * down the tree, so the check is that no fading rule hits the .haunt-control container or the dot.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/ui/ReaderView.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Selectors of every top-level rule that sets a dimmed opacity (below 1). */
function fadingSelectors(): string[] {
  const out: string[] = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const op = /opacity:\s*([\d.]+)/.exec(m[2]);
    if (op !== null && Number(op[1]) < 1) out.push(...m[1].split(',').map((s) => s.trim()));
  }
  return out;
}

describe('camera dot while the top bar fades', () => {
  const selectors = fadingSelectors();

  it('fades the bar controls, including the label, select and chevron of the Haunt and Camera selects', () => {
    expect(selectors).toContain('.reader__bar .haunt-control .top-bar-select__label');
    expect(selectors).toContain('.reader__bar .haunt-control .top-bar-select__select');
    expect(selectors).toContain('.reader__bar .haunt-control .top-bar-select__chevron');
  });

  it('never fades the .haunt-control container or the dot, which would dim the dot', () => {
    expect(selectors).toContain('.reader__bar > *:not(.haunt-control)');
    for (const s of selectors) {
      expect(s).not.toMatch(/\.top-bar-select__dot/);
      expect(s).not.toMatch(/\.haunt-control$/);
      expect(s).not.toMatch(/\.top-bar-select(__box)?$/);
    }
  });

  it('leaves no dead .camera-indicator rule', () => {
    expect(css).not.toContain('camera-indicator');
  });
});
