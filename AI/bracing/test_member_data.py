"""Run in AI/runs/members. Pass --live to exercise the release Rust solver."""

import copy
import json
import sys
import unittest
from unittest.mock import patch

import numpy as np
from member_cases import read_case
from member_data import (
    COHORTS,
    example,
    frame,
    omissions,
    simulate,
    solve_variants,
    supported,
)
from member_grid import Grid

LIVE = "--live" in sys.argv
if LIVE:
    sys.argv.remove("--live")


class MemberDataTest(unittest.TestCase):
    def test_partition_and_connectivity(self):
        seen = set()
        for group, ids in COHORTS.items():
            self.assertTrue(seen.isdisjoint(ids))
            seen.update(ids)
            for seed in ids[:5]:
                model, missing, index, adds = example(seed, group)
                grid = Grid(model)
                self.assertEqual(grid.missing, missing)
                self.assertTrue(supported(grid, set(missing)))
                self.assertEqual(len(missing), len(adds))
                self.assertIn(index, range(len(missing)))
                self.assertEqual(
                    list(model["elements"]), list(range(1, len(model["elements"]) + 1))
                )
                for slot, e in zip(missing, adds, strict=True):
                    self.assertEqual(
                        set(grid.endpoints(slot)), {e["nodeI"], e["nodeJ"]}
                    )
                    self.assertNotIn(e["id"], model["elements"])
                    self.assertFalse(slot.axis == 2 and slot.story == 1)

    def test_prevent_disconnected_components(self):
        grid = Grid(frame(30039, "validation"))
        planned, mistake = omissions(grid, 30039, "validation")
        self.assertFalse(supported(grid, planned | {mistake}))
        _, missing, _, _ = example(30039, "validation")
        self.assertTrue(supported(grid, set(missing)))

    def test_json_and_order_invariance(self):
        model, missing, _, _ = example(30000, "validation")
        original = Grid(model)
        moved = json.loads(json.dumps(model))
        moved["nodes"] = dict(reversed(moved["nodes"].items()))
        moved["elements"] = dict(reversed(moved["elements"].items()))
        for e in moved["elements"].values():
            e["nodeI"], e["nodeJ"] = e["nodeJ"], e["nodeI"]
        grid = Grid(moved)
        self.assertEqual(grid.ids, original.ids)
        self.assertEqual(grid.missing, missing)
        moved["elements"]["duplicate"] = moved["elements"]["1"]
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            Grid(moved)
        del moved["nodes"]["1"]
        with self.assertRaisesRegex(ValueError, "complete grid"):
            Grid(moved)

    def test_linearity_screen_and_bad_results(self):
        warning = {
            "structuredDiagnostics": [
                {"phase": "LIN-SMALL-DISPLACEMENT", "severity": "warning"}
            ]
        }
        with patch("member_data.invoke", return_value=[warning]):
            self.assertEqual(solve_variants({}, []), (None, None))
        with (
            patch("member_data.invoke", return_value=[]),
            self.assertRaisesRegex(ValueError, "Incomplete"),
        ):
            solve_variants({}, [])

    @unittest.skipUnless(LIVE, "requires Rust CLI")
    def test_solver_and_label_isolation(self):
        meta, u = simulate(30000, "validation")
        obs, ref = read_case(meta, u, "validation")
        self.assertFalse(np.shares_memory(obs.motion, ref.future))
        self.assertTrue((ref.effect >= 0).all())
        model, _, idx, adds = example(30000, "validation")
        actual, one = solve_variants(model, [adds[idx]])
        self.assertEqual(len(one), 2)
        np.testing.assert_allclose(actual[1], ref.future[idx], rtol=1e-6, atol=1e-10)
        broken = copy.deepcopy(meta)
        broken["work"][0] *= 2
        with self.assertRaisesRegex(ValueError, "Inconsistent"):
            read_case(broken, u, "validation")

    @unittest.skipUnless(LIVE, "requires Rust CLI")
    def test_excluded_frame(self):
        meta, u = simulate(30118, "validation")
        self.assertEqual(meta["excluded"], "LIN-SMALL-DISPLACEMENT")
        self.assertIsNone(u)


if __name__ == "__main__":
    unittest.main()
