"""Check the graph masking, paired examples and diagnostic metrics."""

import json
import unittest
from pathlib import Path

import torch
from debug_data import STRESS, TEST, TRAIN, VALIDATION, pairs
from debug_eval import ignore_openings, scores, threshold
from debug_model import load, predict
from debug_review import extract, report, shortlist


class DebuggerTest(unittest.TestCase):
    def test_separate_buildings_and_one_removal(self):
        seen = set()
        for ids, z, b in (*TRAIN, VALIDATION, TEST, STRESS):
            self.assertTrue(seen.isdisjoint(ids))
            seen.update(ids)
            clean, altered, faults, _ = pairs((ids[:10], z, b))
            for a, c, (f, s, k, d) in zip(clean, altered, faults.tolist(), strict=True):
                self.assertEqual((a != c).sum().item(), 1)
                self.assertEqual((a[f, s, k] - c[f, s, k]).item(), 1 << d)

    def test_mask_cannot_see_itself(self):
        cells = torch.zeros(4, 4, 5, 4, dtype=torch.long)
        cells[:, 2, 3, 1] = torch.arange(4)
        for name in ("jepa", "masked_ce"):
            logits = predict(load(name), cells)[:, 2, 3, 1]
            torch.testing.assert_close(logits, logits[0].expand_as(logits))

    def test_neighbors_and_alternating(self):
        cells = torch.zeros(1, 4, 5, 4, dtype=torch.long)
        cells[0, 0, :, 0] = torch.tensor([1, 2, 0, 2, 1])
        self.assertEqual(float(scores(cells, "neighbors")[0, 0, 2, 0, 0]), 0)
        values = scores(cells, "repeat")
        self.assertEqual(float(values[0, 0, 2, 0, 0]), 1)
        self.assertEqual(float(values[0, 0, 0, 0, 0]), -1)
        filtered = ignore_openings(values, [[(0, 2, 0)]])
        self.assertTrue((filtered[0, 0, 2, 0] == -1).all())
        self.assertEqual(threshold(torch.ones(100)), 1)

    def test_review_and_round_trip(self):
        model = json.loads(Path("example.json").read_text())
        cells, _ = extract(model)
        case = json.loads(Path("examples.json").read_text())[0]
        self.assertEqual(cells.tolist(), case["states"][1]["cells"])
        ranking = shortlist(scores(cells[None], load("jepa"))[0])
        self.assertEqual(ranking, case["states"][1]["ranks"]["jepa"])
        review = report(model, [("East", 6, 3)])
        self.assertFalse(
            any(
                (v["side"], v["story"], v["bay"]) == ("East", 6, 3)
                for v in review["candidates"]
            )
        )
        with self.assertRaisesRegex(ValueError, "Opening outside"):
            report(model, [("East", 0, 1)])
        m = next(e for e in model["elements"].values() if e["type"] == "truss")
        model["elements"]["extra"] = dict(m, nodeI=m["nodeJ"], nodeJ=m["nodeI"])
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            extract(model)

    def test_counts(self):
        for filename in ("thresholds", "metrics", "stress"):
            result = json.loads(Path(filename + ".json").read_text())
            for v in result["methods"].values():
                self.assertEqual(
                    v["missed"] + v["correct_alerts"] + v["wrong_location_alerts"],
                    result["n"],
                )
                self.assertLessEqual(v["top1_member"], v["top3_member"])
                if filename == "thresholds":
                    self.assertLessEqual(v["clean_alerts"] / result["n"], 0.05)


if __name__ == "__main__":
    unittest.main()
