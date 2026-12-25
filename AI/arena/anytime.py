"""Keep the best robust plan at every budget and restart from the incumbent."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from time import monotonic

import numpy as np
import torch

from .audit import restore, reverse
from .benchmark import MODES, ordered
from .game import DESIGN, END, REPAIR, Game, Position, problem, repairs
from .mechanics import OUT, evaluate, save
from .report import pack, paired
from .search import Node
from .train import load

BUDGETS = (3, 8, 16, 32)
CONTROLS = ("rule", "mass", "risk", "random", "repair", "uniform")


class Stop(Exception):
    pass


class Ledger(Game):
    """Each new geometry/size assignment spends one token, including invalid ones."""

    def __init__(self, b, d, budget):
        super().__init__(b, d)
        self.best = d
        self.kg = self.root.s.mass
        self.start = self.kg
        self.limit = budget
        self.curve = []
        self.reversals = 0
        self.improvements = []
        self.reverse_states = {d: evaluate(b, reverse(b, d))}
        if not self.reverse_states[d].clear:
            raise ValueError("Invalid reverse root")

    def play(self, p, a):
        new = a.proposal not in self.cache
        if new and self.calls == self.limit:
            raise Stop
        result = super().play(p, a)
        if new:
            if result is not None and result.s.clear and result.s.mass < self.kg:
                self.reversals += 1
                self.reverse_states[result.d] = evaluate(
                    self.b, reverse(self.b, result.d)
                )
                if self.reverse_states[result.d].clear:
                    self.kg = result.s.mass
                    self.best = result.d
                    self.improvements.append(self.calls)
            self.curve.append(1 - self.kg / self.start)
        return result

    def game(self, net):
        p = self.root
        while p is not None and p.role != END:
            node = Node(self, p, net)
            for _ in range(48):
                node.simulate(self, net)
            p = self.play(p, node.moves[int(node.visits.argmax())])

    def greedy(self, method, net, seed):
        moves = self.moves(self.root)
        order = (
            method(self, moves)
            if callable(method)
            else ordered(self, net, "rule" if method == "repair" else method, seed)
        )
        for idx in order:
            p = self.play(self.root, moves[idx])
            if method == "repair" and p is not None and not p.s.clear:
                counter = Position(REPAIR, p.d, p.s, int(p.s.peak.argmax()))
                trial = next(
                    (x for x in repairs(counter) if x.name == "violations"), None
                )
                if trial:
                    self.play(counter, trial)
            if self.best != self.root.d:
                break


def search(b, d, method, net, seed, budget):
    game = Ledger(b, d, budget)
    tree = method == "uniform" or method in MODES
    try:
        while game.calls < budget:
            game.root = Position(DESIGN, game.best, game.cache[game.best])
            if tree:
                game.game(net)
            else:
                game.greedy(method, net, seed + game.calls)
            if game.best == game.root.d:
                break
    except Stop:
        pass
    return game


def worker(job):
    method, rep, count, start = job
    torch.set_num_threads(1)
    net = None
    root = OUT / "main"
    if rep:
        key = method.removeprefix("rank-")
        net = load(root / f"{key}-{rep}" / "model.pt")
    rows = []
    for i in range(start, start + count):
        b, d, _ = problem(i, "test")
        d = restore(b, d)
        if d is None:
            raise ValueError(f"No bidirectional root for {i}")
        begin = monotonic()
        game = search(b, d, method, net, i, max(BUDGETS))
        rows.append(
            {
                "id": i,
                "savings": [game.curve[min(n, game.calls) - 1] for n in BUDGETS],
                "calls": game.calls,
                "extra": game.reversals,
                "elapsed": monotonic() - begin,
                "improvements": game.improvements,
            }
        )
    save(root / "anytime" / f"{method}-{rep}.json", rows)
    return method


def report(methods, start, count):
    root = OUT / "main/anytime"
    results = {}
    by_method = {}
    for m in methods:
        records = [
            json.loads((root / f"{m}-{rep}.json").read_text()) for rep in methods[m]
        ]
        for trials in records:
            if [r["id"] for r in trials] != list(range(start, start + count)):
                raise ValueError("Unpaired briefs")
        grouped = np.array([[r["savings"] for r in trials] for trials in records])
        by_method[m] = grouped.mean(0)
        results[m] = {"saved": pack(grouped.mean((0, 1)))}
        for k in ("calls", "extra", "elapsed"):
            results[m][k] = round(
                float(np.mean([r[k] for trials in records for r in trials])), 6
            )
    contrasts = {
        m: [
            paired(x - y)
            for x, y in zip(by_method["jepa"].T, by_method[m].T, strict=True)
        ]
        for m in methods
        if m != "jepa"
    }
    save(
        OUT / "anytime.json",
        {
            "start": start,
            "count": count,
            "budgets": BUDGETS,
            "results": results,
            "jepa_minus": contrasts,
        },
    )
    print(json.dumps(results, indent=1))


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--workers", type=int, default=2)
    p.add_argument("--count", type=int, default=192)
    p.add_argument("--start", type=int, default=940000)
    args = p.parse_args()
    methods = {m: [0] for m in CONTROLS}
    for m in MODES:
        methods[m] = [1, 2, 3]
        methods["rank-" + m] = [1, 2, 3]
    tasks = [
        (method, rep, args.count, args.start)
        for method in methods
        for rep in methods[method]
    ]
    with ProcessPoolExecutor(args.workers) as pool:
        for m in pool.map(worker, tasks):
            print(m, flush=True)
    report(methods, args.start, args.count)
