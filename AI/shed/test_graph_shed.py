"""Regression checks for variable geometry, action masking and verified intervals."""

import json
import sys
import unittest

import numpy as np
import torch
from challenge import build, seed
from graph_cases import OUT, model, read, removed, scenarios, support
from graph_rank import Network, inputs, interval, mirror, mismatch, shortlist, width
from graph_replay import replay
from graph_report import role, summarize
from interaction_data import ACTIONS, SINGLES, TRIPLES
from interaction_search import pairs


class GraphShedTests(unittest.TestCase):
    def test_original_model(self):
        spec = {
            "panels": 10,
            "web": "XDDDD",
            "span": 30.0,
            "width": 6.0,
            "depth": 3.5,
            "stations": [0, 3, 5, 7, 10],
            "selected": [1, 2],
            "force": 90,
            "far": False,
            "right": False,
            "stiffness": 1000.0,
        }
        for loss in range(5):
            a = model(spec, (loss, 0, 0))
            b, _ = build(
                *seed(),
                tuple(spec["stations"]),
                "uplift_left",
                removed(spec, loss) if loss else (),
            )
            for key in ("supports", "elements", "sections", "materials"):
                self.assertEqual(a[key], b[key])
            for i, node in a["nodes"].items():
                for c in "xyz":
                    self.assertAlmostEqual(node[c], b["nodes"][i][c])
            for x, y in zip(a["loads"], b["loads"], strict=True):
                self.assertAlmostEqual(x["data"]["fz"], y["data"]["fz"])

    def test_geometry(self):
        for cohort in ("train", "test", "repeat", "holdout"):
            spec = next(scenarios(cohort))
            n = spec["panels"]
            intact = model(spec, (0, 0, 0))
            self.assertEqual(len({role(spec, a) for a in TRIPLES}), 32)
            for loss in range(1, 5):
                damaged = model(spec, (loss, 33, -1))
                self.assertEqual(len(damaged["elements"]), len(intact["elements"]) - 1)
                self.assertEqual(
                    damaged["supports"][support(spec, 33)]["ky"], spec["stiffness"]
                )
                self.assertAlmostEqual(
                    sum(x["data"]["fy"] for x in damaged["loads"]), -spec["force"]
                )
                self.assertTrue(
                    all(0 < (i - 1) % (n + 1) < n for i in removed(spec, loss))
                )
                self.assertGreater(
                    sum(x["data"]["fz"] for x in damaged["loads"]),
                    sum(x["data"]["fz"] for x in intact["loads"]),
                )

    def test_reflections_and_wrong_targets(self):
        for i, a in enumerate(TRIPLES):
            self.assertEqual(mirror(mirror(a)), a)
            scores = np.zeros(32)
            scores[i] = 2
            scores[TRIPLES.index(mirror(a))] = 1
            self.assertEqual(shortlist(scores, False), [a, mirror(a)])
            self.assertNotIn(mirror(a), shortlist(scores, True))
        idx = mismatch(96, torch.Generator().manual_seed(0))
        self.assertFalse((idx == torch.arange(96)).any())
        self.assertTrue((idx // 32 == torch.arange(96) // 32).all())
        self.assertEqual(idx.sort().values.tolist(), list(range(96)))

    def test_interval_needs_full_controls(self):
        a = TRIPLES[0]
        rows = {t: {"factor": 1.2, "refined": 1.1} for t in ACTIONS}
        rows[a] = {"factor": 0.9, "refined": 1.0}
        self.assertEqual(interval(rows, a), (1.0, 1.1))
        self.assertAlmostEqual(width(rows, a), 0.1)
        rows[pairs(a)[0]]["factor"] = 0.99
        self.assertEqual(width(rows, a), 0)
        del rows[pairs(a)[1]]
        with self.assertRaises(KeyError):
            interval(rows, a)

    def test_permutation_and_no_future(self):
        spec = next(scenarios("holdout"))
        size = 4 * (1 + spec["panels"])
        singles = {
            a: {"shape": np.linspace(0, 1, size), "factor": 1.2} for a in SINGLES
        }
        x, adj, ctx, index = inputs(spec, singles, 1.0)
        self.assertEqual(adj[0, index[0, 0], index[0, 1]], 0)
        torch.testing.assert_close(adj.sum(2), torch.ones_like(adj[:, :, 0]))
        perm = torch.randperm(size)
        net = Network(True).eval()
        y = net(x, adj, ctx, index)
        y2 = net(x[:, perm], adj[:, perm][:, :, perm], ctx, perm.argsort()[index])
        torch.testing.assert_close(y, y2)

    @unittest.skipUnless("--live" in sys.argv, "needs trained models and solver")
    def test_reports_and_live(self):
        result = json.loads((OUT / "report.json").read_text())
        self.assertFalse(result["eligible_for_design"])
        for cohort in ("test", "repeat", "holdout"):
            groups = read(cohort)
            with np.load(OUT / cohort / "scores.npz") as scores:
                self.assertEqual(result[cohort], summarize(groups, scores))
                for j, s in enumerate(scores["graph"]):
                    proposals = shortlist(s[:, 0], True)
                    rows = groups[j][1]
                    expected = max(width(rows, a) for a in proposals)
                    if expected > 0:
                        example = replay((cohort, j, "graph", False, True))
                        self.assertEqual(example["proposals"], proposals)
                        self.assertAlmostEqual(example["width_percent"], expected * 100)
                        self.assertEqual(len(example["replay"]), 8)
                        self.assertLessEqual(len(example["checked"]), 19)
                        break
                else:
                    self.fail("No replayable interval")


if __name__ == "__main__":
    torch.set_num_threads(1)
    unittest.main(argv=[sys.argv[0]])
