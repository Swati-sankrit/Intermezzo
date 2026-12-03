---
inclusion: always
---

# Haunt safety and accessibility

These rules apply to every haunt, sound, and animation, in every haunt mode.

## Haunt modes

- There are four haunt modes: Gentle, Classic (the default), Nightmare and
  Too Scary (stored as `tooScary`). The reader chooses one on the safety
  notice (Gentle, Classic, Nightmare) and can change it at any time in the
  top bar or in The Séance, where Too Scary is also offered.
- Gentle: the candle dims only. No sound, no ghost, no glitch, no jumpscare.
- Classic: a sting when the reader looks away, building footsteps, a knock at
  12 s, and on return the awareness ladder (see below): a darkening, ink bleed
  and edge distortion first, the jumpscare only from the fourth distraction.
- Nightmare: the same, louder, with the knock at 6 s and a longer close-up.
- Too Scary: the sting and the jumpscare at the reader's volume cap, the
  loudest building layer, the knock at 6 s, the longest close-up and a short
  screen shake. It is loud and relentless, never gory or cruel.
- Every rule below still applies in every mode.

## Sound

- The reader's volume cap is set in settings and enforced in one place in the
  audio code. Haunts cannot override it. This holds for every sound,
  including the sting and jump sounds. "Full volume" means the cap.
- Classic ambient layers fade in over at least 300 ms. In Nightmare and Too
  Scary, the sting, layers and pulses may use an attack as short as 20 ms.
- The away sting plays at the start of a look-away in Classic, Nightmare and
  Too Scary, with an attack of at least 20 ms and never above the cap.
- A jump sound may start fast, with an attack of at least 20 ms, and never
  goes above the cap. Jump sounds play only during the return moment.
- Pulses inside a running sound layer (a footstep, a breath, a knock) never
  exceed the layer's current gain target, and that target stays at or below
  the cap.
- Ambience is instrumental only. No lyrics or speech while reading, except a
  word meaning read aloud because the reader asked for it.
- Speech (word meanings, visitor replies) obeys the same cap and can be
  stopped at any time.
- Sound is off until the user's first click (browser autoplay rules).
- When the reader picks Too Scary, show a non-blocking, dismissible one-line
  warning each time: "Loud, sudden sounds. Lower your volume if you use
  headphones."

## Visuals

- No flashing faster than 3 times per second.
- No full-screen flashes of saturated red.
- Respect `prefers-reduced-motion`: sounds still play, movement and flicker
  become slow fades, and there is no shake.
- The Too Scary shake lasts at most 300 ms, has a small amplitude, is not a
  flash, and never happens under reduced motion.
- A photosensitivity notice appears before the first session.
- Outside the return moment, effects stay around the text, never on top of
  it, and the reading text keeps WCAG AA contrast at every haunt level.
- During the return moment (at most 3 seconds) effects may cover the text.
  When it ends, the text is fully readable again.
- The spoiler card (ghost-dread) may stay after the return moment ends,
  without the ghost figure, for up to 10 seconds. It never covers the active
  paragraph: it sits beside the reading column. The reader can dismiss it at
  any time, by button or Escape key.
  If the free space beside the column is under 160 px, the card shows only
  during the return moment (it may cover the text then) and is hidden when
  the return moment ends.

## Jumpscares and glitches

- Jumpscares and glitches happen only at the moment the reader returns after
  a look-away. They never happen while the reader is present and reading.
- The return moment lasts at most 3 seconds.
- Under reduced motion, a jumpscare or glitch becomes a slow fade, with no
  sudden movement and no flicker.

## Escalation

- Level 0: calm. Level 1 after a short look-away: subtle (candle dims).
  Higher levels only if the reader stays away.
- Looking back calms the room: ambient haunt effects fade out within one
  second. A ghost may linger for the return moment, at most 3 seconds after
  the reader returns.
- Gentle mode limits haunts to level 1.

## The awareness ladder ("The Watcher")

- Tagline: "Stop reading, and something starts reading you."
- A distraction is a return after a look-away of at least 5 s. The sting on
  every look-away stays. What greets the return escalates with the number of
  distractions in the session, up to step 4. Gentle never escalates.
- 60 s of continuous reading (15 s with `?demo=1`) drops the step by one and
  fades in one quiet margin line. This is the one line shown outside a return
  moment. It has no sound and no movement.
- Every rung stays inside the return moment (at most 3 s) and ends at once on
  a new look-away. The reward line and Gentle's line are margin lines in `--text`
  with a faint blood-red glow, never red text, never over the active paragraph.
  The ghost's escalation lines are large blood-red text (Nosifer) that may cover
  the page only inside the return moment: one reveal, one fade, no flashing, and
  only a slow fade under reduced motion. The ink bleed is a slow
  wash at the page edges, never gore and never a full-screen red.

## Penance and breaks

- A penance scene lasts at most 15 seconds and obeys every sound and visual
  rule above. It is never louder or harsher than a level-3 haunt.
- Gentle mode and reduced motion replace it with a calm pause.
- A penance can always be skipped with points when the balance allows.
- Break prompts are suggestions. Leaving the screen during a break is never
  counted as a breach.

## Camera and privacy

- Ask for the camera only after explaining why, in plain words.
- Show a visible indicator whenever the camera is on.
- Processing is on-device. No frame is stored or transmitted.
- Exception, opt-in only: the "Behind you" return effect may show the reader's
  own camera image on their own screen for about 2.5 s. The switch is in The
  Séance and is off by default. It is display-only: the image is drawn to a
  canvas only while visible, cleared when it ends, and never stored, encoded
  or sent. The camera indicator stays visible. It is never used in Gentle or
  with the camera off.
- If permission is denied, fall back to tab-switch and idle detection without
  nagging.

## Content

- No gore. No real people, and nothing aimed at a real person or group.
- No copyrighted characters. Ghosts are original or CC0 images.
- Keyboard-only use must work for the whole reading flow.
