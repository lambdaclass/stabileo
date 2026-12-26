"""Check the finite proof, reference and optional fresh Rust tables."""

import json
import math
import sys
import unittest
from itertools import islice

from catalogue import (
    DESIGNS,
    HERE,
    OUTPUT,
    SPLITS,
    cohort,
    fingerprint,
    read,
    roof_cases,
)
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
        with self.assertRaisesRegex(ValueError, "Partial"):
            choices(rows, rows[:-1])
        # A later scenario can pass where an earlier one failed.
        other = rows.copy()
        other[1], other[2] = other[2], other[1]
        self.assertEqual(choices(rows, other, rows), (0, [None] * 4))

    def test_splits(self):
        briefs = list(cohort())
        self.assertEqual(len(briefs), 3 + sum(SPLITS.values()))
        self.assertEqual(len({tuple(b.values()) for _, b in briefs}), len(briefs))
        self.assertTrue(
            all((b["span"] >= 33) == name.startswith("long-") for name, b in briefs)
        )
        self.assertEqual(len(set(DESIGNS)), 6912)

    def check_level(self, row, level, idx):
        base, light, two, one = [level["options"][str(k)] for k in level["indices"]]
        self.assertEqual(base["mask"], 0)
        self.assertLessEqual(len(set(two["sizes"])), 2)
        self.assertEqual(len(set(one["sizes"])), 1)
        self.assertLessEqual(light["mass"], base["mass"])
        self.assertLessEqual(light["mass"], two["mass"])
        self.assertLessEqual(two["mass"], one["mass"])
        nodes = row["nodes"]
        for key, o in level["options"].items():
            self.assertEqual(DESIGNS[int(key)], (o["mask"], *o["sizes"]))
            areas = [o["sizes"][k % 3 if k < 30 else 2] for k in range(41)]
            mass = (
                sum(
                    a * math.dist(nodes[i], nodes[j])
                    for a, (i, j) in zip(areas, o["bars"], strict=True)
                )
                * 0.00785
            )
            self.assertAlmostEqual(mass, o["mass"], places=5)
            self.assertEqual(len(o["scenarios"]), 3)
            for i, c in enumerate(o["scenarios"]):
                self.assertEqual(c["passes"], passes([mass, *c["metrics"]]))
                if i <= idx:
                    self.assertTrue(c["passes"])
            peaks = o["scenarios"][idx]["metrics"]
            # Gravity acts across the whole span, uplift is 40% on the right half.
            for r, (case, q) in enumerate(
                zip(o["cases"], [-9.0, 12.0 * 0.7], strict=True)
            ):
                peak = max(
                    abs(f) * 1000 / a for a, f in zip(areas, case["axial"], strict=True)
                )
                self.assertAlmostEqual(peak, peaks[2 * r], places=5)
                self.assertAlmostEqual(
                    max(map(abs, case["uz"])), peaks[2 * r + 1], places=5
                )
                self.assertEqual(len(case["edits"]), 41)
                self.assertEqual(len(case["gradient"]), 41)
                self.assertAlmostEqual(
                    sum(case["loads"]) + sum(case["reactions"]), 0, places=5
                )
                self.assertAlmostEqual(
                    sum(case["loads"]),
                    q * 30 * level["percent"] / 100 - mass * 0.00981,
                    places=5,
                )

    def test_demo(self):
        study = json.loads(REFERENCE.read_bytes())
        self.assertEqual(len(study["results"]), 3)
        for row in study["results"]:
            self.assertEqual([t["percent"] for t in row["levels"]], [100, 105, 110])
            for i, level in enumerate(row["levels"]):
                self.check_level(row, level, i)

    def test_area_grid(self):
        study = json.loads(REFERENCE.read_bytes())
        runs = json.loads(REFERENCE.with_name("shed-refinement.json").read_bytes())
        self.assertEqual([len(r["sizes_mm2"]) for r in runs], [6, 11, 21])
        for i, run in enumerate(runs):
            sizes = set(run["sizes_mm2"])
            self.assertEqual(len(run["results"]), 9)
            self.assertEqual(run["designs"], 32 * len(sizes) ** 3)
            if i:
                self.assertTrue(set(runs[i - 1]["sizes_mm2"]) < sizes)
            for j, r in enumerate(run["results"]):
                index, level = divmod(j, 3)
                original = study["results"][index]
                saved = original["levels"][level]
                self.assertEqual(
                    (r["lift"], r["percent"]),
                    (original["brief"]["lift"], saved["percent"]),
                )
                self.assertTrue(set(r["areas_mm2"]) <= sizes)
                self.assertEqual(len(r["linear_warnings"]), 2 * (level + 1))
                for warnings in r["linear_warnings"]:
                    self.assertEqual(warnings["unrestrained_truss_rotation"], 22)
                    self.assertTrue(
                        set(warnings)
                        <= {"unrestrained_truss_rotation", "LIN-SECOND-ORDER-UNBOUNDED"}
                    )
                self.assertTrue(0 < r["passing"] <= run["designs"])
                if i:
                    self.assertLessEqual(r["kg"], runs[i - 1]["results"][j]["kg"])
                else:
                    opt = saved["options"][str(saved["indices"][1])]
                    self.assertEqual(r["passing"], saved["count"])
                    self.assertEqual(
                        (r["layout"], r["areas_mm2"]), (opt["mask"], opt["sizes"])
                    )
                    self.assertAlmostEqual(r["kg"], opt["mass"], places=5)
                if level:
                    self.assertGreaterEqual(r["kg"], run["results"][j - 1]["kg"])
            for level in range(3):
                flat = run["results"][level]["kg"]
                raised = run["results"][level + 3]["kg"]
                self.assertEqual(raised < flat, bool(level and i == 0))

    @unittest.skipUnless(LIVE, "run after generating catalogues")
    def test_replay(self):
        study = json.loads((OUTPUT / "comparison.json").read_bytes())
        expected = json.loads(REFERENCE.read_bytes())
        src = fingerprint()
        for (name, brief), result, ref in zip(
            islice(cohort(), 3), study["results"], expected["results"], strict=True
        ):
            tables = [
                read(OUTPUT / "catalogues" / f"{label}.json", b, src)["rows"]
                for label, b in roof_cases(name, brief)
            ]
            for idx, (level, saved) in enumerate(
                zip(result["levels"], ref["levels"], strict=True)
            ):
                self.check_level(result, level, idx)
                for field in ["percent", "count", "indices", "excluded"]:
                    self.assertEqual(level[field], saved[field])
                required = tables[: idx + 1]
                self.assertEqual(choices(*required), (level["count"], level["indices"]))
                for key, option in level["options"].items():
                    for table, scenario in zip(
                        tables, option["scenarios"], strict=True
                    ):
                        for a, b in zip(
                            table[int(key)],
                            [option["mass"], *scenario["metrics"]],
                            strict=True,
                        ):
                            self.assertAlmostEqual(a, b, places=5)
                # Independently classify every alternative cheaper than each witness.
                for group, k in enumerate(level["indices"]):
                    counts = {"stress": 0, "movement": 0}
                    for j, (mask, *sizes) in enumerate(DESIGNS):
                        if tables[0][j][0] >= tables[0][k][0]:
                            continue
                        n = len(set(sizes))
                        if not [mask == 0, True, n <= 2, n == 1][group]:
                            continue
                        if (
                            max(t[j][c] for t in required for c in (1, 3))
                            > study["stress"]
                        ):
                            counts["stress"] += 1
                        else:
                            self.assertGreater(
                                max(t[j][c] for t in required for c in (2, 4)),
                                study["travel"],
                            )
                            counts["movement"] += 1
                    self.assertEqual(counts, level["excluded"][group])


if __name__ == "__main__":
    unittest.main(argv=[sys.argv[0]])
