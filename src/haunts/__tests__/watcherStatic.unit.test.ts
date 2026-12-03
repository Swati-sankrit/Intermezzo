// Feature: the-watcher. Static check: no file of the feature stores, encodes or sends a camera frame.
// Reads the real source files at test time. Comments are stripped first (strings are kept).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = resolve(__dirname, '../..');

/** Every file of the feature: the ladder, the margin lines and Behind You. */
const FEATURE_FILES = [
  'attention/preview.ts',
  'attention/previewGeometry.ts',
  'haunts/behindYou.ts',
  'haunts/behindYouSound.ts',
  'haunts/awareDarken.ts',
  'haunts/awareBleed.ts',
  'haunts/awareDistort.ts',
  'haunts/awareLine.ts',
  'haunts/engine/ghost/cctv.ts',
  'haunts/engine/ghost/behindYouSource.ts',
  'haunts/engine/ghost/ladder.ts',
  'haunts/engine/ghost/rungPlan.ts',
  'haunts/engine/engineLadder.ts',
  'haunts/engine/gate/cctvOverlay.ts',
  'haunts/engine/gate/marginLine.ts',
  'ui/rewardLine.ts',
  'ui/shell/SeanceBehindYou.tsx',
] as const;

/** Calls and APIs that would keep a frame, encode it, record it or send it anywhere. */
const FORBIDDEN: ReadonlyArray<{ label: string; re: RegExp }> = [
  { label: 'toDataURL', re: /\btoDataURL\b/ },
  { label: 'toBlob', re: /\btoBlob\b/ },
  { label: 'captureStream', re: /\bcaptureStream\b/ },
  { label: 'fetch', re: /\bfetch\b/ },
  { label: 'getImageData', re: /\bgetImageData\b/ },
  { label: 'createImageBitmap', re: /\bcreateImageBitmap\b/ },
  { label: 'convertToBlob', re: /\bconvertToBlob\b/ },
  { label: 'MediaRecorder', re: /\bMediaRecorder\b/ },
  { label: 'ImageCapture', re: /\bImageCapture\b/ },
  { label: 'getUserMedia', re: /\bgetUserMedia\b/ },
  { label: 'XMLHttpRequest', re: /\bXMLHttpRequest\b/ },
  { label: 'sendBeacon', re: /\bsendBeacon\b/ },
  { label: 'WebSocket', re: /\bWebSocket\b/ },
  { label: 'localStorage', re: /\blocalStorage\b/ },
  { label: 'sessionStorage', re: /\bsessionStorage\b/ },
  { label: 'indexedDB', re: /\bindexedDB\b/ },
  { label: 'FileReader', re: /\bFileReader\b/ },
  { label: 'URL.createObjectURL', re: /\bcreateObjectURL\b/ },
];

/** Removes // and block comments, keeping string and template contents. */
function stripComments(src: string): string {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (c === '/' && n === '/') {
      while (i < src.length && src[i] !== '\n') i++;
    } else if (c === '/' && n === '*') {
      const end = src.indexOf('*/', i + 2);
      i = end === -1 ? src.length : end + 2;
      out += ' ';
    } else if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < src.length && src[j] !== c) j += src[j] === '\\' ? 2 : 1;
      out += src.slice(i, j + 1);
      i = j + 1;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}
function problems(code: string): string[] {
  return FORBIDDEN.filter((f) => f.re.test(code)).map((f) => f.label);
}

describe('the scanner itself', () => {
  it('flags every forbidden call in a deliberately bad sample, and ignores comments and look-alikes', () => {
    const bad = FORBIDDEN.map((f) => `x.${f.label.replace('URL.', '')}();`).join('\n');
    expect(problems(bad).sort()).toEqual(FORBIDDEN.map((f) => f.label).sort());
    const okSample = '// canvas.toDataURL() and fetch(url)\n/* captureStream */ const toBlobs = 1; const prefetch = 2;';
    expect(problems(stripComments(okSample))).toEqual([]);
    expect(problems(stripComments('const s = "fetch";'))).toEqual(['fetch']); // strings are kept, so a string call is still found
  });
});

describe('the feature files', () => {
  const sources = FEATURE_FILES.map((f) => ({ f, code: stripComments(readFileSync(resolve(SRC, f), 'utf8')) }));
  it('are all found and are real code (not an empty scan)', () => {
    expect(sources).toHaveLength(FEATURE_FILES.length);
    for (const { f, code } of sources) expect(code.trim().length, f).toBeGreaterThan(100);
  });
  it('never call toDataURL, toBlob, captureStream or fetch, and never store, record or send an image', () => {
    const found = sources.flatMap(({ f, code }) => problems(code).map((p) => `${f}: ${p}`));
    expect(found).toEqual([]);
  });
  it('the only drawing of a camera frame is drawImage in preview.ts, and the only clearing is in cctvOverlay.ts', () => {
    const drawing = sources.filter((s) => /\bdrawImage\b/.test(s.code)).map((s) => s.f);
    expect(drawing).toEqual(['attention/preview.ts']);
    const clearing = sources.filter((s) => /\bclearRect\b/.test(s.code)).map((s) => s.f);
    expect(clearing).toEqual(['haunts/engine/gate/cctvOverlay.ts']);
  });
  it('the picture\'s canvas is cleared and shrunk to nothing when it ends', () => {
    const code = sources.find((s) => s.f === 'haunts/engine/gate/cctvOverlay.ts')?.code ?? '';
    expect(code).toMatch(/clearRect\(0, 0, canvas\.width, canvas\.height\)/);
    expect(code).toMatch(/canvas\.width = 0/);
    expect(code).toMatch(/canvas\.height = 0/);
  });
  it('the ghost picture comes from assetUrl, not from a typed path or address', () => {
    const code = sources.find((s) => s.f === 'haunts/engine/gate/cctvOverlay.ts')?.code ?? '';
    expect(code).toMatch(/assetUrl\('ghost', 'ghost-standing\.png'\)/);
    expect(code).not.toMatch(/https?:\/\//);
  });
});

describe('the camera indicator stays visible', () => {
  it('the haunt stage sits below the reader bar that holds the camera dot', () => {
    const stage = readFileSync(resolve(SRC, 'ui/HauntStage.css'), 'utf8');
    const bar = readFileSync(resolve(SRC, 'ui/ReaderView.css'), 'utf8');
    const stageZ = /\.haunt-stage\s*{[^}]*z-index:\s*(\d+)/.exec(stage);
    const barZ = /\.reader__bar\s*{[^}]*z-index:\s*(\d+)/.exec(bar);
    expect(stageZ).not.toBeNull();
    expect(barZ).not.toBeNull();
    expect(Number(barZ?.[1])).toBeGreaterThan(Number(stageZ?.[1]));
  });
  it('no Behind You rule dims or hides the top bar', () => {
    const stage = readFileSync(resolve(SRC, 'ui/HauntStage.css'), 'utf8');
    expect(stage).not.toMatch(/\.reader__bar|\.haunt-control|top-bar-select/);
  });
});

describe('the blood font is bundled, not linked', () => {
  const read = (p: string): string => readFileSync(resolve(SRC, '..', p), 'utf8');
  it('@fontsource/nosifer is a dependency, imported at the Latin 400 weight, with an OFL licence', () => {
    expect(read('package.json')).toMatch(/"@fontsource\/nosifer":/);
    expect(read('src/main.tsx')).toMatch(/import '@fontsource\/nosifer\/latin-400\.css'/);
    expect(read('node_modules/@fontsource/nosifer/package.json')).toMatch(/"license":\s*"OFL-1\.1"/);
    expect(read('README.md')).toMatch(/@fontsource\/nosifer \| Nosifer .*OFL-1\.1/);
  });
  it('no page or stylesheet loads a font from a third-party server', () => {
    for (const f of ['index.html', 'src/index.css', 'src/ui/HauntStage.css', 'src/ui/theme.css', 'src/main.tsx']) {
      expect(read(f), f).not.toMatch(/fonts\.googleapis|fonts\.gstatic|use\.typekit|cdn\./i);
    }
  });
});
