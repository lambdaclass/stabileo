import os
import unittest
from dataclasses import replace

import numpy as np
import torch

from .anytime import search
from .audit import restore, reverse
from .benchmark import ranking
from .game import ATTACK, REPAIR, Game, Position, problem
from .generate import conventional, reduce_steel
from .mechanics import Brief, Mechanism, evaluate
from .network import Trainer, batch, encode
from .pair import replay
from .resilience import Pair
from .search import Node, episode


class PlayTest(unittest.TestCase):
    def setUp(self):
        torch.set_num_threads(1)
        torch.manual_seed(8)
        self.b = Brief()
        self.d = conventional(self.b)

    def test_hidden_damage(self):
        g = Game(self.b, self.d)
        p = g.play(g.root, g.moves(g.root)[0])
        self.assertEqual(p.role, ATTACK)
        q = replace(
            p.s, peak=p.s.peak.copy(), axial=p.s.axial.copy(), demand=p.s.demand.copy()
        )
        for field in [q.peak, q.axial, q.demand]:
            field[5:] = 9999
        changed = replace(p, s=q)
        moves = g.moves(p)
        self.assertEqual(g.moves(changed), moves)
        a = encode(g, p, moves)
        b = encode(g, changed, moves)
        np.testing.assert_array_equal(a.edges, b.edges)
        np.testing.assert_array_equal(a.actions, b.actions)
        self.assertEqual(g.value(p), g.value(changed))
        self.assertGreater(Position(REPAIR, p.d, q, moves[0].case).peak(), 100)

    def test_minimax(self):
        game = Game(self.b, self.d)
        n = Node(game, game.root, None)
        n.visits[:] = 2
        n.q[:] = np.arange(len(n.moves))
        self.assertEqual(n.select(), len(n.moves) - 1)
        attack = Node(game, game.play(game.root, n.moves[0]), None)
        attack.visits[:] = 2
        attack.q[:] = np.arange(len(attack.moves))
        self.assertEqual(attack.select(), 0)

    def test_learn(self):
        trainer = Trainer("jepa")
        examples = []
        for seed in (15, 42, 81):
            b, d, _ = problem(seed)
            _, _p, path, rows = episode(
                b, d, trainer.model, 8, np.random.default_rng(seed)
            )
            self.assertEqual(len(rows), len(path))
            for row in rows:
                self.assertAlmostEqual(row.visits.sum(), 1)
                self.assertGreater(row.visits[row.action], 0)
            examples += rows
        weights = trainer.model.predict[-1].weight.clone()
        losses = trainer.update(examples)
        self.assertTrue(np.isfinite(losses).all())
        self.assertFalse(torch.equal(weights, trainer.model.predict[-1].weight))
        with torch.no_grad():
            batch_out = trainer.model(*batch([x.obs for x in examples]))[0]
            for row, item in zip(batch_out, examples, strict=True):
                prior, _ = trainer.model.infer(item.obs)
                np.testing.assert_allclose(
                    row.softmax(-1).numpy()[: len(prior)], prior, atol=1e-6
                )

    def test_budget_and_splits(self):
        for split, (lo, hi) in [
            ("train", (24, 29)),
            ("validation", (29, 30)),
            ("test", (30, 33)),
        ]:
            b, _, _ = problem(23, split)
            self.assertLessEqual(lo, b.span)
            self.assertLess(b.span, hi)
        a, b = [ranking(self.b, self.d, None, key, 12) for key in ("rule", "random")]
        self.assertEqual(a["oracle"], b["oracle"])
        self.assertEqual(sorted(b["budgets"]), b["budgets"])

    def test_limited_search(self):
        for method in ("uniform", "risk", "repair"):
            small = search(self.b, self.d, method, None, 31, 3)
            large = search(self.b, self.d, method, None, 31, 12)
            self.assertEqual(small.curve, large.curve[:3])
            self.assertEqual(small.calls, len(small.curve))
            self.assertLessEqual(small.calls, 3)
            self.assertTrue(evaluate(self.b, reverse(self.b, small.best)).clear)

    def test_instability(self):
        weak = Pair(self.b, self.d, "zig")
        self.assertTrue(weak.mechanisms())
        with self.assertRaises(Mechanism):
            weak.evaluate(weak.sizes)
        full = Pair(self.b, self.d, "cross")
        self.assertFalse(full.mechanisms())
        state = full.evaluate(full.sizes)
        self.assertEqual(len(state.peaks), 4 + 4 * full.m)
        for k in range(full.m):
            self.assertEqual(state.axial[4 + k, k], 0.0)

    def test_reflected_roof(self):
        for span in np.linspace(30, 33, 51):
            b = Brief(span=span)
            d = reverse(b, conventional(b))
            d.validate(b)
            self.assertEqual(list(d.points[2:9]), b.ports())

    def test_reversal(self):
        d, _ = reduce_steel(self.b, self.d, 7)
        s = evaluate(self.b, d)
        rev = evaluate(self.b, reverse(self.b, d))
        self.assertTrue(s.clear)
        self.assertFalse(rev.clear)
        self.assertEqual(rev.summary()["controlling"], "missing_uplift")
        fixed = restore(self.b, d)
        for v in (fixed, reverse(self.b, fixed)):
            self.assertTrue(evaluate(self.b, v).clear)

    @unittest.skipUnless(os.environ.get("SOLVER"), "set SOLVER to the Rust 3D example")
    def test_pair(self):
        for pat in ("zig", "cross"):
            r = replay(self.b, self.d, 3, 2, pat)
            self.assertTrue(r["clear"])
            self.assertLess(r["displacement_error"], 1e-9)
            self.assertGreater(r["max_transverse_mm"], 0.01)
            self.assertLess(r["factor_error"], 1e-6)


if __name__ == "__main__":
    unittest.main()
