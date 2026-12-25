"""Test the independent eigenproblem and the mass-ordered spatial search."""

import json
import math
import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
from catalogue import HERE
from spatial import compare, dense, length, model, patterns, tube, warnings


def column():
    # 3 m pin-ended tube under 1 kN. One restraint prevents rigid-body spin.
    count = 16
    section = tube(1, (114.3, 4.0))
    m = {
        "nodes": {},
        "elements": {},
        "materials": {1: {"e": 200000.0, "nu": 0.3}},
        "sections": {1: section},
        "loads": [],
        "supports": {},
    }
    for i in range(1, count + 2):
        m["nodes"][i] = {"id": i, "x": 3 * (i - 1) / count, "y": 0.0, "z": 0.0}
        if i > 1:
            m["elements"][i - 1] = {
                "id": i - 1,
                "nodeI": i - 1,
                "nodeJ": i,
                "type": "frame",
                "sectionId": 1,
                "materialId": 1,
            }
        if i in (1, count + 1):
            m["supports"][i] = {
                "nodeId": i,
                "rx": i == 1,
                "ry": True,
                "rz": True,
                "rrx": i == 1,
                "rry": False,
                "rrz": False,
            }
    m["loads"].append(
        {
            "type": "nodal",
            "data": {
                "nodeId": count + 1,
                "fx": -1.0,
                "fy": 0.0,
                "fz": 0.0,
                "mx": 0.0,
                "my": 0.0,
                "mz": 0.0,
            },
        }
    )
    return m, math.pi**2 * 200000000 * section["iy"] / 9


class SpatialTests(unittest.TestCase):
    def test_column(self):
        m, expected = column()
        value, _ = dense(m)
        self.assertLess(abs(value / expected - 1), 3e-6)

    def test_geometry_and_order(self):
        seed = json.loads((HERE.parent / "reference/shed-tubes.json").read_text())[0]
        design = seed["families"]["outer"]["axial"]["best"]
        self.assertEqual(len(set(patterns())), 33)
        for stations in sorted(patterns(), key=length):
            self.assertEqual(tuple(10 - i for i in reversed(stations)), stations)
            m, masses = model(seed["brief"], design, stations, 0)
            if not stations:
                base = sum(masses)
            added = length(stations) * 7850 * m["sections"][4]["a"]
            self.assertAlmostEqual(sum(masses), base + added)
            total_z = sum(l["data"]["fz"] for l in m["loads"])
            self.assertAlmostEqual(total_z, -540.0 - 0.00981 * sum(masses))
            endpoints = [
                tuple(sorted((e["nodeI"], e["nodeJ"]))) for e in m["elements"].values()
            ]
            self.assertEqual(len(endpoints), len(set(endpoints)))
        with self.assertRaises(ValueError):
            model({**seed["brief"], "lift": 1.5}, design, (), 0)

    def test_no_match_and_warnings(self):
        with patch("spatial.factor", return_value=(1.0, [])):
            report = compare(None)
            self.assertIsNone(report["lightest_match_m"])
            self.assertEqual(report["screen_solves"], 33)
        with self.assertRaises(ValueError):
            warnings(
                {
                    "structuredDiagnostics": [
                        {
                            "code": "known_issue",
                            "phase": "BU-UNRESOLVED-MODE",
                            "severity": "warning",
                        }
                    ]
                }
            )
        for value in (0.5, math.inf, math.nan):
            with self.assertRaises(ValueError):
                compare(None, threshold=value)

    @unittest.skipUnless("--live" in sys.argv, "requires Rust solve_json")
    def test_live(self):
        exe = Path(
            os.environ.get(
                "SOLVER", HERE.parents[1] / "target/release/examples/solve_json"
            )
        )
        saved = json.loads((HERE.parent / "reference/shed-spatial.json").read_text())
        full = compare(exe, exhaustive=True, audit=True)
        self.assertEqual(full["screen_solves"], 66)
        self.assertEqual(full["lightest_match_m"], saved["lightest_match_m"])
        for r, s in zip(full["options"], saved["options"], strict=True):
            self.assertEqual(r["stations_m"], s["stations_m"])
            self.assertAlmostEqual(r["mass_kg"], s["mass_kg"])
            self.assertEqual(r["above_threshold"], s["above_threshold"])
            for name, load in r["loads"].items():
                old = s["loads"][name]
                self.assertEqual(load["warnings"], old["warnings"])
                for key in ("factor", "peak_vertical_mm", "refined"):
                    np.testing.assert_allclose(load[key], old[key], rtol=1e-6, atol=0)
        for threshold in (1.0, 1.5, 2.0, 5.0):
            target = next(
                (
                    r["stations_m"]
                    for r in full["options"]
                    if all(l["factor"] > threshold for l in r["loads"].values())
                ),
                None,
            )
            result = compare(exe, threshold=threshold)
            self.assertEqual(result["lightest_match_m"], target)
            self.assertFalse(result["eligible_for_design"])
            if threshold == 1.0:
                self.assertEqual(result["screen_solves"], 6)


if __name__ == "__main__":
    unittest.main(argv=[sys.argv[0]])
