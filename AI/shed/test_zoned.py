"""Mechanics, independent budget checks and paired evidence for spatial zone edits."""

import gzip
import json
import unittest
from unittest.mock import patch

import numpy as np
from alpha_structure import OUT, genome, selected
from open_truss import Genome, assemble, solve
from tubes import AREA
from zoned import finalist, plan, proposals, resize, zones
from zoned_pool import frozen_travel, label, spend
from zoned_pool import report as pool_report
from zoned_study import ARMS, ROOT, N, compare, kg, load, problem, report


class ZoneTests(unittest.TestCase):
    def setUp(self):
        self.b = json.loads((OUT / "example.json").read_text())

    def test_mapping_and_dead_weight(self):
        for n in (8, 10, 12, 14):
            b = dict(self.b, panels=n, roller=n)
            model = assemble(b, Genome.base("X" * (n // 2), (5, 4, 3)))
            xyz, bars, _, loads, mass = model
            ids = zones(b, model)
            self.assertEqual(set(ids), set(range(-1, 8)))
            for (i, j, _), zone in zip(bars, ids, strict=True):
                if xyz[i, 1] != xyz[j, 1]:
                    self.assertEqual(zone, -1)
                    continue
                x = (xyz[i, 0] + xyz[j, 0]) / 2 / b["span"]
                self.assertEqual(zone % 2, int(0.25 - 1e-10 <= x <= 0.75 + 1e-10))
                self.assertEqual(
                    zone // 2,
                    (2 if xyz[i, 0] == xyz[j, 0] else 3)
                    if (xyz[i, 2] > 2) != (xyz[j, 2] > 2)
                    else int(xyz[i, 2] < 2),
                )
            for action in ((0,), (5, 7), (2, 3)):
                _, new, _, updated, kg = resize(model, ids, action)
                a, z, s = new.T
                weight = AREA[s] * np.linalg.norm(xyz[a] - xyz[z], axis=1) * 7850e-6
                self.assertAlmostEqual(kg, weight.sum())
                np.testing.assert_array_equal(bars[:, 2] - s, np.isin(ids, action))
                np.testing.assert_allclose(
                    (updated - loads)[:, :, 2].sum(1), (mass - kg) * 0.00981
                )
                np.testing.assert_array_equal(updated[:, :, :2], loads[:, :, :2])
            for action in ((), (1, 1), (8,), (-1,), (0, 1, 2)):
                with self.assertRaises(ValueError):
                    resize(model, ids, action)

    def test_live(self):
        with patch("zoned.solve", wraps=solve) as calls:
            run = plan(self.b)
        self.assertEqual(calls.call_count, len(run["trace"]))
        self.assertLessEqual(calls.call_count, 12)
        self.assertFalse(run["eligible_for_design"])
        self.assertTrue(solve(finalist(run))["passed"])
        self.assertAlmostEqual(finalist(run)[-1], selected(run)["kg"])
        anchor = assemble(self.b, genome(run["trace"][run["anchor"]]))
        _, _, forces = solve(anchor, detail=True)
        force = proposals(self.b, anchor, forces, "force")
        mass = proposals(self.b, anchor, forces, "mass")
        self.assertEqual(len({key[2] for key, _, _ in force}), 36)
        self.assertEqual(
            sorted(key[2] for key, _, _ in mass), sorted(key[2] for key, _, _ in force)
        )
        self.assertEqual([k[1] for k, _, _ in mass], sorted(k[1] for k, _, _ in force))
        self.assertEqual(
            [k for k, _, _ in force],
            sorted((0 if r <= 1 else r, m[-1], k[2]) for k, r, m in force),
        )
        with self.assertRaises(ValueError):
            plan(dict(self.b, width=0, wind=0))

    def test_sealed_paths(self):
        rows = load()
        self.assertEqual(len(rows), N)
        self.assertEqual(report(rows), json.loads((ROOT / "summary.json").read_text()))
        for i, row in enumerate(rows):
            self.assertEqual(row["force"]["brief"], problem(i))
            for name in ARMS:
                run = row[name]
                trace = run["trace"]
                self.assertLessEqual(len(trace), 12)
                self.assertEqual(
                    run["pick"],
                    min(
                        (j for j, r in enumerate(trace) if r["passed"]),
                        key=lambda j: trace[j]["kg"],
                        default=None,
                    ),
                )
            physics = row["physics"]["trace"]
            first = next(
                (j + 1 for j, r in enumerate(physics) if r["passed"]), len(physics)
            )
            for name in ("mass", "late", "force"):
                run = row[name]
                n = run["prefix"]
                self.assertEqual(
                    n,
                    len(physics)
                    if name == "late"
                    else min(len(physics), max(6, first)),
                )
                self.assertEqual(
                    [r["design"] for r in run["trace"][:n]],
                    [r["design"] for r in physics[:n]],
                )
                actions = run["trace"][n:]
                self.assertEqual(
                    len(actions), len({tuple(a["zones"]) for a in actions})
                )
                self.assertEqual(run["pick"] is None, row["physics"]["pick"] is None)
                for a in actions:
                    self.assertLess(a["kg"], run["trace"][run["anchor"]]["kg"])

    def test_pool_labels(self):
        rows = load()
        labels = json.loads(gzip.decompress((ROOT / "pool.json.gz").read_bytes()))
        self.assertEqual(
            pool_report(rows, labels), json.loads((ROOT / "pool.json").read_text())
        )
        for row, item in zip(rows, labels, strict=True):
            run = row["force"]
            if item is None:
                self.assertIsNone(run["anchor"])
                continue
            self.assertEqual(len({tuple(r["zones"]) for r in item["pool"]}), 36)
            mass, calls = spend(item, ["frozen_axial"])
            self.assertAlmostEqual(mass, kg(run), places=8)
            self.assertEqual(calls, len(run["trace"]) - run["prefix"])
            stored = {tuple(r["zones"]): r for r in item["pool"]}
            for r in run["trace"][run["prefix"] :]:
                same = stored[tuple(r["zones"])]
                self.assertEqual(same["passed"], r["passed"])
                self.assertAlmostEqual(same["travel"], max(r["travel"]))
                self.assertAlmostEqual(same["frozen_axial"], r["predicted_axial"])

            self.assertAlmostEqual(item["switch_kg"][5], kg(run), places=8)
            self.assertAlmostEqual(item["switch_kg"][-1], kg(row["late"]), places=8)

    def test_fresh_replay(self):
        rows = load()
        labels = json.loads(gzip.decompress((ROOT / "pool.json.gz").read_bytes()))
        for i in (0, 7, 13, 28, 35, 42, 50):
            b = problem(i)
            compare(rows[i]["force"], plan(b))
            compare(rows[i]["mass"], plan(b, "mass"))
            compare(rows[i]["late"], plan(b, early=False))
        for i in (13, 28):
            compare(labels[i], label(rows[i]))

    def test_frozen_travel(self):
        model = assemble(self.b, Genome.base("D" * (self.b["panels"] // 2), (5, 4, 3)))
        row, _, forces = solve(model, detail=True)
        sections = model[1][:, 2]
        self.assertAlmostEqual(
            frozen_travel(model, forces, sections), max(row["travel"])
        )
        ratio = AREA[5] / AREA[4]
        softer = list(model)
        softer[1] = np.where([[False, False, True]], 5, model[1])
        _, _, forces = solve(softer, detail=True)
        self.assertAlmostEqual(
            frozen_travel(softer, forces, np.full(len(sections), 4))
            / frozen_travel(softer, forces, np.full(len(sections), 5)),
            ratio,
        )


if __name__ == "__main__":
    unittest.main()
