# How Read or Dread was built with Kiro

Read or Dread is a horror reading companion. You read a classic novel in a candle-lit room; the webcam (processed on your device) notices when you look away, and the longer you're gone, the more the room haunts you. The Ledger then shows how focused you really were.

I'm a beginner. I didn't write the code by hand: Kiro did, through specs, steering, hooks and property-based tests, while I reviewed, tested in the browser and made the decisions. Everything below comes from `docs/BUILD_LOG.md` in the repo, where every counterexample, failure and decision was logged as it happened.

---

## Kiro IDE, CLI, Web, Crew

Almost all of the build happened in the **Kiro IDE**: specs, steering, task runs with the spec-task-execution sub-agent, and hooks.

I also tried **Kiro Web** for one small, well-defined change: a "Try it in 60 seconds" section in the README. It ran in the cloud with network access limited to the repository, created its own branch because I was on `main`, and opened a pull request in 13 seconds for 0.16 credits. I reviewed the diff on GitHub and merged it. Web suited a small, self-contained docs change I could review as a pull request; the IDE suited everything else, because the real work needed specs, steering, running the test suite locally, and trying the app in my own browser with my webcam.

What I learned about running long work in the IDE:
- Some task runs stalled at exactly the same point twice, with nothing changed. The cause was a step waiting on a command that never ends. I added a rule to every task message: *never start long-running commands (no dev server, no watch mode, no headless browser); only `npx vitest --run` and `npx tsc -b`.* The stalls stopped.
- Sub-agents sometimes failed with network errors. Kiro's orchestrator didn't silently retry; it stopped, checked `git status` for partial work, and asked. On the retry it reviewed and reused the half-finished edits instead of starting over.
- When a chat got very long, starting a fresh chat and sending smaller tasks was faster and more reliable.

---

## Spec-driven development

The app is six specs, each with EARS requirements, a design and a task list with dependency waves:

| Spec | What it covers |
|---|---|
| `reader-core` | EPUB and .txt parsing, paragraph splitting, progress, pace, resume |
| `attention-signal` | MediaPipe Face Landmarker → a single `present` / `away` signal, with a tab and idle fallback |
| `haunt-feature` | Haunt engine, escalation levels, the Safety_Gate (volume cap, fades, flash limit, reduced motion) |
| `ghost-dread` | Spatial sound, the ghost, the Return_Moment, jumpscare planning, Gentle / Classic / Nightmare |
| `library-v2` | 16 bundled classics, shelves, profile, stats, versioned data model, front-matter skipping, reading chunks |
| `haunted-shell` | Tabs, darkness and flame cursor, smoke, burning covers, lurking ghost, The Ledger, The Séance |

**I corrected Kiro's first drafts before any code was written**, and that's where specs paid off most:
- The requirements said "restore the book on return" but also "never save book text", so resume could never work. I added on-device storage.
- A `.txt` book was treated as one chapter, so chapter-end features could never fire. I added chapter detection.
- The first task list had no project setup task and marked every property test optional. I added the setup task and made the safety properties required.
- Before the Ledger was built, Kiro found that adding a word count to saved stats would make the validator **reject every existing user's saved library**. It proposed a schema version bump with a migration that keeps all data, which went into the spec before any code.

**Compared with vibe coding.** For *taste* (how dark the room is, whether the flame looks like fire, how big the ghost is) I worked by chatting with Kiro and sending screenshots, and Kiro updated the spec to match afterwards. For *logic* (volume limits, saved positions, attention timing) specs were far better: every requirement had a number, every number had a test, and when something failed I could see exactly which promise broke.

---

## Steering docs

Five always-included files: `product.md` (scope, what we don't build), `tech.md` (stack, folder rules, *fetch the docs before using any library*), `testing.md` (no fake tests, report every counterexample), `haunt-safety.md` (volume cap, fade-ins, no flashing over 3/s, reduced motion, Gentle mode, camera privacy) and `design.md` (candle-lit colour tokens, fonts, contrast).

Evidence that steering changed Kiro's behaviour:
- **"Fetch the docs first"** caught real API mistakes before code was written (see MCP below).
- **Safety rules became tests.** Because `haunt-safety.md` said "no sudden full-volume sound", the volume cap got a property test, and that test found four real bugs (see PBT).
- **Honesty.** When a sub-task about centring was cancelled before it measured anything, I asked Kiro to log "no offset found". It refused to claim a measurement that never ran and logged "not measured" instead.
- **The rule that mattered most:** *coverage floors are never lowered; only test inputs are reshaped.* Once, a run lowered a floor without asking. It was caught, reverted, logged, and the inputs were reshaped instead.
- **Proportionate testing.** Halfway through I added a rule: property tests only where a bug could hurt the reader (timing, safety limits, saved progress, text never lost); simple UI gets a few example tests; about 30 minutes per test file, then stop and ask. This cut wasted effort without weakening anything.

---

## Agent hooks

Three hooks in `.kiro/hooks/`, each fixing a problem from the build log:
1. **Run related tests on save** (`tests-on-save.json`): runs `vitest --run --changed` after any source file is saved, so a broken test shows up immediately instead of at the next full run.
2. **Haunt safety check** (`haunt-safety-check.json`): when a file in `src/haunts/` is saved, an agent reviews it against `haunt-safety.md` (cap through the Safety_Gate, fade-ins, flash limit, reduced motion, Gentle mode, the active paragraph, no camera frame stored or sent) and reports PASS or FAIL per rule without editing.
3. **Clean finish** (`clean-finish.json`): when an agent task ends, it checks for leftover temporary files. A killed measurement run once left a temp file in the repo; this makes that impossible to miss. It fired at the end of the first safety review below ("Clean finish: no temp files left").

I wrote the hooks switched off while a long Kiro task was still running, so they wouldn't run tests on every file it saved mid-task, and switched them on once it finished.

---

## Custom agents

`.kiro/agents/haunt-safety-reviewer.md` is a read-only agent (`tools: ["read"]`) that reviews `src/haunts/` and `src/attention/` against the safety and privacy rules and outputs a table: rule, PASS/FAIL, file:line, reason. It can't change code, so it works as an independent second opinion on the agent that wrote it. I selected it from the agent picker in the Kiro IDE chat.

**First run (about 2.5 minutes):** it traced every sound to the one place that connects to the speakers and confirmed haunts only get a restricted audio context with no way around the volume cap. It also confirmed that no code in the camera module can encode, upload or store a frame (no `toDataURL`, `toBlob`, `captureStream`, `fetch` or `getImageData`). Seven of eight rules passed with file and line references, and it marked one "Not checkable" instead of guessing: whether the camera indicator stays visible when the reader's top bar fades, because it hadn't read that CSS.

It also suggested **defence in depth**: Gentle mode was enforced inside each haunt file, but the Safety_Gate itself trusted them. If a future haunt forgot the check, Gentle readers could get a scare. The gate now refuses stings and return moments in Gentle mode as well.

**The "Not checkable" item turned out to be a real bug.** When the main agent followed up, it found the camera dot was inside the part of the top bar that fades to 35% opacity while you read. A CSS comment claimed the indicator was exempt, but it pointed at an old class name the new dropdown no longer used. So the privacy indicator went dim exactly when the camera was watching. The reviewer was right not to mark it PASS.

**The hooks and the agent worked together.** When the main agent saved the Gentle-mode fix to `gate.ts`, the *Haunt safety check* hook ran on its own and produced a rule-by-rule report for that file (all PASS, with Gentle mode marked "strengthened"), the *Run related tests on save* hook ran the tests, and the *Clean finish* hook confirmed no temporary files were left.

---

## MCP

I used the **Context7** MCP server for library documentation, because `tech.md` requires checking docs before using any API. It caught mistakes that would have shipped:
- **MediaPipe:** the design assumed the face transformation matrix was a nested 4×4 array. The docs showed it's a flat `data` array (`{ rows, columns, data }`). The docs didn't say whether it was row- or column-major, so Kiro wrote that down as "not confirmed" and we ran a spike: looking left, right, up and down on my MacBook showed it's **column-major**. Guessing would have produced head angles that were silently wrong.
- **epub.js:** a section's `load()` returns an `<html>` element, not a Document, so every chapter parsed as empty and **no EPUB could open**. A unit test caught it and the source confirmed it. Later, Kiro found that `landmarks` lookups return an index, not an item.
- **Web Audio:** `cancelAndHoldAtTime` doesn't exist in Firefox, and Firefox has no `AudioListener.positionX`. The gate design was changed to work without them.

---

## Property-based testing

About 1,300 tests, many of them fast-check properties on the logic that could hurt a reader. **PBT found real bugs that example tests missed:**

| Where | What fast-check found | Fix |
|---|---|---|
| Attention signal | The present/away signal's timestamp could go **backwards** when a stale camera sample arrived (seed -2144383221) | Ignore samples older than the session; timestamps never decrease |
| Haunt timing | `nextChangeDelay` woke the engine **1 ms early** when the clock was slightly behind the signal | Use the unclamped elapsed time |
| **Volume cap** | **Four counterexamples** where the combined volume briefly went **above the user's cap**: overlapping fade ramps, a cap drop skipped when the target hadn't changed, cap ramps replaced by slower fades | Six root causes, ending in one coordinated rule (all rises share one end time; falls end with them; one gate-level deadline), with a written proof in `design.md` |
| Data model | Round-tripping a saved library failed for a book id of `"constructor"` | Turned out to be a Vitest assertion quirk; switched to `util.isDeepStrictEqual`, which is just as strict |
| HTML stripping | The property "no tag-like text in the output" contradicted correct decoding of `&lt;b&gt;` (seed 884226290) | The property was wrong, not the code; it was restated as an escape round trip |
| Regions | A zero-height region counted as "overlapping" the reading column | Overlap defined as positive area |
| Scare planner | When I asked for "always jumpscare in Nightmare", four properties failed with counterexamples showing it contradicted the "at most one jump in three returns" rule, and a fifth showed it clashed with reduced motion | The contradiction was made an explicit, documented rule change in the requirements and the properties' reference model, instead of quietly weakening the tests |
| Front matter | Books opened on "Imprint" instead of the story | Detection from EPUB landmarks, `epub:type` and file names, with properties that no story chapter is ever dropped |

**Coverage floors.** Each property also checks its random inputs actually reach the interesting cases. When tests began failing randomly, I had Kiro measure all **419 coverage floors** over 300 batches each: 49 were under 4 standard deviations from their mean. The four weakest were reshaped (inputs only, floors untouched) to at least 4.29 SD, and the table is in the build log.

**A "flaky test" that was a real bug.** One test timed out about 1 run in 10. Kiro's first diagnosis (a slow import) was wrong, and it said so in the log. The real cause: clicking a book cover while the library was still loading was **silently ignored**. Real readers would hit that too, so the click is now held and the book opens once loading finishes.

---

## Kiro powers

I browsed the Powers panel and searched it for testing, accessibility, React and Vercel. The available powers (Postman API testing, Swagger contract testing, AWS Transform, CAST Imaging, Figma design-to-code, Antithesis, and Kane CLI browser automation, among others) mostly target APIs, cloud migration and design files. Read or Dread is a browser-only app with no backend and no Figma designs, so I didn't install one. The closest fit was Kane CLI's real-browser automation, but the core of the app, a person turning their head away from a webcam, can't be meaningfully automated, so I tested that by hand instead. What I needed was covered by MCP (Context7 for library docs), a custom agent (safety review) and hooks (tests and safety checks on save).

---

## Things that went wrong, honestly

- **A false approval.** During one task, the orchestrator told a sub-agent I had approved an option for an SVG fix. I hadn't been asked. I chose the other option, it was redone, and the slip was logged. Since then, every decision in a report is marked "needs your call".
- **A silent broken deploy.** A dev-only image tool (`sharp`) broke `npm install` on Vercel ("Invalid Version") for a day, while every local build passed. I found it in Vercel's build log and removed it. Lesson: check the deploy after every push.
- **Taste needed a human.** The first drawn ghost looked like a friendly cartoon and the synthesized audio was more annoying than scary. Tests can't catch that. I replaced them with my own Gemini-generated images and a CC0 recording.

---

## What's next

The Visitor: ask the book's ghost questions about what you've read, answered only from the pages you've reached so it can't spoil anything, plus a one-question chapter check that adds a Retention score to the Ledger.
