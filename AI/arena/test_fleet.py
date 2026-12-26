"""Independent checks for stock limits, portfolio bounds and traceability."""

import gzip
import json
import unittest
from itertools import product

import numpy as np

from .fleet import STOCK, Portfolio, manifest, packing_bound
from .fleet_export import check_cuts
from .mechanics import REFERENCE
from .packing_game import COST
from .stock import pack


def choice(seed, lengths, extra=False):
    return {
        "seed": seed,
        "support": "restored" if extra else "released",
        "sizes": [0] * len(lengths),
        "mm": lengths,
    }


class FleetTests(unittest.TestCase):
    def test_maximum_matching(self):
        rng = np.random.default_rng(100)
        samples = [
            [5998, 5998],
            [5999, 5999],
            [4001, 7995, 8000, 12000],
            [4200, 4700, 5200, 6004, 7200, 7700, 7990],
        ]
        samples.extend(rng.integers(4001, 8800, 12).tolist() for _ in range(24))
        for mm in samples:
            hist = np.bincount(mm, minlength=STOCK + 1)[None, :]
            optimum = len(pack(mm, STOCK, 4))
            self.assertEqual(packing_bound(hist)[0][0], optimum)
            self.assertEqual(len(list(manifest([choice(1, mm)]))), optimum)

    def test_integer_master(self):
        rows = [
            {"plans": [choice(i, [7010 + i, 6000]), choice(i, [4850 + i, 5999], True)]}
            for i in range(4)
        ]
        optimizer = Portfolio(rows)
        for fee in (0.0, 12.0, 100.0):
            best = min(
                sum(COST[k] for k, _ in manifest(items))
                + fee * sum(p["support"] == "restored" for p in items)
                for items in product(*(r["plans"] for r in rows))
            )
            indices, bound = optimizer.solve(fee, optimizer.start)
            self.assertAlmostEqual(bound["upper_kg_eq"], best)
            self.assertAlmostEqual(bound["lower_kg_eq"], best)
            self.assertTrue(np.all(optimizer.groups[indices] == np.arange(len(rows))))

    def test_cross_project(self):
        plans = [choice(1, [4996]), choice(2, [7000])]
        cuts = list(manifest(plans))
        self.assertEqual(len(cuts), 1)
        self.assertEqual(check_cuts(plans, cuts).sum(), 1)
        for wrong in (
            [],
            cuts + cuts,
            [(1, cuts[0][1])],
            [(0, [(4997, 1, 0), (7000, 2, 0)])],
        ):
            with self.assertRaises(ValueError):
                check_cuts(plans, wrong)

    def test_frozen_order(self):
        sample = json.loads(
            gzip.decompress((REFERENCE / "fleet-roofs.json.gz").read_bytes())
        )
        study = json.loads((REFERENCE / "fleet-study.json").read_text())
        margin = json.loads((REFERENCE / "fleet-margin.json").read_text())
        roofs = sample["roofs"]
        plans = [
            {
                "seed": r["seed"],
                "mm": [v[3] for v in r["bars"]],
                "sizes": [v[2] for v in r["bars"]],
            }
            for r in roofs
        ]
        counts = check_cuts(plans, manifest(plans))
        self.assertEqual(len(roofs), study["briefs"])
        self.assertEqual(counts.tolist(), study["selected"]["sticks"])
        self.assertAlmostEqual(counts @ COST, study["selected"]["stock"])
        self.assertEqual(sum(len(r["bars"]) for r in roofs), study["members"])
        peaks = np.array([r["peaks"] for r in roofs])
        self.assertEqual((peaks <= 1).sum(0).tolist(), margin["passed"])

    def test_too_short(self):
        with self.assertRaises(ValueError):
            list(manifest([choice(2, [4000])]))
