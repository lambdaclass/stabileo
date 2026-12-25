"""No unqueried pair label may change the search order."""

import json
import unittest
from dataclasses import replace

import numpy as np
import torch

from .certificate import incident
from .cuts import subset
from .forecast_compare import guide, order
from .mechanics import REFERENCE, Brief, Design
from .packing_game import Board, Edit
from .packing_search import Position, heuristic, tree
from .packing_train import Guided
from .projection import features
from .resilience import Pair


class PlanningTest(unittest.TestCase):
    def setUp(self):
        torch.manual_seed(76)
        torch.set_num_threads(1)
        rng = np.random.default_rng(42)
        self.p = Position(
            77,
            rng.normal(size=(7, 17)).astype("f"),
            np.array(np.triu_indices(7, 1)).T,
            rng.normal(size=(21, 6)).astype("f"),
            rng.uniform(30, 90, 21),
            rng.uniform(0.6, 1.3, 21),
            7000.0,
        )

    def test_query_budget(self):
        p = self.p
        net = Guided()
        outputs = net.infer(p)
        first, branches = tree(p, outputs, 8)
        self.assertEqual(len(set(first)), 8)
        for k, branch in zip(first, branches, strict=True):
            self.assertIn(branch, p.ends[k])
        # Flip the solver's answer for every pair except the eight already exposed.
        mask = np.ones(len(p.ends), bool)
        mask[first] = False
        peak = p.peak.copy()
        peak[mask] = 2.01 - peak[mask]
        other = replace(p, peak=peak)
        np.testing.assert_array_equal(heuristic(p, 1), heuristic(other, 1))
        np.testing.assert_array_equal(tree(other, net.infer(other), 8)[0], first)

    def test_projection_and_targeted_cases(self):
        spec = json.loads((REFERENCE / "margin.json").read_text())
        pair = subset(
            Pair(Brief(**spec["brief"]), Design.make(**spec["design"])), spec["keep"]
        )
        board = Board(pair)
        base = np.array(spec["x"])
        edits = [Edit(**edit) for edit in spec["edits"]]
        prediction = features(pair, base, edits, np.array([[0, 1]]))
        self.assertEqual(prediction.shape, (1, 6))
        self.assertAlmostEqual(float(prediction.max()), 0.98559463, places=5)
        for changes in ([], edits[:1], edits[1:], edits):
            x = board.apply(base, *changes)
            state = pair.evaluate(x)
            for k in (0, 1, 2, 3, 4, 12, 4 + pair.m, 4 + 2 * pair.m, 3 + 4 * pair.m):
                self.assertAlmostEqual(incident(pair, x, k), state.peaks[k], places=7)
        with self.assertRaises(ValueError):
            incident(pair, base, 4 + 4 * pair.m)

    def test_guidance_has_no_access_to_hidden_labels(self):
        p = self.p
        r = np.linspace(0.9, 1.2, len(p.ends))
        net = Guided()
        first, _ = tree(p, guide(p, r, net.infer(p)), 8)
        peak = np.full_like(p.peak, 1.3)
        peak[first] = p.peak[first]
        other = replace(p, peak=peak)
        np.testing.assert_array_equal(order(p, r), order(other, r))
        np.testing.assert_array_equal(
            first, tree(other, guide(other, r, net.infer(other)), 8)[0]
        )

    def test_exhaustion(self):
        p = self.p
        trace, branches = tree(p, None, 200, np.random.default_rng(1))
        self.assertEqual(set(trace), set(range(len(p.ends))))
        self.assertEqual(len(trace), len(p.ends))
        self.assertEqual(len(branches), len(trace))


if __name__ == "__main__":
    unittest.main()
