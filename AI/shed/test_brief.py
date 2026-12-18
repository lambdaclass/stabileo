"""Check evidence for mass limits, bounded counts and the exported solver model."""

import json
import os
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

import numpy as np
from brief import export, search, validate
from catalogue import HERE, binary, reference

LIVE = "--live" in sys.argv


class BriefTests(unittest.TestCase):
    def test_limits(self):
        for b, n, mass in [
            (reference(2.1), 1, None),
            (reference(0), 0, None),
            (reference(0), 3, -1),
            (reference(0), 1, float("nan")),
        ]:
            with self.assertRaises(ValueError):
                validate(b, n, mass)

        with self.assertRaisesRegex(ValueError, "roof percent"):
            search(reference(0), 3, None, None, 107)
        with self.assertRaisesRegex(ValueError, "gravity"):
            search({**reference(0), "gravity": 49}, 3, None, None, 105)

    @unittest.skipUnless(LIVE, "requires both Rust executables")
    def test_archive(self):
        exe = (
            Path(os.environ["SHED_BINARY"]) if "SHED_BINARY" in os.environ else binary()
        )
        solve = os.getenv(
            "SOLVER", str(HERE.parents[1] / "target/release/examples/solve_json")
        )
        base = reference(0.0)
        for b, count, cap, conflict, level in [
            (base, 3, None, [], 100),
            (base, 3, 2100.0, ["mass_limit"], 105),
            (reference(0.75), 3, 2110.0, [], 110),
            (base, 1, 1700.0, ["mass_limit", "size_count"], 100),
            (base, 1, 1500.0, ["mass_limit"], 100),
            ({**base, "span": 33.4, "depth": 4.2, "lift": 0.9}, 2, None, [], 100),
            ({**base, "gravity": 50.0, "span": 40.0}, 3, None, ["linear_filters"], 100),
        ]:
            report, files = search(b, count, cap, exe, level)
            required = list(range(100, level + 1, 5))
            self.assertEqual(report["required_roof_percent"], required)
            self.assertGreaterEqual(report["rust_load_cases"], len(files))
            if level == 110:
                self.assertAlmostEqual(
                    report["options"]["selected"]["mass_kg"], 2106.68, places=2
                )
            self.assertEqual(conflict, report["conflict"])
            self.assertEqual(bool(conflict), report["matches"] == 0)
            if len(conflict) == 2:
                one = report["options"]["without_mass_limit"]
                many = report["options"]["without_size_limit"]
                self.assertEqual(len(set(one["areas_mm2"].values())), 1)
                self.assertGreater(one["mass_kg"], cap)
                self.assertGreater(len(set(many["areas_mm2"].values())), 1)
                self.assertLessEqual(many["mass_kg"], cap)
            with tempfile.TemporaryDirectory() as root:
                path = Path(root) / "brief.zip"
                export(path, report, files)
                with zipfile.ZipFile(path) as archive:
                    self.assertIsNone(archive.testzip())
                    self.assertEqual(json.loads(archive.read("summary.json")), report)
                    for choice in report["options"].values():
                        self.assertEqual(
                            sorted(c["roof_percent"] for c in choice["cases"].values()),
                            sorted(required * 2),
                        )
                        for case in choice["cases"].values():
                            raw = archive.read(case["input"])
                            out = json.loads(
                                subprocess.check_output([solve, "--2d"], input=raw)
                            )
                            table = json.loads(raw)["sections"]
                            stress = max(
                                abs(f["nStart"])
                                / table[str(f["elementId"])]["a"]
                                / 1000
                                for f in out["elementForces"]
                            )
                            movement = (
                                max(abs(d["uz"]) for d in out["displacements"]) * 1000
                            )
                            np.testing.assert_allclose(
                                [stress, movement],
                                [case["max_mpa"], case["max_vertical_mm"]],
                                rtol=0,
                                atol=1e-7,
                            )


if __name__ == "__main__":
    unittest.main(argv=[sys.argv[0]])
