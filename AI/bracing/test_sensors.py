"""End-to-end checks for the four-corner inverse experiment."""

import copy
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
import torch
from generate import invoke
from load_cases import load_case
from load_fit import METHODS, residual
from member_cases import records
from member_data import example, solve_variants
from member_grid import Grid
from sensor_data import data, roof_indices, sensor_context
from sensor_eval import calibrate, combine, gate, queries, rank_matrix, screened
from sensor_model import MODES, SensorModel, objective, scores
from sensor_review import match, read_packet, template

LIVE = "--live" in sys.argv
if LIVE:
    sys.argv.remove("--live")


class RoofTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.x, cls.library, cls.truth, cls.seeds = data("validation")
        cls.obs, cls.ref = next(records("validation"))
        cls.model = json.loads(Path("sensor-example.json").read_text())
        cls.packet = json.loads(Path("readings.json").read_text())

    def test_candidate_library_is_separate(self):
        self.assertEqual(
            set(self.x),
            {"baseline", "context", "edges", "motion", "proxies", "position", "valid"},
        )
        self.assertEqual(self.seeds[0], self.ref.seed)
        base, coords = sensor_context(self.obs)
        np.testing.assert_allclose(base, self.x["baseline"][0])
        n = len(coords)
        np.testing.assert_allclose(coords, self.x["position"][0, :n])
        ids, indices = roof_indices(self.obs.grid)
        self.assertEqual(len(set(ids)), 4)
        future = self.ref.future[:, indices].reshape(n, 12) * 1000
        np.testing.assert_allclose(future - base, self.library[0, :n], atol=1e-6)
        delta, control = queries(self.x, self.library, self.truth, self.seeds, "exact")
        self.assertEqual(int(control.count_nonzero()), 0)
        torch.testing.assert_close(delta[0], self.library[0, self.ref.removed])

    def test_input_order_and_validation(self):
        grid = Grid(self.model)
        reference = read_packet(self.packet, grid)
        packet = copy.deepcopy(self.packet)
        packet["readings"].reverse()
        np.testing.assert_array_equal(read_packet(packet, grid)[0], reference[0])
        for bad in (
            {"unit": "m"},
            {"noise_mm": True},
            {"readings": None},
            {"readings": [{}]},
            {"readings": [{"node": 1, "xyz": [0, False, 0]}]},
            {"noise_mm": -1},
            {"noise_mm": float("nan")},
            {"readings": packet["readings"][:3]},
            {"readings": packet["readings"][:1] * 4},
        ):
            with self.assertRaises(ValueError):
                read_packet({**packet, **bad}, grid)
        packet["readings"][0]["xyz"][2] = float("inf")
        with self.assertRaises(ValueError):
            read_packet(packet, grid)

    def test_training_and_padding(self):
        batch = {k: v[:6] for k, v in self.x.items()}
        delta = self.library[:6, 0]
        for mode in MODES:
            model = SensorModel(mode)
            target = (
                copy.deepcopy(model.sensor).requires_grad_(False)
                if mode == "jepa"
                else None
            )
            loss = objective(model, target, batch, self.library[:6])
            self.assertTrue(torch.isfinite(loss))
            loss.backward()
            self.assertTrue(torch.isfinite(model.state[0].weight.grad).all())
            if target is not None:
                self.assertTrue(all(p.grad is None for p in target.parameters()))
            score = scores([model.eval()], batch, delta)
            self.assertTrue(torch.isneginf(score[~batch["valid"]]).all())
            ranks = rank_matrix(score, batch)
            for weight in [0.0, 0.5, 1.0]:
                combined = combine(
                    {"pattern": ranks, "current": ranks}, "current", weight
                )
                self.assertTrue(
                    torch.equal(combined[batch["valid"]], ranks[batch["valid"]])
                )

    def test_tie_break_cannot_override_pattern_rank(self):
        prior = torch.arange(1064)[None]
        sensor = prior.flip(1)
        sensor[0, 1], sensor[0, -1] = 0, 1062
        order = combine({"pattern": prior, "sensor": sensor}, "sensor", 1.0)
        torch.testing.assert_close(order, prior)

    def test_screen_and_no_improvement(self):
        _, control = queries(self.x, self.library, self.truth, self.seeds, "low")
        ratios = gate(control, 0.01)
        self.assertLessEqual(int((ratios > calibrate(ratios)).sum()), len(ratios) // 20)
        delta = torch.tensor([[1.0], [1.0], [2.0], [2.0]])
        distances = torch.tensor([[0.0], [2.0], [4.0], [1.0]])
        result = screened(
            torch.zeros(4, 1), torch.zeros(4), distances, delta, delta, 1.0
        )
        self.assertEqual(
            result,
            {
                "alarms": 2,
                "null_alarms": 2,
                "returned": 1,
                "consistent": 1,
                "correct_consistent": 1,
                "correct_alarms": 1,
            },
        )

    def test_templates_match_generator(self):
        model, slots, _, members = example(34009, "irregular")
        grid = Grid(model)
        for slot, member in zip(slots, members, strict=True):
            self.assertEqual(template(grid, slot, member["id"]), member)
        next(e for s, e in grid.present.items() if s.axis == slots[0].axis)[
            "sectionId"
        ] += 1
        with self.assertRaises(ValueError):
            template(grid, slots[0], 1234)

    def test_nonnegative_load_projection(self):
        h = torch.tensor([[1.0, 0.0], [0.0, 0.0], [1.0, 0.0], [1.0, 2.0]])
        v = torch.tensor([[0.0, 1.0], [0.0, 1.0], [1.0, 0.0], [3.0, 1.0]])
        m = torch.tensor([[3.0, -4.0], [2.0, 1.0], [2.0, 1.0], [5.0, 5.0]])
        result = residual(m, h + v, "separate", h)
        torch.testing.assert_close(
            result, torch.tensor([[0.0, -4.0], [2.0, 0.0], [0.0, 1.0], [0.0, 0.0]])
        )
        torch.testing.assert_close(residual(2 * m, m), torch.zeros_like(m))
        torch.testing.assert_close(residual(-m, m), -m)
        with self.assertRaises(ValueError):
            residual(m, m, "separate")

    @unittest.skipUnless(LIVE, "requires solve_json")
    def test_live_checks(self):
        original = copy.deepcopy(self.model)
        for method in METHODS:
            sizes = []

            def traced(mode, payload, sizes=sizes):
                self.assertEqual(mode, "--3d-batch")
                sizes.append(len(payload["additions"]))
                return invoke(mode, payload)

            with (
                patch("member_data.invoke", traced),
                patch("sensor_review.invoke", traced),
            ):
                result = match(self.model, self.packet, method)
            self.assertEqual(sizes, [1, 1, 3, 3] if method == "separate" else [1, 3])
            self.assertEqual(sum(sizes), result["analyses"])
            self.assertEqual(self.model, original)
            self.assertTrue(result["above_noise_screen"])
            best = result["checked"][result["best_check"] - 1]
            # The two-factor shortlist can miss the omission. Compare against
            # direct Rust evaluation of the actual candidates in each run.
            model, slots, _, adds = example(34009, "irregular")
            grid = Grid(model)
            options = {
                grid.endpoints(slot): e for slot, e in zip(slots, adds, strict=True)
            }
            trial = [options[c["endpoints"]] for c in result["checked"]]
            _, idx = roof_indices(grid)

            def motion(m, trial=trial, idx=idx):
                u = solve_variants(m, trial)[0]
                return torch.from_numpy(u[1:, idx].reshape(-1, 12) * 1000)

            expected = motion(model)
            wind = (
                motion(load_case(model, "horizontal")) if method == "separate" else None
            )
            packet = torch.from_numpy(read_packet(self.packet, grid)[0])
            errors = residual(packet, expected, method, wind)
            np.testing.assert_allclose(
                [c["rms_mm"] for c in result["checked"]], gate(errors, 0), rtol=1e-6
            )
            self.assertEqual(result["best_check"], int(gate(errors, 0).argmin()) + 1)
            self.assertLess(best["rms_mm"], result["observed_rms_mm"])
            self.assertTrue(best["warnings"])

    @unittest.skipUnless(LIVE, "requires solve_json")
    def test_control_skips_additions(self):
        motion, _ = solve_variants(self.model, [])
        ids, indices = roof_indices(Grid(self.model))
        packet = {
            "unit": "mm",
            "noise_mm": 0.01,
            "readings": [
                {"node": i, "xyz": (v * 1000).tolist()}
                for i, v in zip(ids, motion[0, indices], strict=True)
            ],
        }
        with patch("sensor_review.invoke", side_effect=AssertionError):
            result = match(self.model, packet)
        self.assertFalse(result["above_noise_screen"])
        self.assertIsNone(result["best_check"])
        self.assertEqual(result["analyses"], 1)

    @unittest.skipUnless(LIVE, "requires solve_json")
    def test_linear_combination_against_rust(self):
        model, _, idx, adds = example(40000, "irregular")
        wind = load_case(model, "horizontal")
        shifted = copy.deepcopy(model)
        for item in shifted["loads"]:
            for key in ("fx", "fy"):
                item["data"][key] *= 1.10
            item["data"]["fz"] *= 0.95
        nominal, h, direct = (
            solve_variants(m, [adds[idx]])[0] for m in (model, wind, shifted)
        )
        np.testing.assert_allclose(
            direct, 1.10 * h + 0.95 * (nominal - h), rtol=1e-6, atol=1e-10
        )


if __name__ == "__main__":
    unittest.main()
