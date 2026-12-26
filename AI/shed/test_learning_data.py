"""Check the two dataset adapters, split isolation and ranking protocol."""

import json
import tempfile
import unittest
from pathlib import Path

from catalogue import HERE
from learning_data import SPLITS, encode, export, planar
from learning_score import mass, records, score


class LearningTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        cls.root = Path(temp.name) / "dataset"
        cls.manifest = export(cls.root)

    def test_saved_rust_controls(self):
        saved = json.loads((HERE.parent / "reference/shed-tubes.json").read_text())[0]
        examples = list(planar(saved["brief"]))
        for family in saved["families"].values():
            best = family["axial"]["best"]
            (label,) = [
                row
                for _, x, row in examples
                if x["edit"] == {"web": best["web"], "tubes_mm": best["tubes_mm"]}
            ]
            self.assertTrue(label["passed"])
            self.assertAlmostEqual(label["mass_kg"], best["kg"], places=5)
            for case in best["cases"]:
                load = label["loads"][case["load"]]
                self.assertAlmostEqual(load["max_mpa"], case["max_mpa"], places=5)
                self.assertAlmostEqual(
                    load["peak_vertical_mm"], case["max_mm"], places=5
                )
                self.assertAlmostEqual(
                    max(m["ratio"] for m in load["members"]),
                    case["peak_ratio"],
                    places=6,
                )

    def test_split_and_graph_integrity(self):
        seen = set()
        for split, count in {**SPLITS, "reference": 1}.items():
            inputs = records(self.root, split, "inputs")
            targets = records(self.root, split, "targets")
            pairs = 0
            for x, y in zip(inputs, targets, strict=True):
                pairs += 1
                key = encode(x["brief"])
                self.assertNotIn(key, seen)
                seen.add(key)
                self.assertEqual(x["id"], y["id"])
                self.assertIn(x["control"], x["candidates"])
                self.assertEqual(x["candidates"].keys(), y["candidates"].keys())
                self.assertEqual(
                    len(x["candidates"]), 33 if split == "reference" else 15
                )
                for name, features in x["candidates"].items():
                    self.assertEqual(set(features), {"edit", "graph", "loads"})
                    row = y["candidates"][name]
                    self.assertAlmostEqual(mass(features), row["mass_kg"])
                    self.assertFalse(row["eligible_for_design"])
                    self.assertEqual(set(row["loads"]), {"gravity", "uplift"})
                    trusses = {
                        e["id"]: [e["nodeI"], e["nodeJ"]]
                        for e in features["graph"]["elements"]
                        if e["type"] == "truss"
                    }
                    for load in row["loads"].values():
                        self.assertEqual(
                            {m["member"]: m["nodes"] for m in load["members"]}, trusses
                        )
                        self.assertEqual(
                            load["axial"] == "pass",
                            all(m["ratio"] <= 1 for m in load["members"]),
                        )
            self.assertEqual(pairs, count)
        self.assertEqual(self.manifest["splits"]["reference"]["passing"], 14)

    def test_fixed_budget(self):
        result = score(self.root, "validation", 3)
        self.assertEqual(result["checks"], 48)
        self.assertEqual(result["found_minimum"], 6)
        full = score(self.root, "validation", 15)
        self.assertEqual(full["found_minimum"], full["feasible"])
        with self.assertRaises(ValueError):
            score(self.root, "validation", 3, lambda x: [x["control"]] * 15)
        with self.assertRaises(ValueError):
            score(self.root, "validation", 16)

    def test_corruption_and_overwrite(self):
        with self.assertRaises(FileExistsError):
            export(self.root)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "manifest.json").write_text(json.dumps(self.manifest))
            (root / "train.inputs.jsonl.gz").write_bytes(b"truncated")
            with self.assertRaisesRegex(ValueError, "Checksum mismatch"):
                next(records(root, "train", "inputs"))


if __name__ == "__main__":
    unittest.main()
