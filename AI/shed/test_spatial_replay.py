"""Exercise the saved spatial audit without NumPy, training or Rust."""

import json
import unittest

from spatial_replay import REFERENCE, check_load, replay


class ReplayTests(unittest.TestCase):
    def setUp(self):
        self.report = json.loads(REFERENCE.read_text())
        self.load = self.report["options"][0]["loads"]["uplift"]

    def test_baseline_and_failure(self):
        result = replay(self.report)
        self.assertEqual(result["lightest_match_m"], self.report["lightest_match_m"])
        self.assertEqual(result["passing_layouts"], 26)
        self.assertFalse(result["eligible_for_design"])
        self.assertIn("connections", result["unevaluated"])
        for row, original in zip(
            result["options"], self.report["options"], strict=True
        ):
            self.assertEqual(row["stations_m"], original["stations_m"])
            self.assertEqual(row["passed"], original["above_threshold"])
        control = result["options"][0]["loads"]
        self.assertEqual(control["uplift"]["buckling"], "fail")
        self.assertEqual(control["gravity"]["buckling"], "pass")
        self.assertIn("BU-ACCURACY", control["uplift"]["warnings"])

    def test_new_limits_ignore_cached_ranking(self):
        self.report["options"].reverse()
        result = replay(self.report, limit_mm=33)
        self.assertEqual(result["passing_layouts"], 4)
        self.assertEqual(result["lightest_match_m"], [0, 3, 15, 27, 30])
        self.assertEqual(result["options"][4]["loads"]["gravity"]["vertical"], "fail")
        self.assertIsNone(replay(self.report, limit_mm=32)["lightest_match_m"])
        self.assertEqual(
            replay(self.report, threshold=2)["lightest_match_m"], [0, 6, 12, 18, 24, 30]
        )

    def test_boundaries(self):
        self.load.update(factor=1, refined=1, dense_factor=1, peak_vertical_mm=33)
        checks = check_load(self.load, 1, 33)
        self.assertEqual(checks["buckling"], "fail")
        self.assertEqual(checks["vertical"], "pass")
        self.load.update(refined=1.001)
        row = replay(self.report)["options"][0]
        self.assertEqual(row["loads"]["uplift"]["buckling"], "unresolved")
        self.assertFalse(row["passed"])

    def test_invalid_evidence(self):
        for field, invalid in [
            ("refined", None),
            ("dense_factor", 1),
            ("peak_vertical_mm", float("nan")),
            ("warnings", None),
        ]:
            with self.subTest(field=field), self.assertRaises(ValueError):
                check_load({**self.load, field: invalid}, 1, 45)
        with self.assertRaises(ValueError):
            replay(self.report, threshold=float("inf"))
        with self.assertRaises(ValueError):
            replay(self.report, limit_mm=0)
        with self.assertRaises(ValueError):
            replay({**self.report, "audited": False})
        self.report["options"][1]["stations_m"] = []
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            replay(self.report)
        del self.report["options"][0]["loads"]["gravity"]
        with self.assertRaisesRegex(ValueError, "load cases"):
            replay(self.report)


if __name__ == "__main__":
    unittest.main()
