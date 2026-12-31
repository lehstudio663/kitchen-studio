# One scale per page, and it is the printed one

A page carries exactly one scale number: the ratio it prints at (`data-scale`, the same figure the footer prints).
A millimetre of paper is not a millimetre of the drawing, so the page also carries `data-page-units-per-mm` for the
conversion the PDF page size needs. The two were one attribute with two meanings, which is how a page could read
"1:10" while its drawing was placed at 1:7.5 and nobody noticed.

## The rule for anything measured on paper

A distance or a font size on a sheet is defined in **paper millimetres** and converted to drawing units by the page's
own scale at draw time:

    units = mmOnPaper * printedScale * unitPerMm

`unitPerMm` is the drawing's own units per real millimetre (`data-unit-per-mm`). The printed scale, however, is chosen
*after* the drawing exists, because it is chosen from the drawing's ink. So the draw is a two-pass:

1. draw with nominal values, measure the ink, pick the printed scale (`pickPrintedScale`);
2. draw again with `mmOnPaper` evaluated at that scale.

Until that is in place, a bare number of drawing units is only a paper distance by accident. The detail page's label
column is 80 units, which is 8 mm at 1:10 and 5.86 mm at 1:7.5 - measured, not guessed.

## What is still open

- The detail page's label clearance and every font size below 1.6 mm on the elevation pages (0.75-1.00 mm at
  1:75-1:100) need pass 2.
- The gate's checks that hold this: smallest printed text >= 1.6 mm, dimension numbers >= 2.5 mm, and the page's
  stated scale equal to the scale its drawing is placed at (test/pdf-scale.test.ts).
