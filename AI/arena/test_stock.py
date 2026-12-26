import json
import unittest

import numpy as np

from .cuts import subset
from .gallery import variants
from .mechanics import REFERENCE, Brief, Design
from .packing_game import count
from .resilience import Pair
from .stock import pack, schedule


class ProcurementTest(unittest.TestCase):
    def test_two_per_stick(self):
        rng = np.random.default_rng(84)
        self.assertEqual(count([6000, 6000]), 2)
        self.assertEqual(count([5998, 5998]), 1)
        with self.assertRaises(ValueError):
            count([4000] * 3)
        for _ in range(50):
            parts = rng.integers(4001, 8200, 16).tolist()
            self.assertEqual(count(parts), len(pack(parts, 12000, 4)))
        self.assertEqual(len(pack([6000, 6000], 12000, 0)), 1)
        self.assertEqual(len(pack([3000, 3000, 3000, 2999], 12000, 0)), 1)
        with self.assertRaises(ValueError):
            pack([12001], 12000, 4)

    def test_revised_schedule(self):
        data = json.loads((REFERENCE / "shortlist.json").read_text())
        revisions = json.loads((REFERENCE / "purchase.json").read_text())
        for row, r in variants(data, "sparse"):
            pair = subset(Pair(Brief(), Design.make(**row["design"])), r["keep"])
            for case in [x for x in revisions if x["label"] == r["label"]]:
                sizes = np.array(r["sizes"])
                for step in case["steps"]:
                    members = step["members"]
                    self.assertTrue(np.all(sizes[members] == step["before"]))
                    sizes[members] = step["after"]
                actual = schedule(pair, sizes, case["stock_mm"], case["gap_mm"])
                self.assertAlmostEqual(actual["installed_kg"], case["sized_kg"])
                self.assertAlmostEqual(actual["purchased_kg"], case["purchased_kg"])
                self.assertLessEqual(
                    actual["purchased_kg"], case["start_purchase"] + 1e-6
                )
                self.assertTrue(pair.evaluate(sizes).clear)
                self.assertEqual(len(actual["sticks"]), case["sticks"])
                self.assertEqual(
                    sorted(i for cut in actual["sticks"] for i in cut["members"]),
                    list(range(pair.m)),
                )


if __name__ == "__main__":
    unittest.main()
