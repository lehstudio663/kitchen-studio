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
        before = rs.DEFAULTS["lighting"]["exposure"]
        m = rs.deep_merge(rs.DEFAULTS, {"lighting": {"exposure": 1.5}})
        self.assertEqual(m["lighting"]["exposure"], 1.5)
        self.assertEqual(m["lighting"]["led_power"], rs.DEFAULTS["lighting"]["led_power"])
        self.assertEqual(rs.DEFAULTS["lighting"]["exposure"], before)  # original untouched

    def test_the_perspective_camera_scores_a_standing_view(self):
        """The first render stood 250 mm from two walls and framed a blank wall. A candidate must stand back."""
        room = SCENE["room"]["polygon"]
        units = SCENE["units3d"]
        chosen = rs.choose_camera(room, units)
        self.assertIsNotNone(chosen)
        pos, look = chosen
        self.assertGreaterEqual(rs.dist_to_poly(pos["x"], pos["y"], room), 550.0, "a standing distance, not a margin")
        rep = rs.frame_report(pos, look, room, units)
        objects = {k: v for k, v in rep.items() if k != "wall"}
        self.assertLessEqual(max(objects.values()), 0.34, "no single object fills the frame")
        runs = [k for k in rep if k not in ("wall", "floor", "ceiling")]
        self.assertGreaterEqual(len(runs), 2, "the view sees at least two runs")

    def test_the_camera_never_stands_against_a_wall(self):
        """250 mm from two walls is what framed a blank wall in the first render; it must not be chosen."""
        room = SCENE["room"]["polygon"]
        units = SCENE["units3d"]
        pos, _ = rs.choose_camera(room, units)
        self.assertGreaterEqual(rs.dist_to_poly(pos["x"], pos["y"], room), 550.0)
        hugging = {"x": 250.0, "y": 250.0}
        self.assertLess(rs.dist_to_poly(hugging["x"], hugging["y"], room), 550.0, "the old position was against the walls")

    def test_scene_walls_face_inward(self):
        room = SCENE["room"]["polygon"]
        for w in SCENE["walls"]:
            mid = {"x": (w["a"]["x"] + w["b"]["x"]) / 2 + w["n"]["x"] * 50, "y": (w["a"]["y"] + w["b"]["y"]) / 2 + w["n"]["y"] * 50}
            self.assertTrue(rs.point_in_poly(mid["x"], mid["y"], room))


class Presets(unittest.TestCase):
    def test_preset_choice(self):
        self.assertEqual(rs.resolve_preset({"units3d": [{}]}), "kitchen")
        self.assertEqual(rs.resolve_preset({"units3d": [], "fixtures": [{}]}), "bathroom")
        self.assertEqual(rs.resolve_preset({"preset": "bathroom", "units3d": [{}]}), "bathroom")
        self.assertEqual(rs.resolve_preset({"preset": "bathroom"}, "kitchen"), "kitchen")

    def test_ellipse_stays_inside_its_radii(self):
        for x, y in rs.ellipse_pts(10, 20, 100, 50):
            self.assertLessEqual(((x - 10) / 100) ** 2 + ((y - 20) / 50) ** 2, 1 + 1e-9)

    def test_fit_scale(self):
        self.assertEqual(rs.fit_scale((0, 0, 0), (2, 1, 0.5), 1.7, 0.75, 0.56), (0.85, 0.75, 1.12))
        self.assertEqual(rs.fit_scale((0, 0, 0), (1, 0, 1), 1, 1, 1)[1], 1.0)  # a flat axis is left alone

    def test_preset_files_are_valid_json(self):
        for sub in ("presets", "variants"):
            for f in os.listdir(os.path.join(HERE, sub)):
                json.load(open(os.path.join(HERE, sub, f), encoding="utf-8"))
        json.load(open(os.path.join(HERE, "materials.json"), encoding="utf-8"))


class Bathroom(unittest.TestCase):
    BATH = json.load(open(os.path.join(HERE, "..", "scenes", "example-bathroom-scene.json"), encoding="utf-8"))

    def test_camera_avoids_fixtures(self):
        s = self.BATH
        pos, _ = rs.choose_camera(s["room"]["polygon"], s["units3d"] + s["fixtures"])
        for f in s["fixtures"]:
            self.assertFalse(rs.point_in_poly(pos["x"], pos["y"], f["footprint"]), f["id"])

    def test_every_fixture_kind_has_a_builder(self):
        import inspect
        src = inspect.getsource(rs.Builder)
        for f in self.BATH["fixtures"]:
            self.assertIn("def _fx_" + f["kind"], src)
    def test_the_frame_report_catches_what_the_old_score_missed(self):
        """(1500,1200) looking at (1200,1050) is 335 mm of view: the old score called it clean, the picture was a
        slab and a floor. The report must name that as a floor-dominated frame."""
        room = SCENE["room"]["polygon"]
        units = SCENE["units3d"]
        rep = rs.frame_report({"x": 1500.0, "y": 1200.0}, {"x": 1200.0, "y": 1050.0, "z": 1000.0}, room, units)
        self.assertGreaterEqual(rep.get("floor", 0.0), 0.45, "the old view was mostly floor and a slab")

    def test_the_chosen_view_has_no_dominant_object_and_shows_the_kitchen(self):
        room = SCENE["room"]["polygon"]
        units = SCENE["units3d"]
        pos, look = rs.choose_camera(room, units)
        rep = rs.frame_report(pos, look, room, units)
        objects = {k: v for k, v in rep.items() if k != "wall"}
        self.assertLessEqual(max(objects.values()), 0.34, "no single object takes more than a third of the frame")
        runs = [k for k in rep if k not in ("wall", "floor", "ceiling")]
        self.assertGreaterEqual(sum(rep[k] for k in runs), 0.20, "the kitchen actually fills the frame")
        self.assertGreaterEqual(len(runs), 2, "at least two runs are in view")

    def test_the_contact_sheet_gets_distinct_positions_inside_the_room(self):
        room = SCENE["room"]["polygon"]
        units = SCENE["units3d"]
        cands = rs.candidate_positions(room, units, n=12)
        self.assertGreaterEqual(len(cands), 6, "enough frames to choose from")
        spots = [(round(p["x"]), round(p["y"])) for p, _ in cands]
        self.assertEqual(len(spots), len(set(spots)), "no duplicate positions")
        for p, look in cands:
            self.assertTrue(rs.point_in_poly(p["x"], p["y"], room), "inside the room")
            self.assertGreater(math.hypot(p["x"] - look["x"], p["y"] - look["y"]), 500, "looking away, not at its feet")

    def test_no_handle_geometry_is_ever_emitted(self):
        """His rule since 3:41pm: no handles anywhere, plain fronts with a shadow gap."""
        self.assertEqual(rs.handle_specs({"fronts": [{"kind": "leaf", "handle": "bar"}]}), [])
        self.assertEqual(rs.handle_specs({"fronts": [{"kind": "drawer", "handle": "bar"}]}), [])
        src = open(rs.__file__, encoding="utf-8").read()
        self.assertNotIn("-h{i}", src, "the builder must not emit handle prisms")
        self.assertIn("no handle geometry", src, "the builder asserts the rule where it would have drawn them")


if __name__ == "__main__":
    unittest.main()
