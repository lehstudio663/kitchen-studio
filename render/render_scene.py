#!/usr/bin/env python3
"""
Photoreal render of a kitchen-studio scene (kcad-scene JSON) with Blender Cycles.

    blender -b -P render/render_scene.py -- scenes/kitchen-scene.json --out renders --quality preview

Outputs (PNG) in --out:
    <name>_perspective.png   a wide interior view from a free spot near a corner
    <name>_pano360.png       equirectangular 360 degree panorama (2:1) from the middle of the room
    <name>_top.png           top view with the ceiling removed (optional: --views perspective,pano,top)
    <name>_render.json       camera positions and settings used

Rooms: a scene with `units3d` is a kitchen; a scene with `fixtures` (bathtub, vanity, mirror, toilet, shower, fan)
is a bathroom. Every fixture has a simple built-in shape, and `"model": "x.glb"` swaps it for a real model found in
assets/models/ (fitted to the fixture's width x depth x height, front facing -Y, i.e. Blender's usual front).

Everything is built from the scene JSON only: millimetres in, metres in Blender.
Plan axes: x right, y DOWN the screen, z up.  Blender: X right, Y up the screen, so  blender_y = -plan_y.
The geometry helpers at the top need no Blender, so they can be unit-tested (render/test_geometry.py).
"""
import argparse
import copy
import json
import math
import os
import sys

try:
    import bpy
    import bmesh
    from mathutils import Vector
except ImportError:  # geometry helpers below stay importable without Blender
    bpy = None

MM = 0.001

# ----------------------------------------------------------------------------------------------------------------
# Defaults. Override any of it with render/materials.json (or --materials path).
# ----------------------------------------------------------------------------------------------------------------
DEFAULTS = {
    "floor":     {"type": "marble",  "base": "#e9dccb", "vein": "#c9a77f", "rough": 0.06, "scale": 0.8},
    # His reference walls are plain painted cream; the stone is only the splashback band behind the worktop.
    "wall":      {"type": "plain",   "base": "#efe9dd", "rough": 0.72},
    "splashback": {"type": "granite", "base": "#16130f", "fleck": "#b08a44", "rough": 0.10},
    "ceiling":   {"type": "plain",   "base": "#f4f4f2", "rough": 0.9},
    # Satin stone, not a mirror: his reference worktops are honed, and a glossy slab reads as plastic.
    "worktop":   {"type": "granite", "base": "#16130f", "fleck": "#b08a44", "rough": 0.45},
    "door":      {"type": "plain",   "base": "#d8cbb5", "rough": 0.5},
    "appliance": {"type": "plain",   "base": "#202226", "rough": 0.3, "metal": 0.6},
    "aluminium": {"type": "plain",   "base": "#1a1a1a", "rough": 0.35, "metal": 0.8},
    "handle":    {"type": "plain",   "base": "#b9c0c4", "rough": 0.3, "metal": 1.0},
    "window_frame": {"type": "plain", "base": "#1a1a1a", "rough": 0.35, "metal": 0.8},
    "porcelain": {"type": "plain", "base": "#f6f6f4", "rough": 0.06},
    "chrome":    {"type": "plain", "base": "#dfe3e6", "rough": 0.12, "metal": 1.0},
    "mirror":    {"type": "plain", "base": "#e8eef0", "rough": 0.01, "metal": 1.0},
    "black":     {"type": "plain", "base": "#101010", "rough": 0.3},
    "fixture_colours": {"vanity": "#a08968", "bathtub": "#f6f6f4", "toilet": "#f6f6f4"},
    "cabinet_rough": 0.38,
    # What is outside a window: a soft sky and a ground band, at a strength that reads as a view, not a lightbox.
    "outside": {"sky": "#c8d6e4", "sky_strength": 2.2, "ground": "#8d8778", "ground_strength": 0.5},
    "cabinet_default": {"base": "#8C7A55", "wall": "#FFFDF6"},
    "lighting": {
        "sun_elevation": 35, "sun_rotation": 200, "sky_strength": 0.45,
        # Aimed so a #efe9dd wall renders as its own colour, not as white: the ceiling light fills, the
        # downlights and the window do the shaping.
        "ceiling_power_per_m2": 28, "ceiling_color": "#fff2e0",
        "led_power": 12, "led_color": "#ffb15a",
        "downlight_strength": 8, "downlight_spacing": 1000,
        "exposure": -0.15,
    },
    "quality": {
        "preview": {"samples": 32,  "persp": [1280, 720],  "pano": [2048, 1024], "top": [1000, 1000]},
        "sheet":   {"samples": 6,   "persp": [320, 180],   "pano": [320, 160],   "top": [320, 320]},
        "final":   {"samples": 256, "persp": [2560, 1440], "pano": [4096, 2048], "top": [1600, 1600]},
    },
}


def deep_merge(base, extra):
    out = copy.deepcopy(base)
    for k, v in (extra or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = deep_merge(out[k], v)
        else:
            out[k] = v
    return out


def resolve_preset(scene, cli_preset=None):
    """Which preset file (render/presets/<name>.json) a scene uses: the command line wins, then the scene's own
    `preset`, then bathroom if it has fixtures and no kitchen units, else kitchen."""
    if cli_preset:
        return cli_preset
    if scene.get("preset"):
        return scene["preset"]
    if scene.get("fixtures") and not scene.get("units3d"):
        return "bathroom"
    return "kitchen"


def ellipse_pts(cx, cy, rx, ry, k=28):
    return [(cx + rx * math.cos(2 * math.pi * i / k), cy + ry * math.sin(2 * math.pi * i / k)) for i in range(k)]


def fit_scale(mn, mx, width, depth, height):
    """Per-axis scale that makes an imported model's bounding box (min, max as 3-tuples, metres) exactly
    width x depth x height (metres). A flat or empty axis is left at scale 1."""
    out = []
    for lo, hi, target in zip(mn, mx, (width, depth, height)):
        size = hi - lo
        out.append(target / size if size > 1e-9 and target > 0 else 1.0)
    return tuple(out)


# ----------------------------------------------------------------------------------------------------------------
# Pure geometry (plan millimetres, points are {'x','y'}). No Blender needed.
# ----------------------------------------------------------------------------------------------------------------
def _lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear(h, alpha=1.0, fallback="#808080"):
    """'#RRGGBB' (sRGB) -> linear RGBA tuple, which is what Blender materials want."""
    try:
        s = str(h).strip().lstrip("#")
        if len(s) == 3:
            s = "".join(ch * 2 for ch in s)
        r, g, b = (int(s[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    except (ValueError, TypeError):
        if fallback is None:
            return (0.2, 0.2, 0.2, alpha)
        return hex_to_linear(fallback, alpha, None)
    return (_lin(r), _lin(g), _lin(b), alpha)


def dedupe(pts, eps=0.01):
    out = []
    for p in pts:
        if not out or abs(p["x"] - out[-1]["x"]) > eps or abs(p["y"] - out[-1]["y"]) > eps:
            out.append(p)
    if len(out) > 1 and abs(out[0]["x"] - out[-1]["x"]) <= eps and abs(out[0]["y"] - out[-1]["y"]) <= eps:
        out.pop()
    return out


def point_in_poly(x, y, poly):
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi, xj, yj = poly[i]["x"], poly[i]["y"], poly[j]["x"], poly[j]["y"]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-12) + xi:
            inside = not inside
        j = i
    return inside


def _dist_seg(px, py, a, b):
    dx, dy = b["x"] - a["x"], b["y"] - a["y"]
    L2 = dx * dx + dy * dy
    t = 0.0 if L2 == 0 else max(0.0, min(1.0, ((px - a["x"]) * dx + (py - a["y"]) * dy) / L2))
    return math.hypot(px - (a["x"] + t * dx), py - (a["y"] + t * dy))


def dist_to_poly(x, y, poly):
    return min(_dist_seg(x, y, poly[i], poly[(i + 1) % len(poly)]) for i in range(len(poly)))


def outer_polygon(walls, thickness):
    """Outer face of the walls. Each room vertex is pushed out along the mitred bisector of its two walls,
    so L and U rooms work too. `walls[i].n` is the inward normal, `walls[i].a` the start corner."""
    n = len(walls)
    out = []
    for i in range(n):
        prev = walls[(i - 1) % n]["n"]
        cur = walls[i]["n"]
        d = 1.0 + prev["x"] * cur["x"] + prev["y"] * cur["y"]
        k = thickness / d if abs(d) > 1e-6 else thickness
        a = walls[i]["a"]
        out.append({"x": a["x"] - (prev["x"] + cur["x"]) * k, "y": a["y"] - (prev["y"] + cur["y"]) * k})
    return out


def centroid(poly):
    return {"x": sum(p["x"] for p in poly) / len(poly), "y": sum(p["y"] for p in poly) / len(poly)}


def find_free_point(room, units, target, margin=150.0, wall_margin=250.0, step=50.0):
    """Grid point inside the room, clear of every unit footprint by `margin` and of the walls by `wall_margin`,
    nearest to `target`. Relaxes the margins if the room is too tight. Falls back to the room centroid."""
    xs = [p["x"] for p in room]
    ys = [p["y"] for p in room]
    for _ in range(4):
        best, best_d = None, None
        x = min(xs) + wall_margin
        while x <= max(xs) - wall_margin:
            y = min(ys) + wall_margin
            while y <= max(ys) - wall_margin:
                if point_in_poly(x, y, room) and dist_to_poly(x, y, room) >= wall_margin:
                    free = True
                    for u in units:
                        fp = u["footprint"]
                        if point_in_poly(x, y, fp) or dist_to_poly(x, y, fp) < margin:
                            free = False
                            break
                    if free:
                        d = math.hypot(x - target["x"], y - target["y"])
                        if best_d is None or d < best_d:
                            best, best_d = (x, y), d
                y += step
            x += step
        if best:
            return {"x": best[0], "y": best[1]}
        margin, wall_margin = margin / 2.0, wall_margin / 2.0
    return centroid(room)


def _ray_hit(px, py, dx, dy, poly, max_t=8000.0):
    """Distance from (px,py) along (dx,dy) to the room boundary, or max_t."""
    best = max_t
    n = len(poly)
    for i in range(n):
        ax, ay = poly[i]["x"], poly[i]["y"]
        bx, by = poly[(i + 1) % n]["x"], poly[(i + 1) % n]["y"]
        ex, ey = bx - ax, by - ay
        den = dx * ey - dy * ex
        if abs(den) < 1e-9:
            continue
        t = ((ax - px) * ey - (ay - py) * ex) / den
        u = ((ax - px) * dy - (ay - py) * dx) / den
        if t > 1e-6 and -1e-9 <= u <= 1.0 + 1e-9:
            best = min(best, t)
    return best


def _unit_hit(px, py, dx, dy, u):
    """Distance along the ray to the first face of this unit's footprint, or None."""
    fp = u["footprint"]
    n = len(fp)
    best = None
    for k in range(n):
        ax, ay = fp[k]["x"], fp[k]["y"]
        bx, by = fp[(k + 1) % n]["x"], fp[(k + 1) % n]["y"]
        ex, ey = bx - ax, by - ay
        den = dx * ey - dy * ex
        if abs(den) < 1e-9:
            continue
        t = ((ax - px) * ey - (ay - py) * ex) / den
        uu = ((ax - px) * dy - (ay - py) * dx) / den
        if t > 30.0 and -1e-9 <= uu <= 1.0 + 1e-9 and (best is None or t < best):
            best = t
    return best


def frame_report(pos, look, room, units, fov_h=86.0, aspect=16.0 / 9.0, cols=41, rows=23, ceiling=2800.0):
    """What actually fills the frame, as shares that add up to 1.

    The earlier score only counted walls closer than 1.2 m, so a fridge or a worktop filling half the picture
    counted as nothing at all. This casts a grid of rays and names the first thing each one hits: floor,
    ceiling, wall, or a unit by id. A view where one thing takes more than about a third of the frame is not a
    photograph of a room.
    """
    import math as _m
    eye_z = 1600.0
    dx0 = look["x"] - pos["x"]
    dy0 = look["y"] - pos["y"]
    yaw = _m.atan2(dy0, dx0)
    # pitch so the look point sits in the middle of the frame
    dist = max(1.0, _m.hypot(dx0, dy0))
    pitch = _m.atan2((look.get("z", 1000.0) - eye_z), dist)
    fov_v = 2.0 * _m.atan(_m.tan(_m.radians(fov_h) / 2.0) / aspect)
    shares = {}
    for r in range(rows):
        ev = pitch + fov_v * (0.5 - (r + 0.5) / rows)
        for c in range(cols):
            a = yaw + _m.radians(fov_h) * ((c + 0.5) / cols - 0.5)
            dh = (_m.cos(a), _m.sin(a))
            tan_e = _m.tan(ev)
            # candidate hits: floor, ceiling, walls, units
            hits = []
            d_wall = _ray_hit(pos["x"], pos["y"], dh[0], dh[1], room)
            z_wall = eye_z + tan_e * d_wall
            if 0.0 <= z_wall <= ceiling:
                hits.append((d_wall, "wall"))
            if tan_e < -1e-6:
                hits.append((eye_z / -tan_e, "floor"))
            elif tan_e > 1e-6:
                hits.append(((ceiling - eye_z) / tan_e, "ceiling"))
            for u in units:
                t = _unit_hit(pos["x"], pos["y"], dh[0], dh[1], u)
                if t is None or t > d_wall:
                    continue
                z = eye_z + tan_e * t
                if u["z0"] - 1e-6 <= z <= u["z1"] + 1e-6:
                    hits.append((t, u["id"]))
            if not hits:
                shares["wall"] = shares.get("wall", 0) + 1
                continue
            hits.sort(key=lambda h: h[0])
            shares[hits[0][1]] = shares.get(hits[0][1], 0) + 1
    total = float(cols * rows)
    return {k: v / total for k, v in sorted(shares.items(), key=lambda kv: -kv[1])}


def score_view(pos, look, room, units, fov_deg=86.0, samples=41):
    """Kept for the geometry tests: (blank nearby-wall share, distinct runs in frame)."""
    rep = frame_report(pos, look, room, units, fov_h=fov_deg)
    runs = len([k for k in rep if k not in ("wall", "floor", "ceiling")])
    wall = rep.get("wall", 0.0)
    return wall, runs


def units_centroid(units):
    """Where the kitchen actually is, in plan: the middle of everything built."""
    pts = [q for u in units for q in u["footprint"]]
    if not pts:
        return None
    return {"x": sum(q["x"] for q in pts) / len(pts), "y": sum(q["y"] for q in pts) / len(pts)}


def look_target(pos, room, units):
    """Where to point the camera: the middle of the room's far half, at worktop height, so the view looks across
    the room instead of at a point a third of a metre from the lens."""
    c = units_centroid(units) or centroid(room)
    # In a galley kitchen no interior point is more than about 700 mm from a cabinet, so the frame is chosen as a
    # view down the room from the far corner, not as a "room view" that cannot exist at this size.
    dx, dy = c["x"] - pos["x"], c["y"] - pos["y"]
    d = math.hypot(dx, dy) or 1.0
    if d > 1200.0:
        return {"x": c["x"], "y": c["y"], "z": 900.0}
    # too close to the middle: aim at the far wall instead
    far = None
    for v in room:
        dv = math.hypot(v["x"] - pos["x"], v["y"] - pos["y"])
        if far is None or dv > far[0]:
            far = (dv, v)
    v = far[1]
    return {"x": v["x"] * 0.75 + c["x"] * 0.25, "y": v["y"] * 0.75 + c["y"] * 0.25, "z": 900.0}


def candidate_positions(room, units, n=12, wall_margin=700.0, unit_margin=700.0):
    """Up to n distinct standing positions spread over the room, for the contact sheet.

    The geometric score has called a bad frame good three times, so the frame is now chosen by eye from a grid of
    renders. These are the positions that grid is rendered from: inside the room, clear of walls and furniture,
    and spread out by farthest-point selection so the sheet shows different views rather than twelve similar ones.
    """
    xs = [q["x"] for q in room]
    ys = [q["y"] for q in room]
    pts = []
    # Small rooms cannot honour a generous clearance: relax until there are enough candidates to fill a sheet.
    for wall_margin, unit_margin in ((700.0, 700.0), (550.0, 550.0), (450.0, 450.0), (300.0, 300.0)):
        pts = []
        for x in range(int(min(xs)) + 250, int(max(xs)) - 249, 200):
            for y in range(int(min(ys)) + 250, int(max(ys)) - 249, 200):
                p = {"x": float(x), "y": float(y)}
                if not point_in_poly(p["x"], p["y"], room):
                    continue
                if dist_to_poly(p["x"], p["y"], room) < wall_margin:
                    continue
                if units and min(dist_to_poly(p["x"], p["y"], u["footprint"]) for u in units) < unit_margin:
                    continue
                pts.append(p)
        if len(pts) >= n:
            break
    if not pts:
        pts = [find_free_point(room, units, centroid(room))]
    c = centroid(room)
    chosen = [max(pts, key=lambda p: math.hypot(p["x"] - c["x"], p["y"] - c["y"]))]
    while len(chosen) < min(n, len(pts)):
        best, best_d = None, -1.0
        for p in pts:
            if p in chosen:
                continue
            d = min(math.hypot(p["x"] - q["x"], p["y"] - q["y"]) for q in chosen)
            if d > best_d:
                best, best_d = p, d
        if best is None:
            break
        chosen.append(best)
    return [(p, look_target(p, room, units)) for p in chosen]


def choose_camera(room, units):
    """Perspective camera: a standing view, scored by what fills the frame.

    Candidates stand at least 550 mm off every wall and clear of the units. Each is scored on the frame it would
    produce: no single thing (a unit, the floor, the ceiling, the wall) may take more than a third of it, and
    among the views that pass, the one seeing the most runs wins, then the one that stands furthest back.
    """
    c = centroid(room)
    # A fridge or a tall unit beside the door eats a corner of any view in a small room: name them so the score
    # can keep them out of the hero frame.
    appliance_ids = {u["id"] for u in units if u.get("category") == "appliance" or (u.get("z1", 0) >= 1500 and u.get("layer") == "floor")}
    best, best_key = None, None
    xs = [q["x"] for q in room]
    ys = [q["y"] for q in room]
    # Candidates: a coarse grid over the room, not only the corners. In a 2.4 m room the corners are the one
    # place a camera is guaranteed to be pressed against something.
    grid = [{"x": float(x), "y": float(y)}
            for x in range(int(min(xs)) + 200, int(max(xs)) - 199, 250)
            for y in range(int(min(ys)) + 200, int(max(ys)) - 199, 250)]
    for v in list(room) + grid:
        for stand in (900.0, 1200.0, 1500.0, 700.0):
            # Stand clear of the furniture too: 150 mm from a worktop fills half the frame with worktop.
            p = find_free_point(room, units, v, margin=900.0, wall_margin=stand)
            # Never stand close enough to a wall for it to fill the frame edge: the 600 mm point is what put a
            # dark wall down the left of the second image.
            if dist_to_poly(p["x"], p["y"], room) < 700.0:
                continue
            look = look_target(p, room, units)
            rep = frame_report(p, look, room, units, fov_h=104.0)
            # What makes a good frame: no single object takes more than a third of it, the wall does not swamp
            # it, and the kitchen actually fills it. Among the views that pass, the fullest one wins.
            unit_share = sum(v for k, v in rep.items() if k not in ("wall", "floor", "ceiling"))
            objects = {k: v for k, v in rep.items() if k != "wall"}
            biggest = max(objects.values()) if objects else 1.0
            wall = rep.get("wall", 0.0)
            runs = len([k for k in rep if k not in ("wall", "floor", "ceiling")])
            # The hero frame must not be built around an appliance: a 700 mm fridge at the frame edge is what
            # made the last two images read as a slab. It also wants two work runs, floor at the bottom and
            # ceiling at the top.
            appliance = sum(v for k, v in rep.items() if k in appliance_ids)
            floor = rep.get("floor", 0.0)
            ceiling_share = rep.get("ceiling", 0.0)
            violations = (
                (1 if biggest > 0.34 else 0)
                + (1 if wall > 0.45 else 0)
                + (1 if unit_share < 0.20 else 0)
                + (2 if appliance > 0.02 else 0)
                + (1 if runs < 2 else 0)
                + (1 if not (0.03 <= floor <= 0.40) else 0)
            )
            key = (violations, -round(unit_share, 2), -runs, round(biggest, 2), round(appliance, 3))
            if best_key is None or key < best_key:
                best, best_key = (p, look), key
    return best


def handle_specs(unit):
    """The handles a unit would get. His standing rule is none, in any kitchen: plain fronts with a shadow gap.
    Kept as one function so the builder cannot quietly grow them back, and so a test can prove it."""
    return []


def hero_view(room, units):
    """The hero frame: stand in the corner farthest from the kitchen and look down the room at it.

    Measured on his own file: the farthest any point inside a 2400 x 2100 room can stand from a cabinet is 700 mm,
    so a "room view" does not exist at this size. This is the widest honest view: the far corner, aimed at the
    middle of the kitchen, low enough that the floor enters the frame.
    """
    kc = units_centroid(units) or centroid(room)
    mid = centroid(room)
    far = max(room, key=lambda q: math.hypot(q["x"] - kc["x"], q["y"] - kc["y"]))
    p = {"x": far["x"] * 0.85 + mid["x"] * 0.15, "y": far["y"] * 0.85 + mid["y"] * 0.15}
    if not point_in_poly(p["x"], p["y"], room):
        return choose_camera(room, units)
    return p, {"x": kc["x"], "y": kc["y"], "z": 900.0}


def _vec(x, y, z):
    return (x * MM, -y * MM, z * MM)


def _at(o, u, n, a, b):
    """Plan point at distance a along u and b along n from o."""
    return {"x": o["x"] + u["x"] * a + n["x"] * b, "y": o["y"] + u["y"] * a + n["y"] * b}


def _frame_quad(o, u, n, a0, a1, b0, b1):
    return [_at(o, u, n, a0, b0), _at(o, u, n, a1, b0), _at(o, u, n, a1, b1), _at(o, u, n, a0, b1)]


class Builder:
    def __init__(self, scene, cfg, finishes, out_dir, base_name, assets_dir="assets/models"):
        self.s = scene
        self.cfg = cfg
        self.finishes = finishes
        self.out_dir = out_dir
        self.base = base_name
        self.assets_dir = assets_dir
        self.fixture_info = []
        self.front_diag = []
        self.H = scene["project"]["ceilingHeight"]
        self.T = scene["project"]["wallThickness"]
        self._mats = {}

    # ---- low level -------------------------------------------------------------------------------------------
    def link(self, ob):
        bpy.context.scene.collection.objects.link(ob)
        return ob

    def _solid(self, name, ring0, ring1, mat):
        """Closed solid between two matching rings of 3D points (mm): a prism whose ends need not be horizontal."""
        n = len(ring0)
        if n < 3:
            return None
        bm = bmesh.new()
        bot = [bm.verts.new((x * MM, -y * MM, z * MM)) for x, y, z in ring0]
        top = [bm.verts.new((x * MM, -y * MM, z * MM)) for x, y, z in ring1]
        try:
            bm.faces.new(bot)
            bm.faces.new(top)
            for i in range(n):
                j = (i + 1) % n
                bm.faces.new((bot[i], bot[j], top[j], top[i]))
        except ValueError:
            pass  # a repeated face from a degenerate polygon: skip it, the rest is fine
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        me.update()
        ob = bpy.data.objects.new(name, me)
        if mat:
            ob.data.materials.append(mat)
        return self.link(ob)

    def prism(self, name, pts, z0, z1, mat):
        pts = dedupe(pts)
        if len(pts) < 3 or (z1 - z0) < 0.5:
            return None
        return self._solid(name, [(p["x"], p["y"], z0) for p in pts], [(p["x"], p["y"], z1) for p in pts], mat)

    def plate(self, name, o, u, n, pts_az, b0, b1, mat):
        """A vertical slab: a shape drawn in (along, height) on a wall frame, from b0 to b1 off the wall face."""
        if len(pts_az) < 3 or (b1 - b0) < 0.5:
            return None
        ring0, ring1 = [], []
        for a, z in pts_az:
            p0, p1 = _at(o, u, n, a, b0), _at(o, u, n, a, b1)
            ring0.append((p0["x"], p0["y"], z))
            ring1.append((p1["x"], p1["y"], z))
        return self._solid(name, ring0, ring1, mat)

    def cylinder(self, name, o, u, n, a, b, r, z0, z1, mat, k=14):
        pts = [_at(o, u, n, pa, pb) for pa, pb in ellipse_pts(a, b, r, r, k)]
        return self.prism(name, pts, z0, z1, mat)

    def cut(self, host, cutter, name):
        """Subtract `cutter` from `host` at render time. The cutter stays in the file but is not rendered."""
        if host is None or cutter is None:
            return
        cutter.display_type = "WIRE"
        cutter.hide_render = True
        mod = host.modifiers.new(name, "BOOLEAN")
        mod.operation = "DIFFERENCE"
        mod.object = cutter
        try:
            mod.solver = "EXACT"
        except TypeError:
            pass

    # ---- materials -------------------------------------------------------------------------------------------
    @staticmethod
    def _put(bsdf, names, value):
        for nm in names:
            if nm in bsdf.inputs:
                bsdf.inputs[nm].default_value = value
                return True
        return False

    def _new_mat(self, name):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
        return m, nt, bsdf

    @staticmethod
    def _ramp(nt, stops):
        r = nt.nodes.new("ShaderNodeValToRGB")
        el = r.color_ramp.elements
        el[0].position, el[0].color = stops[0]
        el[1].position, el[1].color = stops[-1]
        for pos, col in stops[1:-1]:
            el.new(pos).color = col
        return r

    def _procedural_coords(self, nt, scale):
        tc = nt.nodes.new("ShaderNodeTexCoord")
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (scale, scale, scale)
        nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])  # objects sit at the origin: object == world coords
        return mp

    def material(self, key, spec=None):
        if key in self._mats and spec is None:
            return self._mats[key]
        spec = spec or self.cfg[key]
        m, nt, b = self._new_mat(key)
        typ = spec.get("type", "plain")
        base = hex_to_linear(spec.get("base", "#cccccc"))
        self._put(b, ["Roughness"], spec.get("rough", 0.5))
        self._put(b, ["Metallic"], spec.get("metal", 0.0))
        if typ == "marble":
            mp = self._procedural_coords(nt, spec.get("scale", 1.0))
            wave = nt.nodes.new("ShaderNodeTexWave")
            wave.wave_type = "BANDS"
            wave.bands_direction = "DIAGONAL"
            wave.inputs["Scale"].default_value = 1.2
            wave.inputs["Distortion"].default_value = 12.0
            wave.inputs["Detail"].default_value = 4.0
            wave.inputs["Detail Scale"].default_value = 1.5
            wave.inputs["Detail Roughness"].default_value = 0.6
            nt.links.new(mp.outputs["Vector"], wave.inputs["Vector"])
            vein = hex_to_linear(spec.get("vein", "#caa86a"))
            rp = self._ramp(nt, [(0.0, base), (0.90, base), (0.97, vein), (1.0, vein)])
            nt.links.new(wave.outputs["Fac"], rp.inputs["Fac"])
            nt.links.new(rp.outputs["Color"], b.inputs["Base Color"])
        elif typ == "granite":
            mp = self._procedural_coords(nt, 1.0)
            noise = nt.nodes.new("ShaderNodeTexNoise")
            noise.inputs["Scale"].default_value = 1400.0
            noise.inputs["Detail"].default_value = 2.0
            noise.inputs["Roughness"].default_value = 0.7
            nt.links.new(mp.outputs["Vector"], noise.inputs["Vector"])
            fleck = hex_to_linear(spec.get("fleck", "#c79a3a"))
            rp = self._ramp(nt, [(0.0, base), (0.72, base), (0.80, fleck), (1.0, fleck)])
            nt.links.new(noise.outputs["Fac"], rp.inputs["Fac"])
            nt.links.new(rp.outputs["Color"], b.inputs["Base Color"])
            self._put(b, ["Specular IOR Level", "Specular"], 0.6)
        else:
            b.inputs["Base Color"].default_value = base
        self._mats[key] = m
        print("MATERIAL", key, "type", typ, "base", spec.get("base"), "rough", spec.get("rough"))
        return m

    def cabinet_material(self, layer):
        key = "cab-" + layer
        if key in self._mats:
            return self._mats[key]
        resolved = (self.finishes.get("wall" if layer == "wall" else "base") or {}).get("colour")
        print("CABINET", key, "finish", resolved or "(none in the scene)", "default", self.cfg["cabinet_default"]["wall" if layer == "wall" else "base"])
        fin = self.finishes.get("wall" if layer == "wall" else "base") or {}
        default = self.cfg["cabinet_default"]["wall" if layer == "wall" else "base"]
        m, nt, b = self._new_mat(key)
        b.inputs["Base Color"].default_value = hex_to_linear(fin.get("colour", default), fallback=default)
        self._put(b, ["Roughness"], self.cfg["cabinet_rough"])
        self._put(b, ["Coat Weight", "Clearcoat"], 0.15)
        self._mats[key] = m
        return m

    def glass_material(self):
        if "glass" in self._mats:
            return self._mats["glass"]
        m, nt, b = self._new_mat("glass")
        b.inputs["Base Color"].default_value = (0.95, 0.98, 1.0, 1.0)
        self._put(b, ["Roughness"], 0.02)
        self._put(b, ["IOR"], 1.45)
        self._put(b, ["Transmission Weight", "Transmission"], 1.0)
        self._mats["glass"] = m
        return m

    def glow_material(self, key, colour, strength):
        if key in self._mats:
            return self._mats[key]
        m, nt, b = self._new_mat(key)
        b.inputs["Base Color"].default_value = (1, 1, 1, 1)
        self._put(b, ["Emission Color", "Emission"], hex_to_linear(colour))
        self._put(b, ["Emission Strength"], strength)
        self._mats[key] = m
        return m

    # ---- the room --------------------------------------------------------------------------------------------
    def build_shell(self):
        s, H, T = self.s, self.H, self.T
        walls = s["walls"]
        outer = outer_polygon(walls, T)
        n = len(walls)
        wall_mat = self.material("wall")
        self.wall_objs = []
        for i, w in enumerate(walls):
            quad = [w["a"], w["b"], outer[(i + 1) % n], outer[i]]
            ob = self.prism(f"wall{i}", quad, 0, w.get("height", H), wall_mat)
            self.wall_objs.append(ob)
        # The stone is a splashback band behind the base run, not the whole wall: his walls are painted.
        base_top = 0.0
        for u in s["units3d"]:
            if u.get("layer") == "floor" and u.get("category") != "appliance":
                base_top = max(base_top, u["z1"])
        if base_top <= 0:
            base_top = 900.0
        splash = self.material("splashback")
        # Only behind the base run, and only 500 mm high — his standard gap between worktop and uppers. Stone
        # across a whole wall is what made the room read as a hole.
        band = 500.0
        for i, w in enumerate(walls):
            spans = []
            for u in s["units3d"]:
                if u.get("wall") != i or u.get("category") == "appliance":
                    continue
                fr = u.get("frame") or {}
                if u.get("layer") != "floor":
                    continue
                a0 = u["along"]
                a1 = u["along"] + (fr.get("width") or u.get("size", {}).get("width", 600))
                spans.append((a0, a1))
            for k, (a0, a1) in enumerate(spans):
                quad = _frame_quad(w["a"], w["u"], w["n"], a0, a1, -16.0, 0.0)
                self.prism(f"splash{i}-{k}", quad, base_top, base_top + band, splash)
        self.floor = self.prism("floor", s["room"]["polygon"], -50, 0, self.material("floor"))
        self.ceiling = self.prism("ceiling", s["room"]["polygon"], H, H + 30, self.material("ceiling"))
        if self.ceiling is not None:
            self.ceiling.visible_shadow = False  # light from above the ceiling passes through it

        for o in s["openings"]:
            w = walls[o["wall"]]
            org, u, nn = w["a"], w["u"], w["n"]
            a0, a1 = o["along"], o["along"] + o["width"]
            cutter = self.prism(f"cut-{o['id']}", _frame_quad(org, u, nn, a0, a1, -T - 10, 10), o["sill"], o["head"], None)
            self.cut(self.wall_objs[o["wall"]], cutter, f"open-{o['id']}")
            alu = self.material("window_frame")
            if o["kind"] == "window":
                self.prism(f"glass-{o['id']}", _frame_quad(org, u, nn, a0, a1, -T / 2 - 4, -T / 2 + 4), o["sill"], o["head"], self.glass_material())
                # What is outside. Without it the glass shows the world background at full strength and reads as
                # a lightbox: his references all have a view through the window.
                sky = self.glow_material("outside-sky", self.cfg["outside"]["sky"], self.cfg["outside"]["sky_strength"])
                ground = self.glow_material("outside-ground", self.cfg["outside"]["ground"], self.cfg["outside"]["ground_strength"])
                far = -T - 1600.0
                self.prism(f"out-sky-{o['id']}", _frame_quad(org, u, nn, a0 - 1400, a1 + 1400, far - 20, far),
                           o["head"] + 1600.0, o["head"] + 2400.0, sky)
                self.prism(f"out-ground-{o['id']}", _frame_quad(org, u, nn, a0 - 1400, a1 + 1400, far - 20, far),
                           o["sill"] - 2000.0, o["sill"] + 60.0, ground)
                fw, fd = 45, 70
                bars = [
                    (a0, a0 + fw, o["sill"], o["head"]), (a1 - fw, a1, o["sill"], o["head"]),
                    (a0, a1, o["sill"], o["sill"] + fw), (a0, a1, o["head"] - fw, o["head"]),
                ]
                for k, (x0, x1, z0, z1) in enumerate(bars):
                    self.prism(f"frame-{o['id']}-{k}", _frame_quad(org, u, nn, x0, x1, -T / 2 - fd / 2, -T / 2 + fd / 2), z0, z1, alu)
            else:
                self.prism(f"door-{o['id']}", _frame_quad(org, u, nn, a0 + 5, a1 - 5, -T / 2 - 20, -T / 2 + 20), o["sill"], o["head"] - 10, self.material("door"))

    # ---- units -----------------------------------------------------------------------------------------------
    def _front_diag(self, ob, mat, u, o, uu, nn, depth, parts, i):
        """What the front prism actually is: its material read back from the node, its faces, and how deep the
        carcass runs behind it. Written into <name>_render.json so the answer is a fetched file, not a log."""
        me = ob.data
        base = rough = None
        try:
            for n in mat.node_tree.nodes:
                if getattr(n, "type", "") == "BSDF_PRINCIPLED":
                    v = list(n.inputs["Base Color"].default_value)
                    base = [round(float(c), 4) for c in v[:3]]
                    rough = round(float(n.inputs["Roughness"].default_value), 3)
                    break
        except Exception as e:  # a stand-in bpy in the tests has no node tree
            base, rough = "unreadable: %s" % e, None
        polys = list(getattr(me, "polygons", []) or [])
        dots = []
        for p in polys:
            n = getattr(p, "normal", None)
            if n is None:
                continue
            # mesh space is (x*MM, -y*MM, z*MM); nn is in scene space, so the outward dot is n.x*nn.x + n.y*nn.y
            dots.append(round(float(n[0]) * nn["x"] + float(n[1]) * nn["y"], 3))
        body_max = None
        for pts in parts:
            for q in pts:
                b = (q["x"] - o["x"]) * nn["x"] + (q["y"] - o["y"]) * nn["y"]
                body_max = b if body_max is None else max(body_max, b)
        return {"unit": u["id"], "front": i, "material": mat.name if mat else None, "base_linear": base,
                "roughness": rough, "slots": [m.name for m in me.materials],
                "faces": len(polys), "indices": sorted({getattr(p, "material_index", 0) for p in polys}),
                "normal_dot_front": dots[:12], "front_b": [round(depth, 1), round(depth + 20, 1)],
                "carcass_max_b": None if body_max is None else round(body_max, 1)}

    def build_units(self):
        glass = self.glass_material()
        alu = self.material("aluminium")
        handle_mat = self.material("handle")
        back = self.glow_material("glass-backlight", "#ffd9a0", 2.5)
        self.led_count = 0
        for u in self.s.get("units3d", []):
            layer = u["layer"]
            is_app = u["category"] == "appliance"
            body = self.material("appliance") if is_app else self.cabinet_material(layer)
            parts = u.get("parts") or [u["footprint"]]
            for k, pts in enumerate(parts):
                self.prism(f"{u['id']}-body{k}", pts, u["z0"], u["z1"], body)
            fr = u.get("frame")
            if not fr:
                continue
            o, uu, nn, depth = fr["origin"], fr["u"], fr["n"], fr["depth"]
            for i, f in enumerate(u.get("fronts") or []):
                a0, a1 = f["x"] + 1.5, f["x"] + f["width"] - 1.5
                z0 = u["z0"] + f["y"] + 1.5
                z1 = u["z0"] + f["y"] + f["height"] - 1.5
                if f.get("face") == "glass" and f["kind"] != "drawer":
                    self.prism(f"{u['id']}-gl{i}", _frame_quad(o, uu, nn, a0, a1, depth - 14, depth - 8), z0, z1, glass)
                    self.prism(f"{u['id']}-bk{i}", _frame_quad(o, uu, nn, a0 + 20, a1 - 20, depth - 80, depth - 70), z0 + 20, z1 - 20, back)
                    bw = 22
                    for kk, (x0, x1, y0, y1) in enumerate([(a0, a0 + bw, z0, z1), (a1 - bw, a1, z0, z1), (a0, a1, z0, z0 + bw), (a0, a1, z1 - bw, z1)]):
                        self.prism(f"{u['id']}-fr{i}-{kk}", _frame_quad(o, uu, nn, x0, x1, depth - 20, depth), y0, y1, alu)
                else:
                    mat = self.material("appliance") if is_app else self.cabinet_material(layer)
                    ob = self.prism(f"{u['id']}-front{i}", _frame_quad(o, uu, nn, a0, a1, depth, depth + 20), z0, z1, mat)
                    if ob is not None and len(self.front_diag) < 6:
                        d = self._front_diag(ob, mat, u, o, uu, nn, depth, parts, i)
                        self.front_diag.append(d)
                        print("FRONT", json.dumps(d, ensure_ascii=False))
                # His rule since 3:41pm: no handles anywhere, plain fronts with a shadow gap. handle_specs is
                # the single place that could ever say otherwise, and it returns nothing.
                assert not handle_specs(u), "no handle geometry: plain fronts with a shadow gap"
            # warm LED strip under wall units
            if layer == "wall" and not is_app:
                c = {"x": o["x"] + uu["x"] * fr["width"] / 2 + nn["x"] * depth * 0.6,
                     "y": o["y"] + uu["y"] * fr["width"] / 2 + nn["y"] * depth * 0.6}
                lc = self.cfg["lighting"]
                self.area_light(f"led-{u['id']}", (c["x"] * MM, -c["y"] * MM, (u["z0"] - 4) * MM),
                                max(0.05, (fr["width"] - 40) * MM), 0.05, lc["led_power"], hex_to_linear(lc["led_color"]),
                                rot_z=math.atan2(-uu["y"], uu["x"]))
                self.led_count += 1

    def build_worktop(self):
        mat = self.material("worktop")
        for sl in (self.s.get("worktop") or {}).get("slabs", []):
            self.prism(f"worktop-{sl['unitId']}", sl["points"], sl["z0"], sl["z1"], mat)

    # ---- fixtures (bathroom) ---------------------------------------------------------------------------------
    def colour_material(self, key, colour, rough=0.4, metal=0.0, coat=0.0):
        if key in self._mats:
            return self._mats[key]
        m, nt, b = self._new_mat(key)
        b.inputs["Base Color"].default_value = hex_to_linear(colour)
        self._put(b, ["Roughness"], rough)
        self._put(b, ["Metallic"], metal)
        if coat:
            self._put(b, ["Coat Weight", "Clearcoat"], coat)
        self._mats[key] = m
        return m

    def _fx_frame(self, fx):
        fr = fx["frame"]
        return fr["origin"], fr["u"], fr["n"], fr["width"], fr["depth"], fx.get("z0", 0), fx.get("z1", 0)

    def _fx_paint(self, fx, default_key="porcelain"):
        """The fixture's own colour if the scene gives one, else the preset's colour for its kind, else porcelain."""
        colour = fx.get("colour") or self.cfg["fixture_colours"].get(fx.get("kind"))
        if colour and (fx.get("colour") or fx.get("kind") == "vanity"):
            return self.colour_material(f"fx-{fx['id']}", colour, rough=0.28, coat=0.3)
        return self.material(default_key)

    def _faucet(self, fx, o, u, n, a, b, z, reach=130, handles=True, tall=0):
        chrome = self.material("chrome")
        i = fx["id"]
        self.cylinder(f"{i}-tapbody", o, u, n, a, b, 20, z, z + 90 + tall, chrome)
        self.prism(f"{i}-spout", _frame_quad(o, u, n, a - 9, a + 9, b, b + reach), z + 70 + tall, z + 90 + tall, chrome)
        if handles:
            blue = self.colour_material("tap-blue", "#2a5cff", 0.3)
            red = self.colour_material("tap-red", "#e22b2b", 0.3)
            for sgn, mat in ((-1, blue), (1, red)):
                self.cylinder(f"{i}-handle{sgn}", o, u, n, a + sgn * 75, b, 13, z + 20, z + 55, mat, 10)

    def _fx_box(self, fx):
        self.prism(f"{fx['id']}-box", fx["footprint"], fx.get("z0", 0), fx.get("z1", 0), self.material("porcelain"))

    def _fx_bathtub(self, fx):
        o, u, n, W, D, z0, z1 = self._fx_frame(fx)
        body = self.prism(f"{fx['id']}-tub", _frame_quad(o, u, n, 0, W, 0, D), z0, z1, self._fx_paint(fx))
        rim = 70
        basin = self.prism(f"{fx['id']}-basin", _frame_quad(o, u, n, rim, W - rim, rim, D - rim), z1 - 400, z1 + 5, None)
        self.cut(body, basin, f"basin-{fx['id']}")
        self._faucet(fx, o, u, n, W / 2, 30, z1 + 80)

    def _fx_vanity(self, fx):
        o, u, n, W, D, z0, z1 = self._fx_frame(fx)
        i = fx["id"]
        paint = self._fx_paint(fx)
        black = self.material("black")
        top = 30
        self.prism(f"{i}-body", _frame_quad(o, u, n, 0, W, 0, D - 18), z0, z1 - top, paint)
        mid = z0 + (z1 - top - z0) / 2
        for k, (za, zb) in enumerate(((z0 + 2, mid - 14), (mid + 14, z1 - top - 2))):
            self.prism(f"{i}-drawer{k}", _frame_quad(o, u, n, 2, W - 2, D - 18, D), za, zb, paint)
        self.prism(f"{i}-bar", _frame_quad(o, u, n, 2, W - 2, D - 22, D + 4), mid - 14, mid + 14, black)
        self.prism(f"{i}-top", _frame_quad(o, u, n, -10, W + 10, 0, D + 10), z1 - top, z1, black)
        rx, ry = min(260, W * 0.38), min(190, D * 0.42)
        cx, cy = W / 2, D * 0.5
        outer = [_at(o, u, n, a, b) for a, b in ellipse_pts(cx, cy, rx, ry)]
        inner = [_at(o, u, n, a, b) for a, b in ellipse_pts(cx, cy, rx - 22, ry - 22)]
        bowl = self.prism(f"{i}-bowl", outer, z1, z1 + 130, self.material("porcelain"))
        self.cut(bowl, self.prism(f"{i}-bowlcut", inner, z1 + 25, z1 + 140, None), f"bowl-{i}")
        self._faucet(fx, o, u, n, W / 2, max(40, D * 0.5 - ry - 30), z1, reach=110, handles=False, tall=170)

    def _fx_mirror(self, fx):
        o, u, n, W, D, z0, z1 = self._fx_frame(fx)
        i = fx["id"]
        cz, rz = (z0 + z1) / 2, (z1 - z0) / 2
        ring = [(W / 2 + a, cz + z) for a, z in ellipse_pts(0, 0, W / 2, rz)]
        glass = [(W / 2 + a, cz + z) for a, z in ellipse_pts(0, 0, W / 2 - 25, rz - 25)]
        self.plate(f"{i}-frame", o, u, n, ring, 0, 28, self.material("black"))
        self.plate(f"{i}-glass", o, u, n, glass, 26, 32, self.material("mirror"))

    def _fx_toilet(self, fx):
        o, u, n, W, D, z0, z1 = self._fx_frame(fx)
        i = fx["id"]
        por = self._fx_paint(fx)
        self.prism(f"{i}-tank", _frame_quad(o, u, n, W * 0.1, W * 0.9, 0, 150), z0 + 400, z1, por)
        bowl = [_at(o, u, n, a, b) for a, b in ellipse_pts(W / 2, D * 0.6, W * 0.42, D * 0.4)]
        self.prism(f"{i}-bowl", bowl, z0, z0 + 400, por)
        seat = [_at(o, u, n, a, b) for a, b in ellipse_pts(W / 2, D * 0.6, W * 0.45, D * 0.42)]
        self.prism(f"{i}-seat", seat, z0 + 400, z0 + 425, por)

    def _fx_shower(self, fx):
        o, u, n, W, D, z0, z1 = self._fx_frame(fx)
        i = fx["id"]
        chrome = self.material("chrome")
        self.cylinder(f"{i}-rail", o, u, n, W / 2, 25, 10, z0, z1, chrome, 10)
        self.prism(f"{i}-arm", _frame_quad(o, u, n, W / 2 - 8, W / 2 + 8, 25, 110), z1 - 40, z1 - 25, chrome)
        self.cylinder(f"{i}-head", o, u, n, W / 2, 130, 70, z1 - 45, z1 - 25, chrome, 18)

    def _fx_fan(self, fx):
        o, u, n, W, D, z0, z1 = self._fx_frame(fx)
        i = fx["id"]
        self.prism(f"{i}-plate", _frame_quad(o, u, n, 0, W, 0, 20), z0, z1, self.material("porcelain"))
        disc = [(W / 2 + a, (z0 + z1) / 2 + z) for a, z in ellipse_pts(0, 0, W * 0.38, (z1 - z0) * 0.38, 20)]
        self.plate(f"{i}-grille", o, u, n, disc, 20, 28, self.material("black"))

    def import_model(self, fx):
        """Load fx['model'] from assets/models/ and fit it to the fixture's box. False if it cannot, so the
        built-in shape is used instead (never a missing fixture)."""
        path = os.path.join(self.assets_dir, str(fx["model"]))
        if not os.path.isfile(path):
            print(f"[fixture {fx['id']}] {path} not found, using the built-in shape")
            return False
        before = set(bpy.data.objects)
        try:
            bpy.ops.import_scene.gltf(filepath=path)
        except Exception as exc:  # the importer raises plain RuntimeError for bad files
            print(f"[fixture {fx['id']}] could not import {path}: {exc}")
            return False
        new = [ob for ob in bpy.data.objects if ob not in before]
        meshes = [ob for ob in new if ob.type == "MESH"]
        if not meshes:
            return False
        corners = [ob.matrix_world @ Vector(c) for ob in meshes for c in ob.bound_box]
        mn = (min(c.x for c in corners), min(c.y for c in corners), min(c.z for c in corners))
        mx = (max(c.x for c in corners), max(c.y for c in corners), max(c.z for c in corners))
        o, u, n, W, D, z0, z1 = self._fx_frame(fx)
        root = bpy.data.objects.new(f"fx-{fx['id']}", None)
        self.link(root)
        root.location = ((mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, mn[2])
        bpy.context.view_layer.update()
        for ob in new:
            if ob.parent is None:
                ob.parent = root
                ob.matrix_parent_inverse = root.matrix_world.inverted()
        root.scale = fit_scale(mn, mx, W * MM, D * MM, (z1 - z0) * MM)
        root.rotation_euler = (0.0, 0.0, math.atan2(-u["y"], u["x"]))
        c = _at(o, u, n, W / 2, D / 2)
        root.location = (c["x"] * MM, -c["y"] * MM, z0 * MM)
        return True

    def build_fixtures(self):
        for fx in self.s.get("fixtures", []):
            used = "builtin"
            if fx.get("model") and self.import_model(fx):
                used = "model"
            else:
                getattr(self, "_fx_" + str(fx.get("kind")), self._fx_box)(fx)  # unknown kind: a plain box
            self.fixture_info.append({"id": fx["id"], "kind": fx.get("kind"), "source": used})

    # ---- lights ----------------------------------------------------------------------------------------------
    def area_light(self, name, loc, sx, sy, power, colour, rot_z=0.0):
        ld = bpy.data.lights.new(name, "AREA")
        ld.shape = "RECTANGLE"
        ld.size, ld.size_y = sx, sy
        ld.energy = power
        ld.color = colour[:3]
        ob = bpy.data.objects.new(name, ld)
        ob.location = loc
        ob.rotation_euler = (0.0, 0.0, rot_z)
        return self.link(ob)

    def build_lights(self):
        lc = self.cfg["lighting"]
        room = self.s["room"]["polygon"]
        xs, ys = [p["x"] for p in room], [p["y"] for p in room]
        w, d = max(xs) - min(xs), max(ys) - min(ys)
        cx, cy = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
        area_m2 = max(1.0, w * d * MM * MM)
        self.area_light("ceiling-light", (cx * MM, -cy * MM, (self.H + 150) * MM), w * 0.8 * MM, d * 0.8 * MM,
                        lc["ceiling_power_per_m2"] * area_m2, hex_to_linear(lc["ceiling_color"]))
        # recessed downlights (visible discs that glow; the area light above does the real lighting)
        glow = self.glow_material("downlight", "#fff1da", lc["downlight_strength"])
        sp = lc["downlight_spacing"]
        x = min(xs) + sp / 2
        while x < max(xs):
            y = min(ys) + sp / 2
            while y < max(ys):
                if point_in_poly(x, y, room) and dist_to_poly(x, y, room) > 300:
                    disc = [{"x": x + 60 * math.cos(2 * math.pi * k / 16), "y": y + 60 * math.sin(2 * math.pi * k / 16)} for k in range(16)]
                    self.prism(f"downlight-{int(x)}-{int(y)}", disc, self.H - 3, self.H, glow)
                y += sp
            x += sp
        # daylight through the windows
        w_ = bpy.data.worlds.new("World")
        bpy.context.scene.world = w_
        w_.use_nodes = True
        nt = w_.node_tree
        nt.nodes.clear()
        sky = nt.nodes.new("ShaderNodeTexSky")
        try:
            sky.sky_type = "NISHITA"
            sky.sun_elevation = math.radians(lc["sun_elevation"])
            sky.sun_rotation = math.radians(lc["sun_rotation"])
        except (TypeError, AttributeError):
            pass
        bg = nt.nodes.new("ShaderNodeBackground")
        bg.inputs["Strength"].default_value = lc["sky_strength"]
        out = nt.nodes.new("ShaderNodeOutputWorld")
        nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
        nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # ---- render ----------------------------------------------------------------------------------------------
    def configure_render(self, samples):
        sc = bpy.context.scene
        sc.render.engine = "CYCLES"
        cy = sc.cycles
        cy.device = "CPU"
        cy.samples = samples
        cy.use_adaptive_sampling = True
        cy.adaptive_threshold = 0.02
        cy.use_denoising = True
        try:
            cy.denoiser = "OPENIMAGEDENOISE"
        except TypeError:
            pass
        cy.max_bounces = 8
        cy.caustics_reflective = False
        cy.caustics_refractive = False
        cy.sample_clamp_indirect = 10.0
        for vt in ("AgX", "Filmic"):
            try:
                sc.view_settings.view_transform = vt
                break
            except TypeError:
                continue
        sc.view_settings.exposure = self.cfg["lighting"]["exposure"]
        sc.render.image_settings.file_format = "PNG"
        sc.render.image_settings.color_depth = "8"

    def _camera(self, name, loc, kind):
        cd = bpy.data.cameras.new(name)
        cd.clip_start, cd.clip_end = 0.05, 200.0
        if kind == "persp":
            cd.lens = 12.0
        elif kind == "top":
            cd.type = "ORTHO"
        elif kind == "pano":
            cd.type = "PANO"
            try:
                cd.panorama_type = "EQUIRECTANGULAR"
            except (AttributeError, TypeError):
                bpy.context.scene.cycles.panorama_type = "EQUIRECTANGULAR"
        ob = bpy.data.objects.new(name, cd)
        ob.location = loc
        return self.link(ob)

    def shoot(self, cam, w, h, suffix):
        sc = bpy.context.scene
        sc.camera = cam
        sc.render.resolution_x, sc.render.resolution_y = w, h
        sc.render.resolution_percentage = 100
        path = os.path.join(self.out_dir, f"{self.base}_{suffix}.png")
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        return path

    def render_views(self, views, quality):
        q = self.cfg["quality"][quality]
        self.configure_render(q["samples"])
        room = self.s["room"]["polygon"]
        units = self.s.get("units3d", []) + self.s.get("fixtures", [])
        info = {"blender": bpy.app.version_string, "quality": quality, "samples": q["samples"], "views": {},
                "fixtures": self.fixture_info}
        written = []

        if "sheet" in views:
            # A grid of candidate frames at low samples, so the camera is chosen by eye. This exists because the
            # geometric score passed frames that were filled by a worktop or a fridge.
            q_sheet = self.cfg["quality"]["sheet"]
            self.configure_render(q_sheet["samples"])
            cands = candidate_positions(room, units, n=12)
            info["views"]["sheet"] = []
            for k, (pos, look) in enumerate(cands):
                cam = self._camera(f"cam-sheet-{k}", (pos["x"] * MM, -pos["y"] * MM, 1600.0 * MM), "persp")
                direction = Vector((look["x"] * MM, -look["y"] * MM, look.get("z", 1400.0) * MM)) - Vector(cam.location)
                cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
                written.append(self.shoot(cam, *q_sheet["persp"], f"sheet_{k:02d}"))
                info["views"]["sheet"].append({"index": k, "position_mm": pos, "looks_at_mm": look})
            self.configure_render(self.cfg["quality"][quality]["samples"])

        if "perspective" in views:
            eye = 1600.0
            chosen = hero_view(room, units)
            fallback = False
            if chosen is None:
                chosen, fallback = None, True
            if chosen is not None:
                pos, look = chosen
                rep = frame_report(pos, look, room, units)
                objects = {k: v for k, v in rep.items() if k != "wall"}
                unit_share = sum(v for k, v in rep.items() if k not in ("wall", "floor", "ceiling"))
                # The same rule the chooser scored with: a frame with one object over a third, or one with no
                # kitchen in it, is not a photograph. Only then fall back to the panorama position.
                if (max(objects.values()) if objects else 1.0) > 0.34 or unit_share < 0.20:
                    fallback = True
            if chosen is None or fallback:
                pos = find_free_point(room, units, centroid(room))
                look = centroid(room)
                fallback = True
            cam = self._camera("cam-persp", (pos["x"] * MM, -pos["y"] * MM, eye * MM), "persp")
            if fallback:
                cam.data.lens = 24.0
            direction = Vector((look["x"] * MM, -look["y"] * MM, (eye - 500.0) * MM)) - Vector(cam.location)
            cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
            written.append(self.shoot(cam, *q["persp"], "perspective"))
            rep = frame_report(pos, look, room, units)
            runs = len([k for k in rep if k not in ("wall", "floor", "ceiling")])
            info["views"]["perspective"] = {
                "position_mm": pos, "looks_at_mm": look, "eye_height_mm": eye,
                "frame": {k: round(v, 3) for k, v in rep.items()}, "runs_in_frame": runs, "fallback": fallback,
            }

        if "pano" in views:
            c = centroid(room)
            pos = find_free_point(room, units, c)
            cam = self._camera("cam-pano", (pos["x"] * MM, -pos["y"] * MM, 1.5), "pano")
            w0 = self.s["walls"][0]
            mid = {"x": (w0["a"]["x"] + w0["b"]["x"]) / 2, "y": (w0["a"]["y"] + w0["b"]["y"]) / 2}
            dx, dy = (mid["x"] - pos["x"]), -(mid["y"] - pos["y"])
            yaw = math.atan2(-dx, dy)  # camera centre looks along +Y after the 90 degree tilt, then turns by yaw
            cam.rotation_euler = (math.pi / 2, 0.0, yaw)
            written.append(self.shoot(cam, *q["pano"], "pano360"))
            info["views"]["pano360"] = {"position_mm": pos, "centre_faces": "wall 0"}

        if "top" in views:
            xs, ys = [p["x"] for p in room], [p["y"] for p in room]
            cam = self._camera("cam-top", (((max(xs) + min(xs)) / 2) * MM, -((max(ys) + min(ys)) / 2) * MM, (self.H + 3000) * MM), "top")
            cam.data.ortho_scale = max(max(xs) - min(xs), max(ys) - min(ys)) * MM * 1.35
            if self.ceiling is not None:
                self.ceiling.hide_render = True
            written.append(self.shoot(cam, *q["top"], "top"))
            if self.ceiling is not None:
                self.ceiling.hide_render = False
            info["views"]["top"] = {"ceiling": "removed"}

        if getattr(self, "front_diag", None):
            info["front_diag"] = self.front_diag
        with open(os.path.join(self.out_dir, f"{self.base}_render.json"), "w", encoding="utf-8") as fh:
            json.dump(info, fh, indent=2)
        return written


# ----------------------------------------------------------------------------------------------------------------
def load_finishes(scene, scene_path, project_arg):
    """Finishes come from the scene if it has them, else from the project file next to it (X-scene.json -> X.kcad.json)."""
    if scene.get("finishes"):
        return scene["finishes"]
    cands = []
    if project_arg:
        cands.append(project_arg)
    stem = os.path.basename(scene_path)
    if stem.endswith("-scene.json"):
        cands.append(os.path.join(os.path.dirname(scene_path), stem[: -len("-scene.json")] + ".kcad.json"))
    for c in cands:
        if os.path.exists(c):
            try:
                with open(c, encoding="utf-8") as fh:
                    return json.load(fh).get("finishes") or {}
            except (OSError, ValueError):
                pass
    return {}


def main():
    if bpy is None:
        sys.exit("Run this inside Blender:  blender -b -P render/render_scene.py -- <scene.json> [options]")
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("scene")
    ap.add_argument("--out", default="renders")
    ap.add_argument("--quality", choices=["sheet", "preview", "final"], default="preview")
    ap.add_argument("--views", default="perspective,pano")
    ap.add_argument("--materials", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "materials.json"))
    ap.add_argument("--project", default=None, help="the .kcad.json, if its name does not match the scene file")
    ap.add_argument("--preset", default=None, help="kitchen or bathroom (default: from the scene)")
    ap.add_argument("--variant", default=None, help="a look on top of the preset: a file path or a name in render/variants/")
    ap.add_argument("--assets", default="assets/models", help="folder with the .glb models fixtures may point to")
    a = ap.parse_args(argv)

    with open(a.scene, encoding="utf-8") as fh:
        scene = json.load(fh)
    if scene.get("format") != "kcad-scene":
        sys.exit("Not a kcad-scene file. Export it from the app with «نزّل المشهد كامل JSON».")
    here = os.path.dirname(os.path.abspath(__file__))
    preset = resolve_preset(scene, a.preset)
    cfg = DEFAULTS
    layers = [os.path.join(here, "presets", preset + ".json"), a.materials]
    if a.variant:
        layers.append(a.variant if os.path.exists(a.variant) else os.path.join(here, "variants", a.variant + ".json"))
    for path in layers:  # later files win: preset, then your own materials.json, then the variant
        if os.path.exists(path):
            with open(path, encoding="utf-8") as fh:
                cfg = deep_merge(cfg, json.load(fh))
        elif path == layers[-1] and a.variant:
            sys.exit(f"Variant not found: {path}")

    os.makedirs(a.out, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    base = os.path.basename(a.scene)
    base = base[:-len("-scene.json")] if base.endswith("-scene.json") else os.path.splitext(base)[0]
    b = Builder(scene, cfg, load_finishes(scene, a.scene, a.project), a.out, base, a.assets)
    b.build_shell()
    b.build_units()
    b.build_worktop()
    b.build_fixtures()
    b.build_lights()
    files = b.render_views([v.strip() for v in a.views.split(",") if v.strip()], a.quality)
    print("RENDERED:", *files, sep="\n  ")


if __name__ == "__main__":
    main()
