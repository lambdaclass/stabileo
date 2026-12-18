"""Replay live decisions against the separate archived evaluator."""

import json
import sys
import unittest
from copy import deepcopy
from itertools import islice

import numpy as np
from active_policy import BUDGET, SIGMA
from active_review import Plan, calibration
from member_cases import Observation
from member_data import example
from member_model import load
from revision import digest
from robust_data import batches, records
from robust_eval import POLICIES, REPEATS, evaluate


class TestPlan(unittest.TestCase):
    def test_incomplete_packet(self):
        plan = Plan.__new__(Plan)
        plan.method = "three_response"
        plan.fingerprint = "baseline"
        plan.stop_at_first = False
        for packet in (
            {},
            {**plan.packet(), "model": "other"},
            {**plan.packet(), "noise_mm": 0},
            {**plan.packet(), "method": "three_jepa"},
            {**plan.packet(), "readings": [{}] * 5},
        ):
            with self.assertRaises(ValueError):
                plan.review(packet)

    @unittest.skipUnless("--live" in sys.argv, "requires solver and calibrated models")
    def test_live(self):
        nets = {m: load(m) for m in ("response", "jepa")}
        path, ids = next(batches("confirmation"))
        with np.load(path, allow_pickle=False) as archive:
            version = str(archive["version"])
        methods = (
            "three_response",
            "three_jepa",
            "adjusted_response",
            "adjusted_jepa",
            "scaled_response",
            "scaled_jepa",
            "scaled_three",
        )
        for (meta, fields), method in zip(
            islice(records(path, ids, version), len(methods)), methods, strict=True
        ):
            seed = meta["seed"]
            model, slots, k, _ = example(seed, "irregular")
            model = json.loads(json.dumps(model))
            before = deepcopy(model)
            limits = calibration(method)
            plan = Plan(model, method, nets[POLICIES[method][0]], limits)
            self.assertEqual(plan.fingerprint, digest(model))
            self.assertEqual(before, model)
            packet = plan.packet()
            obs = Observation(model, plan.grid, fields["nominal"][0])
            history, costs = evaluate(obs, fields, seed, k + 1, nets)
            index = list(POLICIES).index(method)
            matched = history[:, index, 0, 1, 0].T
            noise = np.random.default_rng(992300 + seed).normal(
                0, SIGMA, (2, REPEATS, len(plan.sites), 3)
            )[1, 0]
            y = fields["nominal"][k + 1, plan.sites].astype(float) * 1000 + noise
            result = plan.review(packet)
            self.assertEqual(result["solves"], costs[index])
            for bad in [None, [0, 0], [1, float("nan"), 1], [0, True, 2]]:
                with self.assertRaises(ValueError):
                    plan.review(
                        {
                            **packet,
                            "readings": [{"node": result["next_joint"], "xyz": bad}],
                        }
                    )
            for j, (pick, probability, site) in enumerate(matched):
                joint = int(plan.sites[int(site)]) + 1
                self.assertEqual(result["next_joint"], joint)
                packet["readings"].append({"node": joint, "xyz": y[int(site)].tolist()})
                result = plan.review(packet)
                if probability > limits[j]:
                    self.assertEqual(
                        result["suggestion"]["ends"],
                        plan.grid.endpoints(slots[int(pick) - 1]),
                    )
                else:
                    self.assertIsNone(result["suggestion"])
            self.assertIsNone(result["next_joint"])
            self.assertEqual(result["readings_used"], BUDGET)
            packet["readings"].reverse()
            with self.assertRaises(ValueError):
                plan.review(packet)


if __name__ == "__main__":
    unittest.main(argv=[sys.argv[0]])
