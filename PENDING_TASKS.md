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

- **L-room `RUN_OVERRUN` on wall 6 (5400 mm of units on 3600 mm).** Seen at build 64 in the walk that fills
  every wall and then adds a corner unit to each vertex: the corner's leg is counted on a wall that the fill
  already filled to the end. Pre-existing, present in build 63 too, not touched tonight (main: leave the
  overhang defects alone). Worth a decision when he next works on the L room.
- **The span trace.** `checkProject` can log `SPAN_TRACE {...}` per raised issue: `KCAD_TRACE_SPANS=1` for node,
  `globalThis.__KCAD_TRACE__ = true` for the browser. Logging only, it changes no result, and it stays in the
  code so a disputed span can be read off instead of guessed at.

- `scene.json` is `formatVersion: 1`. Any change to its shape needs a version bump and a note in
  `MASTER_PROJECT_MEMORY.md`.
- The plan grows one dimension band per opening per wall; a wall with many openings pushes the drawing out.
  Worth revisiting when he draws a kitchen with four or five openings on one wall.
