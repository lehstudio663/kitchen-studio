# Corner units: how the real ones open, and what this app now does

Compiled 28 Dec 2026 for build 189, after his voice note: «ابحث عن الزاوية اللي بتبقى تحت وشوف شكلها بيتفتح إزاي،
الزاوية العليا والسفلية … عشان اللي انت عاملها لما بتتفتح ما بيبقاش حلو أو مش مظبوط».

Every mechanism below is here because a maker builds it and publishes how. The sources are the makers' own catalogue
pages or their stockists' technical pages; the numbers quoted are theirs, and nothing in the app copies a catalogue
dimension — the app derives each part from the unit's own legs and depths.

## 1. Folding pair (bi-fold) — the L body, two leaves joined at the corner

- **How it opens: two stages.** A 60° bi-fold hinge joins the two door panels at the corner. One panel hangs on the
  cabinet with a 155° or 170° wide-angle hinge. The bi-fold hinges open first (60°) so the door clears whatever stands
  beside it, and then the cabinet hinges swing the whole pair out of the way.
  - Blum CLIP top corner cabinet bi-fold hinge, 60°, part 79T8500 — "for corner cabinets with bi-fold doors … for use
    in combination with 155° or 170° hinge" (Blum Catalogue and technical manual 2024/2025, p. 116;
    https://publications.blum.com/2024/catalogue/en/116/).
  - Rockler's Blum 170° pie-corner kit: "Opening action is two stage: the bi-fold hinges open to 60° to clear any
    obstructions like adjoining doors or a stove, then the cabinet hinges open to a full 170° to allow easy access to
    the corner" (https://www.rockler.com/blum-170-deg-pie-corner-hinge-kit-frameless-half-overlay).
  - Häfele's page for the same hinge states the function plainly: the cup mounts on the same door as the 155°/170°
    hinge's cup, and the hinge has "automatic closing spring" (https://www.hafele.si/en/product/concealed-hinge-blum-clip-top-60-for-corner-cabinet-folding-doors/P-00898313/).
- **Where the handle goes:** one handle only, on the panel that is *not* on the carcass hinge, at its free end — the
  edge you pull, and the only one that moves both panels.
- **In the app:** `mech: 'fold'` on the L body. 60° fold about the inner corner, then the pair swings about the carcass
  hinge at the far end of the leg that hangs on it; the swing angle is the widest that does not put a leaf through a
  neighbouring cabinet.

## 2. Single diagonal door — the 135° chamfer

- **How it opens:** one leaf on the diagonal face, hinged on one end, opening outward. A diagonal corner door takes its
  pull **vertically on the opening-side stile, about 63 mm (2½") in from that edge**, so the door clears the
  neighbouring cabinet when it swings; a horizontal pull on an angled face reads as crooked.
  - Knobs.co, corner-hardware guide: "Diagonal corner doors need pulls mounted vertically near the hinge-side edge so
    the door clears the neighboring cabinet when swung open", and step 3: "Mount pulls vertically, centered
    top-to-bottom on the door stile nearest the opening edge, roughly 2 1/2 inches in from that edge"
    (https://knobs.co/blogs/articles/how-to-choose-cabinet-hardware-placement-for-corner-cabinets).
  - The general rule for the height is the one every other source states: a base front is grabbed near its top corner,
    an upper near its bottom corner (https://ucsh.com/cabinet-hardware-placement-guide/,
    https://southflkitchenandbath.com/blog/kitchen-cabinet-hardware-placement-guide/). Knobs.co states it the other way
    round for base cabinets; the mainstream rule and a hand's own reach are what the app follows.
- **In the app:** `mech: 'diagonal'`, the default for a 135° *wall* corner. Vertical grip, 63 mm from the opening edge,
  centred in height.

## 3. Carousel (lazy susan) — the 135° base corner

- **How it opens:** the diagonal door opens and two trays on one post turn independently, bringing the back of the
  corner to the front. Kidney-shaped trays follow the door's curve; a pie-cut corner takes a pie-cut tray.
  - Kesseböhmer Arena kidney lazy susan: "two independently rotating shelves", 270° pivot, 24"/28"/32" tray diameters
    (https://wurthbaersupply.com/product/752813/SUPER-SUSAN-TRAY-SET-2PC-32-CLASS-CHR-WH-2501930005).
  - Vauth-Sagel COR Wheel: two kidney shelves on one unit (https://www.kitchensource.com/lazy-susan/ful-90009095.htm).
- **Where the handle goes:** on the diagonal door, as in §2.
- **In the app:** `mech: 'carousel'`, the default for a 135° base corner. Post and two 270° trays, the missing quarter
  facing the door so the tray can turn past it; the trays turn when the door is open.

## 4. Le Mans — blind corner, two trays that swing out

- **How it opens:** the trays hang on a swivel arm; a door opening of only 85° lets them swing out completely, one after
  the other, so the back tray comes to the front.
  - Hettich, base unit and highboard equipment, "Corner unit swivel pull-out LeMans II": "For complete and unrestricted
    access to the corner cabinet; the shelves can be swivelled out individually and completely; minimum inside cabinet
    body depth 500 mm; load capacity 25 kg per bottom panel"
    (https://catalog.hettich.com/General/TA_2025/en_DE/catalogs/TA_2025_en_DE/pdf/save/bk_884.pdf).
  - Kesseböhmer LeMans II: "A door opening angle of just 85° allows the trays to swing out completely", door widths
    400/450/500/600, cabinet widths 800/900/1000
    (https://www.theofils.se/documents/LeMans%20II%20Catalogue%20Pages_EN-.pdf).
- **Where the handle goes:** on the door of the open leg, on the edge away from its hinge, clear of the trays' travel.
- **In the app:** `mech: 'lemans'` on the L body: one door on the leg that faces the room, the other leg blind behind
  the neighbour (drawn hatched and named on the elevation), two trays at two heights that swing out.

## 5. Magic Corner — blind corner, baskets that hand over

- **How it opens:** the front basket pulls out and swings aside; a follower draws the rear basket forward into the front
  position, so everything ends up within reach in one movement.
  - Kesseböhmer MagicCorner: "when the corner cabinet door is opened, a shelf slides to the side. This sideways movement
    brings a pull-out forward, making the rear storage space accessible"
    (https://www.kesseboehmer.com/en/storage-solutions/kitchen/corner-units/magic-corner).
  - Fitting data: frame for 900 and 1000 mm cabinets, clear inside width 860–971 mm, clear depth ≥ 485 mm, door width
    ≥ 450 mm (https://kolemann.com/wp-content/uploads/2023/02/201908-magic-corner.pdf).
- **Where the handle goes:** on the door of the open leg, on the edge away from its hinge.
- **In the app:** `mech: 'magic'`, same blind-corner front as Le Mans; two wire baskets, the front one out and the rear
  one riding forward.

## 6. Corner drawer bank — drawers on the diagonal

- **How it opens:** straight out, like any drawer, from the diagonal face.
  - Corner drawer base cabinets are sold exactly like this: a 90° corner with three drawer fronts
    (https://www.diamondatlowes.com/products/organization/three-drawer-corner-cabinet).
- **Where the handle goes:** the grip along the drawer's top edge, centred — the handleless rule the rest of the app
  already uses for a drawer front.
- **In the app:** `mech: 'drawers'`, up to three fronts on the chamfer, each pulling out with its own box.

## Upper corners

The upper corner is the same problem one layer up: a bi-fold pair with glass leaves (the "easy reach" corner wall
cabinet, two glass leaves meeting at the inside corner:
https://mdiluxurycabinetry.com/order-escada-series-cabinetry/p/12-inch-tall-easy-reach-cabinet-t4bc4), or a single
diagonal glass door (https://www.kabinetking.com/doubledovewhite-dcw2430gd.html). The app's `fold` mechanism takes
`glass` per leaf and the `diagonal` mechanism takes a glass face, so both are covered without a separate body.

## What the app does with this

`src/core/corner.ts` holds the mechanism table (`CORNER_MECHS`), the leaf layout per mechanism (`cornerLeaves`), the
grip position with its reason (`cornerGrip`), the opening motion (`cornerOpen`) and what is behind the door
(`cornerInterior`). The plan, the elevation, the 3D and the scene export all read those functions, so a corner cannot be
drawn one way on paper and another in the view.

Closed on the owner's word the same evening (28 Dec 2026): the takeoff counts the 135° corner's leaf (the test that
pinned the omission was corrected); the bi-fold hinge, the wide-angle hinge, the swivel arm and the carousel post are
in the hardware count on the elevation, counted once on the wall the corner's number starts from; and the carousel
tray is one of the diameters the trade sells — 24"/28"/32", 610/710/810 mm — chosen by the corner's own legs.

Still open: the tray's exact model per maker (Arena Classic vs COR) is not chosen, so the sheet says a diameter, not a
part number; and the mechanisms are drawn, not ordered — a workshop still buys the fitting set from the maker's code.
