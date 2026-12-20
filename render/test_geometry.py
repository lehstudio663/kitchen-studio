"""Tests for the Blender-free helpers. Run:  python3 -m unittest discover -s render -v"""
import json
import math
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(__file__))
import render_scene as rs  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SCENE = json.load(open(os.path.join(HERE, "..", "scenes", "example-scene.json"), encoding="utf-8"))


class Geometry(unittest.TestCase):
    def test_hex_white_and_bad_input(self):
        self.assertAlmostEqual(rs.hex_to_linear("#ffffff")[0], 1.0, places=5)
        self.assertEqual(rs.hex_to_linear("#000")[:3], (0.0, 0.0, 0.0))
        self.assertEqual(len(rs.hex_to_linear("not a colour")), 4)  # falls back, never raises

    def test_outer_polygon_is_wall_thickness_out(self):
        out = rs.outer_polygon(SCENE["walls"], 100)
        self.assertEqual([(p["x"], p["y"]) for p in out], [(-100, -100), (2500, -100), (2500, 2200), (-100, 2200)])

    def test_point_in_poly(self):
        room = SCENE["room"]["polygon"]
        self.assertTrue(rs.point_in_poly(1200, 1000, room))
        self.assertFalse(rs.point_in_poly(-5, 1000, room))

    def test_free_point_is_inside_room_and_clear_of_units(self):
        room, units = SCENE["room"]["polygon"], SCENE["units3d"]
        p = rs.find_free_point(room, units, rs.centroid(room))
        self.assertTrue(rs.point_in_poly(p["x"], p["y"], room))
        for u in units:
            self.assertFalse(rs.point_in_poly(p["x"], p["y"], u["footprint"]))
            self.assertGreaterEqual(rs.dist_to_poly(p["x"], p["y"], u["footprint"]), 150 - 1e-6)

    def test_camera_is_free_and_not_in_the_middle(self):
        room, units = SCENE["room"]["polygon"], SCENE["units3d"]
        pos, look = rs.choose_camera(room, units)
        self.assertTrue(rs.point_in_poly(pos["x"], pos["y"], room))
        self.assertGreater(math.hypot(pos["x"] - look["x"], pos["y"] - look["y"]), 300)

    def test_tiny_room_still_returns_a_point(self):
        room = [{"x": 0, "y": 0}, {"x": 600, "y": 0}, {"x": 600, "y": 600}, {"x": 0, "y": 600}]
        p = rs.find_free_point(room, [], {"x": 0, "y": 0})
        self.assertTrue(rs.point_in_poly(p["x"], p["y"], room))

    def test_deep_merge_keeps_unrelated_keys(self):
        m = rs.deep_merge(rs.DEFAULTS, {"lighting": {"exposure": 1.5}})
        self.assertEqual(m["lighting"]["exposure"], 1.5)
        self.assertEqual(m["lighting"]["led_power"], rs.DEFAULTS["lighting"]["led_power"])
        self.assertEqual(rs.DEFAULTS["lighting"]["exposure"], 0.0)  # original untouched

    def test_scene_walls_face_inward(self):
        room = SCENE["room"]["polygon"]
        for w in SCENE["walls"]:
            mid = {"x": (w["a"]["x"] + w["b"]["x"]) / 2 + w["n"]["x"] * 50, "y": (w["a"]["y"] + w["b"]["y"]) / 2 + w["n"]["y"] * 50}
            self.assertTrue(rs.point_in_poly(mid["x"], mid["y"], room))


if __name__ == "__main__":
    unittest.main()
