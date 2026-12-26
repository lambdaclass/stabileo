"""Clearance, restraint, live accounting and route certification regressions."""

import json
import unittest
from itertools import pairwise

import numpy as np
import torch

from .cuts import violations
from .mechanics import REFERENCE
from .opening_example import compare
from .opening_figure import render
from .opening_model import loss
from .opening_search import certify, evaluate
from .openings import apertures, edges, fixture, intersections
from .rewire import Moves


class OpeningTests(unittest.TestCase):
    def test_apertures(self):
        for k in range(6):
            for direction in (0, 1):
                bar = 16 + 2 * k + direction
                self.assertEqual(
                    intersections(apertures(k, direction, "service")), (bar,)
                )
                self.assertEqual(
                    set(intersections(apertures(k, direction, "paired"))),
                    {bar, 16 + 2 * ((k + 3) % 6) + direction},
                )
                self.assertEqual(
                    set(intersections(apertures(k, direction, "skylight"))),
                    {bar, bar ^ 1},
                )

    def test_release(self):
        a, b = (
            fixture(split, 4500086, "skylight") for split in ("released", "restored")
        )
        self.assertEqual(a.ground.d, b.ground.d)
        np.testing.assert_allclose(a.ground.external, b.ground.external)
        self.assertEqual(set(a.ground.free) - set(b.ground.free), {3 * a.released + 1})
        self.assertFalse(a.p.model(a.x, 0)["supports"][a.released + 1]["ry"])
        self.assertTrue(b.p.model(b.x, 0)["supports"][a.released + 1]["ry"])
        for game in (a, b):
            graph = edges(game.ground)
            for i, layout in enumerate(game.space.layouts):
                self.assertFalse(violations(graph, layout))
                self.assertEqual(game.goal[i], set(layout).isdisjoint(game.blocked))
                for j in game.space.children[i]:
                    change = set(game.space.layouts[j]) - set(layout)
                    self.assertTrue(change.isdisjoint(game.blocked))

    def test_endpoint_needs_complete_chain(self):
        space = Moves([], [(1, 2), (3,), (3,), ()], np.array([0, 1, 1, 2]))
        goal = np.array([False, False, False, True])
        values = np.array([0, -np.inf, -45, -20])
        self.assertFalse(certify(space, goal, values, [3, 1]))
        self.assertEqual(certify(space, goal, values, [3, 1], True), {3: (1, [3])})
        self.assertEqual(certify(space, goal, values, [3, 1, 2]), {3: (3, [0, 2, 3])})
        with self.assertRaises(ValueError):
            certify(space, goal, values, [3, 3])

    def test_failed_training_batch(self):
        predicted = torch.zeros((3, 2), requires_grad=True)
        error = loss(predicted, torch.full((3,), -torch.inf))
        self.assertTrue(torch.isfinite(error))
        error.backward()
        self.assertTrue(torch.all(predicted.grad[:, 1] == 0))

    def test_budget(self):
        game = fixture("released", 4500086, "skylight")
        for method in ("heavy", "nominal", "nominal_back", "nominal_direct"):
            seen, valid = evaluate(game, method, lambda _: -np.inf, 3)
            self.assertEqual(len(seen), 3)
            self.assertFalse(valid)

    def test_live_case(self):
        data = json.loads((REFERENCE / "opening-example.json").read_text())
        result = compare(data["seed"], data["kind"], data["method"], data["budget"])
        for name in ("released", "restored"):
            current = result[name]
            self.assertTrue(current["found"])
            self.assertEqual(current["queries"], data[name]["queries"])
            self.assertEqual(current["sticks"], data[name]["sticks"])
            self.assertAlmostEqual(current["kg"], data[name]["kg"])
            self.assertAlmostEqual(current["stock_kg"], data[name]["stock_kg"])
            self.assertEqual(current["screens"], len(current["queries"]) * 4)
            for a, b in pairwise(current["path"]):
                self.assertEqual(len(set(a["roof"]) ^ set(b["roof"])), 1)
                self.assertLessEqual(b["peak"], 1)
            self.assertTrue(
                set(map(int, current["path"][-1]["roof"])).isdisjoint(result["blocked"])
            )
        self.assertGreater(result["released"]["kg"], result["restored"]["kg"])
        self.assertLess(result["released"]["stock_kg"], result["restored"]["stock_kg"])
        self.assertEqual(render(result), (REFERENCE / "opening.svg").read_text())
