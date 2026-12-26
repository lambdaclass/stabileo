"""Hand controls and complete catalogue regression for the 3D axial screen."""

import json
import unittest

import numpy as np

from spatial import tube
from spatial_members import member_checks
from spatial_replay import REFERENCE, replay


class SpatialMemberTests(unittest.TestCase):
    def test_inclined_tube(self):
        structure = {
            "materials": {1: {"e": 200000}},
            "sections": {3: tube(3, (114.3, 4))},
            "nodes": {1: {"x": 0, "y": 0, "z": 0}, 2: {"x": 3, "y": 0, "z": 4}},
            "elements": {
                1: {
                    "id": 1,
                    "type": "truss",
                    "nodeI": 1,
                    "nodeJ": 2,
                    "sectionId": 3,
                    "materialId": 1,
                }
            },
        }
        # 5 mm along a 5 m member plus arbitrary transverse motion.
        u = np.array([[0, 0, 0], [0.003, 0.02, 0.004]])
        (tension,) = member_checks(structure, u)
        self.assertAlmostEqual(tension["axial_kn"], 200 * 1386.07067876 / 1000)
        self.assertAlmostEqual(tension["ratio"], 200 / 235)
        self.assertTrue(tension["passed"])
        (compression,) = member_checks(structure, -u)
        self.assertAlmostEqual(compression["axial_kn"], -tension["axial_kn"])
        self.assertFalse(compression["passed"])
        u[1, 0] = np.nan
        with self.assertRaisesRegex(ValueError, "axial force"):
            member_checks(structure, u)

    def test_audit_mismatch(self):
        report = json.loads(REFERENCE.read_text())
        report["options"][0]["loads"]["gravity"]["peak_vertical_mm"] += 1
        with self.assertRaisesRegex(ValueError, "audit mismatch"):
            replay(report, members=True)

    def test_catalogue(self):
        result = replay(json.loads(REFERENCE.read_text()), members=True)
        self.assertFalse(result["eligible_for_design"])
        self.assertIn("member_interaction", result["unevaluated"])
        self.assertEqual(result["passing_layouts"], 14)
        self.assertEqual(result["lightest_match_m"], [0, 9, 15, 21, 30])
        layouts = {tuple(row["stations_m"]): row for row in result["options"]}
        original = layouts[0, 12, 18, 30]
        self.assertFalse(original["passed"])
        load = original["loads"]["uplift"]
        self.assertEqual(load["buckling"], "pass")
        self.assertEqual(load["axial"], "fail")
        worst = max(load["members"], key=lambda m: m["ratio"])
        self.assertEqual(worst["member"], load["governing_member"])
        self.assertEqual(worst["group"], "cross_plane")
        self.assertAlmostEqual(worst["ratio"], 2.045452, places=5)
        self.assertAlmostEqual(layouts[0, 9, 15, 21, 30]["mass_kg"], 7775.968, places=3)
        self.assertFalse(
            any(
                row["passed"] and row["loads"]["gravity"]["peak_vertical_mm"] <= 33
                for row in layouts.values()
            )
        )
        for row in layouts.values():
            g, u = (row["loads"][name]["members"] for name in ("gravity", "uplift"))
            self.assertEqual([m["member"] for m in g], [m["member"] for m in u])
            self.assertEqual(len(g), len({m["member"] for m in g}))


if __name__ == "__main__":
    unittest.main()
