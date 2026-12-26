"""Exercise the combined cases and replay exported controls with the Rust solver."""

import json
import sys
import unittest

from catalogue import HERE
from challenge import SOLVER, SUPPORTS
from restraints import OUT, anchored, balance, fixture, grid, summarize
from spatial import invoke, warnings
from spatial_reference import dense


class RestraintTests(unittest.TestCase):
    def setUp(self):
        self.reference = json.loads(
            (HERE.parent / "reference/shed-restraints.json").read_text()
        )
        self.target = self.reference["replay"][-1]

    def test_fixture(self):
        self.assertEqual(len(list(grid())), 390)
        m = fixture(self.target)
        intact = fixture(dict(self.target, force_kn=0, bearing=None, ky_kn_m=None))
        self.assertEqual(m["elements"], intact["elements"])
        for load, baseline in zip(m["loads"], intact["loads"], strict=True):
            d = load["data"]
            self.assertEqual(d["fz"], baseline["data"]["fz"])
            i = d["nodeId"]
            self.assertEqual(
                d["fy"], -4.5 if i in (12, 22) else -9 if 12 < i < 22 else 0
            )
        self.assertEqual([i for i in SUPPORTS if not m["supports"][i]["ry"]], [23])
        a = anchored(m, 23)
        self.assertEqual(m["supports"][23]["ky"], 100)
        self.assertNotIn("ky", a["supports"][23])
        self.assertEqual(a["loads"], m["loads"])
        self.assertEqual(a["elements"], m["elements"])
        (spring,) = a["connectors"].values()
        self.assertEqual(spring["nodeI"], 23)
        self.assertEqual(spring["kAxial"], 100)
        end = spring["nodeJ"]
        self.assertTrue(a["supports"][end]["ry"])
        for c in "xz":
            self.assertEqual(a["nodes"][end][c], m["nodes"][23][c])
        self.assertEqual(a["nodes"][end]["y"], 7)

    def test_bad_models(self):
        for k in (0, -1, float("nan")):
            with self.assertRaises(ValueError):
                fixture(dict(self.target, ky_kn_m=k))
        m = fixture(self.target)
        with self.assertRaises(ValueError):
            dense(anchored(m, 23))
        m["supports"][23]["ry"] = True
        with self.assertRaises(ValueError):
            dense(m)
        with self.assertRaises(AssertionError):
            balance(m, {"reactions": []})

    def test_missing_cases_and_mesh_disagreement(self):
        rows = [
            dict(
                job, factor=1.01, refined=1.01, native_equilibrium_ok=True, warnings=[]
            )
            for job in grid()
        ]
        self.assertEqual(summarize(rows)["replay"], [])
        for bad in (rows[:-1], rows + [rows[0]], rows[1:] + [rows[1]]):
            with self.assertRaises(ValueError):
                summarize(bad)
        rows[0]["refined"] = 0.99
        with self.assertRaises(ValueError):
            summarize(rows)

    @unittest.skipUnless("--live" in sys.argv, "requires generated cases and Rust")
    def test_live(self):
        rows = json.loads((OUT / "cases.json").read_text())
        report = summarize(rows)
        self.assertEqual(report, json.loads((OUT / "report.json").read_text()))
        self.assertFalse(report["eligible_for_design"])
        for option in ("incumbent", "retrofit", "redesign"):
            actual = report[option].copy()
            expected = self.reference[option].copy()
            self.assertAlmostEqual(
                actual.pop("minimum"), expected.pop("minimum"), places=6
            )
            self.assertEqual(actual, expected)
        self.assertEqual(len(report["replay"]), 8)
        for j, row in enumerate(report["replay"]):
            request = json.loads((OUT / f"control-{j}.json").read_text())
            result = invoke(SOLVER, request)
            warnings(result)
            value = result["modes"][0]["loadFactor"]
            self.assertAlmostEqual(value, row["factor"], places=6)
            self.assertAlmostEqual(
                value, self.reference["replay"][j]["factor"], places=6
            )
            self.assertEqual(value > 1, j != 7)


if __name__ == "__main__":
    unittest.main(argv=[sys.argv[0]])
