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


def draw_artwork(img: Image.Image) -> None:
    """The picture itself, on the 512 grid: the sheet, the L run and the dimension line. No shell."""
    d = ImageDraw.Draw(img)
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


def draw_icon(size: int = S) -> Image.Image:
    """The icon at `size` pixels, drawn on the 512 grid and scaled at the end: the artwork on its dark shell."""
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(img).rounded_rectangle([0, 0, S - 1, S - 1], radius=96, fill=DARK)
    draw_artwork(img)
    if size != S:
        img = img.resize((size, size), Image.LANCZOS)
    return img


def draw_round(size: int = S) -> Image.Image:
    """The legacy round icon: the same picture inside a circle, for launchers that ask for a round mask."""
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(img).ellipse([0, 0, S - 1, S - 1], fill=DARK)
    draw_artwork(img)
    # The sheet's corners sit at 254 of the 256 radius, so the artwork already fits the circle; masking the whole
    # icon is all that is left. Cropping and re-scaling it first pushed the sheet out over the rim.
    out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, S - 1, S - 1], fill=255)
    out.paste(img, (0, 0), mask)
    if size != S:
        out = out.resize((size, size), Image.LANCZOS)
    return out


def draw_foreground(size: int = S) -> Image.Image:
    """The adaptive icon's foreground layer: the artwork inside the 66% safe zone, on transparency.

    Android masks an adaptive icon and only the middle two thirds are guaranteed visible, so the shell is left to
    the background layer and the picture is drawn small and centred. A full-bleed picture here comes out cropped.
    """
    art = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    draw_artwork(art)
    art = art.crop((60, 60, S - 60, S - 60))  # the sheet plus a hair, no dead margin
    zone = int(S * 0.66)
    art = art.resize((zone, zone), Image.LANCZOS)
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    img.paste(art, ((S - zone) // 2, (S - zone) // 2), art)
    if size != S:
        img = img.resize((size, size), Image.LANCZOS)
    return img


def main() -> None:
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "public")
    out = os.path.abspath(out)
    for name, size in (("icon-512.png", 512), ("icon-192.png", 192)):
        draw_icon(size).save(os.path.join(out, name))
        print("wrote", os.path.join(out, name), size)
    for name, size in (("icon-round-512.png", 512), ("icon-foreground-512.png", 512)):
        fn = draw_round if "round" in name else draw_foreground
        fn(size).save(os.path.join(out, name))
        print("wrote", os.path.join(out, name), size)


if __name__ == "__main__":
    main()
