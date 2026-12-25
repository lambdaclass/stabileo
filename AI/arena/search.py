"""Minimax PUCT with a shared policy, signed selection and exact terminal play."""

import numpy as np

from .game import ATTACK, END, Game
from .network import Example, encode


class Node:
    def __init__(self, game, p, net, noise=None):
        self.p = p
        self.moves = game.moves(p)
        self.obs = encode(game, p, self.moves)
        n = len(self.moves)
        self.prior, self.estimate = (
            net.infer(self.obs)
            if net is not None
            else (np.full(n, 1 / n), game.value(p))
        )
        if noise is not None:
            self.prior = 0.75 * self.prior + 0.25 * noise.dirichlet(np.full(n, 0.3))
        self.q = np.zeros(n)
        self.visits = np.zeros(n, dtype=int)
        self.children = {}

    def select(self):
        sign = -1 if self.p.role == ATTACK else 1
        bonus = 1.6 * self.prior * np.sqrt(1 + self.visits.sum()) / (1 + self.visits)
        q = np.where(self.visits > 0, self.q, self.estimate)
        return int(np.argmax(sign * q + bonus))

    def simulate(self, game, net):
        idx = self.select()
        if idx not in self.children:
            next_p = game.play(self.p, self.moves[idx])
            if next_p is None or next_p.role == END:
                self.children[idx] = game.value(next_p)
            else:
                self.children[idx] = Node(game, next_p, net)
            child = self.children[idx]
            result = child.estimate if isinstance(child, Node) else child
        else:
            child = self.children[idx]
            result = child.simulate(game, net) if isinstance(child, Node) else child
        self.visits[idx] += 1
        self.q[idx] += (result - self.q[idx]) / self.visits[idx]
        return result


def episode(b, d, net, simulations, rng=None):
    """Re-search at each actual turn. All targets come from the played game."""
    if simulations < 1:
        raise ValueError("At least one simulation per turn")
    game = Game(b, d)
    p = game.root
    path = []
    examples = []
    while p is not None and p.role != END:
        root = Node(game, p, net, rng)
        for _ in range(simulations):
            root.simulate(game, net)
        visits = root.visits / simulations
        choice = (
            int(rng.choice(len(visits), p=visits))
            if rng is not None
            else int(visits.argmax())
        )
        action = root.moves[choice]
        path.append(action.name)
        p = game.play(p, action)
        if p is None:
            view = None
            outcome = (0, 2)
        else:
            view = encode(game, p, [])
            outcome = (5 * (1 - p.s.mass / game.root.s.mass), min(p.peak(), 3) - 1)
        examples.append(Example(root.obs, visits, choice, view, outcome, 0.0))
    reward = game.value(p)
    for e in examples:
        e.value = reward
    return game, p, path, examples


def summary(game, p, path):
    start = game.root.s.mass
    saved = (start - p.s.mass) / start if game.verified(p) else 0.0
    return {
        "path": path,
        "calls": game.calls,
        "saved": saved,
        "utility": game.value(p),
        "passed": p is not None and p.s.clear,
        "miss": p is not None and p.peak() <= 1 < p.s.worst,
        "start_kg": start,
        "proposed_kg": p.s.mass if p else None,
        "worst": p.s.worst if p else None,
    }
