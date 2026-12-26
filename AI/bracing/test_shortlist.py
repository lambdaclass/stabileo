"""Integration checks against saved benchmark cases after running the pairs task."""

import json
import unittest
from unittest.mock import patch

import pairs_generate
from pairs_train import PAIRS, ROOT
from shortlist import shortlist


class ShortlistTest(unittest.TestCase):
    def test_live_shortlist_matches_exhaustive_sweep(self):
        orders = {
            r["id"]: r["order"]["jepa"]
            for r in json.loads((ROOT / "ranking.json").read_text())
        }
        # Replay one familiar grid and one larger grid. Only the test sees the oracle.
        with (ROOT / "frames.jsonl").open() as data:
            cases = [json.loads(line) for i, line in enumerate(data) if i in (320, 416)]
        self.assertEqual([r["id"] for r in cases], [320, 416])
        for row in cases:
            with (
                self.subTest(frame=row["id"]),
                patch.object(
                    pairs_generate, "solve", wraps=pairs_generate.solve
                ) as solve,
            ):
                live = shortlist(row["id"])
                self.assertEqual(solve.call_count, 4)
                self.assertEqual(len(live["shortlist"]), 3)
                self.assertNotIn("results", live)
                self.assertEqual(live["stacks"], row["stacks"])
                for candidate, k in zip(
                    live["shortlist"], orders[row["id"]][:3], strict=True
                ):
                    a, b = PAIRS[k]
                    self.assertEqual(
                        candidate["braces"], row["stacks"][a] + row["stacks"][b]
                    )
                    self.assertAlmostEqual(
                        candidate["drift"], row["results"][k]["drift"], places=12
                    )
                best = min(live["shortlist"], key=lambda c: c["drift"])
                self.assertEqual(live["best_of_three"], best["bays"])


if __name__ == "__main__":
    unittest.main()
