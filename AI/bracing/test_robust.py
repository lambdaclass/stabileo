"""Check load and stiffness uncertainty without using hidden observations."""

import unittest
from copy import deepcopy

import numpy as np
from active_policy import SCALE_SD, SIGMA, Inference, normalize
from member_data import example
from member_grid import Grid
from robust_data import CHALLENGES, perturb
from robust_eval import Adjusted, directions, restrict, site_scores


class TestAdjusted(unittest.TestCase):
    def test_cholesky_matches_full_gaussian(self):
        rng = np.random.default_rng(72)
        fields = rng.normal(size=(1, 6, 9))
        obs = rng.normal(size=(1, 9))
        basis = rng.normal(size=(3, 3, 3))
        initial = np.full(6, 1 / 6)
        model = Adjusted(initial, 1, basis)
        for i in range(3):
            x = fields[:, :, 3 * i : 3 * i + 3]
            residual = model.update(x, obs[:, 3 * i : 3 * i + 3], np.array([i]))
        D = basis.reshape(-1, 3)
        likelihood = []
        for k, x in enumerate(fields[0]):
            covariance = SIGMA**2 * np.eye(9) + D @ D.T + SCALE_SD**2 * np.outer(x, x)
            delta = obs[0] - x
            squared = delta @ np.linalg.solve(covariance, delta)
            np.testing.assert_allclose(squared, residual[0, k], rtol=1e-9)
            likelihood.append(-0.5 * (squared + np.linalg.slogdet(covariance)[1]))
        np.testing.assert_allclose(model.weights[0], normalize(np.array(likelihood)))

    def test_site_scaling(self):
        f = np.zeros((2, 4, 3))
        f[1, :, 0] = 0.02
        directions = np.zeros((4, 3, 3))
        directions[0, 0, 0] = 0.1
        directions[1, 1, 0] = 0.1
        _, _, unscaled = site_scores("adjusted_response", f, directions)
        _, _, scaled = site_scores("scaled_response", f, directions)
        self.assertLess(scaled[0, 0], scaled[0, 1])
        np.testing.assert_allclose(scaled[:, 1:], unscaled[:, 1:])

    def test_zero_basis(self):
        initial = np.array([0.5, 0.3, 0.2])
        base = Inference(initial, 2)
        robust = Adjusted(initial, 2, np.zeros((4, 3, 3)))
        rng = np.random.default_rng(35)
        for n in range(4):
            x = rng.normal(size=(2, 3, 3)) * 0.01
            y = rng.normal(size=(2, 3)) * 0.01
            np.testing.assert_allclose(
                base.update(x, y), robust.update(x, y, np.array([n, 3 - n]))
            )
            np.testing.assert_allclose(base.weights, robust.weights)

    def test_restricted_library(self):
        indices, prior = restrict(np.array([0.5, 0.05, 0.25, 0.12, 0.08]), True)
        np.testing.assert_array_equal(indices, [0, 2, 3, 4])
        self.assertAlmostEqual(prior[0], 0.5)
        self.assertAlmostEqual(prior.sum(), 1.0)
        fields = {
            k: np.zeros((2, 4, 3))
            for k in ("nominal", "horizontal", "columns", "right", "combined")
        }
        sites = np.arange(4)
        observed = directions(fields, sites)
        for field in fields.values():
            field[1:] = 100
        fields["combined"][:] = 1e6
        np.testing.assert_array_equal(observed, directions(fields, sites))

    def test_perturbations_are_separate(self):
        original, *_ = example(62000, "irregular")
        baseline = deepcopy(original)
        for name in CHALLENGES:
            variant = perturb(original, Grid(original), name)
            self.assertEqual(original, baseline)
            self.assertEqual(variant["loads"] == baseline["loads"], name == "inertia")
            self.assertEqual(
                variant["sections"] == baseline["sections"], name in ("side", "top")
            )
            self.assertEqual(variant["elements"], baseline["elements"])


if __name__ == "__main__":
    unittest.main()
