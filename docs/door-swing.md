# Door swing: from a rebuild to a rotation

## The cost today

A leaf is not a mesh with a transform. `src/render3d/scene.ts` builds every front as a
**plan-space polygon** (`points`) extruded between `z0` and `z1`, and when the door is open
the polygon is *already rotated* in plan space before it is pushed:

- `DOOR_OPEN = 75°` at `scene.ts:131`, with `DOOR_ANGLES = [75°, 45°, 20°]` as the
  collision fallback.
- `openThis` is read at `scene.ts:310` (corner), `:391` (straight), `:743`, `:754`.
- The interior appears only when open: `if (openThis || opt.internals)` (`:373`).

On the view side, `ThreeView.tsx:613` derives

```ts
const showsInside = swing !== 'closed' || transparent === true || technical === true;
```

and feeds it into the scene memo (`:614-619`) whose dependency list contains `swing`. So one
tap on open/close rebuilds the whole scene: **2.7 s** on the 4100 kitchen after `6fc5694`
(it was 21 s before that commit). He feels every tap.

## What has to change

Two things keep the rebuild in place, and both have to go before the tap is cheap.

1. **The leaf geometry depends on the open state.** Build it closed, always, and carry the
   hinge so the view can turn it.
2. **The interior exists only when open.** A closed carcass is a solid prism; an open one is a
   shell plus shelves. That is a real geometry difference, so the inside must be **built once
   and hidden**, not built on demand.

## The change

### Model

```ts
/** How far this unit's leaves stand open, in degrees, 0..90. Absent means closed. */
openAngle?: number;
```

Optional, default `0`, so an old `.kcad.json` without the field opens unchanged. It is saved
with the project: he closes a door, leaves, comes back, and it is still closed.

**The sheet and every export treat the doors as closed regardless of `openAngle`.** The same
project must produce the same 60 pages and 44 units every time, whatever anyone had open when
they pressed export.

### `scene.ts`

- Stop reading `openThis` for the leaf pose. Every leaf is emitted in its **closed** pose with
  its hinge: `hinge: { x, y }` in world plan space, plus `hingeSide: 'left' | 'right'`.
- Build the interior always (`opt.internals` true from the view) and tag those polygons
  `inside: true` so the view can hide them as a set.
- The collision fallback (`DOOR_ANGLES`) moves out of the builder and into the rotation step,
  or it is lost: a leaf that would hit a neighbouring unit must fall back to 45° then 20° at
  the moment it turns, not at the moment it is built.

### `ThreeView.tsx`

- `swing` leaves the scene memo's dependency list. `technical` and `transparent` still rebuild:
  they change the material set, not the pose.
- When a mesh's polygon carries `hinge`, its geometry is translated so the hinge sits at the
  origin, and the mesh is parented to a `THREE.Group` placed at the hinge. One group per leaf.
- The tap sets `group.rotation.y` from `u.openAngle` and toggles the visibility of that unit's
  `inside` meshes. **No rebuild.**

## What "done" means

| check | target |
| --- | --- |
| tap latency | **< 16 ms**, measured with `performance.now()` around the handler |
| scene build counter | **unchanged** across a toggle (a test asserts it) |
| closed frame | **zero pixel difference** from today's closed frame |
| save → reload | a closed leaf is still closed |
| the sheet | 60 pages, 44 units, identical to today |

## Anchor points found in the code (step 2 starts here)

`scene.ts:483` — `frontsOf(u).forEach((fr, i) => ...)`, the straight unit's leaf. The rotation is
already written there and is the thing to lift out:

```ts
const hingeRight = fr.hinge ? fr.hinge === 'right' : i % 2 === 1;
const hingeAt = hingeRight ? fr.x + fr.width : fr.x;
const h = at(hingeAt, u.depth);
const sign = hingeRight ? -1 : 1;
const closed = pts;
const turn = (a: number): Vec[] => { ... };
```

So the builder already has the hinge point `h` and the sign. Step 2 is: push `closed` every time,
and carry `hinge: h`, `sign` and `unitId` on the polygon instead of calling `turn`. `scene.ts:755`
is the free-standing unit's copy of the same block, and `scene.ts:310` the corner's.

## What the inside costs (measured, his kitchen, `test/fixtures/user-kitchen-2400x2100`)

| state | buildScene | polygons |
| --- | --- | --- |
| closed, no internals | 11.0 ms | 225 |
| closed, internals on | 8.1 ms | 251 |
| open, internals on | 4.4 ms | 260 |

The inside is **+26 polygons**. `buildScene` is 1-11 ms, so the 2.7 s of a tap is **not** the
model: it is ThreeView's mesh, edge and material work around it. That is why `swing` has to leave
the memo's dependency list for the tap to be cheap, and why the inside can be built always.

## Order

1. Model field + persistence + the sheet ignoring it. Safe on its own, no picture change.
2. `scene.ts` emits closed leaves with hinges and always builds the inside; the view hides the
   inside when closed. Still one rebuild per toggle, but the picture is now independent of
   `swing` — this is the step that makes the next one possible.
3. The groups and the rotation. The tap stops rebuilding.
4. The collision fallback at rotation time.
