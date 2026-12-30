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


# Which mark the app wears. One constant, because the name and the mark are chosen together and the icon pipeline
# (the launcher, the store, the adaptive layers) must not be edited in four places for one decision.
#   sheet   - the current mark: a drawing sheet with the L run and a dimension line
#   forma   - a corner: a thick L, the shape a kitchen is read from first
#   kadro   - a tall frame with one shelf: a wall unit in section
#   misatra - a measuring bar with ticks
MARK = os.environ.get("ICON_MARK", "forma")
# The shell and the ink of each mark. Two colours each, and the shell is part of the picture so the icon reads the
# same on a light launcher and a dark one.
STYLE = {
    "sheet": ((30, 38, 46, 255), (255, 253, 246, 255), (140, 122, 85, 255)),
    "forma": ((35, 38, 43, 255), (192, 123, 62, 255), (192, 123, 62, 255)),
    "kadro": ((22, 35, 63, 255), (233, 238, 246, 255), (233, 238, 246, 255)),
    "misatra": ((35, 38, 43, 255), (192, 123, 62, 255), (192, 123, 62, 255)),
}
# Where each mark sits on the 512 grid, so a crop can be taken from the mark and not from a guess.
MARK_BOX = {
    "sheet": (76, 76, 436, 436),
    "forma": (150, 150, 362, 362),
    "kadro": (141, 141, 371, 371),
    "misatra": (103, 172, 409, 340),
}
SHELL, INK, INK2 = STYLE[MARK]


def draw_artwork(img: Image.Image) -> None:
    """The picture itself, on the 512 grid: the mark, inside the safe zone, on no shell."""
    if MARK == "forma":
        # A corner, filled: a rectangle with the far corner taken out, which is the corner a kitchen is read from.
        ImageDraw.Draw(img).polygon([(150, 150), (250, 150), (250, 250), (362, 250), (362, 362), (150, 362)], fill=INK)
        return
    if MARK == "kadro":
        # A wall unit in section: a frame with one shelf under the opening. The geometry is the one the name was
        # chosen against, in half units: the 1024 preview grid halved onto this 512 grid, so the APK ships the
        # picture that was picked and not a near-miss of it.
        d = ImageDraw.Draw(img)
        d.rectangle([141, 141, 371, 371], fill=INK)
        d.rectangle([189, 189, 323, 323], fill=SHELL)
        d.rectangle([189, 261, 323, 293], fill=INK)
        return
    if MARK == "misatra":
        # A measuring bar with three ticks crossing it, the middle one taller: a scale, not a dumbbell. Same halved
        # geometry as kadro, so the shipped icon is the one the name was chosen against.
        d = ImageDraw.Draw(img)
        d.rectangle([116, 243, 396, 269], fill=INK)
        for x, h in ((150, 120), (256, 168), (362, 120)):
            d.rectangle([x - 13, 256 - h // 2, x + 13, 256 + h // 2], fill=INK)
        return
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
    ImageDraw.Draw(img).rounded_rectangle([0, 0, S - 1, S - 1], radius=96, fill=SHELL)
    draw_artwork(img)
    if size != S:
        img = img.resize((size, size), Image.LANCZOS)
    return img


def draw_round(size: int = S) -> Image.Image:
    """The legacy round icon: the same picture inside a circle, for launchers that ask for a round mask."""
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(img).ellipse([0, 0, S - 1, S - 1], fill=SHELL)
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


def draw_maskable(size: int = S) -> Image.Image:
    """The maskable icon: a full-bleed square the launcher may crop into any shape it likes.

    A maskable icon is cut to a circle, a squircle or a teardrop depending on the phone, and only the middle 66% is
    guaranteed to survive. So this one has no rounded corner to lose - the shell runs to the edge - and the mark sits
    inside the same safe zone the adaptive foreground uses.
    """
    img = Image.new("RGBA", (S, S), SHELL)
    art = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    draw_artwork(art)
    art = art.crop((60, 60, S - 60, S - 60))
    zone = int(S * 0.66)
    art = art.resize((zone, zone), Image.LANCZOS)
    img.paste(art, ((S - zone) // 2, (S - zone) // 2), art)
    if size != S:
        img = img.resize((size, size), Image.LANCZOS)
    return img


def draw_logo(size: int = 64) -> Image.Image:
    """The mark on its own shell, cropped tight, for places that draw it small: the brand strip on the first screen.

    The full icon has air around the mark, which is right on a launcher and wrong at 18 px in a header - the mark
    comes out seven pixels tall and reads as a smudge. This crop keeps the shell and gives the mark the frame.
    """
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(img).rounded_rectangle([0, 0, S - 1, S - 1], radius=96, fill=SHELL)
    draw_artwork(img)
    box = MARK_BOX.get(MARK, (150, 150, 362, 362))
    pad = int((box[2] - box[0]) * 0.34)
    crop = img.crop((max(0, box[0] - pad), max(0, box[1] - pad), min(S, box[2] + pad), min(S, box[3] + pad)))
    return crop.resize((size, size), Image.LANCZOS)


def main() -> None:
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "public")
    out = os.path.abspath(out)
    # Every size a launcher asks for, so the picture is never rescaled by a device that wants a smaller one.
    for size in (48, 72, 96, 144, 192, 512):
        name = f"icon-{size}.png"
        draw_icon(size).save(os.path.join(out, name))
        print("wrote", os.path.join(out, name), size)
    # Dispatched by the name it writes, not by a substring of it: "foreground" ends in "round", so a substring test
    # sent the adaptive foreground the round icon and the launcher got a full-bleed picture to crop.
    for name, size, fn in (
        ("icon-round-512.png", 512, draw_round),
        ("icon-foreground-512.png", 512, draw_foreground),
        ("icon-maskable-512.png", 512, draw_maskable),
        ("icon-maskable-192.png", 192, draw_maskable),
        ("logo-64.png", 64, draw_logo),
    ):
        fn(size).save(os.path.join(out, name))
        print("wrote", os.path.join(out, name), size)


if __name__ == "__main__":
    main()
