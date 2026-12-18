"""Tests of the observation boundary, likelihood and decision protocol."""

import unittest

import numpy as np
from active_eval import counts, thresholds, trials
from active_policy import (
    BUDGET,
    METHODS,
    SCALE_SD,
    SIGMA,
    Inference,
    normalize,
    observe,
    pair_scores,
    prior,
)


class ActiveTests(unittest.TestCase):
    def test_scale_marginal_against_dense_covariance(self):
        rng = np.random.default_rng(99)
        f = rng.normal(size=(1, 4, 12))
        f[0, 1:] = f[0, 0] + rng.normal(size=(3, 12)) * 0.01
        y = f[0, 0] * 1.017
        initial = prior(np.array([0.0, 2.0, -0.8]))
        state = Inference(initial, 1)
        for start in range(0, 12, 3):
            state.update(f[:, :, start : start + 3], y[None, start : start + 3])
        scores = []
        for xi, weight in zip(f[0], initial, strict=True):
            cov = np.eye(12) * SIGMA**2 + SCALE_SD**2 * np.outer(xi, xi)
            residual = y - xi
            scores.append(
                np.log(weight)
                - 0.5
                * (
                    np.linalg.slogdet(cov)[1]
                    + residual @ np.linalg.solve(cov, residual)
                )
            )
        np.testing.assert_allclose(
            state.weights[0], normalize(np.array(scores)), atol=1e-10
        )

    def test_observation_boundary(self):
        rng = np.random.default_rng(10)
        f = rng.normal(size=(4, 10, 3)) * 0.02
        for rule in ["variance", "separate"]:
            seen = []

            def record(sites, seen=seen):
                self.assertEqual(sites.shape, (2,))
                seen.append(sites.copy())
                return f[[1, 3], sites]

            result = observe(
                rule, prior(np.ones(3)), f, 2, record, pairs=pair_scores(f)
            )
            self.assertEqual(len(seen), 4)
            self.assertEqual(seen[0][0], seen[0][1])
            for x in np.stack(seen).T:
                self.assertEqual(len(set(x)), 4)
            np.testing.assert_array_equal(result[0, :, -1], [1, 3])
            self.assertTrue(np.all(result[1, :, -1] > 0.99))
        with self.assertRaises(ValueError):
            observe(
                "roof", prior(np.ones(3)), f, 2, record, np.zeros((2, 4), dtype=int)
            )

    def test_unobserved_targets(self):
        f = np.arange(5 * 6 * 3, dtype=float).reshape(5, 6, 3)
        fields = {"nominal": f, "localized": f[[0, 3]] + 1, "columns": f[[0, 3]] + 2}
        sensors = np.array([1, 3, 4, 5])
        y = trials(4, fields, 3, sensors).reshape(4, 2, -1, 4, 3)
        np.testing.assert_allclose(y[2] - y[0], 1000.0)
        np.testing.assert_allclose(y[3] - y[0], 2000.0)
        np.testing.assert_allclose(y[0, 1, 0], f[3, sensors] * 1000, atol=0.1)

    def test_no_change_and_outlier(self):
        f = np.ones((2, 6, 3))
        for v in (0.0, 1.0, 100.0):
            result = observe(
                "variance",
                np.array([0.5, 0.5]),
                f,
                1,
                lambda _, v=v: np.full((1, 3), v),
            )
            self.assertTrue((result[1] <= 0.5).all())

    def test_threshold_and_accounting(self):
        rng = np.random.default_rng(19)
        score = rng.random((60, len(METHODS), 4, 2, 8, BUDGET))
        calibrated = thresholds(score)
        score[:, :, 1:] = 1
        np.testing.assert_array_equal(calibrated, thresholds(score))
        result = counts(score[:, :, :, 1] > 0.78, score, calibrated)
        rate = result["false_alarm"][:, :, 0].mean(axis=(0, 2))
        self.assertTrue((rate <= 0.01).all())
        np.testing.assert_array_equal(
            sum(result[k].astype(int) for k in ("correct", "abstained", "wrong")), 1
        )


if __name__ == "__main__":
    unittest.main()
