"""Check the finite proof, reference and optional fresh Rust tables."""

import json
import math
import sys
import unittest
from itertools import islice

from catalogue import DESIGNS, HERE, OUTPUT, SPLITS, cohort, fingerprint, read
from compare import choices, passes

LIVE = "--live" in sys.argv
REFERENCE = HERE.parent / "reference" / "shed.json"


class TestShed(unittest.TestCase):
    def test_partial_or_empty(self):
        with self.assertRaisesRegex(ValueError, "Partial"):
            choices([[500, 159, 44, 159, 44]])
        rows = [[1000, 160, 45, 160, 45.0001]] * len(DESIGNS)
        self.assertEqual(choices(rows), (0, [None] * 4))
        rows[1] = [1000, 160, 45, 160, 45]
        self.assertEqual(choices(rows), (1, [1, 1, 1, None]))

    def test_splits(self):
        briefs = list(cohort())
        self.assertEqual(len(briefs), 3 + sum(SPLITS.values()))
        self.assertEqual(len({tuple(b.values()) for _, b in briefs}), len(briefs))
        self.assertTrue(
            all((b["span"] >= 33) == name.startswith("long-") for name, b in briefs)
        )
        self.assertEqual(len(set(DESIGNS)), 6912)

    def test_demo(self):
        study = json.loads(REFERENCE.read_bytes())
        for row in study["results"]:
            base, light, two, one = [row["options"][str(k)] for k in row["indices"]]
            self.assertEqual(base["mask"], 0)
            self.assertLessEqual(len(set(two["sizes"])), 2)
            self.assertEqual(len(set(one["sizes"])), 1)
            self.assertLess(light["metrics"][0], one["metrics"][0])
            self.assertLessEqual(light["metrics"][0], two["metrics"][0])
            self.assertLessEqual(two["metrics"][0], one["metrics"][0])
            for key, o in row["options"].items():
                self.assertEqual(DESIGNS[int(key)], (o["mask"], *o["sizes"]))
                self.assertTrue(passes(o["metrics"]))
                nodes = row["nodes"]
                areas = [o["sizes"][k % 3 if k < 30 else 2] for k in range(41)]
                mass = (
                    sum(
                        a * math.dist(nodes[i], nodes[j])
                        for a, (i, j) in zip(areas, o["bars"], strict=True)
                    )
                    * 0.00785
                )
                self.assertAlmostEqual(mass, o["metrics"][0], places=5)
                for r, case in enumerate(o["cases"]):
                    peak = max(
                        abs(f) * 1000 / a
                        for a, f in zip(areas, case["axial"], strict=True)
                    )
                    self.assertAlmostEqual(peak, o["metrics"][1 + 2 * r], places=5)
                    self.assertAlmostEqual(
                        max(map(abs, case["uz"])), o["metrics"][2 + 2 * r], places=5
                    )
                    self.assertEqual(len(case["edits"]), 41)
                    self.assertEqual(len(case["gradient"]), 41)
                    self.assertAlmostEqual(
                        sum(case["loads"]) + sum(case["reactions"]), 0, places=5
                    )
                for c in o["challenges"]:
                    self.assertEqual(c["passes"], passes([mass, *c["metrics"]]))

    @unittest.skipUnless(LIVE, "run after generating catalogues")
    def test_replay(self):
        study = json.loads((OUTPUT / "comparison.json").read_bytes())
        expected = json.loads(REFERENCE.read_bytes())
        src = fingerprint()
        for (name, brief), result, ref in zip(
            islice(cohort(), 3), study["results"], expected["results"], strict=True
        ):
            table = read(OUTPUT / "catalogues" / f"{name}.json", brief, src)
            self.assertEqual(choices(table["rows"]), (ref["count"], ref["indices"]))
            self.assertEqual(result["indices"], ref["indices"])
            for k, o in result["options"].items():
                for m, reference in zip(
                    o["metrics"], ref["options"][k]["metrics"], strict=True
                ):
                    self.assertAlmostEqual(m, reference, places=5)
                # Each displayed minimum is a witness. Check every cheaper alternative.
                for idx, candidate in enumerate(table["rows"]):
                    if candidate[0] >= table["rows"][int(k)][0] or not passes(
                        candidate
                    ):
                        continue
                    mask, *sizes = DESIGNS[idx]
                    for group, ch in enumerate(ref["indices"]):
                        if int(k) == ch:
                            self.assertFalse(
                                [
                                    mask == 0,
                                    True,
                                    len(set(sizes)) <= 2,
                                    len(set(sizes)) == 1,
                                ][group]
                            )


if __name__ == "__main__":
    unittest.main(argv=[sys.argv[0]])
