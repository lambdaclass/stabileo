import itertools
import json
import os
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np

from .anytime import Ledger, search
from .counterfactual import read_examples, targets, write_examples
from .cuts import graph, minimal, subset, violations
from .gallery import variants
from .game import problem
from .generate import conventional
from .mechanics import REFERENCE, Brief, Design, evaluate
from .resilience import Pair
from .sparse import bridges
from .tiny import from_view, inputs, policy
from .tools import handle, invoke


class ResearchTest(unittest.TestCase):
    def test_parallel_edges_and_anchor(self):
        edges = [(0, 1), (0, 1), (1, 2), (2, 3), (3, 1)]
        self.assertEqual(violations(edges, range(5)), [])
        self.assertEqual(violations(edges, [0, 2, 3, 4]), [(0, {1, 2, 3})])
        self.assertIn((None, {1, 2, 3}), violations(edges, [2, 3, 4]))

    def test_graph_and_matrix(self):
        full = Pair(Brief(), conventional(Brief()))
        keep, _ = minimal(full, full.lengths[2 * full.chord_count :])
        self.assertFalse(bridges(subset(full, keep)))
        for removals in itertools.combinations(range(6), 2):
            remaining = [j for j in range(len(graph(full))) if j not in removals]
            bad = violations(graph(full), remaining)
            if all(k is not None for k, _ in bad):
                self.assertEqual(len(bad), len(bridges(subset(full, remaining))))
        with self.assertRaises(ValueError):
            subset(full, [1, 1])

    def test_training_input_parity(self):
        rng = np.random.default_rng(35)
        b, d, _ = problem(15)
        from .audit import restore

        d = restore(b, d)
        game = Ledger(b, d, 4)
        row, _, _, _ = targets(b, d, rng)
        with TemporaryDirectory() as tmp:
            file = Path(tmp) / "sample.npz"
            write_examples(file, [row])
            example = read_examples(file)[0]
        np.testing.assert_allclose(
            inputs(game, game.moves(game.root)), from_view(example.obs), atol=1e-5
        )
        trained = policy(REFERENCE / "tiny.json")
        result = search(b, d, trained, None, 0, 4)
        self.assertTrue(evaluate(b, result.best).clear)
        self.assertLessEqual(result.calls, 4)

    @unittest.skipUnless(os.environ.get("PAIR_SOLVER"), "requires Rust batch example")
    def test_batch(self):
        from .transfer import batch

        row, record = next(
            variants(json.loads((REFERENCE / "shortlist.json").read_text()), "sparse")
        )
        pair = subset(Pair(Brief(), Design.make(**row["design"])), record["keep"])
        x = np.array(record["sizes"])
        state = pair.evaluate(x)
        # Separately saved results were computed with two CLI calls per case.
        result = batch(pair, x, state)
        self.assertEqual(result["lowest_index"], record["checks"]["min_factor_case"])
        self.assertAlmostEqual(result["min_factor"], record["checks"]["min_factor"])
        self.assertEqual(result["warnings"], record["checks"]["warnings"])

    def test_tools(self):
        result = handle({"name": "compare", "arguments": {}})
        self.assertFalse(result["eligible_for_design"])
        self.assertEqual(len(result["result"]["pairs"]), 7)
        prices = invoke(
            "estimate", {"price_per_kg": 2, "price_per_joint": 1, "kg_co2e_per_kg": 0.5}
        )
        a = prices["pairs"][0]
        self.assertAlmostEqual(a["price"], a["kg"] * 2 + a["joints"])
        self.assertEqual(a["kg_co2e"], a["kg"] * 0.5)
        for args in (
            {"layout": "A", "member": -1, "tube": 1},
            {"layout": "A", "member": True, "tube": 1},
            {"layout": "A", "member": 1, "tube": 1, "extra": 2},
            {"layout": "A", "member": 255, "tube": 1},
        ):
            with self.assertRaises(ValueError):
                invoke("trial", args)

    @unittest.skipUnless(os.environ.get("SOLVER"), "requires 3D Rust solver")
    def test_live_research(self):
        trial = invoke("trial", {"layout": "D", "member": 2, "tube": 0})
        self.assertFalse(trial["static_screen_passed"])
        self.assertLess(trial["kg_change"], 0)
        initial = invoke("challenge", {"layout": "A"})
        self.assertEqual(len(initial["original_mechanisms"]), 12)
        self.assertLess(initial["pair_static"]["kg"], 6000)
        plan = invoke("propose", {"layout": "A", "method": "tiny", "budget": 3})
        self.assertLessEqual(plan["attempts"], 3)
        self.assertTrue(plan["static_screen_passed"])


if __name__ == "__main__":
    unittest.main()
