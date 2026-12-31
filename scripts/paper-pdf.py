#!/usr/bin/env python3
"""The paper gate, on the file the app actually exports.

The SVG gate (`paper-gate.ts`) measures the pages the code builds. That is not the same artefact as the PDF the app
writes: a `<text>` run with `textLength`/`lengthAdjust` renders one way inline in Chrome and another way through the
app's export, and the first pass of 0077 printed an overlapping header line that the SVG gate called clean. This tool
takes the PDF itself, rasterises it at 12 px/mm (305 dpi) and measures the paper.

What it measures, per page, from the pixels only:
  - the page's own size, and that it is landscape A4 within a tolerance;
  - the margin: the nearest printed ink to any edge, not counting the frame ring the sheet prints by design;
  - the fill: the share of the page that carries ink;
  - every text band's ink height, and the smallest one, named by its position on the page;
  - the ink height and width of the top header band (the line the report prints under its title).

Usage:
  python3 scripts/paper-pdf.py <file.pdf> [--pages 1-4] [--dpi 305] [--shots DIR]
"""
import argparse
import os
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image

MM_PER_IN = 25.4
INK_LEVEL = 160          # a glyph's edge is anti-aliased; 160 reads the stroke as it prints
FRAME_MM = 2.5           # the ring the sheet prints on the paper's edge by design
MIN_WORD_MM = 2.00       # the owner's floor for printed ink
MARGIN_MM = 8.0          # no ink closer than this to the paper edge
WORD_MIN_W_MM = 2.0      # a blob narrower than this is a dot, a tick or an arrow head, not a word
WORD_MAX_H_MM = 12.0     # a blob taller than this is a drawing, not a word
HEADER_TOP_MM = 40.0     # the report's header line sits inside the top 40 mm of the page
MERGE_CHECK = False      # see the note at the merge test: a pixel-only overlap test was not reliable


def rasterise(pdf, first, last, dpi, outdir):
    subprocess.run(['pdftoppm', '-r', str(dpi), '-f', str(first), '-l', str(last), '-png', pdf,
                    os.path.join(outdir, 'pg')], check=True)
    return sorted(os.path.join(outdir, f) for f in os.listdir(outdir) if f.endswith('.png'))


def bands(mask, gap_px=4):
    """Horizontal runs of rows that carry ink."""
    rows = np.where(mask.any(axis=1))[0]
    if len(rows) == 0:
        return []
    out, start, prev = [], rows[0], rows[0]
    for y in rows[1:]:
        if y - prev > gap_px:
            out.append((start, prev))
            start = y
        prev = y
    out.append((start, prev))
    return out


def blobs(mask, gap_px):
    """Column runs inside one band: words, roughly."""
    cols = np.where(mask.any(axis=0))[0]
    if len(cols) == 0:
        return []
    out, start, prev = [], cols[0], cols[0]
    for x in cols[1:]:
        if x - prev > gap_px:
            out.append((start, prev))
            start = x
        prev = x
    out.append((start, prev))
    return out


def measure(path, px_per_mm):
    img = Image.open(path).convert('L')
    a = np.array(img)
    h_px, w_px = a.shape
    w_mm, h_mm = w_px / px_per_mm, h_px / px_per_mm
    ink = a < INK_LEVEL

    # The frame prints on the paper's edge by design; the content box is what the margin check owns.
    inner = ink.copy()
    ring = int(FRAME_MM * px_per_mm)
    inner[:, :ring] = False
    inner[:, w_px - ring:] = False
    inner[:ring, :] = False
    inner[h_px - ring:, :] = False
    ys, xs = np.where(inner)
    if len(xs) == 0:
        return dict(page=os.path.basename(path), w_mm=w_mm, h_mm=h_mm, margin=0.0, fill=0.0,
                    min_word=None, header=None, note='no ink inside the frame')
    margin = min(xs.min(), ys.min(), w_px - 1 - xs.max(), h_px - 1 - ys.max()) / px_per_mm

    # Words: a band of text split into column runs. A rule is one long thin run and is dropped by the width test only
    # when it is thin; a table line is thin AND wide, so the height floor keeps it out of the word list.
    words = []
    merges = []
    for (y0, y1) in bands(ink):
        bh = (y1 - y0 + 1) / px_per_mm
        if bh > WORD_MAX_H_MM:
            continue
        line = blobs(ink[y0:y1 + 1, :], gap_px=int(0.9 * px_per_mm))
        widths = sorted((x1 - x0 + 1) / px_per_mm for (x0, x1) in line)
        median = widths[len(widths) // 2] if widths else 0.0
        for (x0, x1) in line:
            bw = (x1 - x0 + 1) / px_per_mm
            if bw < WORD_MIN_W_MM:
                continue
            # a table rule: full width and a hair tall
            if bw > 0.6 * w_mm and bh < 0.4:
                continue
            # The word's own rows, not the band's: two words on one line do not have the same ink height, and reading
            # the band's height for both reported the tallest word of the line as the shortest word of the page.
            sub = ink[y0:y1 + 1, x0:x1 + 1]
            rows = np.where(sub.any(axis=1))[0]
            if len(rows) == 0:
                continue
            # A run of glyphs that touch is not a word: text laid out run-by-run with the wrong widths prints with the
            # runs on top of each other, and the pixels show it as one very wide blob on a normal line. 25 mm at a 2-3 mm
            # type size is about seventeen letters - no Arabic word on this sheet is that long.
            # The one filter that proved itself: a blob wider than three times the middle word of its own line is not a
            # long word, it is several words printed on top of each other. A genuine long sentence in a table row makes
            # the median large with it, so it does not trip this.
            # Judged on the HEADER line only. A pixel-only merge test on every band cannot tell an overlapped line
            # from a table row with one long cell - it fired on eight clean rows the first time it was tried. The
            # header is the one line whose shape is known: short fields with a gap between each.
            # OFF by default, and the reason is written down: tried three ways (any band, the top 40 mm, the median
            # rule) and every one of them either missed the overlapped report header or flagged clean table rows. A
            # pixel-only test cannot tell a line printed on top of itself from a row with one long cell. The overlap is
            # judged on the crop, which is why this tool saves one page image per page; `--merge-check` turns the
            # heuristic on for a human who wants the hint, not for a pass/fail.
            merged = MERGE_CHECK and median > 0 and bw > 3.0 * median and bw > 15.0
            words.append(dict(h=(rows[-1] - rows[0] + 1) / px_per_mm, w=bw, merged=merged,
                              x=x0 / px_per_mm, y=(y0 + rows[0]) / px_per_mm))

    smallest = min(words, key=lambda d: d['h']) if words else None
    header = None
    if words:
        # The header is the topmost band of words that sits above the first big band (the page title).
        top = min(words, key=lambda d: d['y'])
        same_band = [d for d in words if abs(d['y'] - top['y']) < 0.6]
        header = dict(y=top['y'], h=max(d['h'] for d in same_band),
                      w=sum(d['w'] for d in same_band) + 0.0,
                      span=(min(d['x'] for d in same_band), max(d['x'] + d['w'] for d in same_band)))
    merged = [d for d in words if d.get('merged')]
    return dict(page=os.path.basename(path), w_mm=w_mm, h_mm=h_mm, margin=margin,
                fill=float(ink.mean()), min_word=smallest, header=header, words=len(words),
                merged=len(merged), merged_w=(max((d['w'] for d in merged), default=0.0)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('pdf')
    ap.add_argument('--pages', default=None, help='1-4, or a single page')
    ap.add_argument('--dpi', type=int, default=305)     # 12 px/mm
    ap.add_argument('--shots', default=None)
    ap.add_argument('--merge-check', action='store_true', help='heuristic overlap hint; not a verdict')
    args = ap.parse_args()
    global MERGE_CHECK
    MERGE_CHECK = args.merge_check

    info = subprocess.run(['pdfinfo', args.pdf], capture_output=True, text=True).stdout
    pages = int(next(l.split(':')[1] for l in info.splitlines() if l.startswith('Pages:')))
    first, last = 1, pages
    if args.pages:
        if '-' in args.pages:
            first, last = (int(x) for x in args.pages.split('-'))
        else:
            first = last = int(args.pages)

    px_per_mm = args.dpi / MM_PER_IN
    outdir = args.shots or tempfile.mkdtemp(prefix='paper-pdf-')
    os.makedirs(outdir, exist_ok=True)
    files = rasterise(args.pdf, first, last, args.dpi, outdir)

    print(f'{os.path.basename(args.pdf)}: {pages} pages, measuring {first}-{last} at {args.dpi} dpi '
          f'({px_per_mm:.2f} px/mm)')
    worst_margin, worst_word = (99.0, None), (99.0, None)
    failures = []
    for f in files:
        m = measure(f, px_per_mm)
        if m['margin'] < worst_margin[0]:
            worst_margin = (m['margin'], m['page'])
        if m.get('min_word') and m['min_word']['h'] < worst_word[0]:
            worst_word = (m['min_word']['h'], m['page'])
        flags = []
        if m['margin'] < MARGIN_MM:
            flags.append(f'margin {m["margin"]:.2f} mm < {MARGIN_MM}')
        if m.get('min_word') and m['min_word']['h'] < MIN_WORD_MM:
            flags.append(f'ink {m["min_word"]["h"]:.2f} mm < {MIN_WORD_MM} at x{m["min_word"]["x"]:.0f} '
                         f'y{m["min_word"]["y"]:.0f} mm')
        image_page = m['fill'] > 0.60
        if image_page:
            flags = [f for f in flags if 'margin' not in f]
            flags.append(f'image page ({m["fill"] * 100:.0f}% ink): words not measured')
        if m.get('merged'):
            flags.append(f'{m["merged"]} run(s) of touching glyphs (widest {m["merged_w"]:.0f} mm) - the line is '
                         f'printed on top of itself')
        if not (m['w_mm'] > m['h_mm']):
            flags.append(f'portrait {m["w_mm"]:.0f}x{m["h_mm"]:.0f} mm')
        hdr = m.get('header')
        hdr_s = '' if not hdr else f" header ink {hdr['h']:.2f} mm, span {hdr['span'][1] - hdr['span'][0]:.1f} mm"
        print(f"  {m['page']}: {m['w_mm']:.0f}x{m['h_mm']:.0f} mm · margin {m['margin']:.2f} mm · "
              f"fill {m['fill'] * 100:.1f}% · words {m.get('words', 0)} · smallest ink "
              f"{(m['min_word']['h'] if m.get('min_word') else float('nan')):.2f} mm{hdr_s}"
              + ('' if not flags else '  ← ' + '; '.join(flags)))
        if flags:
            failures.append((m['page'], flags))

    print()
    print(f'worst margin {worst_margin[0]:.2f} mm on {worst_margin[1]} (needs >= {MARGIN_MM})')
    if worst_word[1]:
        print(f'smallest printed ink {worst_word[0]:.2f} mm on {worst_word[1]} (needs >= {MIN_WORD_MM})')
    print(f'pages with a failing number: {len(failures)} of {len(files)}')
    return 1 if failures else 0


if __name__ == '__main__':
    sys.exit(main())
