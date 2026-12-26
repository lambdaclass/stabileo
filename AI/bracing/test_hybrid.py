"""Compare live six-solve searches with exhaustive held-out frame data."""

import json
import unittest
from pathlib import Path
from unittest.mock import patch

import pairs_generate
from generate import invoke
from hybrid import BASELINES, CANDIDATES, models, search
from hybrid_data import HOLDOUT, VALIDATION, cases
from pairs_generate import prepare
from plan_data import FINAL
from story_review import story_movements


class HybridTest(unittest.TestCase):
    def test_search(self):
        self.assertTrue(set(VALIDATION).isdisjoint(HOLDOUT))
        saved, reference = next(cases("holdout"))
        self.assertNotIn("responses", saved)
        traces = json.loads(Path("traces.json").read_text())[0]
        self.assertEqual(traces["id"], saved["id"])
        row = prepare(saved["id"])
        for method in (*BASELINES, *CANDIDATES):
            with (
                self.subTest(method=method),
                patch.object(pairs_generate, "invoke", wraps=invoke) as calls,
            ):
                result = search(row, method, models(method))
                sizes = [
                    len(call.args[1]["additions"]) for call in calls.call_args_list
                ]
                if method.startswith("two_path:"):
                    expected = [2, 2, 2]
                elif method.startswith("anchor:") or method == "rolling_motion":
                    expected = [1, 1, 4]
                else:
                    expected = [6]
                self.assertEqual(sizes, expected)
                layouts = [p["layout"] for p in result["evaluations"]]
                self.assertEqual(len(set(layouts)), 6)
                if method in traces["traces"]:
                    self.assertEqual(
                        layouts, [tuple(p["layout"]) for p in traces["traces"][method]]
                    )
                best = min(
                    (s for s in layouts if s in FINAL),
                    key=lambda s: reference[s]["drift"],
                )
                self.assertEqual(result["winner"], best)
                for p in result["evaluations"]:
                    self.assertAlmostEqual(
                        p["drift"], reference[p["layout"]]["drift"], places=12
                    )

    def test_story_peaks(self):
        for index, (row, answers) in enumerate(cases("holdout")):
            h = min(p["z"] for p in row["model"]["nodes"].values() if p["z"] > 0)
            for response in answers.values():
                levels = story_movements(row["model"], response)
                self.assertEqual(len(levels), row["layout"][2])
                self.assertAlmostEqual(
                    max(s["peak_mm"] for s in levels), 1000 * h * response["drift"]
                )
            if index == 9:
                break


if __name__ == "__main__":
    unittest.main()
