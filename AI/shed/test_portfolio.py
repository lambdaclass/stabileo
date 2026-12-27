"""Milestone 7 geometry, selection, budget and evidence invariants."""

import copy
import gzip
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
from design_experiment import generate, spec
from open_truss import Genome, assemble, solve
from portfolio_audit import cases
from portfolio_live import plan
from portfolio_study import (
    COHORTS,
    load,
    problem,
    report,
    validate,
    validate_decision,
    validate_row,
)
from pruning_confirm import COUNT, START, metrics, summarize
from strategy_portfolio import (
    METHODS,
    REF,
    features,
    prepare,
    quality,
    run_policy,
    selected,
)
from transfer_data import brief


def development(spatial=False):
    return dict(
        brief(990003, "1111"), width=5.5 if spatial else 0, wind=0.08 if spatial else 0
    )


class PortfolioTests(unittest.TestCase):
    def test_rust_audit_coverage(self):
        evidence = json.loads((REF / "rust.json").read_text())
        expected = list(cases(load(REF)["test3"]))
        self.assertEqual(len(evidence), 311)
        self.assertEqual(len({r["roof"] for r in evidence}), 95)
        for r, (i, method, j, _, g, winner) in zip(evidence, expected, strict=True):
            self.assertEqual((r["roof"], r["method"], r["query"]), (i, method, j))
            self.assertEqual(r["hub"], "H" in g.web)
            self.assertEqual(len(winner["inverse_factor"]), 4)
            self.assertTrue(
                0
                <= r["max_inverse_error"]
                <= 1e-8 + 1e-5 * max(winner["inverse_factor"])
            )
            self.assertEqual(
                set(r["warnings"]), {"BU-ACCURACY", "LIN-SECOND-ORDER-UNBOUNDED"}
            )

    def test_saved_portfolio(self):
        data = load(REF)
        validate(data, REF)
        summary = {d: report(data["train" + d], data["test" + d]) for d in ("2", "3")}
        self.assertEqual(summary, json.loads((REF / "portfolio.json").read_text()))
        row = data["test3"][0]
        row["choice"] = "invalid"
        with (
            np.load(REF / "selector.npz", allow_pickle=False) as model,
            self.assertRaisesRegex(ValueError, "Invalid decision"),
        ):
            validate_decision(row, model, row["features"])

    def test_replay_rejects_corruption(self):
        original = load(REF)["test2"][0]
        row = copy.deepcopy(original)
        row["features"][0] += 0.01
        with self.assertRaisesRegex(ValueError, "Selector features"):
            validate_row(row, "test2", 0)
        row = copy.deepcopy(original)
        trace = row["results"]["physics"]["trace"]
        trace[0]["kg"] += 1
        with self.assertRaisesRegex(ValueError, "Trace mass"):
            validate_row(row, "test2", 0)
        row = copy.deepcopy(original)
        row["results"]["physics"]["trace"] = row["results"]["physics"]["trace"][:1]
        with self.assertRaisesRegex(ValueError, "Unjustified early stop"):
            validate_row(row, "test2", 0)
        row = copy.deepcopy(original)
        first = row["results"]["physics"]["trace"][0]
        k = next(
            k
            for k, (kg, risk, _) in enumerate(row["catalogue"])
            if kg == first["kg"] and risk == first["risk"]
        )
        row["catalogue"][k][1] *= 0.99
        with self.assertRaisesRegex(ValueError, "Trace disagrees"):
            validate_row(row, "test2", 0)
        row = copy.deepcopy(original)
        # The incumbent rules out this heavier tree proposal.
        a = row["results"]["physics"]
        extra = next(
            r for r in row["results"]["tree"]["trace"] if r["kg"] > a["trace"][0]["kg"]
        )
        a["trace"][1] = extra
        with self.assertRaisesRegex(ValueError, "Dominated query"):
            validate_row(row, "test2", 0)

    def test_spatial_example(self):
        row = load(REF)["test3"][50]
        b = json.loads((REF / "example.json").read_text())
        self.assertEqual(b, row["brief"])
        live = plan(b, seed=750050)
        self.assertEqual(live["method"], row["choice"])
        self.assertTrue(live["outside_training_range"])
        self.assertEqual(live["extrapolated_fields"], ["width", "wind"])
        self.assertIn("global_stability", live["unevaluated"])
        far = plan(dict(development(), span=36, gravity=15))
        self.assertEqual(far["extrapolated_fields"], ["span", "gravity"])
        self.assertAlmostEqual(
            selected(live["result"])["kg"],
            selected(row["results"][row["choice"]])["kg"],
        )
        evolved = selected(run_policy(b, prepare(b), "evolution", 750050))
        self.assertIn("H", evolved["design"]["web"])
        self.assertAlmostEqual(
            evolved["kg"], selected(row["results"]["evolution"])["kg"]
        )
        self.assertLess(evolved["kg"], min(kg for kg, _, ok in row["catalogue"] if ok))

    def test_cohorts(self):
        spans = {brief(START + i, "0000")["span"] for i in range(COUNT)}
        for split, (_, n) in COHORTS.items():
            cases = [problem(split, i) for i in range(n)]
            self.assertEqual({b["panels"] for b in cases}, {8, 10, 12, 14})
            for b in cases:
                self.assertNotIn(b["span"], spans)
                spans.add(b["span"])
                if split == "test3":
                    self.assertGreater(b["width"], 6)
                    self.assertGreater(b["wind"], 0.1)
                elif split == "train3":
                    self.assertLessEqual(b["width"], 6)
                    self.assertLessEqual(b["wind"], 0.1)
                else:
                    self.assertEqual(b["width"], 0)

    def test_confirmation(self):
        rows = json.loads(gzip.decompress((REF / "confirmation.json.gz").read_bytes()))
        self.assertEqual(
            summarize(rows), json.loads((REF / "confirmation.json").read_text())
        )
        rows[0]["paths"]["feedback"][1] = [1, 1]
        with self.assertRaises(ValueError):
            metrics(rows[0], "feedback")

    def test_report_counts(self):
        report = (Path(__file__).parent / "MILESTONE7.md").read_text()
        evidence = json.loads((REF / "confirmation.json").read_text())
        for method, label in zip(
            ("mass", "feedback", "uniform", "policy", "tree", "portfolio"),
            (
                "Mass",
                "Physics feedback",
                "Uniform tree",
                "Policy",
                "Learned tree",
                "Alternating portfolio",
            ),
            strict=True,
        ):
            columns = []
            for split, index in (("0000", 0), ("1111", 0), ("1111", 2), ("1111", 3)):
                counts = evidence[split]["methods"][method]
                columns.append(
                    " → ".join(
                        f"{sum(seed[index] for seed in counts[mode]):,}"
                        for mode in ("original", "pruned")
                    )
                )
            self.assertIn("| " + " | ".join([label, *columns]) + " |", report)

    def test_planar_equivalence(self):
        b = dict(spec("1111", 961001), width=0, wind=0)
        _, m, _, r = generate(("1111", 961001))
        results = [solve(assemble(b, g)) for g in prepare(b)[4]]
        np.testing.assert_allclose(m, [v["kg"] for v in results], rtol=1e-10)
        np.testing.assert_allclose(r, [v["risk"] for v in results], rtol=1e-10)

    def test_space_frame(self):
        b = development(True)
        n = b["panels"]
        g = Genome("H" + "U" * (n - 1), (4, 4, 4), (0.31,) * n)
        model = assemble(b, g)
        xyz, bars, fixed, loads, kg = model
        self.assertEqual(len(xyz), 4 * (n + 1) + 2)
        self.assertEqual(len(set(map(tuple, np.sort(bars[:, :2], axis=1)))), len(bars))
        np.testing.assert_allclose(
            loads[[0, 2, 3], :, 2].sum(1), -2 * b["gravity"] * b["span"] - 0.00981 * kg
        )
        np.testing.assert_allclose(
            loads[2:, :, 1].sum(1),
            np.array([1, -1]) * b["wind"] * b["gravity"] * b["span"],
        )
        result, u, _ = solve(model, detail=True)
        self.assertTrue(min(result["inverse_factor"]) > 0)
        np.testing.assert_array_equal(u.reshape(4, -1)[:, fixed], 0)
        self.assertGreater(np.abs(u[2, :, 1]).max(), 1e-6)
        with self.assertRaises(ValueError):
            assemble(b, Genome(g.web, g.sizes, (0.01,) * n))

    def test_mutation_and_selection(self):
        b = development()
        p = prepare(b)
        for method in ("evolution", "frozen"):
            result = run_policy(b, p, method, 47)
            self.assertEqual(result, run_policy(b, p, method, 47))
            trace = result["trace"]
            self.assertEqual(len(trace), 12)
            self.assertTrue(any(r["novel"] for r in trace))
            self.assertTrue(any("H" in r["design"]["web"] for r in trace))
            for j, r in enumerate(trace[3:], 3):
                self.assertLess(max(r["parents"]), 3 if method == "frozen" else j)
        self.assertTrue(
            any(
                max(r["parents"]) >= 3
                for r in run_policy(b, p, "evolution", 47)["trace"][3:]
            )
        )

    def test_no_query_before_choice(self):
        b = development(True)
        with patch("strategy_portfolio.solve", side_effect=AssertionError):
            x = features(b, prepare(b))
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "model.npz"
            for i, m in enumerate(METHODS):
                np.savez(
                    path,
                    center=x,
                    scale=np.ones_like(x),
                    train=x[None, :],
                    weights=np.zeros((1, 4)),
                    bias=np.eye(4)[i],
                )
                with (
                    patch("strategy_portfolio.solve", wraps=solve) as calls,
                    patch("portfolio_live.run_policy", wraps=run_policy) as run,
                ):
                    output = plan(b, weights=path)
                self.assertEqual(output["method"], m)
                self.assertEqual(run.call_count, 1)
                self.assertEqual(calls.call_count, len(output["result"]["trace"]))
                self.assertLessEqual(calls.call_count, 12)
                self.assertFalse(output["eligible_for_design"])
                self.assertFalse(output["outside_training_range"])
                json.dumps(output, allow_nan=False)
        for update in ({"width": 0}, {"wind": float("nan")}, {"roller": 0}):
            with self.assertRaises(ValueError):
                plan({**b, **update})

    def test_failed_search(self):
        failed = {"pick": None, "trace": []}
        arms = dict.fromkeys(METHODS, failed)
        np.testing.assert_array_equal(quality(arms), np.zeros(4))
        arms["physics"] = {"pick": 0, "trace": [{"kg": 2000}]}
        arms["tree"] = {"pick": 0, "trace": [{"kg": 2500}]}
        np.testing.assert_allclose(quality(arms), [1, 0.8, 0, 0])


if __name__ == "__main__":
    unittest.main()
