"""Observation boundary, physics consistency, variable edit counts and search budgets."""

import copy
import unittest

import numpy as np
import torch

from .hybrid_data import DIM, fixture, inputs, labels, masks, select
from .hybrid_live import World, explore
from .hybrid_model import Hybrid, objective
from .hybrid_search import tree
from .packing_game import Board


class HybridTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(1)
        torch.manual_seed(19)
        p, x, _ = fixture(3100000, "train")
        cls.board = Board(p)
        cls.start = cls.board.solve(x)
        cls.edits = select(cls.board, cls.start, 6)
        cls.sizes, cls.gain, cls.prior, cls.features = inputs(
            cls.board, cls.start, cls.edits
        )
        cls.truth = labels(p, cls.sizes)
        cls.flags = torch.tensor(masks(6), dtype=torch.float32)

    def test_physics_and_exact_screen(self):
        board = self.board
        known = masks(6).sum(1) <= 1
        np.testing.assert_allclose(self.prior[known], self.truth[known], rtol=1e-7)
        np.testing.assert_allclose(
            self.truth.max(1), [board.solve(x).peak for x in self.sizes], rtol=1e-7
        )
        with self.assertRaises(ValueError):
            inputs(board, self.start, [self.edits[0]] * 2)
        with self.assertRaises(ValueError):
            masks(24)

    def test_sparse_and_dense(self):
        world = World(self.board, self.start, self.edits)
        ids = [0, 1, 5, 19, 42, 63]
        gain, peak = world.predict(ids, "physics")
        np.testing.assert_allclose(peak, self.prior[ids].max(1), rtol=1e-6)
        np.testing.assert_allclose(gain, self.gain[ids])
        net = Hybrid().eval()
        x = torch.tensor(self.prior[None], dtype=torch.float32)
        a = world.features
        dense = net.forecast(a, x, self.flags)
        sparse = net.forecast(a, x[:, ids], self.flags[ids], basis=world.reference)
        torch.testing.assert_close(sparse, dense[:, ids])
        known = self.flags.sum(1) <= 1
        torch.testing.assert_close(dense[:, known], x[:, known], atol=0, rtol=0)
        # Reorder the edits, their individual responses and the corresponding mask bits together.
        perm = torch.tensor([5, 3, 4, 0, 1, 2])
        new_basis = torch.cat([world.reference[:, :1], world.reference[:, 1 + perm]], 1)
        reordered = net.forecast(
            a[:, perm], x[:, ids], self.flags[ids][:, perm], basis=new_basis
        )
        torch.testing.assert_close(sparse, reordered)
        self.assertEqual(sparse.shape, (1, len(ids), DIM))

    def test_learning_signal(self):
        net = Hybrid()
        teacher = copy.deepcopy(net.encode)
        args = (
            net,
            teacher,
            torch.tensor(self.features[None]),
            torch.tensor(self.prior[None], dtype=torch.float32),
            torch.tensor(self.truth[None], dtype=torch.float32),
            self.flags,
            torch.tensor([[3, 5, 23, 57]]),
        )
        loss = objective(*args, "jepa")
        self.assertFalse(torch.equal(loss, objective(*args, "shuffled")))
        loss.backward()
        self.assertTrue(all(p.grad is None for p in teacher.parameters()))
        self.assertGreater(net.predict[-1].weight.grad.norm().item(), 0)
        self.assertGreater(net.encode[0].weight.grad.norm().item(), 0)

    def test_hidden_rewards(self):
        known = self.flags.sum(1).numpy() <= 1
        payoff = self.gain * (self.truth.max(1) <= 1)
        trace = tree(self.gain, ~known, payoff.__getitem__, 15)
        self.assertEqual(len(set(trace)), 15)
        self.assertFalse(known[trace].any())
        altered = payoff.copy()
        altered[np.setdiff1d(np.arange(len(payoff)), trace)] = 1e6
        self.assertEqual(tree(self.gain, ~known, altered.__getitem__, 15), trace)

    def test_switch_retains_best(self):
        world = World(self.board, self.start, self.edits)
        # A flat payoff forces a restart. Charge each combination once.
        world.check = lambda i: 1 if i == 1 else 0
        route = explore(world, "physics", False, 14, switch=True)
        self.assertEqual(len({r[0] for r in route}), 14)
        self.assertTrue(all(r[1:3] == (1, 1) for r in route))
        self.assertEqual(route[:4], explore(world, "physics", False, 4))
