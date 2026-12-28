"""Mechanics, budgets and sealed evidence for multi-edit planning."""

import json
import unittest
from unittest.mock import patch

import numpy as np
from edit_live import plan
from edit_plan import BUDGET, propose, refine
from edit_report import (
    PLANNERS,
    audit,
    choices,
    decision_errors,
    explain,
    finalist,
    load_switch,
    plan_report,
)
from edit_state import GROUPS, HIGH, LOW, Frozen, Reduced, Roof, solve_state
from edit_study import (
    COHORTS,
    ROOT,
    SEEDS,
    accuracy,
    genomes,
    label,
    problem,
    read,
    restore,
    walk,
)
from edit_switch import finish
from edit_world import KINDS, Anchor, EditModel, Learned, context
from open_truss import Genome, rust_audit, solve
from tubes import AREA

PINNED_STEPS = [4, 6, 4, 3, 2, 6, 3, 3]
PINNED_SUM = -13.4268


def roof(i, cohort="dev"):
    b = problem(cohort, i)
    half = list(genomes(b))[i % 5]
    return b, half, Roof(b, Genome.base(half, (4, 3, 5)))


class EditTests(unittest.TestCase):
    def test_exact_screen(self):
        rng = np.random.default_rng(3)
        for i in range(8):
            b, _, r = roof(i)
            self.assertEqual(set(r.group), set(range(GROUPS)))
            for sizes in (r.base, walk(rng, r.base, 9)):
                s = solve_state(r, sizes)
                old = solve(r.model(sizes), grip=r.grip)
                np.testing.assert_allclose(
                    s.demand,
                    [old["axial"], old["travel"], old["inverse_factor"]],
                    rtol=1e-8,
                    atol=1e-10,
                )
                self.assertAlmostEqual(s.kg, old["kg"])
                self.assertEqual(s.passed, old["passed"])
            if i % 2:
                stiff = Roof(dict(b, grip=1.0), Genome.base(_half(b, i), (4, 3, 5)))
                firm = solve_state(stiff, r.base)
                self.assertLess(firm.peak[2], solve_state(r, r.base).peak[2] / 10)

    def test_forecasts(self):
        rng = np.random.default_rng(5)
        errors = {"frozen": [], "reduced": []}
        for i in range(6):
            _, _, r = roof(i)
            s = solve_state(r, r.base, 4)
            for f in (Frozen(r, s), Reduced(r, s)):
                np.testing.assert_allclose(f(r.base)[0], s.demand, rtol=1e-7)
            states = np.array([walk(rng, r.base, 4) for _ in range(8)])
            exact = np.array([solve_state(r, x).peak for x in states])
            errors["frozen"].append(Frozen(r, s)(states).max(2) / exact - 1)
            errors["reduced"].append(Reduced(r, s)(states).max(2) / exact - 1)
        frozen, reduced = (abs(np.concatenate(errors[k])) for k in errors)
        self.assertLess(reduced[:, :2].max(), 0.03)
        self.assertLess(reduced.mean(), frozen.mean() / 2)

    def test_proposals(self):
        _, _, r = roof(1)
        s = solve_state(r, r.base, 4)
        first, _ = propose(r, s.sizes, Frozen(r, s), {s.sizes}, np.inf)
        second, _ = propose(r, s.sizes, Frozen(r, s), {s.sizes, first}, np.inf)
        self.assertNotEqual(first, second)
        self.assertTrue((LOW <= first).all() and (first <= HIGH).all())
        limit = r.mass(first)
        third, _ = propose(r, s.sizes, Frozen(r, s), {s.sizes}, limit)
        self.assertLess(r.mass(third), limit)
        with patch("edit_plan.solve_state", wraps=solve_state) as calls:
            trace = refine(r, s, 5, Frozen)
        self.assertEqual(calls.call_count, len(trace))
        self.assertLessEqual(len(trace), 5)
        self.assertEqual(len({t.sizes for t, _ in trace}), len(trace))

    def test_models(self):
        b, half, r = roof(1)
        s = solve_state(r, r.base, 4)
        anchor = Anchor(r, s, context(b, half))
        width = len(anchor.static())
        for kind in KINDS:
            net = EditModel(kind, width).eval()
            guess = Learned([net], context(b, half))(r, s)(np.array([r.base]))
            self.assertEqual(guess.shape, (1, 3, 4))
            if kind == "rollout":
                np.testing.assert_allclose(guess[0], s.demand, rtol=1e-5)

    def test_cohorts(self):
        starts = sorted(COHORTS.values())
        self.assertGreaterEqual(min(np.diff(starts)), 10000)
        for i in range(4):
            self.assertEqual(problem("test", i), problem("test", i))
            self.assertEqual(problem("test", i)["grip"] < 1, bool(i % 2))

    def test_sealed(self):
        policy = json.loads((ROOT / "policy.json").read_text())
        switches = load_switch(ROOT / "switch.npz")
        summary = json.loads((ROOT / "summary.json").read_text())
        for cohort in ("test", "shift"):
            roofs = read(ROOT / f"paths-{cohort}.json.gz")
            fresh = plan_report(roofs, policy, switches)
            fresh["explain"] = explain(roofs, policy, switches)
            for key, value in fresh.items():
                self.assertEqual(json.loads(json.dumps(value)), summary[cohort][key])
            designs = [finalist(r, policy, switches) for r in roofs]
            rust = summary[cohort]["rust"]
            self.assertEqual(rust["count"], sum(d is not None for d in designs))
            self.assertLess(rust["max_error"], 1e-8)
            for i, row in enumerate(roofs):
                self.assertEqual(row["index"], i)
                for name, n, k in choices(row, policy, switches).values():
                    self.assertLess(k, n)
                    self.assertLess(n, BUDGET)
                    self.assertLessEqual(n, len(row["path"]))

    def test_fresh_paths(self):
        rows = read(ROOT / "paths-test.json.gz")
        nets = [restore(ROOT / f"refined-{s}.npz", "refined") for s in SEEDS]
        for i in (0, 1, 6, 11):
            b = problem("test", i)
            web = list(genomes(b))
            row = rows[i]["path"][0]
            r = Roof(b, Genome.base(web[row["web"]], row["sizes"]))
            s = solve_state(r, r.base, 4)
            self.assertAlmostEqual(s.kg, row["kg"])
            for name in PLANNERS:
                forecaster = {
                    "frozen": Frozen,
                    "reduced": Reduced,
                    "refined": Learned(nets, context(b, web[row["web"]])),
                }[name]
                trace = refine(r, s, 4, forecaster)
                self.assertEqual(
                    [list(t.sizes) for t, _ in trace],
                    [t["sizes"] for t in row[name]["trace"][:4]],
                )

    def test_scores(self):
        y = np.full((4, 12), -1.0)
        y[1, 0] = y[2, 8] = y[3, 11] = 0.1
        guess = np.full((4, 12), -1.0)
        guess[0, 4] = guess[2, 9] = 0.1
        data = {
            "y": y,
            "roof": np.array([1, 1, 3, 3]),
            "steps": np.array([1, 2, 4, 9]),
        }
        # Roof 1 has a false failure and a false pass. Roof 3 misses one of two.
        np.testing.assert_allclose(decision_errors(guess, data), [1.0, 0.5])
        both = {k: np.concatenate([v, v]) for k, v in data.items()}
        both["roof"] = np.repeat([1, 2], 4)
        soft = accuracy(np.concatenate([guess, y]), both)["buckling"]
        for key, value in {
            "passes": 1,
            "false_passes": 2,
            "false_failures": 1,
            "unstable": 2,
            "missed_unstable": 1,
            "false_unstable": 0,
        }.items():
            self.assertEqual(soft[key], value, key)

    def test_label(self):
        first = label(("dev", 1, 2, 4))
        for key, value in label(("dev", 1, 2, 4)).items():
            np.testing.assert_array_equal(first[key], value)
        self.assertEqual(first["steps"].tolist(), PINNED_STEPS)
        self.assertAlmostEqual(float(first["y"].sum()), PINNED_SUM, places=3)

    def test_rust_payload(self):
        _, _, r = roof(1)
        sent = {}

        def stop(*_, **kwargs):
            sent.update(json.loads(kwargs["input"]))
            raise InterruptedError

        sizes = walk(np.random.default_rng(2), r.base, 6)
        with (
            patch("open_truss.subprocess.run", side_effect=stop),
            self.assertRaises(InterruptedError),
        ):
            rust_audit(r.model(sizes), "unused", r.grip)
        model = sent["model"]
        area = [
            model["sections"][str(e["sectionId"])]["a"] * 1e6
            for e in model["elements"].values()
        ]
        np.testing.assert_allclose(area, AREA[sizes[r.group]] * r.grip)

    def test_audited_design(self):
        policy = json.loads((ROOT / "policy.json").read_text())
        switches = load_switch(ROOT / "switch.npz")
        rows = read(ROOT / "paths-test.json.gz")[:8]
        edited = 0
        for i, row in enumerate(rows):
            design = finalist(row, policy, switches)
            if design is None:
                continue
            with patch("edit_report.rust_audit") as rust:
                audit(("test", i, design, "unused"))
                self.assertAlmostEqual(rust.call_args.args[0][-1], design[3])
                grip = problem("test", i)["grip"]
                self.assertAlmostEqual(rust.call_args.args[2].min(), grip)
                edited += design[2] is not None
                with self.assertRaises(ValueError):
                    audit(("test", i, (*design[:3], design[3] + 1), "unused"))
        self.assertGreater(edited, 0)

    def test_live(self):
        policy = json.loads((ROOT / "policy.json").read_text())
        switches = load_switch(ROOT / "switch.npz")
        for i, row in enumerate(read(ROOT / "paths-test.json.gz")[:4]):
            for name, key in (
                ("physics", "reduced"),
                ("reduced", "reduced_choice"),
                ("refined", "refined_choice"),
            ):
                run = plan(problem("test", i), name)
                self.assertLessEqual(len(run["trace"]), BUDGET)
                self.assertFalse(run["eligible_for_design"])
                arm = choices(row, policy, switches)[key]
                self.assertEqual(arm[1:], (run["catalogue_checks"], run["edited"]))
                expected = finish(row, *arm)
                if np.isfinite(expected):
                    self.assertAlmostEqual(run["trace"][run["pick"]]["kg"], expected)
                else:
                    self.assertIsNone(run["pick"])


def _half(b, i):
    return list(genomes(b))[i % 5]


if __name__ == "__main__":
    unittest.main()
