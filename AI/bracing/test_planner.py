"""Run from AI/runs/planner after the planner benchmark."""

import json
import unittest
from pathlib import Path
from unittest.mock import patch

import pairs_generate
from generate import invoke
from pairs_generate import prepare
from plan_data import STATES, TEST, read_rows, simulate
from planner import load, plan


class PlannerTest(unittest.TestCase):
    def test_batch_independence_and_rejection(self):
        row = prepare(1000)
        first, second, third = simulate(row, [(), (1,), ()])
        self.assertEqual(first["u"], row["base"]["u"])
        self.assertNotEqual(first["u"], second["u"])
        self.assertEqual(first["u"], third["u"])
        model = row["model"]
        with self.assertRaisesRegex(RuntimeError, "duplicate member"):
            invoke(
                "--3d-batch",
                {"model": model, "additions": [[], [model["elements"][1]]]},
            )

    def test_six_edits_match_exhaustive_solutions(self):
        saved = next(r for r in read_rows() if r["id"] == TEST.start)
        reference = dict(zip(STATES, saved["responses"], strict=True))
        traces = json.loads(Path("paths.json").read_text())[0]
        self.assertEqual(traces["id"], saved["id"])
        row = prepare(saved["id"])
        for mode in ("motion", "gnn", "jepa"):
            policy = None if mode == "motion" else load(mode)
            with (
                self.subTest(mode=mode),
                patch.object(pairs_generate, "invoke", wraps=invoke) as requests,
            ):
                live = plan(row, policy)
                self.assertEqual(requests.call_count, 3)
                for call in requests.call_args_list:
                    self.assertEqual(call.args[0], "--3d-batch")
                    self.assertEqual(len(call.args[1]["additions"]), 2)
                seen = set()
                for i, path in enumerate(live["paths"]):
                    prev = set()
                    for depth, step in enumerate(path):
                        layout = step["layout"]
                        self.assertEqual(len(layout), depth + 1)
                        self.assertEqual(set(layout), prev | {step["add"]})
                        prev = set(layout)
                        seen.add(layout)
                        self.assertEqual(
                            list(layout),
                            traces["traces"][mode]["paths"][i][depth]["layout"],
                        )
                        self.assertAlmostEqual(
                            step["result"]["drift"],
                            reference[layout]["drift"],
                            places=12,
                        )
                self.assertEqual(len(seen), 6)
                self.assertEqual(live["winner"], traces["traces"][mode]["winner"])


if __name__ == "__main__":
    unittest.main()
