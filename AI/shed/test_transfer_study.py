"""Mechanical controls, matched factors and information boundaries."""

import gzip
import json
import math
import unittest
from unittest.mock import patch

import numpy as np
from learning_benchmark import features
from learning_score import mass
from transfer_data import CELLS, brief, geometry, patterns, sample
from transfer_design import design
from transfer_score import REFERENCE, evaluate, search


class TransferTests(unittest.TestCase):
    def test_matched_design(self):
        for i in (0, 1):
            base = brief(i, "0000")
            totals = geometry(base)[1].sum(1)
            for c in CELLS:
                b = brief(i, c)
                for k in ("span", "lift", "depth", "gravity", "uplift"):
                    self.assertEqual(b[k], base[k])
                self.assertEqual(b["panels"], base["panels"] + 4 * int(c[0]))
                self.assertEqual(b["roller"], b["panels"] - int(c[2]))
                np.testing.assert_allclose(geometry(b)[1].sum(1), totals)
                webs = {w for w, _, _ in patterns(b)}
                self.assertEqual(len(webs), 5)
                self.assertTrue(all(("U" if c[1] == "1" else "D") in w for w in webs))

    def test_joint_equilibrium(self):
        # Independently recover reactions by global moments, then sum
        # member end forces at every joint, including the overhanging tip.
        for i in (0, 1):
            for cell in ("0000", "0111", "1001", "1111"):
                inputs, targets = sample(i, cell)
                for key, candidate in inputs["candidates"].items():
                    row = targets["candidates"][key]
                    self.assertAlmostEqual(mass(candidate), row["mass_kg"])
                    graph = candidate["graph"]
                    xy = np.array([[n["x"], n["z"]] for n in graph["nodes"]])
                    support = graph["supports"][1]["nodeId"] - 1
                    for name, load in row["loads"].items():
                        fz = np.array(
                            [p["data"]["fz"] for p in candidate["loads"][name]]
                        )
                        residual = np.c_[np.zeros(len(fz)), fz]
                        right = -fz @ xy[:, 0] / xy[support, 0]
                        residual[support, 1] += right
                        residual[0, 1] -= fz.sum() + right
                        for m in load["members"]:
                            a, b = np.array(m["nodes"]) - 1
                            d = xy[b] - xy[a]
                            force = m["axial_kn"] * d / np.linalg.norm(d)
                            residual[a] += force
                            residual[b] -= force
                        np.testing.assert_allclose(residual, 0, atol=1e-7)
                    x, adj, risk = features(candidate)
                    self.assertTrue(np.isfinite(x).all() and risk > 0)
                    np.testing.assert_allclose(adj.sum(1), 1)

    def test_live_three_checks(self):
        evidence = json.loads(
            gzip.decompress((REFERENCE / "evidence.json.gz").read_bytes())
        )
        predictions, truth = evidence["cells"]["1111"]
        hits = 0
        for index in range(96):
            name = f"1111-{index:03}"
            with patch("families.np.linalg.solve", wraps=np.linalg.solve) as solve:
                result = design(brief(index, "1111"))
                self.assertEqual(solve.call_count, 3)
                self.assertTrue(
                    all(call.args[0].shape[0] == 1 for call in solve.call_args_list)
                )
            self.assertFalse(result["eligible_for_design"])
            history = search(
                predictions[name],
                "beam",
                True,
                lambda k, rows=truth[name]: rows[k]["risk"],
            )
            for (key, risk), row in zip(history, result["checked"], strict=True):
                self.assertEqual(key, row["key"])
                self.assertAlmostEqual(risk, row["risk"], places=7)
            best = min(r["kg"] for r in truth[name].values() if r["risk"] <= 1)
            choice = truth[name][result["selected"]]
            self.assertLessEqual(choice["risk"], 1)
            hits += int(math.isclose(choice["kg"], best))
        self.assertEqual(hits, 94)

    def test_empty_and_invalid(self):
        self.assertIsNone(
            design({**brief(0, "1111"), "gravity": 50, "uplift": 50})["selected"]
        )
        with self.assertRaises(ValueError):
            design({**brief(0), "roller": 0})

    def test_queries(self):
        inputs = {
            k: {"kg": i + 1, "beam": v}
            for i, (k, v) in enumerate(zip("abcd", [0.9, 0.95, 0.4, 0.45], strict=True))
        }
        queried = []

        def query(k):
            self.assertNotIn(k, queried)
            queried.append(k)
            return 2 * inputs[k]["beam"]

        search(inputs, "beam", True, query)
        self.assertEqual(queried, ["a", "c", "d"])
        queried.clear()
        search(inputs, "beam", False, query)
        self.assertEqual(queried, ["a", "b", "c"])

    def test_infeasible(self):
        inputs = {
            i: {
                "kg": i + 1,
                "beam": 1,
                **{f"{m}-{s}": 1 for m in ("jepa", "direct") for s in (11, 23, 47)},
            }
            for i in range(15)
        }
        truth = {i: {"kg": i + 1, "risk": 2} for i in inputs}
        ok, results = evaluate(inputs, truth)
        self.assertFalse(ok)
        self.assertFalse(
            any(hit or passed for rows in results.values() for hit, passed in rows)
        )
        del truth[0]
        with self.assertRaises(ValueError):
            evaluate(inputs, truth)


if __name__ == "__main__":
    unittest.main()
