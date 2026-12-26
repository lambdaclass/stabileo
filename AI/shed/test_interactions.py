"""Check split boundaries, hidden labels, search budgets and fresh Rust replay."""

import json
import sys
import unittest

import numpy as np
from catalogue import HERE
from interaction_data import (
    ACTIONS,
    OUT,
    SINGLES,
    TEST,
    TRIPLES,
    diagonals,
    model,
    scenarios,
)
from interaction_search import dataset, pairs, read_groups, split, trace


class InteractionTests(unittest.TestCase):
    def test_split(self):
        specs = list(scenarios())
        train, test = split([(s, None, None) for s in specs])
        self.assertEqual((len(train), len(test)), (120, 60))
        self.assertTrue({s["span"] for s, _, _ in train}.isdisjoint(TEST))
        self.assertEqual(len({(s["span"], s["depth"]) for s, _, _ in test}), 20)
        self.assertEqual((len(ACTIONS), len(SINGLES), len(TRIPLES)), (75, 11, 32))
        self.assertEqual(len({a for t in TRIPLES for a in pairs(t)}), 32)

    def test_transfer_and_replication(self):
        from interaction_train import fold

        train, test = split([(s, None, None) for s in scenarios()])
        new = [(s, None, None) for s in scenarios(True)]
        for key in ("span", "depth"):
            self.assertTrue(
                {s[key] for s, _, _ in new}.isdisjoint(
                    {s[key] for s, _, _ in train + test}
                )
            )
        for cohort in (test, new):
            for layout in ("original", "retrofit", "redesign"):
                a, b = fold(train, cohort, layout)
                self.assertEqual((len(a), len(b)), (80, 20))
                self.assertTrue(all(s["layout"] != layout for s, _, _ in a))
                self.assertTrue(all(s["layout"] == layout for s, _, _ in b))

    def test_reflection_and_loading(self):
        for spec in list(scenarios())[:3]:
            initial = model(spec, (0, 0, 0))
            bars = diagonals(spec["layout"])
            for j in range(1, 5):
                m = model(spec, (j, 11, -1))
                a, b = bars[j]
                self.assertNotIn(
                    (a, b), [(e["nodeI"], e["nodeJ"]) for e in m["elements"].values()]
                )
                self.assertEqual(len(initial["elements"]), len(m["elements"]) + 1)
                self.assertAlmostEqual(
                    sum(t["data"]["fy"] for t in m["loads"]), -spec["force"]
                )
                self.assertEqual(m["supports"][11]["ky"], spec["stiffness"])

    def test_inputs_without_labels(self):
        spec = next(scenarios())
        singles = {a: {"factor": 1.5, "shape": [0.1] * 22} for a in SINGLES}
        x, a = dataset([(spec, singles, 1.0)], labels=False)
        self.assertEqual(x.shape, (32, 4, 23))
        self.assertEqual(a.shape, (32, 14))
        with self.assertRaises(KeyError):
            dataset([(spec, singles, 1.0)])

    def test_budget_and_controls(self):
        rows = {a: {"factor": 1.5, "refined": 1.5} for a in ACTIONS}
        group = None, rows, 1.0
        order = list(range(32))
        first, second = TRIPLES[:2]
        rows[first] = {"factor": 0.9, "refined": 0.9}
        self.assertIsNone(trace(group, order, 3)[0])
        self.assertEqual(trace(group, order, 4)[0], first)
        # The two proposals share loss + bearing. Charge this only once.
        rows[pairs(first)[2]] = {"factor": 0.999, "refined": 1.001}
        rows[second] = {"factor": 0.9, "refined": 0.9}
        self.assertIsNone(trace(group, order, 6)[0])
        hit, checked = trace(group, order, 7)
        self.assertEqual(hit, second)
        self.assertEqual(len(checked), len(set(checked)))
        self.assertEqual(len(checked), 18)
        with self.assertRaises(ValueError):
            trace(group, order[:-1])
        rows[SINGLES[0]]["refined"] = 0.999
        with self.assertRaises(ValueError):
            trace(group, order)

    @unittest.skipUnless("--live" in sys.argv, "requires trained models and Rust")
    def test_replay(self):
        from interaction_replay import replay
        from interaction_search import frequency_table, metrics

        training, test = split(read_groups())
        table = frequency_table(training)
        self.assertEqual(
            table,
            json.loads((HERE.parent / "reference/shed-frequency.json").read_text()),
        )
        for folder, groups in (
            (OUT, test),
            (OUT / "transfer", test),
            (OUT / "replication", read_groups(True)),
        ):
            self.check_cohort(folder, groups, replay, metrics)

    def check_cohort(self, folder, test, replay, metrics):
        report = json.loads((folder / "report.json").read_text())
        with np.load(folder / "scores.npz") as scores:
            for name in ("single", "nearest", "frequency", "direct", "jepa"):
                results, records = metrics(test, scores[name])
                self.assertEqual(results, report["methods"][name])
                if name in ("frequency", "direct", "jepa"):
                    item = next(r for r in records if r["found"])
                    expected = item["checked"]
                    actual, rows = replay(
                        item["spec"],
                        name,
                        len(expected) - len(SINGLES),
                        transfer=folder != OUT,
                    )
                    self.assertEqual(actual["found"], item["found"])
                    self.assertEqual([r["action"] for r in rows], expected)
                    self.assertEqual(actual["rust_buckling_solves"], 2 * len(expected))


if __name__ == "__main__":
    unittest.main(argv=[sys.argv[0]])
