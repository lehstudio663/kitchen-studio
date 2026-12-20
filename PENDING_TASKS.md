# PENDING TASKS — رسام المطبخ (kitchen-cad)

What is not built, what is blocked, and on what. Newest state at the top; ids match `REQUIREMENTS_REGISTRY.md`.

## Blocked

- **REQ-031 — aluminium cutting list (قايمة التقطيع).** He said he will send his own prompt for the lengths
  list, and that it comes after the front work. Nothing is built and nothing is guessed: the list's rules
  (profile lengths, deductions, hardware counts) are his to state. Blocked on his prompt.
- **REQ-020 — his own six checks (Part C).** He runs them himself on his phone. Blocked on him.

## Not started

- **REQ-045 — the room shell (a room inside a room).** His reference render shows outer walls as well as the
  kitchen walls; the app models only the kitchen. Needs a `roomShell` on the project, an outer outline and its
  own dimensions on the plan, the outer walls and floor in `scene.json` and the GLB (`formatVersion` 1 → 2),
  and no change to the kitchen walls, the elevations or the checks. Lands after tonight's label work; it does
  not touch the unit, check, fill or elevation code.

- **REQ-032 — DXF export.** The model already has every number a DXF writer needs; the writer does not exist.
- **REQ-033 — Materials tab.** Colours and finishes; today the tab is a labelled placeholder. He deprioritised
  it when he decided the in-app look does not matter, but it is still on his list.
- **REQ-019 (rest) — frame colour, panel finish, wall/floor/ceiling finishes, room kind with a bathroom
  catalogue, half-height partition, hanging units.** The fronts half of Part B is done; the finish and room
  half is not.
- **The 3D phase spec he sent at 16:01 on 19 Dec.** Queued behind Part B by its own prerequisite line. Its
  full text needs recovering before it is registered as requirements.

## In progress

- **REQ-006 — per-drawer heights and positions.** Model fields exist (`drawerHeights`, `drawerAt`), there is no
  UI to edit them per drawer.
- **REQ-007 — corner units at angles other than 90° / 135°.** Reported as `BAD_CORNER_UNIT` rather than drawn
  wrong.
- **REQ-013 — tablet layout.** Implemented, never verified at tablet size. Needs one run on a tablet viewport.
- **REQ-018 — a numeral-system setting.** Western digits are used everywhere by default; the setting his spec
  asks for does not exist.
- **REQ-037 — tests first.** Tests accompany every change; strictly writing the test before the code is not yet
  the habit.

## Waiting for a decision

- **REQ-043 — the spacer's default width.** Main's relay said "2 cm" and then "200 mm". The code uses 20 mm;
  his confirmation settles it. The width is editable, so nothing is stuck either way.

## Housekeeping

- **His own kitchen still shows 7 issues.** They are his design, not the app's: wall 1 uppers 3100 in 3000
  (100 over), ترولي overlapping the 135 corner by 200, two upper overlaps with the L corner (380 and 100), and
  three wall units covering the window on wall 1. The app does not move his units. If he wants them gone he
  changes them himself, or says so and we ask him which way.
- **The span trace.** `checkProject` can log `SPAN_TRACE {...}` per raised issue: `KCAD_TRACE_SPANS=1` for node,
  `globalThis.__KCAD_TRACE__ = true` for the browser. Logging only, it changes no result, and it stays in the
  code so a disputed span can be read off instead of guessed at.

- `scene.json` is `formatVersion: 1`. Any change to its shape needs a version bump and a note in
  `MASTER_PROJECT_MEMORY.md`.
- The plan grows one dimension band per opening per wall; a wall with many openings pushes the drawing out.
  Worth revisiting when he draws a kitchen with four or five openings on one wall.

## Open, from the 20 Dec review
- [ ] Claim to check (not yet proved): a door that swings into the room should block the part of the neighbouring wall's strip that its swing sweeps, not a fixed 400 mm bite. Read the fill code before changing anything.
- [ ] Claim to check (not yet proved, and the most consequential): `checks.ts` measures wall fill with `unitSpans` (nominal along/width) while placement and the fill refusal measure with `wallStripSpans` (footprints clipped into the strip). Where the two disagree, the app's report and its drawing disagree. If it proves out, make the report measure the same way, with a test on his own kitchen file.
- [ ] Corner spacing: with the new 92 mm lift, «2100» on wall 2 sits close to the neighbouring wall's chain line at the inner corner. Readable and not crossed; worth a little more room.
- [ ] Gemini and ChatGPT review of the measurements and the 3D, same brief as Claude's, patches as plain-text diffs.
- [ ] Claude again for findings and diffs as plain text once its free limit resets (never upgrade it on the owner's behalf).
- [ ] Point numbers (water/gas/electric): the drawing still puts the anchor on the text baseline while `labelBox` models a centred box, so the two disagree — the same fault as REQ-059 but harmless so far because nothing draws a line through them. Fix it with a test that reads the emitted point group, not with a guess at the width.
