"""Check independent selection inputs, nested budgets and exact training cost."""

import unittest

import numpy as np
import torch
from acquisition import (
    BUDGETS,
    PERMUTATIONS,
    acquire,
    actions,
    cost,
    coverage,
    score,
)
from catalogue import DESIGNS, SPLITS
from confirm_sampling import brief, interval, verify
from search import START, measure


class TestAcquisition(unittest.TestCase):
    def test_paired_interval(self):
        self.assertEqual(interval([np.zeros(32), np.ones(8)]), [20.0] * 3)
        self.assertEqual(interval([np.ones(8), -np.ones(8)]), [0.0] * 3)
        self.assertLessEqual(brief("regular", 0)["span"], 32)
        self.assertGreaterEqual(brief("long", 0)["span"], 33)

    def test_deduplication_and_boundary(self):
        rows = np.full((len(DESIGNS), 5), 999.0)
        rows[0] = [190, 80, 20, 90, 30]
        rows[1] = [150, 160.0000001, 20, 90, 30]
        self.assertEqual(verify(None, {}, rows, [START, 2, 2, 0]), 8)
        self.assertEqual(measure(rows, [0, 1, 2], (3,)), [[1, 1, 1]])
        self.assertEqual(measure(rows, [1, 2, 3], (3,)), [[0, 0, 0]])

    def test_accounting(self):
        self.assertEqual(cost(0), 2 * SPLITS["train"])
        self.assertEqual(cost(SPLITS["train"]), 2 * SPLITS["train"] * len(DESIGNS))
        self.assertEqual([cost(n) for n in BUDGETS], [332496, 664224, 1327680])

    def test_coverage(self):
        x = np.asarray([[0], [0], [3], [5], [8], [10]])
        self.assertEqual(coverage([0], x, 4), [0, 5, 3, 2])
        with self.assertRaises(ValueError):
            coverage([0, 0], x, 3)
        with self.assertRaises(ValueError):
            coverage([-1], x, 2)

    def test_disagreement_uses_only_shortlist(self):
        class Synthetic:
            def __init__(self, key):
                self.key = key

            def __call__(self, before, edits):
                guesses = torch.full((len(edits), 4), -2.0)
                guesses[self.key, 0] = -1.0
                return guesses, None

        edits = actions()
        mass = np.arange(len(edits))
        ref = Synthetic(START)
        x = torch.zeros(1, 9)
        self.assertEqual(score([ref, Synthetic(30)], edits, x, mass), 0)
        self.assertEqual(score([ref, Synthetic(0)], edits, x, mass), 0.5)

    def test_random_and_coverage_share_initial_sample(self):
        x = torch.arange(384 * 9, dtype=torch.float32).reshape(-1, 9)
        for seed in PERMUTATIONS:
            order = np.random.default_rng(seed).permutation(384).tolist()
            start = order[:24]
            for mode in ("random", "coverage"):
                chosen = acquire(mode, start, 48, x, None, None, None, order)
                self.assertEqual(chosen[:24], start)
                self.assertEqual(len(set(chosen)), 48)
                if mode == "random":
                    self.assertEqual(chosen, order[:48])


if __name__ == "__main__":
    unittest.main()
