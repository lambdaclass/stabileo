"""Regression checks for the tubular shed screen. Optional independent Rust replay."""

import json
import os
import subprocess
import sys
import unittest

import numpy as np
from catalogue import HERE, reference
from tubes import AREA, R2, TUBES, binary, checks, resistance, study


class TubeTests(unittest.TestCase):
    def test_hand_control(self):
        # 114.3 x 4.0 mm. Choose L such that elastic critical load equals squash load.
        self.assertEqual(TUBES[3].tolist(), [114.3, 4.0])
        self.assertAlmostEqual(AREA[3], 1386.0706787638167)
        self.assertAlmostEqual(R2[3], (114.3**2 + 106.3**2) / 16.0)
        length = np.pi * np.sqrt(200000 * R2[3] / 235) / 1000
        self.assertAlmostEqual(
            resistance(length, 3) / 325.7266095094969, 0.539939027223841
        )
        self.assertAlmostEqual(resistance(0.1, 3), 325.7266095094969)

    def test_sign_and_restraint(self):
        indices = np.array([3, 3, 3])
        forces = np.array([[-200.0, 200.0]] * 3)
        inputs = (forces, indices, np.full(3, 3.0), np.arange(3))
        base, _, _ = checks(*inputs, 1.0)
        longer, _, _ = checks(*inputs, 2.0)
        np.testing.assert_allclose(base[:, 1], 200 / 325.7266095094969)
        np.testing.assert_allclose(base[:, 1], longer[:, 1])
        np.testing.assert_allclose(base[[0, 2]], longer[[0, 2]])
        self.assertLess(base[1, 0], 1.0)
        self.assertGreater(longer[1, 0], 1.0)

    def test_incomplete_inputs(self):
        with self.assertRaises(ValueError):
            checks(
                np.array([[np.nan, 0.0]]),
                np.array([2]),
                np.array([1.0]),
                np.array([1]),
                1.0,
            )
        with self.assertRaises(ValueError):
            study(reference(3.0), None)

    def test_saved_responses(self):
        reports = json.loads((HERE.parent / "reference/shed-tubes.json").read_text())
        self.assertEqual([r["brief"]["lift"] for r in reports], [0.0, 0.75, 1.5])
        for report, expected_failures in zip(reports, [5, 5, 0], strict=True):
            failures = 0
            for stages in report["families"].values():
                axial = stages["axial"]
                fixed = axial["fixed_under_longer_bottom"]
                failures += int(fixed[1]["failed"] > 0)
                for case, other in zip(axial["best"]["cases"], fixed, strict=True):
                    self.assertEqual(case["max_mm"], other["max_mm"])
                    self.assertEqual(case["max_mpa"], other["max_mpa"])
                self.assertLessEqual(
                    axial["best"]["kg"], stages["longer_bottom"]["best"]["kg"]
                )
            self.assertEqual(failures, expected_failures)

    @unittest.skipUnless("--live" in sys.argv, "requires the tubes example")
    def test_reference(self):
        exe = os.getenv("TUBES_BINARY") or binary()
        saved = json.loads((HERE.parent / "reference/shed-tubes.json").read_text())
        result, evidence = study(reference(0.0), exe)
        self.assertEqual(result, saved[0])
        self.assertFalse(result["eligible_for_design"])
        self.assertIn("global_stability", result["unevaluated"])
        self.assertEqual(len(evidence), 20)
        for name, stages in result["families"].items():
            self.assertGreaterEqual(stages["linear"]["count"], stages["axial"]["count"])
            self.assertGreaterEqual(
                stages["axial"]["count"], stages["longer_bottom"]["count"]
            )
            for case, fixed in zip(
                evidence[name + "/axial"]["cases"],
                evidence[name + "/fixed_under_longer_bottom"]["cases"],
                strict=True,
            ):
                self.assertEqual(case["response"], fixed["response"])
                self.assertTrue(case["response"]["warnings"])
                self.assertTrue(all(r["pass"] for r in case["checks"]))
        trial = evidence["outer/axial"]["request"]
        for change in [
            {"web": "D?DDD"},
            {"bottom_factor": 0.0},
            {"tubes_mm": [[114.3, 0.0]] * 3},
        ]:
            proc = subprocess.run(
                [exe],
                check=False,
                input=json.dumps({**trial, **change}),
                text=True,
                capture_output=True,
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertFalse(proc.stdout)


if __name__ == "__main__":
    unittest.main(argv=[sys.argv[0]])
