#!/usr/bin/env python3
"""Put the drawn icon into the Android project the way a launcher actually reads it.

A Capacitor Android project ships an **adaptive** launcher icon: on Android 8 and up the launcher reads
`mipmap-anydpi-v26/ic_launcher.xml`, which points at a background and a foreground layer, and the plain
`mipmap-*dpi/ic_launcher.png` files are only the fallback for older phones. Writing the picture into those PNGs
alone leaves the launcher showing the template's own artwork - the icon is in the APK and still not on the screen.

So this writes all four things the launcher can ask for:
  * `mipmap-anydpi-v26/ic_launcher.xml` and `ic_launcher_round.xml` - the adaptive icon, pointing at our layers;
  * `values/ic_launcher_background.xml` - the shell colour, so the background layer is the app's own dark;
  * `mipmap-*dpi/ic_launcher_foreground.png` - the artwork inside the 66% safe zone (108dp canvas);
  * `mipmap-*dpi/ic_launcher.png` and `ic_launcher_round.png` - the legacy icons (48/72/96/144/192).

Usage: python3 scripts/android_icons.py <android res dir>   e.g. android/app/src/main/res
"""
from __future__ import annotations

import os
import sys

from icon import DARK, draw_foreground, draw_icon, draw_round

# The launcher's own densities. Legacy icons are 48dp; the adaptive foreground is 108dp.
LEGACY = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
FOREGROUND = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}

ADAPTIVE = (
    '<?xml version="1.0" encoding="utf-8"?>\n'
    '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
    '    <background android:drawable="@color/ic_launcher_background" />\n'
    '    <foreground android:drawable="@mipmap/ic_launcher_foreground" />\n'
    '</adaptive-icon>\n'
)


def main() -> None:
    if len(sys.argv) < 2:
        print("usage: android_icons.py <android res dir>", file=sys.stderr)
        raise SystemExit(2)
    res = os.path.abspath(sys.argv[1])
    if not os.path.isdir(res):
        print("no such res dir:", res, file=sys.stderr)
        raise SystemExit(2)

    written = 0
    for dpi, size in LEGACY.items():
        d = os.path.join(res, f"mipmap-{dpi}")
        os.makedirs(d, exist_ok=True)
        draw_icon(size).save(os.path.join(d, "ic_launcher.png"))
        draw_round(size).save(os.path.join(d, "ic_launcher_round.png"))
        written += 2
    for dpi, size in FOREGROUND.items():
        d = os.path.join(res, f"mipmap-{dpi}")
        os.makedirs(d, exist_ok=True)
        draw_foreground(size).save(os.path.join(d, "ic_launcher_foreground.png"))
        written += 1

    anydpi = os.path.join(res, "mipmap-anydpi-v26")
    os.makedirs(anydpi, exist_ok=True)
    for name in ("ic_launcher.xml", "ic_launcher_round.xml"):
        with open(os.path.join(anydpi, name), "w", encoding="utf-8") as f:
            f.write(ADAPTIVE)
        written += 1

    values = os.path.join(res, "values")
    os.makedirs(values, exist_ok=True)
    colour = "#%02X%02X%02X" % DARK[:3]
    with open(os.path.join(values, "ic_launcher_background.xml"), "w", encoding="utf-8") as f:
        f.write(
            '<?xml version="1.0" encoding="utf-8"?>\n'
            "<resources>\n"
            f'    <color name="ic_launcher_background">{colour}</color>\n'
            "</resources>\n"
        )
    written += 1
    print(f"wrote {written} launcher icon files under {res}")


if __name__ == "__main__":
    main()
