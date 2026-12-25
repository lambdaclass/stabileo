"""Check common loads, query accounting, missing evidence and fresh replay."""

import json
import sys
import unittest

import numpy as np
from duel import DESIGNS, POLICIES, TESTS, search, verify, weights
from duel_data import CASES, LAYOUTS, OUT, briefs, read, scenario
from duel_expand import extra_cases
from duel_search import keys, search_extended, verify_extended
from graph_cases import model

BRIEF = next(briefs("new"))


class DuelTests(unittest.TestCase):
    def test_common_brief(self):
        self.assertEqual(len(set(LAYOUTS)), 15)
        self.assertEqual(len(CASES), 23)
        masses = weights(BRIEF)
        self.assertEqual(masses[5], masses[6])
        train = {b["web"] for b in briefs("train")}
        self.assertTrue(train.isdisjoint(b["web"] for b in briefs("shift")))
        for i in DESIGNS:
            for k, scale in enumerate((-9, 12 * 0.7, 12 * 0.7)):
                m = model(scenario(BRIEF, i, k), CASES[k])
                load = sum(r["data"]["fz"] for r in m["loads"])
                self.assertAlmostEqual(
                    load, 2 * BRIEF["span"] * scale - masses[i] * 0.00981
                )

    def test_reject_or_verify(self):
        for policy in POLICIES:
            kg = weights(BRIEF)
            lightest = int(kg.argmin())

            def query(i, k, lightest=lightest):
                return (0.9, 0.9) if i == lightest and k == 1 else (1.1, 1.1)

            result = search(
                BRIEF,
                policy,
                query,
                np.ones(len(DESIGNS)),
                np.zeros((len(DESIGNS), len(TESTS))),
            )
            self.assertEqual(result["kg"], sorted(kg)[1])
            self.assertEqual(result["verdict"], "minimum")
            for log in (
                result["log"][:-1],
                result["log"] + [result["log"][0]],
                [r for r in result["log"] if r["layout"] != lightest],
            ):
                with self.assertRaises(ValueError):
                    verify(BRIEF, log, result["winner"])

    def test_disagreement_and_no_solution(self):
        for pair, verdict in [((1, 1), "none"), ((0.99, 1.01), "unresolved")]:
            result = search(BRIEF, "ordered", lambda i, k, pair=pair: pair)
            self.assertEqual(result["verdict"], verdict)
            self.assertIsNone(result["winner"])
        with self.assertRaises(ValueError):
            search(BRIEF, "reuse", lambda i, k: (float("nan"), 1.0))

    def test_extended_grid(self):
        for i in DESIGNS:
            self.assertEqual(len(set(keys(i))), 7 + 32 * (len(LAYOUTS[i]) - 1))
            self.assertEqual(len(set(extra_cases(i))), len(keys(i)) - 23)

        def all_clear(job):
            k = job[-1]
            return {
                "case" if isinstance(k, int) else "challenge": k,
                "factor": 1.1,
                "refined": 1.2,
            }

        result = search_extended(BRIEF, all_clear)
        self.assertEqual(result["winner"], int(weights(BRIEF).argmin()))
        with self.assertRaises(ValueError):
            verify_extended(BRIEF, result["ledger"][:-1], result["winner"])

    @unittest.skipUnless("--live" in sys.argv, "needs the saved data and Rust")
    def test_training_ledger(self):
        train = read("train")
        rounds = json.loads((OUT / "rounds.json").read_text())
        seen = set()
        for wave in rounds:
            self.assertEqual(len(wave), len(train))
            for t in wave:
                key = (t["brief"], t["layout"])
                self.assertNotIn(key, seen)
                seen.add(key)
                values = train[key[0]][1][key[1]]
                checks = t["checks"]
                indices = [r["case"] for r in checks]
                self.assertEqual(len(indices), len(set(indices)))
                np.testing.assert_allclose(
                    values[indices], [[r["factor"], r["refined"]] for r in checks]
                )
                if t["result"] == "rejected":
                    self.assertLessEqual(max(values[indices[-1]]), 1)
                else:
                    self.assertEqual(set(indices), set(TESTS))

    @unittest.skipUnless("--live" in sys.argv, "needs the trained models and Rust")
    def test_live(self):
        from duel_live import replay
        from duel_report import compare, expanded
        from duel_train import load

        teams = load()
        report = json.loads((OUT / "report.json").read_text())
        for cohort in ("new", "shift"):
            groups = read(cohort)
            summary, traces = compare(groups, teams)
            self.assertEqual(summary["methods"], report[cohort]["methods"])
            self.assertEqual(expanded(groups, cohort), report[cohort]["expanded"])
            for policy in ("duel", "end_first"):
                item = replay((cohort, 0, policy))
                self.assertEqual(item["log"], traces[policy][0]["log"])


if __name__ == "__main__":
    unittest.main(argv=[sys.argv[0]])
