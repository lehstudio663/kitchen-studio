#!/usr/bin/env python3
"""
Photoreal render of a kitchen-studio scene (kcad-scene JSON) with Blender Cycles.

    blender -b -P render/render_scene.py -- scenes/kitchen-scene.json --out renders --quality preview

Outputs (PNG) in --out:
    <name>_perspective.png   a wide interior view from a free spot near a corner
    <name>_pano360.png       equirectangular 360 degree panorama (2:1) from the middle of the room
    <name>_top.png           top view with the ceiling removed (optional: --views perspective,pano,top)
    <name>_render.json       camera positions and settings used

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
    "wall":      {"type": "marble",  "base": "#efede8", "vein": "#d7b36a", "rough": 0.25, "scale": 1.0},
    "ceiling":   {"type": "plain",   "base": "#f4f4f2", "rough": 0.9},
    "worktop":   {"type": "granite", "base": "#16130f", "fleck": "#c79a3a", "rough": 0.08},
    "door":      {"type": "plain",   "base": "#d8cbb5", "rough": 0.5},
    "appliance": {"type": "plain",   "base": "#202226", "rough": 0.3, "metal": 0.6},
    "aluminium": {"type": "plain",   "base": "#1a1a1a", "rough": 0.35, "metal": 0.8},
    "handle":    {"type": "plain",   "base": "#b9c0c4", "rough": 0.3, "metal": 1.0},
    "cabinet_rough": 0.38,
    "cabinet_default": {"base": "#8C7A55", "wall": "#FFFDF6"},
    "lighting": {
        "sun_elevation": 35, "sun_rotation": 200, "sky_strength": 1.0,
        "ceiling_power_per_m2": 110, "ceiling_color": "#fff2e0",
        "led_power": 18, "led_color": "#ffb15a",
        "downlight_strength": 12, "downlight_spacing": 1000,
        "exposure": 0.0,
    },
    "quality": {
        "preview": {"samples": 32,  "persp": [1280, 720],  "pano": [2048, 1024], "top": [1000, 1000]},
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


def choose_camera(room, units):
    """Perspective camera: the free spot nearest each room corner is a candidate; keep the one farthest from
    the middle of the room, so the view is as wide as the room allows. Looks at the middle of the room."""
    c = centroid(room)
    best, best_d = None, -1.0
    for v in room:
        p = find_free_point(room, units, v)
        d = math.hypot(p["x"] - c["x"], p["y"] - c["y"])
        if d > best_d:
            best, best_d = p, d
    return best, c


# ----------------------------------------------------------------------------------------------------------------
# Blender part
# ----------------------------------------------------------------------------------------------------------------
def _vec(x, y, z):
    return (x * MM, -y * MM, z * MM)


def _at(o, u, n, a, b):
    """Plan point at distance a along u and b along n from o."""
    return {"x": o["x"] + u["x"] * a + n["x"] * b, "y": o["y"] + u["y"] * a + n["y"] * b}


def _frame_quad(o, u, n, a0, a1, b0, b1):
    return [_at(o, u, n, a0, b0), _at(o, u, n, a1, b0), _at(o, u, n, a1, b1), _at(o, u, n, a0, b1)]


class Builder:
    def __init__(self, scene, cfg, finishes, out_dir, base_name):
        self.s = scene
        self.cfg = cfg
        self.finishes = finishes
        self.out_dir = out_dir
        self.base = base_name
        self.H = scene["project"]["ceilingHeight"]
        self.T = scene["project"]["wallThickness"]
        self._mats = {}

    # ---- low level -------------------------------------------------------------------------------------------
    def link(self, ob):
        bpy.context.scene.collection.objects.link(ob)
        return ob

    def prism(self, name, pts, z0, z1, mat):
        pts = dedupe(pts)
        if len(pts) < 3 or (z1 - z0) < 0.5:
            return None
        bm = bmesh.new()
        n = len(pts)
        bot = [bm.verts.new(_vec(p["x"], p["y"], z0)) for p in pts]
        top = [bm.verts.new(_vec(p["x"], p["y"], z1)) for p in pts]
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
            noise.inputs["Scale"].default_value = 260.0
            noise.inputs["Detail"].default_value = 2.0
            noise.inputs["Roughness"].default_value = 0.7
            nt.links.new(mp.outputs["Vector"], noise.inputs["Vector"])
            fleck = hex_to_linear(spec.get("fleck", "#c79a3a"))
            rp = self._ramp(nt, [(0.0, base), (0.60, base), (0.66, fleck), (1.0, fleck)])
            nt.links.new(noise.outputs["Fac"], rp.inputs["Fac"])
            nt.links.new(rp.outputs["Color"], b.inputs["Base Color"])
            self._put(b, ["Specular IOR Level", "Specular"], 0.6)
        else:
            b.inputs["Base Color"].default_value = base
        self._mats[key] = m
        return m

    def cabinet_material(self, layer):
        key = "cab-" + layer
        if key in self._mats:
            return self._mats[key]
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
        self.floor = self.prism("floor", s["room"]["polygon"], -50, 0, self.material("floor"))
        self.ceiling = self.prism("ceiling", s["room"]["polygon"], H, H + 30, self.material("ceiling"))
        if self.ceiling is not None:
            self.ceiling.visible_shadow = False  # light from above the ceiling passes through it

        for o in s["openings"]:
            w = walls[o["wall"]]
            org, u, nn = w["a"], w["u"], w["n"]
            a0, a1 = o["along"], o["along"] + o["width"]
            cutter = self.prism(f"cut-{o['id']}", _frame_quad(org, u, nn, a0, a1, -T - 10, 10), o["sill"], o["head"], None)
            if cutter is not None:
                cutter.display_type = "WIRE"
                cutter.hide_render = True
                host = self.wall_objs[o["wall"]]
                if host is not None:
                    mod = host.modifiers.new(f"open-{o['id']}", "BOOLEAN")
                    mod.operation = "DIFFERENCE"
                    mod.object = cutter
                    try:
                        mod.solver = "EXACT"
                    except TypeError:
                        pass
            alu = self.material("aluminium")
            if o["kind"] == "window":
                self.prism(f"glass-{o['id']}", _frame_quad(org, u, nn, a0, a1, -T / 2 - 4, -T / 2 + 4), o["sill"], o["head"], self.glass_material())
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
    def build_units(self):
        glass = self.glass_material()
        alu = self.material("aluminium")
        handle_mat = self.material("handle")
        back = self.glow_material("glass-backlight", "#ffd9a0", 2.5)
        self.led_count = 0
        for u in self.s["units3d"]:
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
                    self.prism(f"{u['id']}-front{i}", _frame_quad(o, uu, nn, a0, a1, depth - 20, depth), z0, z1, mat)
                if f.get("handle") == "bar":
                    if f["kind"] == "drawer":
                        ln = max(80, min(200, f["width"] - 80))
                        c = f["x"] + f["width"] / 2
                        zz = u["z0"] + f["y"] + f["height"] - 45
                        self.prism(f"{u['id']}-h{i}", _frame_quad(o, uu, nn, c - ln / 2, c + ln / 2, depth, depth + 16), zz, zz + 14, handle_mat)
                    else:
                        ln = max(100, min(180, f["height"] * 0.35))
                        c = f["x"] + 35 if f.get("hinge") == "right" else f["x"] + f["width"] - 35
                        zz = u["z0"] + f["y"] + f["height"] / 2
                        self.prism(f"{u['id']}-h{i}", _frame_quad(o, uu, nn, c - 7, c + 7, depth, depth + 16), zz - ln / 2, zz + ln / 2, handle_mat)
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
        for sl in self.s["worktop"]["slabs"]:
            self.prism(f"worktop-{sl['unitId']}", sl["points"], sl["z0"], sl["z1"], mat)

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
            cd.lens = 20.0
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
        units = self.s["units3d"]
        info = {"blender": bpy.app.version_string, "quality": quality, "samples": q["samples"], "views": {}}
        written = []

        if "perspective" in views:
            pos, look = choose_camera(room, units)
            cam = self._camera("cam-persp", (pos["x"] * MM, -pos["y"] * MM, 1.5), "persp")
            direction = Vector((look["x"] * MM, -look["y"] * MM, 1.0)) - Vector(cam.location)
            cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
            written.append(self.shoot(cam, *q["persp"], "perspective"))
            info["views"]["perspective"] = {"position_mm": pos, "looks_at_mm": look, "eye_height_mm": 1500}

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
    ap.add_argument("--quality", choices=["preview", "final"], default="preview")
    ap.add_argument("--views", default="perspective,pano")
    ap.add_argument("--materials", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "materials.json"))
    ap.add_argument("--project", default=None, help="the .kcad.json, if its name does not match the scene file")
    a = ap.parse_args(argv)

    with open(a.scene, encoding="utf-8") as fh:
        scene = json.load(fh)
    if scene.get("format") != "kcad-scene":
        sys.exit("Not a kcad-scene file. Export it from the app with «نزّل المشهد كامل JSON».")
    cfg = DEFAULTS
    if os.path.exists(a.materials):
        with open(a.materials, encoding="utf-8") as fh:
            cfg = deep_merge(DEFAULTS, json.load(fh))

    os.makedirs(a.out, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    base = os.path.basename(a.scene)
    base = base[:-len("-scene.json")] if base.endswith("-scene.json") else os.path.splitext(base)[0]
    b = Builder(scene, cfg, load_finishes(scene, a.scene, a.project), a.out, base)
    b.build_shell()
    b.build_units()
    b.build_worktop()
    b.build_lights()
    files = b.render_views([v.strip() for v in a.views.split(",") if v.strip()], a.quality)
    print("RENDERED:", *files, sep="\n  ")


if __name__ == "__main__":
    main()
