"""Test legal transitions, cost barriers and hidden-answer isolation."""

import json
import unittest
from itertools import pairwise

import numpy as np

from .cuts import graph, violations
from .mechanics import REFERENCE
from .rewire import Game, moves
from .rewire_eval import barrier
from .rewire_example import search
from .rewire_search import View, best_first, puct


class RewireTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.game = Game(3900052, "test")
        s = cls.game.space
        x, nominal = cls.game.features()
        cls.view = View(x, s.children, s.depth, nominal)

    def test_valid_transitions(self):
        s = self.game.space
        edges = tuple(graph(self.game.ground))
        self.assertEqual(len(s.layouts), 369)
        self.assertEqual(len(moves(edges, s.layouts[0], 3).layouts), 2253)
        for i, k in enumerate(s.layouts):
            self.assertFalse(violations(edges, k))
            for j in s.children[i]:
                self.assertEqual(len(set(k) ^ set(s.layouts[j])), 1)
                self.assertEqual(s.depth[j], s.depth[i] + 1)
        self.assertTrue(
            all(len(s.layouts[j]) == 28 for i in s.children[0] for j in s.children[i])
        )

    def test_solver_budget(self):
        view = self.view
        priority = view.orientation()
        labels = np.zeros(len(view.x))
        labels[1:4] = -np.inf
        for plan in (
            lambda f: best_first(view, f, priority, 32),
            lambda f: puct(view, f, priority, np.zeros_like(priority), 32),
        ):
            seen = []

            def ask(i, seen=seen):
                self.assertNotIn(i, seen)
                seen.append(i)
                return labels[i]

            t = plan(ask)
            self.assertEqual(len(seen), 32)
            self.assertEqual(seen, t.ids)
            self.assertTrue(np.any(~np.isfinite(labels[seen])))
            for j in seen:
                self.assertTrue(np.isfinite(labels[t.parent[j]]))
                self.assertIn(j, view.children[t.parent[j]])
            changed = np.full(len(labels), 400.0)
            changed[seen] = labels[seen]
            self.assertEqual(plan(changed.__getitem__).ids, seen)

    def test_minimum_barrier(self):
        v = View(None, [[1, 2], [3], [3], [4], []], None, None)
        self.assertEqual(barrier(v, np.array([0, -10, -5, -7, 15.0]))[-1], 7)
        self.assertEqual(barrier(v, np.array([0, -10, -np.inf, -7, 15.0]))[-1], 10)
        self.assertFalse(
            np.isfinite(barrier(v, np.array([0, -10, -5, -np.inf, 15.0]))[-1])
        )

    def test_live_and_direct(self):
        route = search(self.game, 32)
        direct = search(self.game, 1, "direct")
        self.assertEqual(len(route["queries"]), 32)
        self.assertEqual(route["screens"], 128)
        self.assertEqual(direct["screens"], 4)
        self.assertNotIn("route", direct)
        self.assertEqual(len(route["route"]), 17)
        self.assertEqual(route["route"][-1], direct["alternatives"][-1])
        self.assertLess(route["route"][-1]["kg"], self.game.start.kg)
        for a, b in pairwise(route["route"]):
            self.assertIn(b["index"], self.view.children[a["index"]])
            self.assertIn(b["index"], route["queries"])

    def test_frozen_route(self):
        data = json.loads((REFERENCE / "rewire-example.json").read_text())
        steps = data["steps"]
        self.assertEqual(self.game.seed, data["seed"])
        for a, b in pairwise(steps):
            self.assertIn(b["index"], self.view.children[a["index"]])
            _, (_x, state) = self.game.resize(b["index"])
            self.assertAlmostEqual(state.kg, b["kg"])
            self.assertAlmostEqual(state.worst, b["peak"])
            self.assertTrue(state.clear)
        self.assertEqual(
            next(i for i, r in enumerate(steps) if r["kg"] < steps[0]["kg"]), 13
        )
