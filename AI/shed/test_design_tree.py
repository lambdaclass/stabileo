"""Tree invariants, held-out controls, and live single-candidate reanalysis."""

import gzip
import json
import unittest
from unittest.mock import patch

import numpy as np
from design_experiment import generate, spec
from design_live import plan
from design_score import REF, summarize
from design_tree import COUNTS, MASK, N, search


class DesignTests(unittest.TestCase):
    def test_full_tree(self):
        m = np.arange(1, N + 1, dtype=float)
        b = np.ones(N)
        prior = MASK / MASK.sum(1, keepdims=True)
        for method in ("tree", "portfolio", "uniform", "policy", "feedback", "mass"):
            queries = []

            def ask(i, seen=queries):
                self.assertNotIn(i, seen)
                seen.append(i)
                return 0.75 if i % 2 else 1.5

            trace, visits, rewards = search(
                m, b, ask, N, method, prior, np.zeros(len(MASK))
            )
            self.assertEqual(queries, trace)
            self.assertEqual(sorted(trace), list(range(N)))
            np.testing.assert_array_equal(visits, COUNTS)
            self.assertAlmostEqual(rewards[0].sum(), rewards.sum() / 4)
        with self.assertRaises(ValueError):
            search(m, b, lambda i: 0.0, 1, "feedback")
        with self.assertRaises(ValueError):
            search(m, b, lambda i: 1.0, N + 1, "mass")

    def test_pruning(self):
        m = np.arange(1, N + 1, dtype=float)
        prior = MASK / MASK.sum(1, keepdims=True)
        for method in ("tree", "portfolio", "feedback", "mass", "policy", "uniform"):
            history = []

            def query(i, seen=history):
                if seen:
                    self.assertLess(i, min(seen))
                seen.append(i)
                return 1.0

            trace, _, _ = search(
                m, np.ones(N), query, N, method, prior, np.zeros(len(MASK)), prune=True
            )
            self.assertEqual(trace[-1], 0)
            self.assertEqual(trace, history)
        # A failed lightest option never closes a heavier branch.
        trace, _, _ = search(
            m, np.ones(N), lambda i: 2 if i < 4 else 1, 12, "feedback", prune=True
        )
        self.assertEqual(trace, [0, 1, 2, 3, 4])

    def test_training_and_pairing(self):
        train = {spec("train", i)["span"] for i in range(128)}
        for i in range(64):
            a, b = spec("0000", i), spec("1111", i)
            self.assertNotIn(a["span"], train)
            for k in ("span", "depth", "lift", "uplift", "gravity"):
                self.assertEqual(a[k], b[k])
            self.assertEqual(a["panels"] + 4, b["panels"])

    def test_saved_counts(self):
        self.assertEqual(
            summarize((REF / "search.json.gz").read_bytes()),
            json.loads((REF / "summary.json").read_text()),
        )

    def test_live_search(self):
        data = json.loads(gzip.decompress((REF / "search.json.gz").read_bytes()))
        for cell, index, offset in [("0000", 2, 2), ("1111", 3, 67)]:
            _, m, _, risk = generate((cell, index))
            np.testing.assert_allclose(m, data["mass"][offset])
            np.testing.assert_allclose(risk, data["risk"][offset])
            for method in (
                "tree",
                "policy",
                "portfolio",
                "feedback",
                "uniform",
                "mass",
            ):
                key = (
                    method + "-11"
                    if method in ("tree", "policy", "portfolio")
                    else method
                )
                weights = REF / "planner-11.npz" if key != method else None
                with patch("families.np.linalg.solve", wraps=np.linalg.solve) as solve:
                    result = plan(spec(cell, index), method, 12, weights)
                self.assertEqual(solve.call_count, 12)
                self.assertTrue(
                    all(c.args[0].shape[0] == 1 for c in solve.call_args_list)
                )
                self.assertEqual(
                    [r["id"] for r in result["checked"]], data["traces"][key][offset]
                )
                self.assertFalse(result["eligible_for_design"])
                for row in result["checked"]:
                    self.assertAlmostEqual(row["risk"], risk[row["id"]])


if __name__ == "__main__":
    unittest.main()
