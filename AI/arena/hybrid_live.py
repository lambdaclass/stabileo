"""Sparse search over 24 edits. No exhaustive table or combined labels at inference."""

import argparse
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache

import numpy as np
import torch

from .hybrid_audit import audit, summarize
from .hybrid_data import ROOT, prepare, project, select
from .hybrid_model import SEEDS, Hybrid
from .hybrid_search import scores
from .mechanics import OUT, save
from .packing_game import Board, fixture
from .report import pack, paired

BUDGETS = (4, 8, 16, 32)
METHODS = ("physics", "direct", "jepa", "shuffled")


@lru_cache(maxsize=4)
def networks(mode):
    models = []
    if mode != "physics":
        for seed in SEEDS:
            net = Hybrid()
            net.load_state_dict(
                torch.load(
                    ROOT / f"{mode}-{seed}" / "model.pt",
                    map_location="cpu",
                    weights_only=True,
                )
            )
            models.append(net.eval())
    return models


class World:
    def __init__(self, board, start, edits):
        self.board = board
        self.start = start
        self.n = len(edits)
        basis, self.points, feat = prepare(board, start, edits)
        self.diff = basis[1:] - start.x
        self.features = torch.tensor(feat)[None]
        active = np.vstack([np.zeros(self.n), np.eye(self.n)])
        self.reference = torch.tensor(
            project(self.points, active), dtype=torch.float32
        )[None]

    def sizes(self, i):
        return self.start.x + ((i >> np.arange(self.n)) & 1) @ self.diff

    def predict(self, ids, mode):
        active = (np.asarray(ids)[:, None] >> np.arange(self.n)) & 1
        prior = torch.tensor(project(self.points, active), dtype=torch.float32)[None]
        result = prior
        if mode != "physics":
            flags = torch.tensor(active, dtype=torch.float32)
            result = torch.stack(
                [
                    net.forecast(self.features, prior, flags, basis=self.reference)
                    for net in networks(mode)
                ]
            ).mean(0)
        gain = np.array(
            [
                self.start.kg - self.board.purchase(x)
                for x in self.start.x + active @ self.diff
            ]
        )
        return gain, result[0].amax(1).numpy()

    def check(self, i):
        plan = self.board.solve(self.sizes(i))
        return max(0, self.start.kg - plan.kg) if plan.clear else 0


def explore(world, mode, use_tree, limit, *, switch=False, history=()):
    """Expand a subset once. Multiple edit orders can reach the same subset."""
    candidates = {}
    policy = {}
    branches = {}
    visits = {}
    total = {}
    parent = {}
    singles = [1 << i for i in range(world.n)]
    # Isolated responses are already available from the common preparation.
    incumbent = max([0, *singles], key=world.check)
    best = world.check(incumbent)
    route = list(history)
    seen = {r[0] for r in history}
    offset = history[-1][3] if history else 0
    if history:
        _, incumbent, best, _ = history[-1]
    stalled = 0

    def expand(i):
        children = [i | b for b in singles if not i & b]
        new = [v for v in children if v not in candidates]
        if new:
            gain, peak = world.predict(new, mode)
            # A common temperature gives each method the same margin penalty.
            candidates.update(zip(new, scores(gain, peak, 0.001), strict=True))
        branches[i] = children
        visits[i] = 0
        total[i] = 0.0
        if children:
            logits = np.array([candidates[v] for v in children]) / 60
            weights = np.exp(logits - logits.max())
            policy[i] = dict(zip(children, weights / weights.sum(), strict=True))

    expand(0)
    for i in singles:
        parent[i] = 0
    # Expand one single at a time, for free, including all 24 if necessary.
    closed = set()

    def pick(i):
        children = branches[i]
        while True:
            choices = [j for j in children if j not in closed and parent.get(j, i) == i]
            if not choices:
                closed.add(i)
                return None

            def value(j):
                q = (total.get(j, 0) + candidates[j]) / (visits.get(j, 0) + 1)
                return q + 180 * policy[i][j] * np.sqrt(1 + visits[i]) / (
                    1 + visits.get(j, 0)
                )

            j = max(choices, key=value)
            if j not in branches:
                return j, i
            child = pick(j)
            if child is not None:
                return child

    while len(route) < limit:
        if use_tree:
            choice = pick(0)
            if choice is None:
                break
            i, source = choice
            parent[i] = source
        else:
            frontier = [v for v in candidates if v not in branches]
            if not frontier:
                break
            i = max(frontier, key=candidates.get)
        if i.bit_count() > 1:
            reward = world.check(i)
            if reward > best + 1e-6:
                stalled = 0
                best, incumbent = reward, i
            else:
                stalled += 1
            if use_tree:
                j = parent[i]
                while True:
                    visits[j] += 1
                    total[j] += reward
                    if not j:
                        break
                    j = parent[j]
            if i not in seen:
                route.append((i, incumbent, best, offset + len(candidates)))
                seen.add(i)
            if switch and stalled == 4 and len(route) < limit:
                return explore(world, mode, True, limit, history=route)
            if len(route) == limit:
                break
        expand(i)
    return route


def play(seed):
    torch.set_num_threads(1)
    p, x, keep = fixture(seed, "test")
    board = Board(p)
    start = board.solve(x)
    if not start.clear:
        raise ValueError("Invalid root")
    edits = select(board, start, 24)
    world = World(board, start, edits)
    row = {
        "seed": seed,
        "start": start.kg,
        "preparation": board.solved,
        "keep": keep,
        "actions": [[e.group, e.grade] for e in edits],
        "methods": {},
    }
    # Deterministic solver calls may be cached across runs, but are charged
    # separately to every method. Each new search has an empty forecast cache.
    for mode in METHODS:
        for use_tree in (False, True):
            key = mode + ("-tree" if use_tree else "-best")
            route = explore(world, mode, use_tree, BUDGETS[-1])
            if len({i[0] for i in route}) != BUDGETS[-1]:
                raise ValueError("Repeated or incomplete query")
            row["methods"][key] = route
    save(ROOT / "live" / f"{seed}.json", row)
    return row


def audit_live(seed):
    import json

    r = json.loads((ROOT / "live" / f"{seed}.json").read_text())
    p, x, keep = fixture(seed, "test")
    b = Board(p)
    np.testing.assert_array_equal(keep, r["keep"])
    edits = select(b, b.solve(x), 24)
    np.testing.assert_array_equal([[e.group, e.grade] for e in edits], r["actions"])
    winners = {a[k - 1][1]: a[k - 1][2] for a in r["methods"].values() for k in BUDGETS}
    return [
        audit(
            p,
            b.apply(x, *[e for j, e in enumerate(edits) if i & (1 << j)]),
            r["start"] - saving,
        )
        for i, saving in winners.items()
    ]


def report(rows):
    out = {
        "start": rows[0]["seed"],
        "count": len(rows),
        "budgets": BUDGETS,
        "preparation": sum(r["preparation"] for r in rows),
        "methods": {},
    }
    gains = {}
    for mode in rows[0]["methods"]:
        data = np.array([[r["methods"][mode][k - 1] for k in BUDGETS] for r in rows])
        gains[mode] = data[:, :, 2]
        out["methods"][mode] = {
            "kg": pack(gains[mode].mean(0)),
            "forecast_count": pack(data[:, :, 3].mean(0)),
        }
    for key in METHODS:
        d = gains[key + "-tree"] - gains[key + "-best"]
        out[key + "_tree_minus_best"] = [paired(v) for v in d.T]
        out[key + "_wins_ties_losses"] = [
            int((d[:, -1] > 1e-6).sum()),
            int((abs(d[:, -1]) <= 1e-6).sum()),
            int((d[:, -1] < -1e-6).sum()),
        ]
    out["jepa_minus_physics"] = [
        paired(v) for v in (gains["jepa-best"] - gains["physics-best"]).T
    ]
    return out


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--audit", action="store_true")
    args = parser.parse_args()
    rows = []
    with ProcessPoolExecutor(args.workers) as pool:
        for i, r in enumerate(
            pool.map(audit_live if args.audit else play, range(3400000, 3400064)), 1
        ):
            if args.audit:
                rows.extend(r)
            else:
                rows.append(r)
            if i % 8 == 0:
                print(i, len(rows), flush=True)
    result = summarize(rows) if args.audit else report(rows)
    save(OUT / ("hybrid-live-audit.json" if args.audit else "hybrid-live.json"), result)
    print(result)
