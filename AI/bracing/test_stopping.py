"""Exercise stopping costs, cutoff ties and separate live versus archived decisions."""

import sys
import unittest

import numpy as np
from active_policy import BUDGET, SIGMA
from active_review import Plan, calibration
from member_cases import Observation
from member_data import example
from member_model import load
from robust_data import batches, records
from robust_eval import POLICIES, REPEATS, evaluate
from stopping import METHODS, outcomes, trajectory_threshold


class TestStopping(unittest.TestCase):
    def test_tied_cutoff(self):
        scores = np.zeros((50, 2, BUDGET))
        scores[0, 0] = [0.6, 0.8, 0.95, 1]
        scores[0, 1, 1] = scores[1, 1, 3] = 0.9
        limit = trajectory_threshold(scores)
        self.assertEqual(limit, 0.9)
        self.assertEqual((scores.max(axis=-1) > limit).sum(), 1)
        self.assertEqual(trajectory_threshold(np.zeros_like(scores)), 0.5)
        for invalid in (scores[0], scores[:0], scores + 1, scores * np.nan):
            with self.assertRaises(ValueError):
                trajectory_threshold(invalid)

    def test_cost_and_first_wrong(self):
        scores = np.zeros((1, 1, 2, 3, BUDGET))
        scores[0, 0, 0, 0, 0] = 0.8
        scores[0, 0, 1, 0] = [0.1, 0.8, 0.95, 0.96]
        scores[0, 0, 1, 1] = [0.5, 0.6, 0.7, 0.8]
        hit = np.ones((1, 1, 3, BUDGET), dtype=bool)
        hit[0, 0, 0, 1] = False
        first = outcomes(hit, scores, 0.7)
        self.assertEqual(first["wrong"].sum(), 1)
        self.assertEqual(first["withheld"].sum(), 1)
        self.assertEqual(first["correct"].sum(), 1)
        self.assertEqual(first["false_alarm"].sum(), 1)
        self.assertEqual(first["changed_readings"].sum(), 10)
        self.assertEqual(first["unchanged_readings"].sum(), 9)
        fixed = outcomes(hit, scores, [0.7] * 4, fourth_only=True)
        self.assertEqual(fixed["false_alarm"].sum(), 0)
        self.assertEqual(fixed["correct"].sum(), 2)
        self.assertEqual(fixed["changed_readings"].sum(), 12)

    @unittest.skipUnless(
        "--live" in sys.argv, "requires solver and stopping calibration"
    )
    def test_live_replay(self):
        path, ids = next(batches("confirmation"))
        with np.load(path, allow_pickle=False) as archive:
            version = str(archive["version"])
        meta, fields = next(records(path, ids, version))
        seed = meta["seed"]
        model, slots, k, _ = example(seed, "irregular")
        nets = {mode: load(mode) for mode in ("response", "jepa")}
        stopped = False
        for name in METHODS:
            limits = calibration(name, stop_at_first=True)
            plan = Plan(
                model, name, nets[POLICIES[name][0]], limits, stop_at_first=True
            )
            obs = Observation(model, plan.grid, fields["nominal"][0])
            history, _ = evaluate(obs, fields, seed, k + 1, nets)
            index = list(POLICIES).index(name)
            noise = np.random.default_rng(992300 + seed).normal(
                0, SIGMA, (2, REPEATS, len(plan.sites), 3)
            )
            for changed in (0, 1):
                y = (
                    fields["nominal"][(k + 1) * changed, plan.sites].astype(float)
                    * 1000
                    + noise[changed, 0]
                )
                packet = plan.packet()
                with self.assertRaises(ValueError):
                    plan.review({**packet, "stop_threshold": 0.5})
                result = plan.review(packet)
                for pick, confidence, site in history[:, index, 0, changed, 0].T:
                    node = int(plan.sites[int(site)]) + 1
                    self.assertEqual(result["next_joint"], node)
                    entry = {"node": node, "xyz": y[int(site)].tolist()}
                    packet["readings"].append(entry)
                    result = plan.review(packet)
                    if confidence > limits[0]:
                        self.assertEqual(
                            result["suggestion"]["ends"],
                            plan.grid.endpoints(slots[int(pick) - 1]),
                        )
                        self.assertIsNone(result["next_joint"])
                        packet["readings"].append(entry)
                        with self.assertRaises(ValueError):
                            plan.review(packet)
                        stopped = True
                        break
                    self.assertIsNone(result["suggestion"])
                self.assertIsNone(result["next_joint"])
        self.assertTrue(stopped)


if __name__ == "__main__":
    unittest.main(argv=[sys.argv[0]])
