"""Tests of the transfer experiment with optional Rust replays on validation frames."""

import json
import sys
import unittest
from unittest.mock import patch

import numpy as np
import torch
from pairs_generate import evaluate, invoke, prepare
from shortlist_policy import effect, proposals
from transfer_budget import COUNTS, restrict, selections
from transfer_data import PAIRS, SPLITS, case, spec
from transfer_eval import (
    compare,
    excess,
    report,
    ridge,
    shortlist_indices,
    top3,
    variance,
)
from transfer_features import INPUTS, layout, public, sample
from transfer_live import decision, ensemble_order, partner_info
from transfer_model import (
    Ranker,
    differences,
    pretext,
    teacher,
    update,
    within_size_loss,
)
from transfer_probe import error_mm, local_fit, roof, support
from transfer_width import (
    DATASETS,
    FOUR,
    POLICY,
    REFITS,
    TWO,
    combine,
    coverage,
    edits,
    energy,
    uniform_hit,
)

LIVE = "--live" in sys.argv
torch.set_num_threads(1)


def response(model):
    motion = [[0.002 * p["z"], -0.001 * p["z"], 0] for p in model["nodes"].values()]
    return {"u": motion, "drift": np.hypot(0.002, 0.001), "warnings": []}


def example():
    with patch("pairs_generate.evaluate", side_effect=response):
        r = prepare(110021, plan=(1, 2), stories=3)
    r["actions"] = PAIRS
    return r


def inputs(row):
    x = public(row)
    return [torch.tensor(x[k], dtype=torch.float32)[None] for k in INPUTS]


class TransferTests(unittest.TestCase):
    def setUp(self):
        torch.manual_seed(125)

    def test_no_shared_parent_and_unseen_actions(self):
        ids = set()
        for group, (_, size) in SPLITS.items():
            for offset in range(size):
                i, plan, stories, edits = spec(group, offset)
                self.assertNotIn(i, ids)
                ids.add(i)
                self.assertEqual(len(set(edits)), len(edits))
                self.assertEqual(
                    sorted(map(len, edits)),
                    [1] * 4 + [3] * 4 if group == "pretrain" else [2] * 15,
                )
                self.assertEqual(3 in plan, group in ("large", "repeat", "combined"))
                self.assertEqual(stories == 4, group in ("tall", "combined"))
            with self.assertRaises(ValueError):
                spec(group, size)
        self.assertEqual(SPLITS["extra"][1] * 16, SPLITS["pretrain"][1] * 9)

    def test_policy_inputs_and_cost(self):
        occupied = set()
        for group, (start, count) in DATASETS.items():
            ids = set(range(start, start + count))
            self.assertFalse(ids & occupied)
            self.assertLess(start + count - 1, 200000)
            occupied.update(ids)
            if group in POLICY:
                self.assertEqual(len(edits(group)), 924)
                self.assertTrue(all(len(k) == 6 for k in edits(group)))
        self.assertEqual(sum(n * 925 for _, n in POLICY.values()), 510600)

    def test_policy_collisions_and_paired_counts(self):
        primary = np.array([[[1, 2, 3]], [[1, 4, 5]], [[3, 4, 5]]])
        picks = proposals(
            {
                "four_labels": primary,
                "rank_jepa": primary,
                "rank_response": primary[:, :, ::-1],
                "rank_only": primary,
                "motion": np.array([[[1, 2, 9]]]),
            }
        )
        self.assertEqual(picks["mixed"][0, 0].tolist(), [1, 2, 9])
        self.assertEqual(picks["direct"][0, 0].tolist(), [1, 3, 2])
        self.assertEqual(picks["two_fours"][0, 0].tolist(), [1, 4, 2])
        self.assertEqual(picks["three_fours"][2, 0].tolist(), [3, 1, 4])
        for result in picks.values():
            self.assertEqual(result.shape, (3, 1, 3))
            self.assertTrue(all(len(set(r)) == 3 for r in result[:, 0]))
        for i, seed in enumerate(REFITS):
            self.assertEqual(
                partner_info("fours", seed), ("four_labels", REFITS[(i + 1) % 3])
            )
            self.assertEqual(ensemble_order(seed), REFITS[i:] + REFITS[:i])
            self.assertEqual(partner_info("response", seed), ("rank_response", seed))
        diff = effect(np.array([[0, 0.01, 0.02]]), np.array([[0.3, 0.3, 0.0]]))
        self.assertAlmostEqual(diff["points"][0], 1 / 3)
        self.assertEqual(diff["gained"], [2])
        self.assertEqual(diff["lost"], [1])

    def test_skip_duplicate_proposals(self):
        a = np.array([[[1, 2, 3]], [[5, 4, 3]]])
        b = np.array([[[1, 3, 2]]])
        c = np.array([[[3, 1, 6]]])
        self.assertEqual(combine(a, a, c).tolist(), [[[1, 2, 3]], [[5, 4, 3]]])
        self.assertEqual(combine(a, b, c).tolist(), [[[1, 3, 6]], [[5, 1, 3]]])
        with self.assertRaises(ValueError):
            combine(a, a, np.ones_like(b))

    def test_known_size_control_and_coverage(self):
        for i in range(SPLITS["pretrain"][1]):
            *frame, actions = spec("four_train", i)
            self.assertEqual(tuple(frame), spec("pretrain", i)[:3])
            self.assertEqual(len(set(actions)), 8)
            self.assertTrue(all(len(a) == 4 for a in actions))
        scores = -np.arange(70)[None, None, :]
        truth = np.full((1, 70), 2.0)
        truth[0, 3] = 1
        for k in (1, 3, 5, 10, 70):
            self.assertEqual(
                shortlist_indices(scores, 70, k).tolist(), [[list(range(k))]]
            )
        for k in (0, 71):
            with self.assertRaises(ValueError):
                shortlist_indices(scores, 70, k)
        rates = coverage(scores, truth)
        self.assertEqual(rates["3"], 0)
        self.assertEqual(rates["5"], 1)
        self.assertEqual(rates["70"], 1)

    def test_training_budgets_and_information_boundary(self):
        policies = {k: list(selections(k, 11)) for k in COUNTS}
        for name, groups in policies.items():
            self.assertEqual(sum(len(edit) + 1 for edit in groups), 2048)
            for edit in groups:
                self.assertEqual(len(set(edit)), COUNTS[name])
                self.assertTrue(set(edit) <= set(range(15)))
                if name == "cover":
                    self.assertEqual(
                        sorted(j for i in edit for j in PAIRS[i]), list(range(6))
                    )
        for seven, three in zip(policies["seven"], policies["three"]):
            self.assertEqual(seven[:3], three)
        row = example()
        row["results"] = [{"drift": i + 1} for i in range(15)]
        ids = policies["three"][0]
        selected = sample(restrict(row, ids), False)
        self.assertEqual(selected["actions"].shape, (3, 6))
        for i in set(range(15)) - set(ids):
            row["results"][i] = None
        masked = sample(restrict(row, ids), False)
        for k in masked:
            np.testing.assert_array_equal(masked[k], selected[k])

    def test_public_only_and_story_axis(self):
        row = example()
        base = public(row)
        np.testing.assert_allclose(
            np.linalg.norm(base["before"].reshape(10, 4, 2), axis=2)[:, :3], 1
        )
        np.testing.assert_allclose(base["before"][:, 6:], 0)
        row["results"] = [{"drift": 10.0, "u": None}] * 15
        row["id"] = -999
        row["split"] = "unknown"
        trial = sample(row, False)
        for key in INPUTS:
            np.testing.assert_array_equal(base[key], trial[key])
        with self.assertRaises(ValueError):
            public({**row, "actions": [(0, 0)]})
        with self.assertRaises(ValueError):
            public({**row, "base": {**row["base"], "drift": 0.0}})

    def test_permuting_stacks_actions_and_columns(self):
        net = Ranker().eval()
        row = example()
        with torch.no_grad():
            scores = net(*inputs(row))
            perm = (4, 2, 0, 3, 1, 5)
            row["stacks"] = [row["stacks"][i] for i in perm]
            row["actions"] = [
                tuple(perm.index(i) for i in reversed(a)) for a in reversed(PAIRS)
            ]
            torch.testing.assert_close(
                scores, net(*inputs(row)).flip(1), atol=1e-5, rtol=1e-5
            )
            row["actions"] = row["actions"][:1]
            torch.testing.assert_close(
                scores[:, -1:], net(*inputs(row)), atol=1e-5, rtol=1e-5
            )
            row["model"]["nodes"] = dict(reversed(row["model"]["nodes"].items()))
            torch.testing.assert_close(
                scores[:, -1:], net(*inputs(row)), atol=1e-5, rtol=1e-5
            )

    def test_wider_action_space(self):
        with patch("pairs_generate.evaluate", side_effect=response):
            row = prepare(190004, plan=(3, 2), stories=3, candidates=8)
        net = Ranker().eval()
        self.assertEqual(len(TWO), 28)
        self.assertEqual(len(FOUR), 70)
        for actions in (TWO, FOUR):
            row["actions"] = actions
            with torch.no_grad():
                scores = net(*inputs(row))
            self.assertEqual(scores.shape, (1, len(actions)))
            self.assertTrue(torch.isfinite(scores).all())
            self.assertEqual(energy(row, actions).shape, (len(actions),))
            y = np.full((1, len(actions)), 2.0)
            y[0, 0] = 1
            self.assertAlmostEqual(uniform_hit(y), 3 / len(actions))
            self.assertEqual(uniform_hit(y * 0 + 1), 1)
            keys = top3(scores.numpy()[None], len(actions))
            self.assertEqual(excess(keys, y, len(actions)).shape, (1, 1))

    def test_pretraining_isolated_from_ranking(self):
        x = inputs(example())
        after = torch.randn(1, 15, 10, 8)
        for use_ema in (True, False):
            net = Ranker()
            target = teacher(net) if use_ema else None
            loss = pretext(net, target, x, after)
            loss.backward()
            self.assertTrue(torch.isfinite(loss))
            self.assertGreater(net.encoder.node.weight.grad.norm(), 0)
            self.assertGreater(net.predict[0].weight.grad.norm(), 0)
            self.assertTrue(all(p.grad is None for p in net.score.parameters()))
            if use_ema:
                self.assertTrue(all(p.grad is None for p in target.parameters()))
                original = target.node.weight.clone()
                with torch.no_grad():
                    net.encoder.node.weight.add_(1)
                update(target, net.encoder)
                torch.testing.assert_close(target.node.weight, original + 0.01)
        static = after[:, 0:1].expand_as(after).contiguous()
        self.assertLess(float(differences(static).abs().max()), 0.002)
        with self.assertRaises(ValueError):
            variance(np.zeros((1, 15, 8)))

    def test_rankings_within_brace_count(self):
        scores = torch.randn(7, 8)
        ratios = torch.rand(7, 8) + 0.01
        original = within_size_loss(scores, ratios)
        # A common improvement for all triples must not change this loss.
        ratios[:, 4:] *= 0.25
        torch.testing.assert_close(original, within_size_loss(scores, ratios))
        with self.assertRaises(ValueError):
            within_size_loss(scores, ratios[:, :4])

    def test_roof_units_and_support_sets(self):
        row = example()
        row["results"] = [row["base"], {"u": np.zeros_like(row["base"]["u"]).tolist()}]
        actual, scale = roof(row)
        np.testing.assert_allclose(actual[0], 0)
        nodes = row["model"]["nodes"]
        expected = max(p["z"] for p in nodes.values()) * np.hypot(2.0, 1.0)
        np.testing.assert_allclose(np.linalg.norm(actual[1], axis=-1) * scale, expected)
        np.testing.assert_allclose(
            error_mm(0, actual[None], np.array([scale])), [expected / 2]
        )
        blocks = support(32)
        self.assertEqual(
            [i for b in blocks for i in range(b.start, b.stop)], list(range(256))
        )
        self.assertEqual([b.start for b in blocks], [b.start for b in support(4)])
        rng = np.random.default_rng(2026)
        z = rng.normal(size=(32, 15, 4, 12))
        y = z[..., :2] + 2
        w, b = local_fit(z, y)
        self.assertLess(np.mean(abs(z @ w + b - y)), 0.02)
        with self.assertRaises(ValueError):
            local_fit(np.zeros_like(z), y)

    def test_probe_and_sampling(self):
        rng = np.random.default_rng(0)
        x = rng.normal(size=(10, 15, 8))
        y = np.exp(-x[:, :, 0])
        np.testing.assert_allclose(ridge(x, y, x), ridge(x * 8, y, x * 8))
        truth = np.ones((2, 15)) * 2
        truth[:, 0] = 1
        truth[0, 3] = 1.005
        scores = np.zeros((3, 2, 15))
        scores[:, :, :3] = -1
        choices = top3(scores)
        self.assertEqual(choices[0, 0].tolist(), [3, 4, 5])
        e = excess(choices, truth)
        stats = report(e)
        self.assertEqual(stats["within"], 0.5)
        self.assertEqual(stats["exact"], 0.0)
        self.assertEqual(stats["within_by_seed"], [1] * 3)
        self.assertEqual(compare(e, e), [0.0] * 3)
        self.assertEqual(compare(e, np.ones((1, 2)))[0], 0.5)
        with self.assertRaises(ValueError):
            excess(choices * 0, truth)
        with self.assertRaises(ValueError):
            top3(scores * np.nan)

    @unittest.skipUnless(LIVE, "requires the Rust solver")
    def test_live_choices_precede_audit(self):
        for candidates, size in ((6, 15), (8, 70)):
            with self.subTest(candidates=candidates):
                self.check_order(candidates, size)

    @unittest.skipUnless(LIVE, "requires the Rust solver")
    def test_mixed_search(self):
        row = prepare(200028, plan=(3, 3), candidates=12)
        net = Ranker().eval()
        for team in ((net, net), (net, net, net)):
            with self.subTest(models=len(team)):
                with patch("pairs_generate.invoke", wraps=invoke) as calls:
                    result = decision(row, team)
                self.assertEqual(result["choices"], 924)
                self.assertEqual(result["solves"], 4)
                self.assertEqual(len({c["index"] for c in result["checked"]}), 3)
                self.assertEqual(calls.call_count, 1)
                self.assertEqual(len(calls.call_args.args[1]["additions"]), 3)

    def check_order(self, candidates, size):
        with patch("pairs_generate.invoke", wraps=invoke) as calls:
            row = prepare(200028, plan=(2, 3), candidates=candidates)
            net = Ranker().eval()
            result = decision(row, net)
            self.assertEqual(result["solves"], 4)
            self.assertNotIn("audit", result)
            self.assertEqual(calls.call_count, 1)
            self.assertEqual(len(calls.call_args.args[1]["additions"]), 3)
            audited = decision(row, net, True)
            self.assertEqual(calls.call_count, 3)
            self.assertEqual(
                [len(c.args[1]["additions"]) for c in calls.call_args_list],
                [3, 3, size - 3],
            )
            self.assertEqual(audited["winner"], result["winner"])
            self.assertEqual(audited["checked"], result["checked"])
            self.assertEqual(audited["solves"], size + 1)
            self.assertEqual(
                {r["index"] for r in result["checked"] + audited["audit"]["other"]},
                set(range(size)),
            )
            self.assertGreaterEqual(audited["audit"]["excess"], 0)

    @unittest.skipUnless(LIVE, "requires the Rust solver")
    def test_separate_solves_and_motion(self):
        for group in ("validation", "pretrain"):
            row = case(group, 3)
            for action, actual in zip(row["actions"], row["results"], strict=True):
                braces = [pair for stack in action for pair in row["stacks"][stack]]
                expected = evaluate(row["model"], braces)
                self.assertAlmostEqual(actual["drift"], expected["drift"], places=12)
                np.testing.assert_allclose(
                    actual["u"], expected["u"], atol=1e-10, rtol=0
                )
            raw = json.loads(json.dumps(row))
            for key in INPUTS:
                np.testing.assert_array_equal(public(raw)[key], public(row)[key])
            _, _, motion = layout(raw)
            m = motion([s["u"] for s in raw["results"]])
            self.assertTrue(np.isfinite(m).all())
            labels = [s["drift"] / row["base"]["drift"] for s in raw["results"]]
            # Every token is a column or an average of two column motions.
            self.assertTrue(
                (
                    np.linalg.norm(m.reshape(len(labels), -1, 2), axis=2).max(1)
                    <= np.array(labels) + 1e-10
                ).all()
            )


if __name__ == "__main__":
    unittest.main(argv=[sys.argv[0]])
