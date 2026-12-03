# Design: The Watcher

## Pure logic (`src/haunts/engine/ghost/ladder.ts`, no DOM, clock or random)

```ts
interface LadderState { step: number }                      // 0..maxStep(mode)
maxStep(mode): number                                       // gentle 0, others 4
onDistraction(state, mode): LadderState                     // +1, clamped
onFocusReward(state, mode): { state; rewarded: boolean }    // -1 if step > 0
clampToMode(state, mode): LadderState
focusRewardMs(demo): number                                 // 60000 or 15000
rungFor(mode, step, { behindYou: boolean, name: string|null }): Rung
interface Rung {
  darken: boolean; bleed: 'none'|'full'|'quick'; distortion: boolean;
  behindYou: boolean; closeUp: 'none'|'normal'|'longest'; jumpSound: boolean;
  line: string | null;
}
```

`rungFor` holds the table in requirements 2. Lines are constants; the name is inserted only for the Behind You lines.

## Planner

`ReturnInput` gains `rung: Rung`. `ReturnPlan` gains `rung: Rung` and `behindYou: { startMs, durationMs } | null`. The Jumpscare is planned only when `rung.closeUp !== 'none'` and the return qualifies; durations come from the mode table as now, with `longest` forcing Too Scary's longest and a combined Behind You plus close-up using 1400 + 1300 ms. The planner stays pure and total. Gentle returns the empty plan.

## Engine

- `engineLadder.ts`: keeps `LadderState`, counts a Distraction at `present` after `away >= 5000`, runs the focus timer on the engine scheduler (set at `present`, cleared at `away`), clamps on mode change, resets on `stop()`.
- Optional new wiring in `EngineWiringDeps`: `awareness?: { demo: boolean; behindYouEligible(): boolean; name(): string | null; onReward?(line): void }`. Defaults: no demo, never eligible, no name.
- The reward line is drawn through a side-region layer opened on the base gate port, not a Return_Moment.
- Gentle line: the candle haunt (level 1) adds the Gentle line on a margin layer while the candle is dimmed.

## Gate and effects

- `VisualLayer.setLine(text)`: a `<p class="haunt-margin-line">` in the layer. Style lives in `HauntStage.css`: Cormorant Garamond, `color: var(--text)`, `text-shadow` with a faint `--ink-red` glow plus a `--shadow` halo. New theme variable `--ink-red` in `theme.css`.
- `OverlayKind` gains `ink` and `edge`, with fade kinds mapped in `returnVisual.ts`.
- Return effects (one file each in `src/haunts/`, auto-discovered): `awareDarken.ts` (glow dim), `awareBleed.ts` (edge SVG gradients in `--ink-red`, centre clear), `awareDistort.ts` (edge bands with `feTurbulence` and `feDisplacementMap`; under reduced motion a plain fade), `awareLine.ts` (margin line). The existing `jumpscare.ts` and `ghostFigure.ts` are unchanged apart from reading the plan.
- Reduced motion: no displacement, no shake, fades of at least 500 ms (existing gate floors).

## Behind You

- `src/attention/preview.ts` exports a display-only handle: `isOn()`, and `draw(ctx, w, h)` that copies the current video frame into the caller's canvas, mirrored, and returns the normalised face box from the latest Face Landmarker result, or null. It reuses the existing stream and landmarker. It is the only place that reads the video element.
- `src/haunts/engine/ghost/behindYouSource.ts`: a module-level slot the UI fills with that handle (haunts never import `src/attention/`).
- `src/haunts/behindYou.ts`: return effect with `jumpSound`. Pure helpers in `ghost/cctv.ts` place and scale the ghost from the face box. The effect owns one `<canvas>` in a `ghost` overlay, redraws on the gate tick while visible, applies CSS grayscale, brightness and a film-grain SVG, draws the timestamp and caption, and on `end()` clears the canvas and drops the handle. It never calls `toDataURL`, `toBlob`, `captureStream` or `fetch`.
- Opt-in: `behindYouOptIn` in the haunt settings store (default false), switch in The Séance. Eligibility is computed by the UI wiring and passed to the engine.

## Tests

- Property (`ladder.prop.test.ts`): step within `[0, max]`; rises by at most one per distraction; drops by one after the focus reward; Gentle never escalates.
- Planner reference model (gd08, gd09) updated to the rung table.
- Examples: each mode's step 1, focus reward, Behind You never shown with opt-in off, in Gentle or with the camera off, canvas cleared, `?demo=1`, and a static scan of the feature's files for `toDataURL`, `toBlob`, `captureStream`, `fetch`.

## As built (differences from the plan above)
- `ReturnPlan` carries `rung` and `behindYou: { startMs, durationMs, caption }`. The planner builds the caption from the name, so the effect never sees the name.
- Behind You is two effects: `behindYou.ts` (the picture) and `behindYouSound.ts` (the Jump_Sound, only when Behind You has the moment to itself). The jump channel is then opened only when needed.
- Haunt files may not use `document` or import from `attention/`, so the canvas lives in the gate (`gate/cctvOverlay.ts`, reached through `ReturnVisualOut.createCctv`) and the camera reaches the haunts through a slot (`ghost/behindYouSource.ts`) that the UI fills from `attention/preview.ts`.
- The face box is computed in `detectorAdapter.ts` from the landmarks of the detection that already runs (four numbers kept, no landmarks), and mapped to the mirrored, cropped picture in `attention/previewGeometry.ts`.
- Margin lines: `VisualLayer.setLine`, in return overlays (`line` kind, above the other overlays) and in side layers (Gentle line, reward line). A side region under 160 px gets a band at the top edge instead.
- Colours of the ladder come from theme variables `--ink-red`, `--ink-glow` and `--bg-veil` in `theme.css`.
- The ladder step and the focus timer live in `engineLadder.ts`; the focus timer starts after the return is counted.
