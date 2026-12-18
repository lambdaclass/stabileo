"""Model input, ranking and Rust inference checks for member review."""

import json
import sys
import unittest
from unittest.mock import patch

import numpy as np
import torch
from generate import invoke
from member_cases import Observation, records
from member_eval import measures, rank, tie_order
from member_features import describe
from member_grid import Grid
from member_model import INPUTS, MODES, Reviewer, dataset, objective, predict
from member_review import inspect, recommendations

LIVE = "--live" in sys.argv
if LIVE:
    sys.argv.remove("--live")


class ModelTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.obs, cls.ref = next(records("validation"))
        cls.data = dataset("validation")

    def test_features_are_order_invariant(self):
        obs = self.obs
        actual = describe(obs)[0]
        model = json.loads(json.dumps(obs.model))
        for name in ("nodes", "elements"):
            model[name] = dict(reversed(model[name].items()))
        for e in model["elements"].values():
            e["nodeI"], e["nodeJ"] = e["nodeJ"], e["nodeI"]
        changed = Observation(model, Grid(model), obs.motion.copy())
        for k, v in describe(changed)[0].items():
            np.testing.assert_array_equal(v, actual[k])
        self.assertEqual(set(INPUTS), set(actual))

    def test_future_targets_do_not_change_inputs(self):
        obs, ref = self.obs, self.ref
        x, transform = describe(obs)
        truth = transform(ref.future)
        self.assertFalse(np.array_equal(x["motion"], truth))
        altered = ref.future.copy()
        altered[1] *= 5
        target = transform(altered)
        np.testing.assert_array_equal(truth[0], target[0])
        self.assertFalse(np.array_equal(truth[1], target[1]))
        np.testing.assert_array_equal(x["motion"], describe(obs)[0]["motion"])

    def test_mask_and_gradients(self):
        batch = {k: v[:6].clone() for k, v in self.data.items()}
        for mode in MODES:
            net = Reviewer(mode)
            loss = objective(net, net.encoder if mode == "jepa" else None, batch)
            self.assertTrue(torch.isfinite(loss))
            loss.backward()
            first = predict([net], batch)
            altered = {k: v.clone() for k, v in batch.items()}
            altered["removed"].zero_()
            altered["future"].fill_(float("nan"))
            altered["effect"].fill_(float("nan"))
            if mode == "context":
                altered["motion"].mul_(3)
                altered["proxies"].mul_(5)
            second = predict([net], altered)
            for x, y in zip(first, second, strict=True):
                torch.testing.assert_close(x, y)

    def test_ranking_metrics(self):
        data = self.data
        oracle = torch.zeros_like(data["effect"])
        oracle.scatter_(1, data["removed"][:, None], 1.0)
        scores = measures(data, oracle, data["effect"])
        for v in scores.values():
            np.testing.assert_array_equal(v, np.ones_like(v))
        order = tie_order(data["context"][0, :5])
        np.testing.assert_array_equal(rank(np.ones(5), order), order)

    def test_known_gap_exclusion(self):
        obs = self.obs
        methods = {"omission": "continuity", "effect": "movement"}
        basic = recommendations(obs, methods, {})
        pair = basic["omission"][0]["endpoints"]
        report = recommendations(obs, methods, {}, [tuple(reversed(pair))])
        for v in report.values():
            for p in v:
                self.assertNotEqual(p["endpoints"], pair)
        with self.assertRaisesRegex(ValueError, "endpoints"):
            recommendations(obs, methods, {}, [(0, 0)])

    @unittest.skipUnless(LIVE, "requires Rust CLI")
    def test_review_solve_budget(self):
        model = self.obs.model
        original = json.dumps(model)
        with patch("member_data.invoke", wraps=invoke) as calls:
            report = inspect(model, method="jepa")
            calls.assert_called_once()
            self.assertEqual(calls.call_args.args[1]["additions"], [[]])
        self.assertEqual(json.dumps(model), original)
        self.assertEqual(len(report["effect"]), 3)
        self.assertEqual(len(report["omission"]), 3)


if __name__ == "__main__":
    unittest.main()
