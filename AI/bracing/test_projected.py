"""Tests of the fitted response representation and evidence screens."""

import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

import torch
from load_cases import CONFIRM, FRESH, changed_columns
from load_fit import residual
from member_data import COHORTS, example
from member_grid import Grid
from projected_model import noise_projector, targets, training_data
from sensor_eval import decisions, networks, rankings
from sensor_model import MODES
from sensor_review import match

LIVE = "--live" in sys.argv
if LIVE:
    sys.argv.remove("--live")


class ProjectionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.x, cls.library, _, _ = training_data("validation")

    def test_splits(self):
        seen = set()
        for ids in (*COHORTS.values(), FRESH, CONFIRM):
            self.assertTrue(seen.isdisjoint(ids))
            seen.update(ids)

    def test_noise_projection(self):
        base, h = self.x["baseline"], self.x["horizontal"]
        p = noise_projector(base, h)
        torch.testing.assert_close(p, p.transpose(-1, -2))
        torch.testing.assert_close(p @ p, p)
        for modes in (h, base - h):
            torch.testing.assert_close(
                p @ modes.unsqueeze(-1),
                torch.zeros_like(modes.unsqueeze(-1)),
                atol=2e-5,
                rtol=0,
            )
        expected = 1.1 * h + 0.95 * (base - h)
        adjusted = residual(expected, base, "separate", h)
        self.assertLess(float(adjusted.abs().max()), 2e-5)
        collinear = noise_projector(base, base)
        self.assertTrue(torch.isfinite(collinear).all())

    def test_labels_and_inference(self):
        x = {k: v[:8] for k, v in self.x.items()}
        initial = targets(x, self.library[:8])
        self.assertTrue(torch.isfinite(initial).all())
        self.assertTrue(
            torch.all(initial.norm(dim=-1) <= self.library[:8].norm(dim=-1) + 1e-5)
        )
        self.assertNotIn("projector", x)
        settings = json.loads(Path("projected-selection.json").read_text())
        prior = settings["prior"]
        nets = networks(prior, True)
        delta = initial[:, 0]
        order = rankings(x, delta, nets, prior)
        for name in MODES:
            self.assertEqual(order[name].shape, x["valid"].shape)
            self.assertTrue(torch.all(order[name][~x["valid"]] >= 3))

    def test_same_cutoff_before_and_after(self):
        rank = torch.tensor([[0, 1, 2, 3]] * 4)
        delta = torch.tensor([[1.0], [2.0], [2.0], [2.0]])
        distances = torch.tensor(
            [
                [0.0, 1.0, 1.0, 3.0],
                [2.0, 3.0, 4.0, 0.0],
                [1.0, 3.0, 4.0, 0.0],
                [5.0, 6.0, 7.0, 0.0],
            ]
        )
        idx, alarm, better, consistent = decisions(rank, distances, delta, 1.0)
        self.assertEqual(idx.tolist(), [0, 0, 0, 0])
        self.assertEqual(alarm.tolist(), [False, True, True, True])
        self.assertEqual(better.tolist(), [False, True, True, False])
        self.assertEqual(consistent.tolist(), [False, False, True, False])

    def test_only_column_inertias_change(self):
        model, _, _, _ = example(CONFIRM.start, "irregular")
        before = json.dumps(model)
        changed = changed_columns(model, Grid(model))
        self.assertEqual(json.dumps(model), before)
        for key in model.keys() - {"sections"}:
            self.assertEqual(changed[key], model[key])
        for slot, e in Grid(model).present.items():
            s = e["sectionId"]
            scale = 0.95 if slot.kind == "column" else 1
            for field in ("a", "iy", "iz", "j"):
                ratio = changed["sections"][s][field] / model["sections"][s][field]
                self.assertAlmostEqual(ratio, scale if field in ("iy", "iz") else 1)

    @unittest.skipUnless(LIVE, "requires solve_json")
    def test_projected_live(self):
        model = json.loads(Path("sensor-example.json").read_text())
        packet = json.loads(Path("readings.json").read_text())
        with patch("sensor_eval.data", side_effect=AssertionError):
            result = match(model, packet, "projected")
        self.assertEqual(result["analyses"], 8)
        self.assertTrue(result["projected"])
        self.assertEqual(result["loads"], "separate")
        self.assertTrue(result["above_noise_screen"])
        self.assertEqual(len(result["checked"]), 3)
        for i, check in enumerate(result["checked"], 1):
            self.assertEqual(
                check["rms_mm"] <= result["noise_screen_mm"],
                i in result["consistent_checks"],
            )
        for point in packet["readings"]:
            point["xyz"][0] += 1
        mismatch = match(model, packet, "projected")
        self.assertEqual(mismatch["status"], "unexplained")
        self.assertEqual(mismatch["consistent_checks"], [])


if __name__ == "__main__":
    unittest.main()
