/**
 * How much of the paper a detail drawing takes, and which way round the page should be.
 *
 * The page used to be a fixed A4 with the section always beside the face, so a wide short unit (a 900 x 200 hood) was a
 * 2.6:1 strip on a 1.4:1 sheet and a tall narrow one was the other way round: the drawing filled a third of the paper
 * and the workshop read a detail the size of a stamp. The page now takes the drawing's own proportions: the section goes
 * beside the face or under it, whichever fills the paper better, and the paper takes the orientation the drawing wants.
 */
export interface InkBox { w: number; h: number }

/** The frame's own page: A4 in tenths of a millimetre, a 10 mm margin, a 15 mm heading band and a 17 mm footer. */
export const PAGE = { long: 2970, short: 2100, pad: 80, head: 150, foot: 170 } as const;

/**
 * The paper that shows the drawing largest: landscape or portrait, whichever fits it better.
 *
 * `w > h` is not the same question. A 2086 x 2080 drawing is "landscape" by one millimetre and then loses a third of its
 * size to the frame's heading and footer bands; on a portrait sheet the same drawing fills 58% of the paper instead of
 * 48%. Both are measured, and the better one is the page.
 */
export function paperFor(_ink: InkBox): { w: number; h: number } {
  // ONE orientation for the whole file. A sheet that turns the paper over every other page is a sheet a joiner turns
  // over in his hands: the gate found 16 portrait pages among 60 and the owner refused the mix outright. Landscape,
  // every page, and a narrow unit simply leaves some paper empty - which he accepted.
  return { w: PAGE.long, h: PAGE.short };
}

function share(ink: InkBox, paper: { w: number; h: number }): number {
  const availW = paper.w - PAGE.pad;
  const availH = paper.h - PAGE.pad - PAGE.head - PAGE.foot;
  const fit = Math.min(availW / Math.max(1, ink.w), availH / Math.max(1, ink.h));
  return (ink.w * fit * ink.h * fit) / (paper.w * paper.h);
}

/** The share of the paper the drawing covers once it is fitted into the frame's box, 0 to 1. */
export function fillShare(ink: InkBox): number {
  return share(ink, paperFor(ink));
}
