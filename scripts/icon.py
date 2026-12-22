#!/usr/bin/env python3
"""The app icon, drawn in code.

The launcher icon is the first thing a client sees, and the pipeline needs the same picture at 512 for the store and
at every mipmap density inside the APK. Keeping it as a script instead of a checked-in binary means the icon can be
regenerated at any size, the source of truth is readable, and the build never ships a picture nobody can edit.

Design: a drawing sheet (off-white) with the L-shaped kitchen run on it and one dimension line under the plan - the
two things the app does. Colours are the app's own: the base colour and the off-white on the dark shell.

Usage: python3 scripts/icon.py [outdir]
"""
from __future__ import annotations

import os
import sys

from PIL import Image, ImageDraw

DARK = (30, 38, 46, 255)      # #1E262E, the app shell
WHITE = (255, 253, 246, 255)  # #FFFDF6, off-white
GOLD = (140, 122, 85, 255)    # #8C7A55, the base colour

S = 512  # the design grid; every number below is in these units


def draw_icon(size: int = S) -> Image.Image:
    """The icon at `size` pixels, drawn on the 512 grid and scaled at the end."""
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # The shell: a rounded square, the shape Android and the browser both show.
    d.rounded_rectangle([0, 0, S - 1, S - 1], radius=96, fill=DARK)

    # The sheet.
    d.rounded_rectangle([76, 76, 436, 436], radius=40, fill=WHITE)

    # The L-shaped run: the long leg along the bottom, the short leg up the left.
    d.polygon([(128, 326), (384, 326), (384, 276), (184, 276), (184, 140), (128, 140)], fill=GOLD)

    # The dimension line under the plan: a line, two arrowheads, and a tick at each end.
    y = 378
    d.line([(128, y), (384, y)], fill=DARK, width=18)
    d.polygon([(128, y), (128 + 44, y - 26), (128 + 44, y + 26)], fill=DARK)
    d.polygon([(384, y), (384 - 44, y - 26), (384 - 44, y + 26)], fill=DARK)
    for x in (128, 384):
        d.line([(x, 342), (x, 412)], fill=DARK, width=12)

    if size != S:
        img = img.resize((size, size), Image.LANCZOS)
    return img


def main() -> None:
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "public")
    out = os.path.abspath(out)
    for name, size in (("icon-512.png", 512), ("icon-192.png", 192)):
        draw_icon(size).save(os.path.join(out, name))
        print("wrote", os.path.join(out, name), size)


if __name__ == "__main__":
    main()
