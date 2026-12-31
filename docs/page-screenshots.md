# Every screenshot of a page is taken at the page's own size

A screenshot of a page that is not taken at the page's own size lies.

On 31/12 a drawing was sent as a picture of the raw SVG on a 1400x900 canvas. The page frame - the title, the paper,
the scale bar - was not in the picture, so the drawing looked small in a large empty sheet. The report came back that
the drawing had shrunk and the page had grown; both were false, and a patch that was already correct was held while
two people looked for a fault that did not exist.

The rule, for anything that leaves this repo as a picture:

- **A page screenshot is the page.** Render the finished sheet (paper, heading, scale bar, drawing) and capture it at
  the paper's aspect, not on a fixed canvas that happens to be on screen.
- **Say the size in the message.** `297x210 mm`, `1400 px wide = 297 mm`. A picture with no size is not evidence.
- **A drawing is not a page.** `unitDetailSvg` and friends return the drawing; `fitPage` adds the paper. Measuring the
  drawing's ink is right; showing it to someone as if it were the sheet is not.

Fill is reported, not gated: a detail page carries a face and a section, so it fills less of the paper than a plan
does. The gate is **no page under 40%**. Measured on 31/12: `grey-matt/w04` at 1:7.5 fills **53.8%** of its 297x210
paper, title printed, drawing 241.5x208 mm.
