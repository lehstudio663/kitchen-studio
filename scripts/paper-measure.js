// Runs in the browser on a page already loaded with one sheet page. Plain JS on purpose: a TypeScript file compiled by
// tsx carries an esbuild name helper into the evaluated function, and the browser has no such helper.
async () => {
  const U = 4; // px per paper millimetre - the same resolution as the shot
  const el = document.querySelector('svg');
  const box = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(window.__svg);
  const wMm = Number(box[1]) / 10, hMm = Number(box[2]) / 10;
  const where = (n) => {
    const b = n.getBBox(), c = n.getScreenCTM();
    const q = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]
      .map(([x, y]) => [(c.a * x + c.c * y + c.e) / U, (c.b * x + c.d * y + c.f) / U]);
    return { x0: Math.min(...q.map((v) => v[0])), y0: Math.min(...q.map((v) => v[1])),
             x1: Math.max(...q.map((v) => v[0])), y1: Math.max(...q.map((v) => v[1])) };
  };
  // The ink height of the printed word, not its em box: canvas measureText reports the actual glyph box, and a table
  // cell printed at 1.90 mm em is 1.37 mm of ink on the paper - the number the reader's eye gets.
  const cvs = document.createElement('canvas').getContext('2d');
  const inkMm = (t) => {
    const cs = getComputedStyle(t);
    cvs.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const m = cvs.measureText(t.textContent || '');
    const asc = m.actualBoundingBoxAscent, desc = m.actualBoundingBoxDescent;
    if (!isFinite(asc) || !isFinite(desc) || asc + desc <= 0) return null;
    const c = t.getScreenCTM();
    return (asc + desc) * Math.hypot(c.a, c.b) / U;
  };
  const texts = [...el.querySelectorAll('text')].map((t) => ({
    // The size the reader sees: the text's OWN size (computed, so an inherited or styled size counts) times the
    // transform that carries it to the page. Computed style alone is in the text's local units - a 40 unit label inside
    // a group scaled by 0.74 prints at 40 x 0.74 x 0.1 mm - and reading the attribute alone measured inherited sizes
    // as 0.00 mm.
    t: t.textContent || '',
    // The scale of the transform is hypot(a, b): a text rotated 90 degrees has a = 0 and b = 1, and reading `a` alone
    // measured every rotated label on the plan as 0.00 mm.
    fs: parseFloat(getComputedStyle(t).fontSize) * (() => { const c = t.getScreenCTM(); return Math.hypot(c.a, c.b); })() / U,
    ink: inkMm(t),
    ...where(t),
  }));
  const marks = {};
  for (const n of el.querySelectorAll('[data-kind]')) {
    const k = n.getAttribute('data-kind');
    if (k !== 'page' && !(k in marks)) marks[k] = where(n);
  }
  const W = Math.round(wMm * U), H = Math.round(hMm * U);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  const img = new Image();
  await new Promise((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error('svg could not be rendered'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(window.__svg);
  });
  ctx.drawImage(img, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  // Two fills, because they answer two questions. `box` is how much of the paper the drawing occupies (the fit);
  // `px` is how much of the paper carries printed ink (any pixel that is not pure paper white).
  let minX = W, minY = H, maxX = -1, maxY = -1, inked = 0;
  // The page frame is furniture, and it is drawn ON the paper's edge by design. Measuring it as ink made the margin
  // check blind: it could only ever report 0.00 mm, so a real drawing pushed to the edge and a frame sitting where it
  // belongs read the same. The content box ignores the outer ring the frame occupies; the raw box is kept beside it,
  // because a frame that itself runs off the paper still has to be caught.
  const FRAME_MM = 2.5;
  let kx0 = W, ky0 = H, kx1 = -1, ky1 = -1;
  // The paper's body: what is left between the title band and the footer. A drawing that fills the sheet is measured
  // here, because the title and the scale bar are furniture and made the old number look like 85% on a page that was
  // two thirds white.
  const BODY_TOP = 35, BODY_BOTTOM = 28;
  let bx0 = W, by0 = H, bx1 = -1, by1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    if (d[i] < 255 || d[i + 1] < 255 || d[i + 2] < 255) {
      inked += 1;
      if (y / U >= BODY_TOP && y / U <= hMm - BODY_BOTTOM) {
        if (x < bx0) bx0 = x; if (x > bx1) bx1 = x;
        if (y < by0) by0 = y; if (y > by1) by1 = y;
      }
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (x / U > FRAME_MM && x / U < wMm - FRAME_MM && y / U > FRAME_MM && y / U < hMm - FRAME_MM) {
        if (x < kx0) kx0 = x; if (x > kx1) kx1 = x;
        if (y < ky0) ky0 = y; if (y > ky1) ky1 = y;
      }
    }
  }
  return { texts, marks, inked: inked / (W * H), ink: { x0: minX / U, y0: minY / U, x1: (maxX + 1) / U, y1: (maxY + 1) / U },
    inkContent: kx1 >= 0 ? { x0: kx0 / U, y0: ky0 / U, x1: (kx1 + 1) / U, y1: (ky1 + 1) / U } : null,
    body: bx1 >= 0 ? { x0: bx0 / U, y0: by0 / U, x1: (bx1 + 1) / U, y1: (by1 + 1) / U } : null };
}
