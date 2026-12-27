"""Independent invariants for after-proof edits, live budgets and the sealed study."""

import copy
import json
import unittest
from unittest.mock import patch

import torch
from alpha_structure import (
    BUDGET,
    METHODS,
    OUT,
    SEEDS,
    Edit,
    genome,
    plan,
    pool,
    prepare,
    proved,
    search_edits,
    selected,
)
from alpha_study import (
    COHORTS,
    fit,
    load,
    measure,
    models,
    problem,
    replay,
    training_row,
    validate_row,
)
from open_truss import Genome, solve
from transfer_data import patterns


class AlphaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = load(OUT, "test3")
        cls.row = cls.rows[62]
        cls.b = cls.row["brief"]
        cls.nets = models(OUT)

    def test_split(self):
        spans = set()
        for name, (_, count) in COHORTS.items():
            cases = [problem(name, i) for i in range(count)]
            self.assertEqual({r["panels"] for r in cases}, {8, 10, 12, 14})
            for b in cases:
                self.assertNotIn(b["span"], spans)
                spans.add(b["span"])
                if name == "train3":
                    self.assertTrue(4 <= b["width"] <= 6 and 0.04 <= b["wind"] <= 0.10)
                elif name == "test3":
                    self.assertTrue(
                        6.2 <= b["width"] <= 7.5 and 0.11 <= b["wind"] <= 0.18
                    )
                else:
                    self.assertEqual((b["width"], b["wind"]), (0, 0))
        self.assertEqual(len(spans), 896)

    def test_proof_and_edits(self):
        data = prepare(self.b)
        base = self.row["base"]
        self.assertTrue(proved(data, base))
        options = pool(self.b, data, base)
        self.assertTrue(options)
        self.assertEqual(len(options), len({e.design for e in options}))
        for e in options:
            self.assertLess(e.kg, selected(base)["kg"])
            self.assertNotIn(e.design.web, {d.web for d in data[4]})
            self.assertFalse(set(e.design.web) - set("DUX"))
        # A passing incumbent alone cannot establish a proof.
        partial = {"trace": [selected(base)], "pick": 0}
        self.assertFalse(proved(data, partial))
        self.assertEqual(pool(self.b, data, partial), [])
        self.assertEqual(pool(self.b, data, {"trace": [], "pick": None}), [])
        self.assertEqual(pool(self.b, data, dict(base, trace=base["trace"] * 2)), [])

    def test_live_prefix_and_cost(self):
        self.assertEqual(json.loads((OUT / "example.json").read_text()), self.b)
        for method in METHODS:
            with (
                patch("strategy_portfolio.solve", wraps=solve) as prefix,
                patch("alpha_structure.solve", wraps=solve) as suffix,
            ):
                result = plan(self.b, method)
            self.assertEqual(result["physics_calls"], prefix.call_count)
            self.assertEqual(
                len(result["trace"]), prefix.call_count + suffix.call_count
            )
            self.assertLessEqual(len(result["trace"]), BUDGET)
            self.assertEqual(
                [genome(r) for r in result["trace"][: prefix.call_count]],
                [genome(r) for r in self.row["base"]["trace"]],
            )
            name = f"{method}-11" if method in ("prior", "tree") else method
            _, _, calls, saved, _ = measure(self.row, name, BUDGET)
            self.assertEqual(calls, len(result["trace"]))
            self.assertAlmostEqual(
                selected(result)["kg"], selected(self.row["base"])["kg"] - saved
            )
            self.assertFalse(result["eligible_for_design"])
            self.assertTrue(result["outside_training_range"])
            self.assertIn("global_stability", result["unevaluated"])
            json.dumps(result, allow_nan=False)
        with self.assertRaises(ValueError):
            plan(dict(self.b, width=-1))
        with self.assertRaises(ValueError):
            plan(self.b, "invalid")

    def test_failure_and_monotonicity(self):
        for row in self.rows:
            for name, ids in row["paths"].items():
                bound = selected(row["base"])
                self.assertLessEqual(len(row["base"]["trace"]) + len(ids), BUDGET)
                self.assertEqual(len(set(ids)), len(ids))
                if ids:
                    self.assertTrue(row["proof"])
                for i in ids:
                    candidate = row["audit"][i]
                    self.assertLess(candidate["kg"], bound["kg"])
                    if candidate["passed"]:
                        bound = candidate
                for k in (3, 6, 12):
                    passes, wins, calls, kg, _ = measure(row, name, k)
                    self.assertEqual(passes, measure(row, "physics", k)[0])
                    self.assertLessEqual(calls, k)
                    self.assertGreaterEqual(kg, 0)
                    if calls <= len(row["base"]["trace"]):
                        self.assertFalse(wins)
        failed = next(row for row in self.rows if selected(row["base"]) is None)
        with patch("alpha_structure.restore", side_effect=AssertionError):
            self.assertIsNone(plan(failed["brief"])["pick"])

    def test_pruning_and_no_repeat(self):
        options = [
            Edit(Genome(w, (3, 3, 3), (0.5,) * 2), kg, 0, 0, (1.0,))
            for w, kg in zip(("DU", "UU", "XX"), (95.0, 92.0, 90.0), strict=True)
        ]

        def query(i):
            return {"kg": options[i].kg, "passed": i != 2}

        self.assertEqual(search_edits(options, 100, 3, "mass", query), [2, 1])
        self.assertEqual(search_edits(options, 100, 0, "uniform", query), [])
        with self.assertRaises(ValueError):
            search_edits(options * 2, 100, 2, "uniform", query)
        with self.assertRaises(ValueError):
            search_edits(options, 92, 2, "mass", query)

    def test_uniform_backup(self):
        # First choose group 0 (4/6), then its first leaf. Remaining priors
        # are 3/5 and 2/5. The visited group scores 0.636 vs 0.849 on
        # failure, but a 0.6 reward raises it to 0.936 on success.
        edits = [
            Edit(Genome(w, (3, 3, 3), (0.5,) * 2), kg, int(i >= 4), 0, ())
            for i, (w, kg) in enumerate(
                zip(
                    ("DD", "DU", "DX", "UD", "UU", "UX"),
                    (94, 93, 92, 91, 90, 91),
                    strict=True,
                )
            )
        ]
        for ok, second in ((False, 4), (True, 1)):

            def query(i, ok=ok):
                return {"kg": edits[i].kg, "passed": ok}

            self.assertEqual(search_edits(edits, 100, 2, "uniform", query), [0, second])

    def test_training_and_planar_default(self):
        n, sample = training_row(("train2", 1))
        x, oks, gain = sample
        self.assertEqual((n, len(x), sum(oks)), (2, 5, 4))
        self.assertGreater(min(gain), 0)
        net = fit([sample], 11)
        _, logits = net(torch.tensor(x, dtype=torch.float32))
        self.assertEqual((logits > 0).tolist(), oks)
        row = next(r for r in load(OUT, "test2") if r["paths"]["mass"])
        with patch("alpha_structure.restore", side_effect=AssertionError):
            result = plan(row["brief"])
        self.assertEqual(result["method"], "mass")
        _, _, calls, saved, _ = measure(row, "mass", BUDGET)
        self.assertEqual(len(result["trace"]), calls)
        self.assertAlmostEqual(
            selected(result)["kg"], selected(row["base"])["kg"] - saved
        )

    def test_evidence_integrity(self):
        for key in ("proof", "path", "kg", "rust", "warnings", "response", "prefix"):
            row = copy.deepcopy(self.row)
            if key == "proof":
                row["proof"] = False
            elif key == "path":
                row["paths"]["tree-11"].clear()
            elif key == "kg":
                row["audit"][0]["kg"] += 1
            elif key == "response":
                # This changes no peak, pass flag or mass.
                row["audit"][0]["travel"][-1] *= 0.5
            elif key == "rust":
                row["rust"].clear()
            elif key == "warnings":
                next(iter(row["rust"].values()))["warnings"].clear()
            else:
                row["base"]["trace"].pop(0)
            with self.subTest(key=key), self.assertRaises(ValueError):
                validate_row("test3", 62, row, self.nets)

    def test_all_paths(self):
        self.assertEqual(replay(OUT), json.loads((OUT / "summary.json").read_text()))

    def test_web_novelty(self):
        # Some edits recover a mirrored catalogue layout with the opposite orientation.
        for split, expected in (("test2", [27, 28, 28]), ("test3", [12, 13, 12])):
            counts = [0] * 3
            for row in load(OUT, split):
                if not row["audit"]:
                    continue
                b = row["brief"]
                fixed = {
                    Genome.base(w, (3, 3, 3)).web
                    for direction in "DU"
                    for w, _, _ in patterns(dict(b, web_direction=direction))
                }
                edits = pool(b, prepare(b), row["base"])
                for i, seed in enumerate(SEEDS):
                    path = row["paths"][f"tree-{seed}"]
                    winner = min(
                        (edits[j] for j in path if row["audit"][j]["passed"]),
                        key=lambda e: e.kg,
                        default=None,
                    )
                    if winner and winner.design.web not in fixed:
                        counts[i] += 1
            self.assertEqual(counts, expected)


if __name__ == "__main__":
    unittest.main()
