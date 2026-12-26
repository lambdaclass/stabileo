"""Run from AI/runs/corners after training and evaluation."""

import copy
import json
import unittest
from pathlib import Path
from unittest.mock import patch

import pairs_generate
import torch
from corner_data import FRESH
from corner_model import inputs
from corner_search import load, rank, search
from generate import invoke
from hybrid import ensemble
from hybrid_data import cases
from layout_train import tensors
from pairs_generate import prepare
from plan_data import FINAL


class CornerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.row, cls.answers = next(cases("fresh", ids=FRESH))
        cls.nets = load(json.loads(Path("selection.json").read_text())["selected"])

    def test_axes_and_hidden_answers(self):
        self.assertNotIn("responses", self.row)
        swapped = copy.deepcopy(self.row)
        for node in swapped["model"]["nodes"].values():
            node["x"], node["y"] = node["y"], node["x"]
        for u in swapped["base"]["u"]:
            u[0], u[1] = u[1], u[0]
        swapped["responses"] = None
        with torch.no_grad():
            scores = ensemble(
                self.nets, tensors(inputs(r)[0] for r in (self.row, swapped))
            )
        torch.testing.assert_close(scores[0], scores[1], atol=1e-5, rtol=1e-5)

    def test_varied_shortlist(self):
        order = rank(self.row, self.nets, groups=3)
        self.assertEqual(sorted(order), FINAL)
        self.assertEqual(order[0], rank(self.row, self.nets)[0])
        action = inputs(self.row)[0][2]
        patterns = {tuple(action[FINAL.index(s), 0, :, :2].ravel()) for s in order[:3]}
        self.assertEqual(len(patterns), 3)

    def test_live_search(self):
        trace = json.loads(Path("traces.json").read_text())[0]
        self.assertEqual(trace["id"], self.row["id"])
        row = prepare(self.row["id"])
        for diverse in (False, True):
            method = "corners_jepa_diverse" if diverse else "corners_jepa"
            with patch.object(pairs_generate, "invoke", wraps=invoke) as calls:
                result = search(row, self.nets, diverse=diverse)
                calls.assert_called_once()
                self.assertEqual(calls.call_args.args[0], "--3d-batch")
                self.assertEqual(len(calls.call_args.args[1]["additions"]), 6)
            layouts = [p["layout"] for p in result["evaluations"]]
            self.assertEqual(len(set(layouts)), 6)
            self.assertEqual(
                layouts, [tuple(p["layout"]) for p in trace["traces"][method]]
            )
            for p in result["evaluations"]:
                self.assertAlmostEqual(
                    p["drift"], self.answers[p["layout"]]["drift"], places=12
                )
            self.assertEqual(
                result["winner"], min(layouts, key=lambda s: self.answers[s]["drift"])
            )


if __name__ == "__main__":
    unittest.main()
