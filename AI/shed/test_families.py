"""Check topology coverage, the determinate control, and actual Rust replays."""

import json
import os
import sys
import unittest
from itertools import product

import numpy as np
from catalogue import HERE, reference
from families import FAMILIES, compare, evaluate, family, layout
from statics import direct

LIVE = "--live" in sys.argv


class FamilyTests(unittest.TestCase):
    def test_connectivity(self):
        distinct = set()
        for panel in product("DUX", repeat=5):
            web = "".join(panel)
            edges = layout(web)
            key = frozenset(tuple(sorted(pair)) for pair in edges)
            self.assertEqual(len(key), 41 + 2 * web.count("X"))
            for a, b in key:
                mirror = tuple(sorted(11 * (n // 11) + 10 - n % 11 for n in (a, b)))
                self.assertIn(mirror, key)
            distinct.add(key)
        self.assertEqual(len(distinct), 243)
        with self.assertRaises(ValueError):
            layout("DXDU?")

    def test_all_determinate_solutions(self):
        brief = reference(0.0)
        expected = direct(brief).reshape(32, -1, 5)
        for mask in range(32):
            web = "".join("U" if mask & (1 << i) else "D" for i in range(5))
            rows, _, _ = evaluate(brief, layout(web))
            np.testing.assert_allclose(rows, expected[mask], atol=1e-7, rtol=0)

    def test_no_match(self):
        brief = {**reference(0.0), "gravity": 50, "uplift": 50}
        result = compare(brief, None)
        for group in result["families"].values():
            self.assertEqual(group["passing"], 0)
            self.assertIsNone(group["best"])

    @unittest.skipUnless(LIVE, "requires solve_json")
    def test_replay(self):
        saved = json.loads((HERE.parent / "reference/shed-families.json").read_text())
        solver = os.getenv(
            "SOLVER", HERE.parents[1] / "target/release/examples/solve_json"
        )
        report = compare(reference(0.0), solver)
        self.assertEqual(tuple(report["families"]), FAMILIES)
        self.assertEqual(sum(g["tested"] for g in report["families"].values()), 52488)
        for name, group in report["families"].items():
            self.assertEqual(family(group["best"]["web"]), name)
            self.assertEqual(group, saved["families"][name])


if __name__ == "__main__":
    unittest.main(argv=[sys.argv[0]])
