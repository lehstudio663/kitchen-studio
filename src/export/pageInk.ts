/**
 * Where the ink of a finished page actually is, in the page's own units.
 *
 * The page is a stack of nested groups: the drawing is placed by `translate … scale … translate`, the elevation body
 * inside it is mirrored by `translate(L 0) scale(-1 1)`, and the frame's own furniture sits outside all of that. Reading
 * coordinates off the markup without composing those transforms gives numbers that look plausible and are wrong - the
 * first attempt at this reported ink at -73 mm on a 297 mm page.
 *
 * So this walks the markup, keeps a transform stack, and maps every drawn point through it. Text is treated as a box
 * of about `0.6 em` per character either side of its anchor, because a word is wider than its `x` and a word is what
 * prints. The result is a box in page units (tenths of a millimetre), which is what the margin guard needs.
 */

export interface InkBox { x0: number; y0: number; x1: number; y1: number; }

type Mat = [number, number, number, number, number, number]; // a b c d e f
const IDENTITY: Mat = [1, 0, 0, 1, 0, 0];
const mul = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const apply = (m: Mat, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/**
 * The width of a word, and how far it reaches above and below its baseline, in the element's own units.
 *
 * A character count times 0.6 em is not a width. Arabic is set narrower than Latin, a digit is wider than a letter, and
 * a long level caption came out 40% too wide: 2772 units for a 66-character label that Chrome measures at ~2000, which
 * put 78.9 mm of phantom ink on walls 1 and 3 and cost every wall a step of scale (review, 31 Dec). The page is
 * rendered by a browser, so the browser is asked.
 */
export type TextMeasure = (text: string, fs: number, family: string, weight: string) => { w: number; asc: number; desc: number } | null;

/** `translate(a b) scale(s) rotate(r) matrix(a b c d e f)`, in the order SVG applies them. */
export function parseTransform(t: string): Mat {
  let m: Mat = IDENTITY;
  for (const part of t.matchAll(/(translate|scale|matrix|rotate)\(([^)]*)\)/g)) {
    const n = part[2]!.trim().split(/[\s,]+/).filter((x) => x.length).map(Number);
    if (part[1] === 'translate') m = mul(m, [1, 0, 0, 1, n[0] ?? 0, n[1] ?? 0]);
    else if (part[1] === 'scale') m = mul(m, [n[0] ?? 1, 0, 0, n[1] ?? n[0] ?? 1, 0, 0]);
    else if (part[1] === 'matrix') m = mul(m, [n[0] ?? 1, n[1] ?? 0, n[2] ?? 0, n[3] ?? 1, n[4] ?? 0, n[5] ?? 0]);
    else if (part[1] === 'rotate') {
      const a = ((n[0] ?? 0) * Math.PI) / 180;
      const rot: Mat = [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0];
      // `rotate(a cx cy)` turns about (cx, cy), not about the origin. Dropping the centre moved every rotated label on
      // the plan a quarter of a metre: the box grew 247.2 mm to the left and 149.0 mm below while 22.5 mm of real ink
      // on the right fell outside it, and the plan was fitted at 1:50 instead of 1:40 (review, 31 Dec).
      if (n.length >= 3) {
        const cx = n[1] ?? 0, cy = n[2] ?? 0;
        m = mul(mul(mul(m, [1, 0, 0, 1, cx, cy]), rot), [1, 0, 0, 1, -cx, -cy]);
      } else {
        m = mul(m, rot);
      }
    }
  }
  return m;
}

/**
 * The ink box of a page, in its own units.
 *
 * `skip` drops elements a caller does not count as ink: the white background rect is one, and so is anything a page
 * prints only to be cut away.
 */
const DRAWN = new Set(['text', 'line', 'rect', 'circle', 'ellipse', 'path', 'polygon', 'polyline', 'image', 'use']);

/**
 * `stroke-width` per class, read out of the page's own `<style>` block.
 *
 * The sheet draws its walls, leaves and glass with classes (`.wall{stroke-width:14}`), not with a `stroke-width`
 * attribute: on one wall page 205 elements carry a class and 138 stroke widths live only in the stylesheet. A stroke is
 * drawn half its width either side of the path and that half prints, so reading the attribute alone made every one of
 * those elements a zero-width hairline and the box 0.7 mm of paper tighter on each side than the ink (review, 31 Dec).
 */
function styleWidths(svg: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const block of svg.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
    for (const rule of block[1]!.matchAll(/\.([\w-]+)\s*\{([^}]*)\}/g)) {
      const w = /stroke-width\s*:\s*([\d.]+)/.exec(rule[2]!);
      if (w) out.set(rule[1]!, Number(w[1]));
    }
  }
  return out;
}

export function pageInkBox(svg: string, skip?: (tag: string) => boolean, measure?: TextMeasure): InkBox | null {
  let box: InkBox | null = null;
  const take = (x: number, y: number): void => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    box = box ? { x0: Math.min(box.x0, x), y0: Math.min(box.y0, y), x1: Math.max(box.x1, x), y1: Math.max(box.y1, y) } : { x0: x, y0: y, x1: x, y1: y };
  };
  // Text inherits the family the drawing declares on its root; a text that names its own overrides it.
  const rootFamily = /<svg[^>]*\bfont-family="([^"]*)"/.exec(svg)?.[1] ?? '';
  const widths = styleWidths(svg);
  const stack: Mat[] = [IDENTITY];
  // Anything that is not drawn is not ink: a definition, a clip path, a mask, a symbol, a marker, a pattern, a
  // gradient, a filter - and anything switched off. Counting them made the box of a 2.8 m wall 13-14 m long, and the
  // page was then fitted to ink that no printer can see (review, 31 Dec).
  const HIDDEN = new Set(['defs', 'clippath', 'mask', 'symbol', 'marker', 'pattern', 'lineargradient', 'radialgradient', 'filter', 'metadata', 'title', 'desc']);
  let hiddenDepth = 0;
  const HIDDEN_TAGS = new Set([...HIDDEN].map((x) => x.toLowerCase()));
  const off = (attrs: string): boolean =>
    /\bdisplay="none"/.test(attrs) || /\bvisibility="hidden"/.test(attrs) || /\bopacity="0(?:\.0*)?"/.test(attrs);
  for (const m of svg.matchAll(/<(\/?)([A-Za-z][\w:-]*)\b([^>]*)>/g)) {
    const closing = m[1] === '/';
    const name = m[2]!;
    const attrs = m[3] ?? '';
    const lower = name.toLowerCase();
    if (HIDDEN_TAGS.has(lower)) {
      // `<clipPath/>` self-closes; a `<defs>` holds elements and needs the depth counter.
      if (!closing && !attrs.trim().endsWith('/')) hiddenDepth += 1;
      else if (closing) hiddenDepth = Math.max(0, hiddenDepth - 1);
      continue;
    }
    if (hiddenDepth > 0) continue;
    const cur = stack[stack.length - 1]!;
    if (lower === 'g') {
      if (closing) { if (stack.length > 1) stack.pop(); continue; }
      const t = /\btransform="([^"]*)"/.exec(attrs);
      stack.push(t ? mul(cur, parseTransform(t[1]!)) : cur);
      continue;
    }
    if (closing) continue;
    if (!DRAWN.has(lower)) continue;
    const tag = `<${name}${attrs}>`;
    if (off(attrs)) continue;
    if (skip?.(tag)) continue;
    const own = /\btransform="([^"]*)"/.exec(attrs);
    const mat = own ? mul(cur, parseTransform(own[1]!)) : cur;
    const num = (n: string): number | null => {
      const v = new RegExp(`\\b${n}="(-?[\\d.]+)"`).exec(attrs);
      return v ? Number(v[1]) : null;
    };
    // A stroke is drawn half its width either side of the path, and that half is ink: a 56-unit line on the sheet's
    // edge printed from -28 to 1028 while the box said 0..1000. The width an element is actually drawn with comes from
    // its attribute, its inline style, or the class the stylesheet gives it - and a shape with `stroke="none"` has no
    // stroke to add. A round cap reaches a further half width past the end of the line, which this covers.
    const styleDecl = /\bstyle="([^"]*)"/.exec(attrs)?.[1] ?? '';
    const cls = /\bclass="([^"]*)"/.exec(attrs)?.[1] ?? '';
    const clsW = cls.split(/\s+/).reduce((best, c) => (widths.has(c) ? widths.get(c)! : best), 0);
    const strokeNone = /\bstroke="none"/.test(attrs) || /stroke\s*:\s*none/.test(styleDecl);
    const sw = strokeNone
      ? 0
      : Number(
          /\bstroke-width="([\d.]+)"/.exec(attrs)?.[1] ??
            /stroke-width\s*:\s*([\d.]+)/.exec(styleDecl)?.[1] ??
            clsW,
        );
    const grow = sw > 0 ? (sw / 2) * Math.hypot(mat[0], mat[1]) : 0;
    const put = (x: number, y: number): void => {
      const [px, py] = apply(mat, x, y);
      if (grow > 0) { take(px - grow, py - grow); take(px + grow, py + grow); }
      take(px, py);
    };
    /**
     * Walk a path's commands and hand every point it reaches to `put`.
     *
     * Reading every pair of numbers as an absolute coordinate is wrong three ways: a relative `m`/`l` was placed at the
     * origin, `H`/`V` collapsed the box onto its start point (the regex wanted two numbers in a row), and a curve's
     * control points were read as the curve. A tap's face - `M 100 200 V 323 h 76 v 38` - came out as one point, and
     * ink that prints was missing from the box.
     */
    const walk = (d: string): void => {
      const toks = d.match(/[MmLlHhVvCcSsQqTtAaZz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? [];
      let i = 0;
      let cmd = '';
      let cx = 0, cy = 0, sx = 0, sy = 0;
      const num = (): number => Number(toks[i++] ?? 0);
      const isCmd = (t: string | undefined): boolean => !!t && /^[A-Za-z]$/.test(t);
      while (i < toks.length) {
        if (isCmd(toks[i])) cmd = toks[i++]!;
        else if (!cmd) { i += 1; continue; }
        const rel = cmd === cmd.toLowerCase();
        const C = cmd.toUpperCase();
        if (C === 'Z') { cx = sx; cy = sy; put(cx, cy); continue; }
        if (C === 'H') { const v = num(); cx = rel ? cx + v : v; put(cx, cy); continue; }
        if (C === 'V') { const v = num(); cy = rel ? cy + v : v; put(cx, cy); continue; }
        if (C === 'A') { i += 5; const ex = num(), ey = num(); cx = rel ? cx + ex : ex; cy = rel ? cy + ey : ey; put(cx, cy); continue; }
        let first = true;
        while (i < toks.length && !isCmd(toks[i])) {
          const ax = num(), ay = num();
          if (!Number.isFinite(ax) || !Number.isFinite(ay)) break;
          const nx = rel ? cx + ax : ax;
          const ny = rel ? cy + ay : ay;
          if (C === 'M' && first) { sx = nx; sy = ny; }
          cx = nx; cy = ny;
          put(cx, cy);
          first = false;
        }
      }
    };
    if (lower === 'text') {
      const x = num('x'), y = num('y');
      if (x === null || y === null) continue;
      const fs = num('font-size') ?? 40;
      const content = (/<text[^>]*>([\s\S]*?)<\/text>/.exec(svg.slice(m.index ?? 0, (m.index ?? 0) + 4000))?.[1] ?? '').replace(/<[^>]*>/g, '');
      const family = /\bfont-family="([^"]*)"/.exec(attrs)?.[1] ?? rootFamily;
      const weight = /\bfont-weight="([^"]*)"/.exec(attrs)?.[1] ?? '400';
      const real = measure?.(content, fs, family, weight) ?? null;
      const width = real && real.w > 0 ? real.w : (content.length || 1) * fs * 0.6;
      const asc = real ? real.asc : fs * 0.9;
      const desc = real ? real.desc : fs * 0.25;
      const half = width / 2;
      const anchor = /text-anchor="(\w+)"/.exec(attrs)?.[1] ?? 'start';
      // In right-to-left text `start` is the RIGHT edge: the word runs leftwards from its anchor, and `end` is its left
      // edge. Reading both as left-to-right put every right-aligned label's width on the wrong side of its anchor. On
      // the positions table the intro line alone invented 3562 units (178 mm) of ink past the paper's right edge, the
      // page was fitted to ink that never prints, and the table slid off the paper's left edge - measured on the PDF:
      // 3.56 mm from the paper edge, 8.36 mm after this line (review, 31 Dec).
      const rtl = /\bdirection="rtl"/.test(attrs) || /direction\s*:\s*rtl/.test(styleDecl);
      const x0 = anchor === 'middle' ? x - half : (anchor === 'end') !== rtl ? x - width : x;
      put(x0, y - asc); put(x0 + width, y + desc);
      continue;
    }
    if (lower === 'line') {
      const x1 = num('x1'), y1 = num('y1'), x2 = num('x2'), y2 = num('y2');
      if (x1 !== null && y1 !== null) put(x1, y1);
      if (x2 !== null && y2 !== null) put(x2, y2);
      continue;
    }
    // A rect, an image and a `<use>` all draw a box: the image its own width and height, the `use` its symbol's.
    if (lower === 'rect' || lower === 'image' || lower === 'use') {
      const x = num('x') ?? 0, y = num('y') ?? 0, w = num('width') ?? 0, h = num('height') ?? 0;
      put(x, y); put(x + w, y + h);
      continue;
    }
    if (lower === 'circle' || lower === 'ellipse') {
      const cx = num('cx') ?? 0, cy = num('cy') ?? 0;
      const rx = lower === 'circle' ? num('r') ?? 0 : num('rx') ?? 0;
      const ry = lower === 'circle' ? num('r') ?? 0 : num('ry') ?? 0;
      put(cx - rx, cy - ry); put(cx + rx, cy + ry);
      continue;
    }
    const d = /\bd="([^"]*)"/.exec(attrs);
    if (d) walk(d[1]!);
    const pts = /\bpoints="([^"]*)"/.exec(attrs);
    if (pts) for (const p of pts[1]!.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)) put(Number(p[1]), Number(p[2]));
  }
  return box;
}

/** The smallest distance, in millimetres, from the ink to any edge of the page. Negative means ink is off the page. */
export function marginMm(svg: string, skip?: (tag: string) => boolean, measure?: TextMeasure): number {
  const vb = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
  if (!vb) return Number.NaN;
  const [, vx, vy, vw, vh] = vb.map(Number) as unknown as [string, number, number, number, number];
  const box = pageInkBox(svg, skip, measure);
  if (!box) return Number.NaN;
  const m = Math.min(box.x0 - vx, box.y0 - vy, vx + vw - box.x1, vy + vh - box.y1);
  return m / 10;
}
