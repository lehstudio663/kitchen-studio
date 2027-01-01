/* What a surface is made of: flat colour and its cache, the technical view's own surface rule, a plan polygon's
 * colour, and the disposal that goes with both. Moved out of `ThreeView.tsx` unchanged. */
import { Finishes, colourHex, doorColourFor } from '../../core/finish';
import { SceneKind } from '../../render3d/scene';
import * as THREE from 'three';
/** A mesh can carry a material array now (a unit body is a carcass with two side faces), and disposing an array as if
 * it were one material throws inside the render and takes the rest of the frame with it. */
export function disposeMaterial(m: THREE.Material | THREE.Material[] | undefined): void {
  if (!m) return;
  if (Array.isArray(m)) { for (const x of m) if (x.userData?.shared !== true) x.dispose(); return; }
  if (m.userData?.shared !== true) m.dispose();
}

export const APPLIANCE = 0xb9c2c9;
export const COLOURS: Record<string, number> = {
  floor: 0xefe9dd,
  ceiling: 0xd8d2c6,
  wall: 0xfbf9f5,
  unit: 0x8c7a55,
  wallunit: 0xfffdf6,
  appliance: 0xb9c2c9,
  corner: 0x8c7a55,
  opening: 0xcfe8f5,
  frame: 0x3b3f43,
  sill: 0xe9e3d6,
};

/**
 * Flat colour: the same geometry in its own colours, drawn with no light at all.
 *
 * «عندي بس الرسم الهندسي، والرسم الهندسي بس ملوّن» - a second mode on the same screen, and the lit render leaves the
 * phone. `MeshBasicMaterial` ignores every light in the scene, so a mode that has to be cheap on a weak phone is
 * cheap for the right reason: there is nothing to light, nothing to shadow and nothing to tone-map. The lit materials
 * are kept on each mesh and put back, so switching modes costs one pass over the meshes and no rebuild.
 */
export function applyFlat(map: Map<string, THREE.Object3D>, flat: boolean): void {
  // One material per finish, not one per mesh. A new material is a shader compile and a garbage-collect the first
  // time it is drawn, and the first pass over a kitchen made one per mesh — hundreds of them in one tap, which is the
  // jank he feels on the switch rather than in the picture. The cache belongs to the scene it was built for: a rebuild
  // hands in a new map, and the old cache goes with the old meshes instead of growing for the life of the app.
  let cache = flatCache.get(map);
  if (!cache) { cache = new Map(); flatCache.set(map, cache); }
  for (const [, m] of map) {
    const mesh = m as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) continue;
    const cur = mesh.material as THREE.MeshStandardMaterial;
    const isFlat = (cur.userData as { flat?: boolean })?.flat === true;
    if (flat && !isFlat) {
      // The map stays. `MeshBasicMaterial` takes a `map` and still lights nothing: the grain and the marble's veins are
      // the finish he picked, and dropping them turned «ألوان مسطحة» into a bag of flat swatches. It costs no light,
      // no shadow and no tone mapping — one texture that was already uploaded for the lit material.
      const key = [cur.color?.getHexString() ?? 'cccccc', cur.map?.uuid ?? 'none', cur.transparent ? 1 : 0, cur.opacity, cur.side, cur.depthWrite ? 1 : 0].join('|');
      let f = cache.get(key);
      if (!f) {
        f = new THREE.MeshBasicMaterial({
          color: cur.color?.clone() ?? new THREE.Color(0xcccccc),
          map: cur.map ?? null,
          transparent: cur.transparent,
          opacity: cur.opacity,
          side: cur.side,
          depthWrite: cur.depthWrite,
        });
        // `shared` as well as `flat`: the cache owns this material, not the mesh that happens to be wearing it.
        // `meshes.current` is one Map for the life of the view, so a rebuild hands `applyFlat` the SAME cache back
        // while the teardown of the old scene disposes the materials of the meshes it removes - the cached flat
        // material was disposed with the mesh and then reused by the next build, and three threw
        // "Cannot set properties of undefined (setting 'value')" inside refreshUniformsCommon on the first draw.
        // In the app that was the whole canvas going away: the error reached the React boundary and took ThreeView
        // with it. Measured on his kitchen: 21 meshes carrying a disposed flat material.
        f.userData = { flat: true, shared: true };
        cache.set(key, f);
      }
      mesh.userData.litMaterial = cur;
      mesh.material = f;
    } else if (!flat && isFlat) {
      const lit = mesh.userData.litMaterial as THREE.Material | undefined;
      if (lit) mesh.material = lit;
    }
  }
}

/** The flat materials of one scene, keyed by the finish they stand for. */
export const flatCache = new WeakMap<Map<string, THREE.Object3D>, Map<string, THREE.MeshBasicMaterial>>();

export type TechnicalSurface = 'keep' | 'solid' | 'hide';

export function technicalSurface(kind: SceneKind, isAppliance: boolean): TechnicalSurface {
  // Paper: an appliance is white with black lines like everything else. Only glass keeps its own material, because
  // a pane with nothing in it stops reading as a pane.
  // An opening is a drawing on the sheet like everything else: white face, black lines. It kept its own glass
  // material, and on the black-and-white view that put the only grey panel in the picture where the window is - a
  // colour in a drawing that has none. The frame's own lines carry the opening; the pane does not need a tint.
  if (kind === 'opening') return 'solid';
  if (isAppliance) return 'solid';
  if (kind === 'ceiling') return 'hide';
  return 'solid';
}

/**
 * The colour a polygon is drawn in. This used to key the floor on `layer === 'floor'`, which is also the name of
 * the base run's layer — so every base cabinet front, plinth and appliance face in his kitchen was painted the
 * app's floor cream instead of the «بنّي» he chose. The floor is a kind, not a layer.
 */
export function polygonColour(
  poly: { kind: string; layer?: 'floor' | 'wall'; colour?: string; cue?: string; id?: string },
  fin: Finishes,
): number {
  // The plate behind the leaves, seen through the slots between them: it is a shadow, not a finish, so it carries
  // no colour of its own and never answers to a unit's colour.
  // Charcoal, not black. The plate stands in for a slot in shadow, and a shadow is a dark grey: at 0x161616 it
  // rendered at 16 against a 133 face, a hard black bar across the unit instead of a slot.
  // Main, on the frame: the band under the base run was a black void. The plate behind the fronts is what shows in
  // that band, and 0x2b2b2b is a printed black, not a shadow: a recess still catches the floor's bounce.
  if ((poly.cue ?? '').includes('shadow-plate')) return 0x3a352f;
  if (poly.colour) return colourHex(poly.colour);
  if (poly.kind === 'floor') return COLOURS.floor!;
  // A leaf is a leaf on a base cabinet and on a wall cabinet alike: one door channel, not one per layer. Everything
  // else keeps the finish it had, so a file written before the channels existed draws exactly as it did.
  // The upstand is STONE: it was painted with the cabinet's own finish, so a black granite top stood on a brown
  // skirt. It belongs to the worktop's material, like the slab it stands on.
  if ((poly.cue ?? '').includes('upstand') || (poly.cue ?? '').includes('stone-splash')) return colourHex(fin.worktop.colour);
  // A window frame is its own fitting, not the cabinet beside it: it was falling through to `fin.base` and a grey
  // kitchen got a grey frame on a white pane, which reads as no frame at all.
  // A window frame is aluminium he picks off the chart, not the glass leaf's own frame: it was drawing in
  // `fin.glassFrame` and a dark glass door made every window frame dark with it.
  if (poly.kind === 'frame') return colourHex(fin.aluminium.colour);
  if (poly.kind === 'sill') return colourHex(fin.worktop.colour);
  // «كل الضلف لازم تاخد نفس الخامة المختارة»: a drawer front is the same panel to the eye as a door, and the ones the
  // old test missed fell through to the carcass colour — a run of fronts printed wood, white, wood, white.
  const face = `${poly.cue ?? ''} ${poly.id ?? ''}`;
  const isLeaf = /front|door|drawer|leaf/.test(face) && !/interior|box|niche|shelf/.test(face);
  if (isLeaf) return colourHex(doorColourFor(fin, poly.layer === 'wall' ? 'wall' : 'floor'));
  // «البطانة مربوطة بالوحدة، بلون جسمها»: the plinth is the cabinet's own foot, not a piece of the run's finish —
  // painted with the base colour it read as a separate grey skirt standing under a grey cabinet.
  // The plinth is a dark recess, not a panel in the body colour. Measured on the KitchenDraw render he sent and said
  // to copy exactly: the plinth reads 0-3 of 255 against a 90-100 door, four points across two runs. In the body
  // colour it came out 180 against a 134 door — brighter than the door above it, which no kitchen does and which is
  // what made the base runs read as floating. 0x1a1a1a rather than pure black: black dies in PBR.
  // Main, on the frame: the band under the base run was a black void, the worst thing in the picture. A recess is
  // darker than a door, not an absence of light: it still catches the floor's bounce. 0x1a1a1a read 8 of 255 at its
  // darkest. 0x332e29 is warm and dark, and reads about 30 - a shadow with a floor in it.
  if ((poly.cue ?? '').includes('plinth')) return 0x332e29;
  return colourHex((poly.layer === 'wall' ? fin.wall : fin.base).colour);
}

/**
 * The catalogue's texture sets, freed. Six finishes are loaded as three maps each; `three` never frees a texture the
 * renderer uploaded, so every mount left 18 images on the card and the export path mounts and unmounts repeatedly.
 */
export function disposeTextureSets(sets: ReadonlyArray<ReadonlyArray<{ dispose(): void }> | undefined>): number {
  let n = 0;
  for (const set of sets) {
    for (const tex of set ?? []) { tex.dispose(); n += 1; }
  }
  return n;
}
