# Implementation Plan: Ghost Dread

## Overview

Implement ghost-dread in TypeScript, as an extension of the haunt feature in `src/haunts/engine/`. The design is already in TypeScript, so no language question applies. No new dependency is added (Vite, React, Vitest, fast-check and jsdom are already in `package.json`).

Delivery order, as the user required:

1. **Phase A (tasks 1 to 7): one flow end to end.** The Ghost while away, the Return_Moment and one Jumpscare, wired into the reading view and covered by an integration test. Checkpoint A closes it.
2. **Phase B (tasks 8 to 13): Glitch, Evidence_Message, Spoiler_Threat and the three Haunt_Modes in the UI.** Checkpoint B closes it.
3. **Phase C (task 14): Taunts (requirement 12).** Optional, built last.

Notes on ordering:

- The `HauntMode` type, the settings migration and the `mode` parameter of Level_Logic are small prerequisites of every Ghost rule (Gentle must show no Ghost). They are built in task 1, inside phase A. The mode choice in the Safety_Notice and Haunt_Control is built in phase B (task 11). Until then, `HauntControl` keeps one toggle that maps to Gentle or Classic.
- `planReturn` is written once in task 4 with the Ghost, False_Calm and Jumpscare, and extended in tasks 8.5, 9.3 and 10.6. Each extension updates its property tests.
- The fixed Evidence_Message list lives in `ghost/fixedMessages.ts`, built in phase B, so evidence works without the optional Taunt_Builder. `taunts.ts` re-exports it, as the design lists `FIXED_MESSAGES` there.
- The haunt-feature amendment (requirement 13) is task 1.1. It also removes the unbuilt shadow task from the haunt-feature task list.

Testing rules that apply to every task (workspace testing rule): no fake tests, no weakened assertions, no mocking the function under test. If a test fails and the cause is unclear, stop and report it. Property tests are required tasks (not optional), run at least 100 cases (500 for Properties 12, 23 and 28), and carry the comment `// Feature: ghost-dread, Property N: <title>`. Pure-logic tests live in `src/haunts/engine/ghost/__tests__/` as `<area>.gdNN.prop.test.ts`. Gate and engine tests live in `src/haunts/engine/__tests__/` with the same suffix. Before using any Web Audio or other API, confirm it in current documentation (Context7 or MDN). After each group, report the properties added, the cases run and any counterexample in `docs/BUILD_LOG.md`.

## Tasks

- [x] 1. Foundation: spec amendment, modes, settings migration, types, registry
  - [x] 1.1 Amend the haunt-feature spec
    - Edit `.kiro/specs/haunt-feature/requirements.md`, `design.md` and `tasks.md` as in the design table "Amendments to the haunt-feature spec": ambient fade within 800 ms and the Ghost may stay for the Return_Moment (13.1); the Ghost replaces the shadow haunt, remove task 9 and every `shadow.ts` mention (13.2); Return_Moment effects may cover the column and the column is identical within 100 ms after (13.3); `Gentle_Mode` becomes the Gentle value of a three-valued Haunt_Mode (13.4); the Safety_Notice describes ghosts and glitching, not a shadow (13.5)
    - Run `validate_spec_format` on each edited document
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5_

  - [x] 1.2 Create the mode and contract types
    - `src/haunts/engine/ghost/mode.ts`: `HauntMode`, `HAUNT_MODES`, `DEFAULT_MODE`, `resolveMode`
    - `engine/types.ts`: add `StartInfo`, optional `role`, `modes`, `minLevel` on `Haunt`, `AudioOut.onTick`, `VisualLayer.setLabel`, and the optional fourth `start` argument; `Gate` gains `beginReturnMoment`, `endReturnMoment`, `openReturn`
    - `engine/returnTypes.ts`: `ReturnPlan`, `ReturnEffect`, `ReturnPort`, `ReturnVisualOut`, `OverlayKind`, `GlitchSpec`, `ReadingContext`, `EvidenceHost`, `SpoilerHost`
    - Types only, no DOM, audio, timer or camera access; each file under 200 lines
    - _Requirements: 8.1, 8.2, 8.12, 11.1, 13.6_

  - [x] 1.3 Implement the settings migration in `engine/settings.ts`
    - Replace `gentle` with `mode: HauntMode`; add `headphonesTipSeen`; new keys `rod_haunt_mode` and `rod_headphones_tip_seen`; `rod_haunt_gentle` is read only
    - `parseSettings` uses `resolveMode` (valid mode wins, invalid string gives Classic, missing mode migrates from the legacy flag `'true'` to Gentle and `'false'` to Classic, anything else Classic); `serializeSettings` writes the new keys; `set()` returns `false` when any write failed
    - _Requirements: 8.2, 8.5, 8.6, 8.7, 8.8, 8.9, 10.5_

  - [x] 1.4 Write property test for mode resolution and settings round trip
    - File: `src/haunts/engine/__tests__/settings.gd01.prop.test.ts` (replaces the `gentle` assertions of `settings.p16`)
    - **Property 1: Haunt mode resolution and settings round trip**
    - **Validates: Requirements 8.2, 8.7, 8.8, 8.9, 10.5**

  - [x] 1.5 Change Level_Logic from `gentle` to `mode`
    - `engine/levelLogic.ts`: `LevelInput.gentle` becomes `mode: HauntMode`; Gentle gives level at most 1 and no companion; Classic and Nightmare give the previous output
    - _Requirements: 8.12_

  - [x] 1.6 Write property test for Level_Logic with modes and update existing level tests
    - File: `src/haunts/engine/__tests__/levelLogic.gd02.prop.test.ts`
    - Move `levelLogic.p01` to `p08` and `plan`-independent tests to the `mode` input with the same assertions
    - **Property 2: Level_Logic with modes**
    - **Validates: Requirements 8.12**

  - [x] 1.7 Migrate every consumer of `gentle`
    - `engine.ts`, `HauntLayer.tsx`, `HauntControl.tsx` (one toggle mapped to Gentle or Classic until task 11), `useHauntSettings`, the fakes in `engine/__tests__/fakes.ts` (add `reading`, `evidence`, `spoiler` fakes) and `engine.p20`, `reducedMotion.p15`, `gateCap.p14` and `colorRule` tests
    - Run the TypeScript compiler; the removed `gentle` field makes every use a compile error
    - _Requirements: 8.4, 8.5, 8.12_

  - [x] 1.8 Extend the registry for roles, modes and return effects
    - `engine/registry.ts`: classify Haunt, ReturnEffect or both; validate optional `role`, `modes`, `minLevel`, `jumpSound`; add `loadRegistry(warn)` returning `{ haunts, effects }`; keep `loadHaunts` and the glob unchanged
    - _Requirements: 1.14, 13.6_

  - [x] 1.9 Write property test for the registry and extend the static scan
    - File: `src/haunts/engine/__tests__/registry.gd22.prop.test.ts`
    - Extend `staticScan.unit.test.ts`: allow the import prefix `./engine/ghost/`, scan every file in `engine/ghost/` with the pure-logic rules (no `document`, `window`, `Date`, `performance`, `setTimeout`, `Math.random`, `fetch`, `XMLHttpRequest`), and keep `.destination` limited to `audioAdapter.ts` and `audioGraph.ts`
    - **Property 22: The registry accepts the extended contract and still rejects bad files**
    - **Validates: Requirements 1.14**

  - [x] 1.10 Create the ghost generators
    - `src/haunts/engine/ghost/__tests__/arbitraries.ts`: unit fractions built from `fc.integer({ min: 0, max: 999_999 })`, `ReturnRolls`, `ReturnInput` per mode (with `awayMs` at 0, 9999, 10000, 20000, 20001, 59999, 60000 and very large), paragraphs of 0 to 40 words with irregular whitespace, message pools including messages longer than the paragraph, chapter sentence lists, look-away and chapter scripts
    - _Requirements: 11.1_

- [x] 2. Ghost pure helpers (Ghost_Distance, art, spatial specs, pulses)
  - [x] 2.1 Implement `ghost/ghostDistance.ts` and `engine/awayCounter.ts`
    - `ghostDistance(count)` returns an integer 0 to 4, `min(count, 4)` for counts of 0 or more, 0 for `NaN` and negatives; `startLookAway(counter, chapterKey)` resets on a new chapter key, and `onChapterChange(counter, chapterKey)` resets on any change of key
    - _Requirements: 2.3, 2.4, 2.5, 11.15_

  - [x] 2.2 Write property tests for Ghost_Distance and the away counter
    - Files: `ghost/__tests__/ghostDistance.gd03.prop.test.ts`, `awayCounter.gd04.prop.test.ts`
    - **Property 3: Ghost_Distance is bounded and non-decreasing**
    - **Property 4: Look-away counter follows the chapter**
    - **Validates: Requirements 2.3, 2.4, 2.5, 11.15**

  - [x] 2.3 Implement `ghost/ghostArt.ts`
    - `ghostArt(step)` returns SVG markup, `heightUnits` and `detailCount`, both strictly increasing with the step; faint eyes at constant opacity; colours only `var(--...)`; no `<image>`, no `href`, no animation. `ghostBox(step, region)` keeps the aspect ratio inside the region and returns `null` under 48 px wide
    - _Requirements: 2.1, 2.2, 2.6, 2.7, 2.8, 5.9_

  - [x] 2.4 Write property test for Ghost art
    - File: `ghost/__tests__/ghostArt.gd05.prop.test.ts`
    - **Property 5: Ghost art grows with the step and stays safe and inside its region**
    - **Validates: Requirements 2.2, 2.6, 2.7, 2.8, 5.9**

  - [x] 2.5 Implement `ghost/spatial.ts` and `ghost/pulses.ts`
    - `footstepSpec`, `breathingSpec`, `azimuthToPosition`, `buildPulseTrain` (linear attack of at least 20 ms, peak at most 1, seeded, no `Math.random`)
    - _Requirements: 1.1, 1.2, 1.9, 5.10_

  - [x] 2.6 Write property tests for spatial specs and pulses
    - Files: `ghost/__tests__/spatial.gd06.prop.test.ts`, `pulses.gd07.prop.test.ts`
    - **Property 6: Footstep and breathing specs**
    - **Property 7: Pulses have a slow enough attack and never exceed 1**
    - **Validates: Requirements 1.1, 1.2, 1.9, 5.10**

  - [x] 2.7 Report results in `docs/BUILD_LOG.md`
    - Append a section for tasks 1 and 2: properties 1 to 7 and 22, cases run per property, any counterexample with seed and shrunk input. If a property fails, stop and report it; never weaken the assertion
    - _Requirements: none (testing rule)_

- [x] 3. Safety_Gate extensions (panner, jump channel, port tick, Return_Moment state, overlays)
  - [x] 3.1 Confirm the audio APIs in current documentation
    - Use Context7 or MDN for `PannerNode` (`panningModel`, position `AudioParam`s, `setPosition` fallback), `AudioListener` (`positionX`, `forwardX`, `setPosition`, `setOrientation`) and default listener values, which the design marks as unconfirmed
    - Record findings and anything unconfirmed in `docs/BUILD_LOG.md`; do not use a method that cannot be confirmed
    - _Requirements: 1.5, 13.6_

  - [x] 3.2 Implement `gate/returnRules.ts`
    - `RETURN_MAX_MS`, `JUMP_ATTACK_MIN_MS`, `JUMP_ATTACK_REDUCED_MS`, `planJumpAttack`, `jumpHeadroom`, `FadeKind`, `planOverlayFade`; pure, non-finite input handled
    - _Requirements: 2.9, 5.10, 5.12, 9.7, 9.10_

  - [x] 3.3 Write property test for fade floors
    - File: `src/haunts/engine/__tests__/returnRules.gd26.prop.test.ts`
    - **Property 26: Fade floors under reduced motion**
    - **Validates: Requirements 2.9, 3.10, 5.12, 7.17, 9.10**

  - [x] 3.4 Add the spatial panner wrapper and the listener
    - `hauntAudio.ts`: `HauntSpatialPanner`, `createSpatialPanner`; `restrictedAudio.ts`: wrapper fixing HRTF, inverse distance, `refDistance` 0.5, omnidirectional cone, exposing only the three position params, with the `setPosition` shim when `positionX` is missing; `audioGraph.ts`: set the listener once; extend the fake `AudioContext` in `fakes.ts` to record panners and listener calls
    - _Requirements: 1.5, 1.6, 1.15, 13.6, 13.7_

  - [x] 3.5 Add the jump channel to the gain plan and audio adapter
    - `gainPlan.ts` rule 5: a jump channel rises with `planJumpAttack`, its target is `min(scaled target, jumpHeadroom)`, and other rises are held in that pass; `audioAdapter.ts` marks channels opened with `jumpSound`
    - _Requirements: 5.10, 9.4, 9.7_

  - [x] 3.6 Add `onTick` and `setLabel`
    - `gate.ts` and `audioAdapter.ts`: gate-owned `onTick(cb, periodMs)` on the injected scheduler (period at least 100 ms), cancelled on port close, fade-out and dispose; a throwing callback goes to `warn`. `visualAdapter.ts`: `setLabel` sets `role="img"` and `aria-label`; layers get `aria-hidden` unless labelled
    - _Requirements: 1.1, 2.12_

  - [x] 3.7 Implement the Return_Moment state, ReturnPort and overlays
    - `gate/gateReturn.ts`, `gate/returnVisual.ts` and `gate.ts` wiring: `beginReturnMoment` (3000 ms guard timer), `endReturnMoment(fadeMs)` (closes ports, removes overlays and jump channels within 100 ms, safe twice), `openReturn` returning `null` outside a Return_Moment, `createOverlay` for `'ghost'`, `'jumpscare'` and `'card-hand'`; keep every file under 200 lines
    - _Requirements: 3.2, 3.4, 5.11, 5.13, 9.7, 9.8_

  - [x] 3.8 Write property test for the cap with spatial layers and a jump channel
    - File: `src/haunts/engine/__tests__/gateCap.gd23.prop.test.ts` (500 cases)
    - Real gate and audio adapter against the fake `AudioContext`
    - **Property 23: Combined gain stays at or below the cap with spatial layers and a jump channel**
    - **Validates: Requirements 1.7, 1.8, 1.12, 1.16, 5.10, 9.4, 9.5, 9.6, 9.7, 13.7**

  - [x] 3.9 Write property test for return-only features
    - File: `src/haunts/engine/__tests__/gateReturn.gd24.prop.test.ts`
    - **Property 24: Return-only features exist only inside a Return_Moment**
    - **Validates: Requirements 5.11, 6.9, 9.7, 9.8**

  - [x] 3.10 Write unit tests for the gate extensions
    - File: `src/haunts/engine/__tests__/gateReturn.unit.test.ts`
    - Overlays are gone within 100 ms of `endReturnMoment`; the 3000 ms guard ends the state; a throwing `onTick` callback is reported and does not stop others; `setLabel` sets the label and unlabelled layers are `aria-hidden`; ticks stop at port close
    - _Requirements: 2.12, 3.2, 5.13, 9.8_

- [x] 4. Return_Planner for the Ghost and one Jumpscare
  - [x] 4.1 Implement `ghost/jumpscarePolicy.ts`
    - `allowed(mode, history)` (limit 1 in Classic, 2 in Nightmare over the last two outcomes) and `probability(mode)` (0.35 Classic, 0.6 Nightmare)
    - _Requirements: 5.5, 5.6, 5.7_

  - [x] 4.2 Implement `ghost/returnPlanner.ts` (Ghost, False_Calm, Jumpscare)
    - `planReturn`: Gentle gives `EMPTY_PLAN`; qualifying at 10 s; Jumpscare when qualifying, allowed and the roll is below the probability; False_Calm of 300 to 800 ms with roll below 0.75; Jumpscare of 700 to 1200 ms, `render: 'fade'` of 1000 to 1400 ms under reduced motion; ambient fade 300 ms with a Jumpscare and 600 ms without; `durationMs = min(3000, max(2000, end + 300))`; reduced-motion `fade` of at least 500 ms; inputs and rolls sanitised; glitch, evidence and spoiler are `null` for now (the Glitch added in 8.5 must start after the Jumpscare ends, so keep the Jumpscare end time (`startMs + durationMs`) available to the planner)
    - _Requirements: 3.2, 3.3, 3.10, 5.1, 5.2, 5.4, 5.7, 5.8, 5.12, 11.2, 11.3, 11.4, 11.5, 11.6, 11.9_

  - [x] 4.3 Write property test for plan bounds and determinism
    - File: `ghost/__tests__/planner.gd08.prop.test.ts`
    - **Property 8: Return plan bounds and determinism**
    - **Validates: Requirements 3.2, 3.3, 5.8, 11.2, 11.4, 11.9, 11.16**

  - [x] 4.4 Write property test for empty Gentle plans
    - File: `ghost/__tests__/planner.gd09.prop.test.ts`
    - **Property 9: Gentle plans are empty**
    - **Validates: Requirements 5.2, 11.5**

  - [x] 4.5 Write property test for reduced motion plans
    - File: `ghost/__tests__/planner.gd10.prop.test.ts`
    - **Property 10: Reduced motion plans have no Glitch and no close-up**
    - **Validates: Requirements 3.10, 5.12, 11.16**

  - [x] 4.6 Write property test that a Jumpscare needs a Qualifying_Return
    - File: `ghost/__tests__/planner.gd11.prop.test.ts`
    - **Property 11: A Jumpscare needs a Qualifying_Return**
    - **Validates: Requirements 5.1, 11.6**

  - [x] 4.7 Write property test for Jumpscare frequency
    - File: `ghost/__tests__/planner.gd12.prop.test.ts` (500 cases; feeds each outcome into the next history)
    - **Property 12: Jumpscare frequency over any three Qualifying_Returns**
    - **Validates: Requirements 5.4, 5.5, 5.6, 11.7, 11.8, 11.9**

  - [x] 4.8 Write property test that Nightmare scares at least as often as Classic
    - File: `ghost/__tests__/planner.gd13.prop.test.ts`
    - **Property 13: Nightmare is more likely to scare than Classic**
    - **Validates: Requirements 5.7**

- [x] 5. Haunt files, Return controller and engine wiring
  - [x] 5.1 Implement `src/haunts/footsteps.ts`
    - Layer, Classic and Nightmare, `minLevel` 1; looped footstep buffer from `buildPulseTrain`, filter, spatial panner (`createSpatialPanner()` may return `null`; on `null` fall back to stereo panner, then none); `onTick` every 500 ms schedules position ramps 1500 ms ahead; `setLevel` re-reads `footstepSpec`; `stop` disconnects every node. Imports only types, `noise` and `./engine/ghost/`
    - _Requirements: 1.1, 1.4, 1.5, 1.8, 1.13, 1.14, 1.15_

  - [x] 5.2 Implement `src/haunts/breathing.ts`
    - Layer, Classic and Nightmare, `minLevel` 1; alternates side each look-away, fixed position from `breathingSpec` on the spatial panner (`createSpatialPanner()` may return `null`; on `null` fall back to stereo panner, then none), slow breath pulses through a band-pass filter; no movement
    - _Requirements: 1.2, 1.4, 1.5, 1.13, 1.14, 1.15_

  - [x] 5.3 Implement `src/haunts/knock.ts`
    - Layer, Classic and Nightmare, `minLevel` 3; one knock buffer scheduled 0.35 s after `whenReady`, so it starts within 500 ms and after the 300 ms fade-in; plays once per `start`
    - _Requirements: 1.3, 1.9, 1.14_

  - [x] 5.4 Implement `src/haunts/ghostFigure.ts`
    - As a layer: draws `ghostArt(info.ghostStep)` in a side region inside `ghostBox`, calls `setLabel('A ghost stands nearby')`, draws nothing in Gentle or when `ghostBox` is `null`. As a return effect: `span(plan)`, `begin` draws a `'ghost'` overlay for `ghostLingerMs`, `end` removes it
    - _Requirements: 2.1, 2.2, 2.7, 2.9, 2.10, 2.11, 2.12, 2.13, 3.4, 3.5_

  - [x] 5.5 Implement `src/haunts/jumpscare.ts`
    - Return effect with `jumpSound: true`: `span(plan)` from `plan.jumpscare`; `begin` draws a `'jumpscare'` overlay using `ghostArt(4)` with no saturated red, builds a jump buffer with `buildPulseTrain` (`kind: 'jump'`), plays it once through the jump channel; plays no sound when sound is off or locked; `end` stops, disconnects and closes the channel
    - _Requirements: 5.9, 5.10, 5.12, 5.13, 5.14_

  - [x] 5.6 Write unit tests for the new haunt files
    - File: `src/haunts/__tests__/ghostHaunts.unit.test.ts`
    - Each file satisfies the `Haunt` or `ReturnEffect` type; every created node is disconnected and every layer removed on `stop` or `end`; every panner is HRTF and the wrapper exposes no `destination`; a throwing `createPanner` (`createSpatialPanner` returns `null`, the haunt falls back to the stereo panner, then none) or `createAudioContext` leaves the Ghost layer drawn and raises no error; Gentle adds no element; the knock starts one source at under 0.5 s; sound off gives the close-up without sound
    - _Requirements: 1.3, 1.5, 1.6, 1.11, 1.13, 1.15, 2.10, 2.11, 5.13, 5.14_

  - [x] 5.7 Implement `engine/returnMoment.ts` (Return controller)
    - `begin(args, retireAmbient)`: build the pool and input, `planReturn`, record history, call `retireAmbient(plan.ambientFadeMs)`, then `gate.beginReturnMoment()`, then schedule each effect whose `modes` allow the mode at its `span`, then schedule the end at `durationMs`; each effect call wrapped, throws sent to `warn`; `abort('away' | 'gentle' | 'stop')` runs synchronously (80 ms fade for `away`, 100 ms for `gentle`, within the 800 ms of Req 8.10); returns `null` in Gentle or when one is running
    - Evidence and spoiler calls are wired in tasks 9 and 10; the controller already accepts the hosts
    - _Requirements: 3.1, 3.3, 3.5, 3.6, 3.7, 3.9, 3.11, 5.3, 5.13, 8.10, 9.8_

  - [x] 5.8 Wire the engine
    - `engine/engineSelect.ts` (`selectByMode`, `layersToRun`); `engineRoster.ts` (`StartInfo` as fourth `start` argument, `retireAll(ms)`, `retireWhere`, a started layer is not restarted within a look-away); `engine.ts` (new deps `reading`, `evidence`, `spoiler`, `reducedMotion`; `startLookAway` on `away`, and `onChapterChange(counter, key)` whenever `reading.chapterKey()` changes, so a return to an earlier chapter resets Ghost_Distance; `begin` on `present` after a look-away with `recompute()` fallback; `abort('away')` on a new `away`; mode change handling; `stop` aborts everything). Keep each file under 200 lines
    - _Requirements: 1.3, 1.12, 1.14, 2.3, 2.4, 2.13, 3.1, 3.6, 3.7, 3.9, 3.11, 8.10, 9.9, 9.13, 9.15_

  - [x] 5.9 Write property test for engine behaviour over any script
    - File: `src/haunts/engine/__tests__/engine.gd28.prop.test.ts` (500 cases)
    - Real engine with fake lead haunts, fake layers (some `minLevel` 3, some limited to Classic and Nightmare), fake return effects, fake gate and fake scheduler; scripts of signals, clock steps, timer firings, mode changes, chapter changes, reduced-motion toggles and arming
    - **Property 28: The engine runs ghosts and returns inside their rules**
    - **Validates: Requirements 1.3, 1.14, 2.4, 2.13, 3.1, 3.5, 3.6, 3.7, 3.9, 3.11, 4.7, 5.3, 8.10, 9.8, 9.9, 9.13**

- [x] 6. Wire into the reading view and prove the flow end to end
  - [x] 6.1 Implement `src/ui/readingContext.ts`
    - `ReadingContext` from reader state: `chapterKey()`, `activeParagraph()`, `readSoFar()`, `spoilerSource()` returning `null` for now; a no-op `EvidenceHost` and `SpoilerHost` until tasks 9 and 10. Read-only over reader state
    - _Requirements: 2.4, 4.8, 7.16_

  - [x] 6.2 Wire `HauntLayer` and `HauntStage`
    - `HauntLayer`: use `loadRegistry`, pass `effects`, `reading`, `evidence`, `spoiler`, `reducedMotion` to the engine; `HauntStage.css`: ghost step styles, overlay layer styles, reduced-motion rules; `HauntStage` drops `aria-hidden` on its root and keeps it on glow elements. Components under 200 lines
    - _Requirements: 2.12, 9.2, 9.12_

  - [x] 6.3 Write the end-to-end integration test
    - File: `src/ui/__tests__/ghostFlow.integration.test.tsx` (jsdom, real engine, real gate, real haunts, fake signal source, fake clock)
    - Away: Ghost layer in a side region and outside the column box. Present after 12 s with Classic and a low jump roll: Return_Moment starts, Jumpscare overlay appears, and at 3000 ms no overlay, no Ghost element and no jump channel remain and the column text is unchanged. Gentle shows no Ghost. A new `away` during the Return_Moment ends it at once
    - _Requirements: 2.1, 2.2, 2.13, 3.1, 3.5, 3.7, 5.1, 5.13, 9.9_

  - [x] 6.4 Extend the existing property suites over the new haunts
    - `gateCap.p14` and `reducedMotion.p15` iterate the registry: confirm they now cover the layers and effects, and that with reduced motion no `is-guttering`, `is-sweeping` or `is-glitching` class is ever added and the Ghost and Jumpscare fade in at least 1000 ms
    - _Requirements: 1.7, 2.9, 5.12, 9.4, 9.10_

  - [x] 6.5 Report results in `docs/BUILD_LOG.md`
    - Append a section for tasks 3 to 6: properties 8 to 13, 23, 24, 26 and 28, cases run, any counterexample with seed and shrunk input, the API findings from 3.1, and a confirmation that adding the five new haunt files needed no further edit in the engine beyond the one-time contract reading
    - _Requirements: none (testing rule)_

- [ ] 7. Checkpoint A - Ghost, Return_Moment and Jumpscare work end to end
  - Run `npx vitest --run`, `npm run lint` and `npm run build`. Ensure all tests pass, ask the user if questions arise. Remind the user of the manual check: run `npm run dev`, look away with the camera off (switch tabs) and listen with headphones for footsteps, breathing and the knock; return after 12 s and check the Return_Moment and a Jumpscare (raise the roll through a temporary debug seed only in the local run, not in code).

- [ ] 8. Glitch at the return
  - [ ] 8.1 Add flash accounting
    - `gate/flashLedger.ts` (`countInWindow` over the last 1000 ms); `returnRules.ts`: `grantFlickers(wanted, continuousRate, recent, reduced)`
    - _Requirements: 6.3, 6.4, 6.5, 9.3_

  - [ ] 8.2 Write property test for flicker grants
    - File: `src/haunts/engine/__tests__/flicker.gd25.prop.test.ts`
    - **Property 25: Flicker grants keep the flash rate at or below 3 per second**
    - **Validates: Requirements 6.4, 6.5, 9.3**

  - [ ] 8.3 Implement `runGlitch` in the gate and its styles
    - `returnVisual.ts`: tear bands and colour shift over the page, text content never changed, flickers limited by `grantFlickers` and the ledger, removed within 100 ms of the end; `HauntStage.css`: `is-glitching` keyframes using theme variables, no saturated red, `animation: none` under reduced motion
    - _Requirements: 6.1, 6.4, 6.5, 6.6, 6.8, 6.9, 6.11, 9.12_

  - [ ] 8.4 Implement `src/haunts/glitch.ts`
    - Return effect: `span(plan)` from `plan.glitch` or `plan.fade`; `begin` calls `runGlitch` with the granted flickers; under reduced motion one `'glitch'` overlay opacity fade; `end` removes what it made
    - _Requirements: 6.1, 6.7, 6.10, 9.10_

  - [ ] 8.5 Extend `planReturn` with the Glitch
    - Length 300 to 800 ms, flickers 1 to 3; starts at 0 when no Jumpscare is planned, and starts after the Jumpscare ends (`jumpscare.startMs + jumpscare.durationMs`) when one is planned, so it never overlaps the False_Calm or the Jumpscare; dropped if it would not end within the 3000 ms Return_Moment; none under reduced motion (a `fade` of 600 ms instead, at the same start) and none in Gentle
    - _Requirements: 3.10, 6.1, 6.2, 6.3, 6.7, 6.10, 9.10, 11.16_

  - [ ] 8.6 Extend the property tests and write Glitch unit tests
    - Extend `planner.gd08` and `planner.gd10` with the Glitch clauses, including: with a Jumpscare the Glitch starts at or after the Jumpscare's end and never overlaps the False_Calm or the Jumpscare; without a Jumpscare it starts at 0; a Glitch that would not end by `durationMs` is absent; add `src/haunts/__tests__/glitch.unit.test.ts`: page text identical before and during, elements removed within 100 ms, no Glitch outside a Return_Moment, reduced motion adds no movement classes and grants 0 flickers
    - **Property 8: Return plan bounds and determinism (Glitch clauses)**
    - **Property 10: Reduced motion plans have no Glitch and no close-up (Glitch clauses)**
    - **Validates: Requirements 5.8, 6.1, 6.2, 6.3, 6.7, 6.8, 6.9, 6.10, 6.11, 11.16**

- [ ] 9. Evidence_Message
  - [ ] 9.1 Implement `ghost/evidence.ts` and `ghost/fixedMessages.ts`
    - `tokenize`, `wordCount`, `makePatch`, `applyPatch`, `revertPatch`; `FIXED_MESSAGES` of original messages of at most 6 words; a word is a maximal run of non-whitespace
    - _Requirements: 4.1, 4.2, 4.4, 4.5_

  - [ ] 9.2 Write property test for the evidence patch round trip
    - File: `ghost/__tests__/evidence.gd14.prop.test.ts`
    - **Property 14: Evidence patch round trip and preservation**
    - **Validates: Requirements 4.4, 4.5, 11.10**

  - [ ] 9.3 Extend `planReturn` with the Evidence_Message
    - With roll below 0.6, keep pool messages that fit the paragraph, choose one, choose the run start, start at 300 ms, last `min(1500, durationMs − 300)`; none when nothing fits or in Gentle; pool defaults to `FIXED_MESSAGES`
    - _Requirements: 4.1, 4.2, 4.3, 4.6, 4.12, 8.12_

  - [ ] 9.4 Write property test for evidence choice
    - File: `ghost/__tests__/evidence.gd15.prop.test.ts`; also extend `planner.gd08` with the 1500 ms and end-before-`durationMs` clauses
    - **Property 15: Evidence choice is valid**
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.6, 12.8**

  - [ ] 9.5 Implement the evidence display
    - `readingContext.ts`: `EvidenceHost` backed by display-only state; `ParagraphList.tsx`: render the shown copy in an `aria-hidden` span plus a visually hidden span holding the original; no colour change; a fade, not movement, under reduced motion; nothing written to reader state, stored text or progress; keep the component under 200 lines
    - _Requirements: 4.4, 4.8, 4.9, 4.10, 4.11_

  - [ ] 9.6 Write unit tests for the evidence display and controller
    - File: `src/ui/__tests__/evidence.unit.test.tsx`
    - Shown text replaces the run and screen readers keep the original; computed `color` unchanged; restored text equals the original at `durationMs` and at an early abort; reader-state spies never called; no Evidence_Message in Gentle
    - _Requirements: 4.5, 4.7, 4.8, 4.9, 4.11, 4.12_

- [ ] 10. Spoiler_Threat
  - [ ] 10.1 Implement `ghost/sentences.ts` and `ghost/legibility.ts`
    - `splitSentences`, `wordCount`; `legibility(mode, awayMs)` (Classic `0.69 * t`, Nightmare `t`, Gentle 0, with `t` clamped from 20 s to 60 s) and `blurPx`
    - _Requirements: 7.5, 7.6, 7.7, 7.8_

  - [ ] 10.2 Write property test for legibility
    - File: `ghost/__tests__/legibility.gd16.prop.test.ts`
    - **Property 16: Legibility is bounded and non-decreasing, and Classic never reveals**
    - **Validates: Requirements 7.5, 7.6, 7.7, 11.13, 11.14**

  - [ ] 10.3 Write property test for blur
    - File: `ghost/__tests__/legibility.gd17.prop.test.ts`
    - **Property 17: Blur never shrinks as legibility drops**
    - **Validates: Requirements 7.8**

  - [ ] 10.4 Implement `ghost/spoiler.ts`
    - `chooseSentence(final, others, roll)`: sentences of 5 to 25 words found in the final chapter and no other, or `null`
    - _Requirements: 7.2, 7.4, 11.11, 11.12_

  - [ ] 10.5 Extend `planReturn` with the Spoiler_Threat and test it
    - Only when not Gentle, `awayMs > 20000`, a source exists and a sentence passes; fields `sentence`, `legibility`, `blurPx`, `holdMs` (the Return_Moment) and `stayMs` 10000. File: `ghost/__tests__/spoiler.gd18.prop.test.ts`; extend `planner.gd08` so a plan without a spoiler is still valid
    - **Property 18: Spoiler sentence comes from the final chapter only**
    - **Validates: Requirements 7.1, 7.2, 7.3, 7.4, 11.11, 11.12**

  - [ ] 10.6 Implement `engine/spoilerController.ts` and `ghost/cardPlacement.ts`
    - `placeCard(viewport, column)`: `{ kind: 'beside', rect }` (right region first, then left, from `computeRegions`, no overlap with the column) when a free side region is at least 160 px wide, otherwise `{ kind: 'overlay' }`
    - `cardHiddenAt({ placement, returnMs, dismissAtMs })`: overlay hides at the earlier of dismissal and the end of the Return_Moment; beside hides at the earlier of dismissal and 10 000 ms after the Return_Moment ends
    - Controller: `show` (computes placement), `returnEnded` (beside: ghost leaves and the 10 s timer starts; overlay: hide now), `dismiss` (hide within 300 ms in both placements, also while the Ghost holds the card, cancel timer), `hide`
    - _Requirements: 7.10, 7.11, 7.12, 7.18_

  - [ ] 10.7 Write property test for card timeline and placement
    - File: `src/haunts/engine/__tests__/spoilerCard.gd27.prop.test.ts`
    - Cover both placements: `placeCard` returns `beside` (no overlap with the column) exactly when a free side region is at least 160 px wide, else `overlay`; `cardHiddenAt` follows the beside and overlay rules; dismissal at any time while shown, including during the Return_Moment, hides the card
    - **Property 27: Spoiler card timeline and placement**
    - **Validates: Requirements 7.1, 7.11, 7.12, 7.18**

  - [ ] 10.8 Implement `SpoilerCard` and the host
    - `src/ui/SpoilerCard.tsx` and CSS: renders from `placement`: `beside` sits beside the column and stays after the Return_Moment (up to 10 s); `overlay` (free space under 160 px) is drawn in the Return_Moment overlay layer, may cover the text, and is removed when the Return_Moment ends; dismiss button and Escape work in both; blurred sentence in `aria-hidden` and `user-select: none` while `legibility < 1`; `role="img"` with the label "A ghost holds a blurred sentence"; labelled Dismiss button with focus ring; Escape listener attached only while shown; never takes focus; 150 ms fade, 300 ms under reduced motion. `readingContext.ts`: `spoilerSource()` from the book's chapters (`null` for no structure, one chapter or the final chapter) and a `SpoilerHost`. Wire into `returnMoment.ts`. Local only, no network
    - _Requirements: 7.3, 7.9, 7.11, 7.12, 7.13, 7.14, 7.16, 7.17, 7.18_

  - [ ] 10.9 Add the Ghost holding the card
    - `ghostFigure.ts`: with a planned Spoiler_Threat draw a `'card-hand'` overlay beside the card for the Return_Moment, removed in `end()`
    - _Requirements: 7.10_

  - [ ] 10.10 Write unit tests for the card
    - File: `src/ui/__tests__/SpoilerCard.unit.test.tsx`
    - Dismiss with click, Enter, Space and Escape, in both placements and also while the Ghost holds the card; sentence absent from the accessibility tree while blurred; beside placement: card stays after the Return_Moment for 10 s then goes; overlay placement (free space under 160 px): card is shown only during the Return_Moment and is hidden when it ends; no card in a Gentle session, a one-chapter book or the final chapter; reading position, progress and pace spies never called
    - _Requirements: 7.3, 7.9, 7.11, 7.12, 7.13, 7.15, 7.16, 7.18_

- [ ] 11. Haunt modes in the UI
  - [ ] 11.1 Update `SafetyNotice`
    - Fieldset with three radios (Gentle, Classic, Nightmare), Classic preselected, descriptions of at most 120 characters as in the design; text names dimming light, ghosts, glitching of the page and quiet or sudden sound, no "shadow"; headphones tip only while `headphonesTipSeen` is false; "Begin reading" saves mode, `noticeSeen` and the tip flag and closes even if saving fails; `HauntLayer` shows a `NoticeBanner` when `set` returns `false`
    - _Requirements: 8.3, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8_

  - [ ] 11.2 Update `HauntControl`
    - Replace the temporary toggle with a "Haunt mode" fieldset of three radios only (the sound toggle moves to The Séance, see 24.1, which fully covers this sub-task); keyboard only, visible focus ring, current choice exposed to screen readers; applies within 200 ms through the store
    - _Requirements: 8.4, 8.5, 8.11, 8.13_

  - [ ] 11.3 Write component tests for the notice and the control
    - Files in `src/ui/__tests__/`: notice lists three modes with Classic preselected; every description is at most 120 characters; wording checks; tip shown and hidden by the flag; dismissal with a throwing `setItem` keeps the session and shows the banner; keyboard-only operation; control applies a change in the same tick and restores the saved mode on reload
    - _Requirements: 8.3, 8.4, 8.5, 8.6, 8.11, 10.1, 10.2, 10.3, 10.5, 10.6, 10.7_

  - [ ] 11.4 Extend Property 28 over evidence, spoiler and mode switches
    - Add evidence and spoiler hosts and mid-return mode changes to `engine.gd28` scripts; assert evidence is cleared, the card is hidden on a switch to Gentle, and a switch to Classic or Nightmare does not end a running Return_Moment early
    - **Property 28: The engine runs ghosts and returns inside their rules (with hosts)**
    - **Validates: Requirements 3.11, 4.7, 8.10**

- [ ] 12. Hardening checks and report for phase B
  - [ ] 12.1 Write the network and storage spy test
    - File: `src/haunts/engine/__tests__/networkGhost.unit.test.ts`
    - A full session with a Return_Moment, Jumpscare, Glitch, Evidence_Message and Spoiler_Threat never calls `fetch`, `XMLHttpRequest` or `navigator.sendBeacon`, and `localStorage.setItem` uses only documented keys
    - _Requirements: 7.14, 9.14, 12.12_

  - [ ] 12.2 Write the CSS and colour scan test
    - File: `src/ui/__tests__/HauntStage.ghost.css.unit.test.ts`
    - Glitch and overlay colours use `var(--...)` or `color-mix` over theme variables; no saturated red literal; reduced-motion rules set `animation: none` for glitch and tear
    - _Requirements: 6.6, 9.12_

  - [ ] 12.3 Update the colour-rule test
    - `colorRule.unit.test.ts`: run the new layers outside a Return_Moment and assert the column's computed colours are unchanged and every mutation lies inside the stage root; add a check that within 100 ms after a Return_Moment the column text and layout equal their state before
    - _Requirements: 9.11, 13.3_

  - [ ] 12.4 Report results in `docs/BUILD_LOG.md`
    - Append a section for tasks 8 to 12: properties 14 to 18, 25, 27 and 28 (extended), cases run, any counterexample with seed and shrunk input, and the manual checks still to do: spoiler blur strength at the card's font size with Classic legibility at its maximum of 0.69 (tune `MAX_BLUR_PX` if the sentence can be read), and the same card in the overlay placement on a narrow viewport (shown only during the Return_Moment, hidden when it ends), a watch of Glitch and Jumpscare with and without reduced motion, a keyboard-only pass through notice, reading, a return and the card
    - _Requirements: none (testing rule)_

- [ ] 13. Checkpoint B - Glitch, evidence, spoiler and modes complete
  - Run `npx vitest --run`, `npm run lint` and `npm run build`. Ensure all tests pass, ask the user if questions arise. The taunts layer follows and is optional.

- [ ] 14. Taunts (requirement 12, optional, built last)
  - [ ]* 14.1 Implement `ghost/commonWords.ts` and `ghost/taunts.ts`
    - `COMMON_WORDS`, `FIXED_MESSAGES` re-exported from `fixedMessages.ts`, `TAUNT_TEMPLATES` (at most 7 words), `NAME_FREE_TEMPLATES` (at most 8), `nameCandidates`, `fillTaunt` (braces removed from the name), `discardBadCached`, `buildTaunt`, `evidencePool`; no network access
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.9, 12.10, 12.11, 12.12, 12.14, 12.15_

  - [ ]* 14.2 Write property test for name candidates
    - File: `ghost/__tests__/taunts.gd19.prop.test.ts`
    - **Property 19: Name candidates are filtered and ordered**
    - **Validates: Requirements 12.1, 12.3, 12.4**

  - [ ]* 14.3 Write property test for the reading position boundary
    - File: `ghost/__tests__/taunts.gd20.prop.test.ts`
    - **Property 20: Name candidates come only from text before the position**
    - **Validates: Requirements 12.2, 12.13**

  - [ ]* 14.4 Write property test for well-formed taunts
    - File: `ghost/__tests__/taunts.gd21.prop.test.ts`
    - **Property 21: Taunts are well formed**
    - **Validates: Requirements 12.5, 12.6, 12.7, 12.9, 12.10, 12.11, 12.14, 12.15**

  - [ ]* 14.5 Wire taunts into the evidence pool
    - `returnMoment.ts` builds the pool with `evidencePool` from `reading.readSoFar()`, memoised by reading position; if it throws, use `FIXED_MESSAGES` only
    - _Requirements: 12.8_

  - [ ]* 14.6 Write unit tests for the taunt wiring
    - File: `src/haunts/engine/__tests__/taunts.unit.test.ts`
    - A paragraph with a planted name can show a filled taunt; a throwing builder falls back to fixed messages; the network spy from 12.1 still passes with taunts on
    - _Requirements: 12.8, 12.12_

- [ ] 15. Final report
  - [ ] 15.1 Write the final entry in `docs/BUILD_LOG.md`
    - List all properties (1 to 28; 19 to 21 only if task 14 was built), total cases run, counterexamples found and how they were resolved, and the manual checks still to do: spoiler blur strength at the card's font size with Classic legibility 0.69 (`MAX_BLUR_PX`) and the overlay placement on a narrow viewport, listening pass at the default and maximum cap with headphones and speakers, a flash and reduced-motion pass by eye, a keyboard-only pass
    - _Requirements: none (testing rule)_

- [ ] 16. Final checkpoint - Ensure all tests pass
  - Run `npx vitest --run`, `npm run lint` and `npm run build`. Ensure all tests pass, ask the user if questions arise.

- [x] 17. Assets policy
  - [x] 17.1 Implement `engine/ghost/assets.ts`
    - `GHOST_ASSETS`, `HAUNT_SOUNDS`, `isAllowedAsset`, `assetUrl('ghost' | 'sound', name)`; pure, no DOM, no fetch
    - _Requirements: 14.1, 14.2, 14.3, 14.4_

  - [x] 17.2 Write property test for the allowlist
    - File: `ghost/__tests__/assets.gd29.prop.test.ts`
    - **Property 29: The asset allowlist accepts only exact names**
    - **Validates: Requirements 14.1, 14.2, 14.3, 11.18**

  - [x] 17.3 Extend the static scan for literal asset URLs
    - `staticScan.unit.test.ts`: no non-test file under `src/haunts/` contains an http(s) URL that names `/ghosts/`, `/sounds/` or an allowlisted file; namespace URIs are allowed; `engine/ghost/` files build asset paths only through `assetUrl`
    - _Requirements: 14.4_

  - [x] 17.4 Update the README and `tech.md` licence table
    - Add the `public/ghosts/` and `public/sounds/` entries to the README's asset table as each file is added in tasks 18 and 20, with source and licence; confirm `tech.md`'s asset-folder and licence wording from this amendment is present
    - _Requirements: 14.6_

  - [x]* 17.5 Write unit test for the README asset table
    - File: `src/__tests__/readmeAssets.unit.test.ts` (or existing doc-check location)
    - Every file name in `GHOST_ASSETS` and `HAUNT_SOUNDS` that exists under `public/` appears in the README's asset table with a non-empty source and licence cell
    - _Requirements: 14.6_

- [ ] 18. Image preparation (done first, non-destructive)
  - [ ] 18.1 Back up the originals
    - Copy `public/ghosts/ghost-standing.png` and `public/ghosts/ghost-face.png` to `assets-src/ghosts/` unchanged; verify by checksum
    - _Requirements: none (asset preparation, not covered by an acceptance criterion)_

  - [ ] 18.2 Measure transparency and the checkerboard
    - Read the alpha channel histogram of both files; measure the checkerboard's tile size and reference colours from a confirmed-clean region; report both measurements in `docs/BUILD_LOG.md`
    - _Requirements: none (asset preparation)_

  - [ ] 18.3 Attempt matte removal, or stop and report
    - Build a matte from the measured checker grid; check whether it separates the background from the fine tendrils without visible damage. If it does, apply it, keeping the two PNG names. If it does not, STOP: make no pixel edit to `public/ghosts/*.png`, and report the attempt and the reason in `docs/BUILD_LOG.md` with options for the user
    - _Requirements: none (asset preparation)_

  - [ ] 18.4 Remove the light specks, leave the sparkle
    - Only if 18.3 produced a usable matte or the user has approved an interim edit to the opaque images: remove the light specks on the left side of both images; do not touch the bottom-right sparkle on `ghost-face.png`
    - _Requirements: none (asset preparation)_

  - [ ] 18.5 Compress and report sizes
    - Only once the background is resolved (matted or the user has approved shipping the opaque originals): compress both PNGs for the web with no visible quality loss in the opaque figure area; trimming transparent margins is allowed; report before and after file sizes and a perceptual difference check over the opaque area in `docs/BUILD_LOG.md`
    - _Requirements: none (asset preparation)_

- [ ] 19. Ghost images, smoke entrance and rim glow
  - [ ] 19.1 Implement `engine/ghost/imageTransform.ts`
    - `ghostImageTransform(step, region)`, `jumpscareRushTransform(progress, maxScale)`, `redCoverage(img, scale)` (reads a cached pixel sample)
    - _Requirements: 15.2, 15.3, 15.6, 15.9, 15.10_

  - [ ] 19.2 Write property tests for the image transform and red coverage
    - Files: `ghost/__tests__/imageTransform.gd30.prop.test.ts`, `ghost/__tests__/imageTransform.gd31.prop.test.ts`, `ghost/__tests__/imageTransform.gd32.prop.test.ts`
    - **Property 30: Ghost image transform stays in bounds and grows with the step**
    - **Property 31: The rush ends inside the Return_Moment**
    - **Property 32: Red coverage stays under the bound at every permitted scale**
    - **Validates: Requirements 15.2, 15.3, 15.6, 15.9, 15.10, 11.17, 11.19**

  - [ ] 19.3 Implement `engine/ghost/assetLoader.ts`
    - `createAssetLoader(fetchImpl, createImage)`: `loadImage` via `Image()` load/error events, `loadSound` via `fetch` + `decodeAudioData`; both cached by name, both resolve `null` on any failure
    - _Requirements: 16.1, 16.3_

  - [ ] 19.4 Write property test for the image fallback and unit tests for the loader
    - File: `ghost/__tests__/assetLoader.gd35.prop.test.ts`; unit tests in `engine/__tests__/assetLoader.unit.test.ts` with a fake `fetch` and a fake `Image` constructor (success, 404, thrown fetch, failed decode, cache hit on a second call)
    - **Property 35: The image fallback is used exactly when the load fails**
    - **Validates: Requirements 15.19, 16.1, 16.3, 11.22**

  - [ ] 19.5 Add `setImage` to the visual layer and adapter
    - `types.ts`: `VisualLayer.setImage(img, opts?)`; `visualLayer.ts`: draws the image inside the layer's element at the given scale and offset, applying the gate's existing fade and reduced-motion floors; `null` removes the image and leaves any markup in place
    - _Requirements: 15.7, 15.11_

  - [ ] 19.6 Wire `ghostFigure.ts` to the image, the SVG fallback and the smoke entrance
    - On start, call `assetLoader.loadImage('ghost-standing.png')`; on success call `setImage` with `ghostImageTransform(step, region)`; on failure call `setMarkup(ghostArt(step).markup)` as before; play `smokeEntrance.ts` markup before the Ghost's own fade-in, replaced by a single fade under Reduced_Motion
    - _Requirements: 15.1, 15.3, 15.7, 15.12, 15.13, 15.19_

  - [ ] 19.7 Implement `engine/ghost/smokeEntrance.ts`
    - Theme-coloured blurred-shape SVG markup and the fade-in/fade-out timing values used by 19.6
    - _Requirements: 15.12, 15.13_

  - [ ] 19.8 Wire `jumpscare.ts` to the per-mode image rush
    - Nightmare: `assetLoader.loadImage('ghost-face.png')`, `jumpscareRushTransform(progress, NIGHTMARE_MAX_SCALE)`; Classic: `ghost-standing.png`, `jumpscareRushTransform(progress, CLASSIC_MAX_SCALE)` with `CLASSIC_MAX_SCALE < NIGHTMARE_MAX_SCALE`; either falls back to the existing SVG close-up on a failed load or when `redCoverage` exceeds the bound; Reduced_Motion replaces the rush with a fade of at least 1000 ms and no scale change
    - _Requirements: 15.9, 15.10, 15.11, 15.19_

  - [ ] 19.9 Add the Rim_Glow setting
    - `engine/settings.ts`: `rimGlow: boolean`, key `rod_haunt_rim_glow`, default `true`; `ghostArt(step, { rimGlow })` includes or omits the glow filter reference
    - _Requirements: 15.14, 15.15, 15.16_

  - [ ] 19.10 Write property test for the Rim_Glow round trip
    - File: `src/haunts/engine/__tests__/settings.gd36.prop.test.ts`
    - **Property 36: The Rim_Glow setting round-trips**
    - **Validates: Requirements 15.16, 11.23**

  - [ ] 19.11 Add the Rim_Glow control to `HauntControl`
    - A labelled, keyboard-reachable checkbox ("Ghost outline") with a visible focus ring, calling `settings.set({ rimGlow })`
    - _Requirements: 15.15_

  - [ ]* 19.12 Write unit and integration tests for images, smoke and rim glow
    - Files: `src/haunts/__tests__/ghostImage.unit.test.ts`, `src/ui/__tests__/HauntControl.rimGlow.unit.test.tsx`
    - A successful `loadImage` shows the image layer; a failed one shows the SVG markup; the Ghost stays outside the Reading_Column while away; Reduced_Motion shows no scale change on the Ghost or the Jumpscare rush; the Rim_Glow checkbox toggles and persists; a full-screen measurement of `ghost-face.png` at Jumpscare scale contains no saturated-red flash claim beyond Property 32's bound
    - _Requirements: 15.4, 15.5, 15.6, 15.8, 15.18_

- [x] 20. Recorded Jump_Sound (simplified: one file, `public/sounds/jumpscare.m4a`)
  - [x] 20.1 Confirm the audio APIs in current documentation
    - Use Context7 or MDN for same-origin `fetch` of a binary asset, `decodeAudioData`, and AAC/M4A decoding support in Chrome, Edge, Safari and Firefox; record findings in `docs/BUILD_LOG.md`
    - _Requirements: 16.1, 16.12_
  - [x] 20.2 Preload and decode `jumpscare.m4a` when a book opens
    - Call the existing `assetLoader.loadSound('jumpscare.m4a', ctx)` when a book opens; keep the decoded buffer (or `null`) for the Jumpscare; list only this file in the Asset_Allowlist
    - _Requirements: 16.1, 16.13, 16.15_
  - [x] 20.3 Play the decoded buffer as the Jump_Sound in `jumpscare.ts`
    - Play it through the Safety_Gate jump-sound channel (cap, attack of at least 20 ms, only during a Return_Moment, silent before the first click or with Sound off, never in Gentle); when the buffer is `null` run the visual close-up with no sound and no generated fallback
    - _Requirements: 16.8, 16.12, 16.14_
  - [x] 20.4 Write example tests for the Jump_Sound
    - File: `src/haunts/__tests__/jumpSound.unit.test.ts`
    - The sound plays only during the Return_Moment in Classic and Nightmare; Gentle plays nothing; nothing plays before the first click; a failed load or decode gives a silent Jumpscare with the visual still shown; the existing gate property tests still pass; no new property tests
    - _Requirements: 16.8, 16.12, 16.13, 16.14_
- [x] 21. Mix (simplified)
  - [x] 21.1 Remove the continuous drone and loud or dense synthesized layers
    - Do not add `drone.ts` (none exists today). Remove `breathing.ts` (continuous band-passed noise loop, gain 0.3 to 0.5) and take `whispers.ts` (continuous noise loop, gain up to 0.18) out of Classic and Nightmare, leaving its Gentle behaviour unchanged. Keep `footsteps.ts` (sparse step pulses) and `knock.ts` (one event at level 3). Update registry tests that list these haunts
    - _Requirements: 17.1, 17.2, 17.8, 17.9, 17.10_
  - [x] 21.2 Add the README asset row
    - Add `public/sounds/jumpscare.m4a` with source and licence "TODO: confirm"; tech rule requires CC0 or the project's own work, so this is an open item to confirm before release
    - _Requirements: 16.15_
  - [x] 21.3 Report results in `docs/BUILD_LOG.md`
    - Append a section for tasks 17 to 21: properties 29 to 36 that remain, cases run, any counterexample with seed and shrunk input, the API findings from 20.1, the image-preparation outcome from task 18, and the open licence item
    - _Requirements: none (testing rule)_
- [ ] 22. Checkpoint A2 - Assets, images, sounds and mix complete
  - Run `npx vitest --run`, `npm run lint` and `npm run build`. Ensure all tests pass, ask the user if questions arise. Remind the user of the manual checks: view both ghost images at every Ghost_Distance step and at Jumpscare scale in Classic and Nightmare, with and without Reduced_Motion; listen to the jumpscare recording at the default and maximum Volume_Cap, and with the file temporarily renamed to confirm the Jumpscare runs silently; toggle the Rim_Glow control with the keyboard; and revisit the image preparation open item from task 18 if it was not resolved.

- [x] 23. Demo jumpscare for filming
  - [x] 23.1 Wire the demo flag and force the Jumpscare in the planner
    - `HauntLayer` reads `isDemoMode(window.location.search)` once and passes `demo` to the engine; `returnMoment.ts` copies it into `ReturnInput.demo?: boolean`; `returnPlanner.ts` plans the Jumpscare when `demo` is true, the mode is Classic or Nightmare, reduced motion is off and the look-away is at least `DEMO_AWAY_MS` (8000, in `planParts.ts`), ignoring the history and the jump roll. The planner reads no `location`; with `demo` missing or false its output is unchanged
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5_

  - [x] 23.2 Write one example test for the demo switch
    - File: `src/haunts/engine/ghost/__tests__/planner.demo.unit.test.ts`. With `demo: true` and a roll and history that normally give no Jumpscare: an 8000 ms look-away gives a Jumpscare plan in Classic and in Nightmare, at several seeded roll sets; 7999 ms follows the normal odds (same plan as without `demo`); Gentle and reduced motion give no Jumpscare; with `demo` false or missing the plan equals the plan for the same seeded input without the field. The existing planner property tests stay unchanged and must pass
    - _Requirements: 18.1, 18.2, 18.3_

- [ ] 24. Reader sound fixes
  - [x] 24.1 Three-way top bar control and Haunt sound in The Séance
    - Edit `src/ui/HauntControl.tsx` to show only the "Haunt mode" three-way control (remove the "Haunt sound" and "Gentle mode" buttons); add a labelled "Haunt sound" on/off checkbox to `SeanceTab` next to `SeanceVolume` (same `rod_haunt_sound` key and default). Find why the top bar showed Gentle while The Séance showed Nightmare (check for a second store or a stale read of the mode) and log the cause in `docs/BUILD_LOG.md`. Keyboard only, visible focus ring, current choice announced to screen readers, applies within 200 ms
    - Example test in `src/ui/__tests__/`: a change in the top bar shows in The Séance and the other way round; the old buttons are gone; the Séance sound checkbox writes `rod_haunt_sound`
    - _Requirements: 8.4, 8.5, 8.11, 8.13, 8.14_

  - [x] 24.2 Find and fix silence while away
    - Check whether a click inside the reader unlocks audio (does the reader's click target stop the unlock event?), whether footsteps (level 2) and the knock (level 3) are scheduled in Classic and Nightmare, and whether the Sound_Setting or the Volume_Cap blocks them. Fix the cause so that a quiet, building layer is audible while away, under the cap, faded in over at least 300 ms, and silent before the first click (whispers stay Gentle only). Log the cause in `docs/BUILD_LOG.md`
    - Example test in `src/haunts/engine/__tests__/`: after unlock, with Sound on and a cap above 0, at level 2 and level 3 in Classic and Nightmare an audible layer is scheduled with gain at or below the cap and a fade-in of at least 300 ms; before unlock, none
    - _Requirements: 17.11, 9.1_

  - [ ] 24.3 Nightmare 12 s rule in the planner
    - In `planParts.ts` add `NIGHTMARE_AWAY_MS` (12000); in `returnPlanner.ts` plan the Jumpscare when the mode is Nightmare, reduced motion is off and the look-away is at least 12000 ms, ignoring history and the jump roll. Keep the demo rule
    - Example test `src/haunts/engine/ghost/__tests__/planner.nightmare.unit.test.ts`: Nightmare 12000 ms gives a Jumpscare over several seeded rolls and with a recent Jumpscare in history; 11999 ms follows the normal odds; Classic 12000 ms follows the normal odds; reduced motion and Gentle give no forced Jumpscare. The existing planner property tests stay unchanged and must pass
    - Update the reference model in `planner.gd08`, `gd11`, `gd12` and `gd13` to include the forced rule (Forced_Jumpscare, Req 18 and 19; no other change to those properties; no lowered floors; no reduced `numRuns`)
    - Superseded: its remaining work is replaced by task 25 (Requirement 20, Scare_Threshold of 5000 ms in every scary mode)
    - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5, 19.6_

- [x] 25. Deterministic scares and Too Scary
  - [x] 25.1 Settings: four modes, default cap 0.8, Séance options, Too Scary warning
    - `mode.ts`: add `tooScary` to `HauntMode` and `HAUNT_MODES`; `resolveMode` accepts the four names and gives Classic for any other string; `settings.ts` keeps every stored value valid. `gate/plan.ts`: `DEFAULT_VOLUME_CAP` 0.8; `volumeCap.ts` comment and fallback follow it; the Séance slider runs 0 to 100 percent. `SeanceHaunt.tsx` and `HAUNT_MODE_OPTIONS`: add Too Scary (description of at most 120 characters). Add `TooScaryWarning` (one line, `role="status"`, labelled Dismiss button, non-blocking) shown each time a pick changes the mode to `tooScary`, not on a restore from storage
    - Example test in `src/ui/__tests__/` and `src/haunts/engine/__tests__/`: `tooScary` is stored and read back; `gentle`, `classic` and `nightmare` stay valid; an unknown value gives Classic; a missing cap gives 0.8 and the slider shows 80; picking Too Scary in the Séance shows the exact warning text, it can be dismissed with the button, and picking it again shows it again
    - `SafetyNotice.tsx`: add Too Scary as a fourth mode choice (from `HAUNT_MODE_OPTIONS`) with the warning line shown right under it, no dismiss control there; the notice offers four modes and shows the line (Requirement 20.21)
    - _Requirements: 8.1, 8.9, 20.1, 20.2, 20.5, 20.16_
  - [x] 25.2 Top-bar dropdowns "Haunt" and "Camera"
    - Rewrite `src/ui/HauntControl.tsx` as two labelled native `<select>` elements (Haunt: Gentle, Classic, Nightmare, Too Scary; Camera: On, Off), with a focus ring in `--accent`. "Haunt" uses `useHauntSettings` and shows the Too Scary warning. "Camera" reads `loadChoice()`, writes `saveChoice`, and starts or stops the camera only through the attention module (`setCameraOn` from `AttentionLayer`), opening the existing `ConsentDialog` when the explanation has not been seen; add a small subscribable camera-choice store so `SeanceCamera` and the dropdown agree within 200 ms
    - Example test in `src/ui/__tests__/`: the top bar and the Séance show the same mode and the same camera choice after a change in either; both dropdowns have labels, work with the keyboard, and show the current value to screen readers; Camera On saves `camera` and Off saves `no-camera` through `saveChoice`; the radio control is gone
    - _Requirements: 8.4, 8.5, 8.11, 8.13, 8.15, 8.16, 8.17, 20.16_
  - [x] 25.3 Deterministic Jumpscare decision in the planner and its property tests
    - `planParts.ts`: add `SCARE_AWAY_MS` (5000), remove `DEMO_AWAY_MS` and `NIGHTMARE_AWAY_MS`; `returnPlanner.ts`: plan the Jumpscare exactly when the mode is Classic, Nightmare or Too Scary and `awayMs >= 5000`; remove `history`, `rolls.jump` and `demo` from `ReturnInput`, delete `jumpscarePolicy.ts`, and stop recording history in `returnMoment.ts`; set the close-up ranges per mode (700 to 1200, 1200 to 1800, 2200 to 3000 ms), no False_Calm that would pass 3000 ms, and `shake` only for Too Scary with reduced motion off. Remove `planner.demo.unit.test.ts` and `planner.nightmare.unit.test.ts`, whose rules are superseded, and replace them with one example test for 4999 ms and 5000 ms in each mode
    - Update `plannerReference.ts` and the statements of `planner.gd08`, `gd10`, `gd11`, `gd12` and `gd13` to the restated Properties 8, 10, 11, 12 and 13 of the design (none deleted, no reduced `numRuns`); replace the coverage floors as the design table says, each at least the value it replaces, none lowered
    - _Requirements: 5.4, 11.9, 20.3, 20.4, 20.13, 20.14, 20.20_
  - [x] 25.4 The away Sting
    - Measure `public/sounds/jumpscare.m4a` (11.58 s; the Jump_Sound segment is 0.03 s to 2.53 s per `jumpPlayback.ts`) for a Sting segment of at most 1.5 s that starts after the jump segment, with an onset and a fade-out of at least 300 ms; record the measurement and offsets in `docs/BUILD_LOG.md`. Add `playSting` to `AudioOut` and the gate (fast-attack channel, widened gain rule 5, allowed while away), and a `sting.ts` layer (Classic, Nightmare, Too Scary; `minLevel` 1) that plays it once per look-away at the mode's gain: within 1000 ms of `away` in Classic and Nightmare, within 100 ms at the cap in Too Scary, attack at least 20 ms, only after the unlock with Sound on
    - Example test in `src/haunts/engine/__tests__/`: in each of the three modes the Sting starts in time and never goes above the cap; in Gentle and before the unlock it plays nothing; the segment does not overlap the jump segment; a jump channel is still rejected outside a Return_Moment
    - _Requirements: 20.6, 20.7, 20.8, 20.9, 20.19_
  - [x] 25.5 Per-mode layers: footsteps, knock, Gentle candle only
    - Add `modeProfile` (pure): footsteps gain per mode and level, layer attack, knock time. `footsteps.ts` uses it; `knock.ts` becomes a `minLevel` 1 layer that schedules its one buffer at 12000 ms (Classic) or 6000 ms (Nightmare, Too Scary) on the audio clock and is disconnected on `stop`; `whispers.ts` no longer plays, so Gentle keeps `candle.ts` only; `planFadeIn` takes the mode (Classic at least 300 ms; Nightmare and Too Scary at least 20 ms; reduced motion keeps its floors)
    - Example tests in `src/haunts/engine/__tests__/`: footsteps gain is higher in Nightmare than Classic and highest in Too Scary at every level, all at or below the cap; the knock is scheduled at 12 s in Classic and 6 s in Nightmare and Too Scary and plays once; a return before that plays none; Gentle starts no sound layer
    - _Requirements: 20.10, 20.11, 20.12, 20.17, 20.18_
  - [x] 25.6 Jumpscare per mode, Too Scary at the cap with the shake
    - `jumpscare.ts` and the gate: close-up length per mode from the plan; Too Scary uses `ghost-face.png` with a larger maximum scale than Nightmare and plays the Jump_Sound at the cap; add `planShake` to `returnRules.ts` and `ReturnVisualOut.shake` to the gate (decaying translate on the page root, at most 300 ms and 6 px, none under reduced motion); under reduced motion the close-up is a slow fade, sound still plays and nothing shakes
    - Example tests: a Too Scary Jumpscare with reduced motion off shakes once and changes no opacity or brightness; Classic and Nightmare never shake; with reduced motion on, the Jumpscare is present with its sound and no shake; the Too Scary Jump_Sound peak equals the cap and never exceeds it
    - Property test: `planShake` returns `null` under reduced motion and otherwise stays within 300 ms and 6 px (Property 37, `numRuns` at least 100)
    - **Property 37: The shake plan stays inside its bounds**
    - **Validates: Requirements 20.15**
    - _Requirements: 20.4, 20.14, 20.15, 20.19_
  - [x] 25.7 Update gate and haunt tests that encode the relaxed rules
    - Update to the new rules, without deleting any test: the 300 ms fade-in statements (Property 23 and the gate tests: Classic ambient 300 ms, Nightmare and Too Scary 20 ms), the Gentle level 1 sound tests (Gentle plays no sound), the default cap 0.4 in `plan.p13.prop.test.ts` (now 0.8), and Property 28 (scary modes, knock time, Sting once). Keep the cap, the flash-rate and the first-click invariants exactly as they are, with the same `numRuns`
    - _Requirements: 9.4, 9.6, 20.5, 20.12, 20.17, 20.19_
  - [x] 25.8 Checkpoint - Deterministic scares and Too Scary complete
    - Run `npx tsc --noEmit` and the full suite once (`npx vitest --run`). Ensure all tests pass, ask the user if questions arise. Report properties added or restated, cases run and any counterexample in `docs/BUILD_LOG.md`
    - _Requirements: 20.1, 20.2, 20.3, 20.19_

- [x] 26. Jump onset: cut ambient layers when a jump starts
  - [x] 26.1 Implement the restated gain rule 5 and update the tests
    - Implement the restated rule 5 in `gate/gainPlan.ts`: when a jump channel's rise begins, every non-fast-attack channel's gain goes to 0 at that audio-clock time (cancelling any fade in flight), and the jump's headroom is the cap minus the other fast-attack channels' current gains
    - Update the affected gate property tests (`gateCap.gd23`, `gateCap.p14`, `gateReturn.gd24`, the rule 5 and headroom properties) and the jump-channel and `jumpSound` example tests to the new rule. None deleted, no coverage floor lowered, no `numRuns` reduced; "rising ramps checked" keeps counting all fast-attack rises
    - Add one example test: in a Classic, Nightmare and Too Scary return with footsteps and candle active, the jump's gain reaches the cap by 20 to 30 ms
    - Record counterexamples with seeds in `docs/BUILD_LOG.md`. Time limit 45 minutes: if not done by then, revert all changes for this task and implement Option B instead (start the jump after the ambient fade, `ambientFadeMs`) with its own example test. Run the full suite (`npx vitest --run`) once at the end
    - _Requirements: 20.22, 20.15, 20.19_

- [x] 27. Top bar polish
  - [x] 27.1 Restyle and extend the top-bar dropdowns
    - (1) Remove the "Camera on" badge and the "Turn camera off" button (`CameraIndicator`); the Camera dropdown shows an ember dot labelled "Camera is on" inside its box while the attention status `cameraOn` is true. (2) Replace the Pace Guide button with a Pace Guide On/Off dropdown on the same setting as The Séance. (3) Give Pace, Haunt and Camera one shared `TopBarSelect` style (theme colours only, at least 44 px high, 4.5:1 text, focus ring). (4) Add `burnFor(control, prev, next, reducedMotion)` and the 800 ms Control_Burn (reduced motion: glow only)
    - Example tests: the badge and the "Turn camera off" button are gone; the dot with label "Camera is on" shows inside the Camera control when `cameraOn` is true and not when false; the Pace dropdown toggles the guide and shares the setting with The Séance; `burnFor` returns `'burn'` only for Nightmare, Too Scary and Camera On, `'glow'` for those under reduced motion, and `null` otherwise and on restore
    - No long-running commands. Run the full suite (`npx vitest --run`) once at the end
    - _Requirements: 8.18, 8.19, 8.20, 8.21, 8.22, 8.23, 8.24, 8.25_

## Notes

- Only the taunts sub-tasks (14.1 to 14.6) and the sub-tasks postfixed with `*` in tasks 17 to 21 are optional. Property tests, unit tests and static scans for everything else are required, as the workspace testing rule demands.
- Each task references specific requirements for traceability. Checkpoints 7, 13 and 22 close the phases. Checkpoint 16 is the final checkpoint for tasks 1 to 16; checkpoint 22 is the final checkpoint for the assets, images, sounds and mix amendment (tasks 17 to 21).
- Properties 14 and 15 of the haunt-feature spec (`reducedMotion.p15`, `gateCap.p14`) iterate the registry, so they cover each new haunt file as it is added.
- A new ghost, layer or return effect after this plan is one new file in `src/haunts/`; the engine is edited once, in task 5.8, to read `role`, `modes`, `minLevel`, `span`, `begin` and `end`.
- Task 18 (image preparation) may stop and report instead of completing its matte sub-task (18.3), per its own instructions. The remaining tasks in 18 to 22 proceed with the images as opaque rectangles when that happens, as the design's "Known open issue" describes.
- Properties are numbered 1 to 36 across the whole spec; properties 29 to 36 belong to tasks 17 to 21.

- Old tasks 20 and 21 (other recordings, `drone.ts`, and the mix/headroom property tests, Properties 33 and 34) were dropped at the user's request and replaced by the simplified tasks 20 and 21 above.

- Task 23 (demo jumpscare, requirement 18) adds an optional `demo` input to the planner; the existing planner property tests do not set it and stay unchanged.
- Task 24 (reader sound fixes, requirements 8.13, 8.14, 17.11 and 19) amends task 11.2; the Nightmare rule adds one planner input rule beside the demo rule, and the existing planner property tests stay unchanged.
- Task 25 (Requirement 20) supersedes the remaining work of task 24.3 and the demo and Nightmare planner rules. It restates Properties 1, 2, 8, 10, 11, 12, 13, 16, 23 and 28 in place (none deleted), adds Property 37, and replaces coverage floors for removed features by floors for the new ones, none lowered.
- Task 26 (Requirement 20.22, Option A) cuts ambient layers when a jump starts so the jump gets the full cap from its attack; it restates gain rule 5 and updates the gate tests in place, none deleted.
- Task 27 (top bar polish, requirement 8.18 to 8.25) changes only the top-bar controls; it adds example tests only, no new properties.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3", "1.5", "1.8", "1.10", "2.1", "2.3", "2.5", "3.1", "3.2", "4.1"] },
    { "id": 2, "tasks": ["1.4", "1.6", "1.7", "1.9", "2.2", "2.4", "2.6", "3.3", "4.2", "6.1"] },
    { "id": 3, "tasks": ["2.7", "3.4", "4.3", "4.4", "4.5", "4.6", "4.7", "4.8"] },
    { "id": 4, "tasks": ["3.5", "5.1", "5.2", "5.3", "5.4", "5.5"] },
    { "id": 5, "tasks": ["3.6", "5.6"] },
    { "id": 6, "tasks": ["3.7"] },
    { "id": 7, "tasks": ["3.8", "3.9", "3.10", "5.7"] },
    { "id": 8, "tasks": ["5.8"] },
    { "id": 9, "tasks": ["5.9", "6.2"] },
    { "id": 10, "tasks": ["6.3", "6.4"] },
    { "id": 11, "tasks": ["6.5"] },
    { "id": 12, "tasks": ["17.1", "18.1"] },
    { "id": 13, "tasks": ["17.2", "17.3", "18.2"] },
    { "id": 14, "tasks": ["17.4", "18.3"] },
    { "id": 15, "tasks": ["17.5", "18.4", "19.1", "19.3", "20.1", "21.1", "21.2"] },
    { "id": 16, "tasks": ["18.5", "19.2", "19.4", "19.5"] },
    { "id": 17, "tasks": ["19.6", "19.7", "19.9", "20.2"] },
    { "id": 18, "tasks": ["19.8", "19.10", "19.11", "20.3"] },
    { "id": 19, "tasks": ["19.12", "20.4"] },
    { "id": 20, "tasks": ["21.3"] },
    { "id": 21, "tasks": ["8.1", "9.1", "10.1"] },
    { "id": 22, "tasks": ["8.2", "8.3", "9.2", "10.2", "10.3", "10.4", "11.1", "11.2"] },
    { "id": 23, "tasks": ["8.4", "8.5", "9.5", "10.6", "11.3"] },
    { "id": 24, "tasks": ["8.6", "9.3", "10.7", "10.8"] },
    { "id": 25, "tasks": ["9.4", "9.6", "10.5", "10.9", "10.10"] },
    { "id": 26, "tasks": ["11.4", "12.1", "12.2", "12.3"] },
    { "id": 27, "tasks": ["12.4"] },
    { "id": 28, "tasks": ["14.1"] },
    { "id": 29, "tasks": ["14.2", "14.3", "14.4", "14.5"] },
    { "id": 30, "tasks": ["14.6"] },
    { "id": 31, "tasks": ["15.1"] },
    { "id": 32, "tasks": ["23.1"] },
    { "id": 33, "tasks": ["23.2"] },
    { "id": 34, "tasks": ["24.1"] },
    { "id": 35, "tasks": ["24.2"] },
    { "id": 36, "tasks": ["24.3"] },
    { "id": 37, "tasks": ["25.1"] },
    { "id": 38, "tasks": ["25.2"] },
    { "id": 39, "tasks": ["25.3"] },
    { "id": 40, "tasks": ["25.4"] },
    { "id": 41, "tasks": ["25.5"] },
    { "id": 42, "tasks": ["25.6"] },
    { "id": 43, "tasks": ["25.7"] },
    { "id": 44, "tasks": ["25.8"] },
    { "id": 45, "tasks": ["26.1"] },
    { "id": 46, "tasks": ["27.1"] }
  ]
}
```
