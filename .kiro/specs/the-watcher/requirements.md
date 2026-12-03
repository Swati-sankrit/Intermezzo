# Requirements: The Watcher

Tagline: "Stop reading, and something starts reading you."

The ghost becomes aware of the reader. What greets the reader on return escalates with the number of distractions in the reading session (the awareness ladder), and in the top rungs the ghost can appear behind the reader's own camera image (Behind You).

## Terms

- **Distraction**: a return after a look-away of at least 5000 ms (the existing Scare_Threshold). Shorter looks do not count. `?demo=1` uses the same threshold.
- **Step**: the ladder position, 0 to 4. Counted per reading session (the life of the haunt engine), not per chapter. Ghost distance stays per chapter.
- **Rung**: what one step does in one mode (table below).
- **Focus reward**: 60 s of continuous `present` (15 s with `?demo=1`) drops the step by one.
- **Margin line**: the focus-reward line and Gentle's line: one short line in the margin, Cormorant Garamond, colour `--text` with a faint blood-red glow (a `text-shadow`), never red text.
- **Blood line** (style change): the ghost's escalation lines on return and the Behind You caption: Nosifer (@fontsource/nosifer, OFL-1.1), about 3.5rem on desktop and smaller on a phone, centred, at most 3 lines, `--blood` (#cf1b27, 3.44:1 on `--bg`) with `--blood-shadow`. It bleeds in from the top with a few drips, holds, then fades, inside the Return_Moment. Reduced motion: no drips, no reveal, a slow fade.
- **Eligible (Behind You)**: camera on, the reader opted in, mode not Gentle, a camera preview source available.

## Requirements

### 1. The ladder
1.1 Each Distraction raises the Step by one, up to 4. Nothing else raises it.
1.2 Gentle never escalates: its Step stays 0. A mode change clamps the Step to the new mode's maximum.
1.3 After 60 s of continuous `present` (15 s in demo) the Step drops by one, never below 0, and the timer starts again. A new `away` cancels it.
1.4 When a drop happens, a margin line fades in: "Good. Keep reading. I'll keep watching." (Too Scary: "I'll wait. I'm very good at waiting."). It has no sound, lasts at most 4 s, and appears only in Classic, Nightmare and Too Scary.
1.5 The Sting on every look-away in Classic, Nightmare and Too Scary stays as now.

### 2. Rungs
Every rung runs inside one Return_Moment (at most 3000 ms) and ends at once on a new look-away.

| Mode | Step | Rung |
|---|---|---|
| Classic | 1 | Page darkens. "Hello? I was just getting to the good part." |
| Classic | 2 | Blood-red ink bleeds in from the margin and fades. "You keep leaving. I keep count." |
| Classic | 3 | Page edges warp for a moment. "I can see you. I've always seen you." |
| Classic | 4+ | Close-up and Jump_Sound |
| Nightmare | 1 | Ink bleed. "You keep leaving. I keep count." |
| Nightmare | 2 | Edge distortion. "I can see you. I've always seen you." |
| Nightmare | 3 | Close-up and Jump_Sound |
| Nightmare | 4+ | Behind You if eligible, else the close-up, with the Jump_Sound |
| Too Scary | 1 | Distortion plus a quick ink bleed. "I can see you. I've always seen you." |
| Too Scary | 2 | Behind You if eligible, else the close-up. "<Name>… don't turn around." |
| Too Scary | 3 | Behind You, then the close-up, with the Jump_Sound |
| Too Scary | 4+ | The longest close-up and the Jump_Sound. "You read so slowly. I don't mind. I have forever." |
| Gentle | any | Candle dims only, with "The candle flickers. Somewhere, a page turns by itself." No tracking-triggered scares. |

2.1 Too Scary step 2 without Behind You uses the line "Don't turn around." (the name appears only in Behind You lines; no name: omit it).
2.2 Too Scary step 3 cannot fit two 2.5 s effects in 3 s: Behind You runs about 1.4 s and the close-up about 1.3 s. One Jump_Sound per moment, played with the close-up when there is one, otherwise with Behind You.
2.3 The bleed is stylised ink (a red wash that seeps and fades), not gore, and never covers the active chunk. The darken reuses the candle dim. Distortion is an edge effect that leaves the reading column clear.
2.4 Margin lines sit beside the column (the wider side region when at least 160 px, else a band at the top edge), never over the active chunk, fade in and out, and keep AA contrast against `--bg` and against `--shadow` halos.
2.5 No flashing faster than 3 per second. Reduced motion: slow fades only, no warp, no shake. The camera dot stays visible.

### 3. Demo
3.1 With `?demo=1` the focus reward needs 15 s. The Distraction threshold stays 5 s, so each look-away of 5 s or more advances one step.

### 4. Behind You
4.1 For about 2.5 s the screen shows the reader's own live camera image as grainy black-and-white CCTV (desaturated, darkened, film grain, a faint timestamp, mirrored), with `ghost-standing.png` composited just behind one shoulder, partly faded, placed and scaled from the Face Landmarker face box. Caption: "<Name>… don't turn around." (no name: "Don't turn around."). Then it fades and the page returns.
4.2 It reuses the existing camera stream and face box. No second `getUserMedia`, no new model, no new dependency.
4.3 Frames are drawn to a canvas only while visible. No frame is stored, encoded or sent: no `toDataURL`, `toBlob`, `captureStream`, `fetch` or storage of image data. The canvas is cleared when it ends.
4.4 Opt-in switch in The Séance, default off: "Behind you: let the ghost use your camera image for a scare. Shown only on your screen, never saved or sent." Not eligible: the usual close-up is used instead.
4.5 Steering (`tech.md`, `haunt-safety.md`) and the README privacy section say the camera image may be shown on the reader's own screen for this opt-in effect only, display-only, never stored or sent.

### 5. Documents
5.1 The ghost-dread requirements are amended: the ladder replaces "a jumpscare on every return"; the sting stays. The planner property reference model matches.
5.2 The README and the safety notice carry the tagline.

## Assumptions to confirm
- The focus-reward line appears mid-reading, in the margin, because no Return_Moment is running then. It is quiet (no sound, no movement outside the margin). This is the one exception to "nothing interrupts the reader mid-chapter".
- Distortion is drawn as edge bands with a displacement filter. A true warp of the page text would need `backdrop-filter` and would touch the active chunk. The ghost-dread Glitch (task 8) is still a stub and is not built here.
