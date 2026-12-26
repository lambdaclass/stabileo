"""One roof brace at a time, with a fixed allowance for re-sizing each layout."""

from dataclasses import dataclass
from functools import lru_cache

import numpy as np

from .cuts import graph, subset, violations
from .mechanics import AREA, OUT, RHO, capacity
from .packing_game import Board, fixture
from .resilience import Pair
from .robust import improve

ROOF = (*range(7), *range(12, 28))
SCREENS = 4


@dataclass
class Moves:
    layouts: list
    children: list
    depth: np.ndarray


@lru_cache(maxsize=12)
def moves(edges, root, extra=2, blocked=()):
    """Each bar can be toggled once. Every reachable prefix survives the rank test."""
    if violations(edges, root):
        raise ValueError("Unstable starting topology")
    start = frozenset(root)
    ids = {start: 0}
    queue = [start]
    children = []
    rejected = set()
    for current in queue:
        options = []
        for i in ROOF:
            if i in current ^ start or (i in blocked and i not in current):
                continue
            nxt = current ^ {i}
            if len(nxt) > len(start) + extra or nxt in rejected:
                continue
            if nxt not in ids:
                if i in current and violations(edges, nxt):
                    rejected.add(nxt)
                    continue
                ids[nxt] = len(queue)
                queue.append(nxt)
            options.append(ids[nxt])
        children.append(tuple(options))
    return Moves(
        [tuple(sorted(v)) for v in queue],
        children,
        np.array([len(a ^ start) for a in queue]),
    )


class Game:
    def __init__(self, seed, split, flip=False, extra=2):
        p, x, keep = fixture(seed, split)
        self.seed = seed
        self.ground = Pair(p.b, p.d)
        if flip:
            keep = sorted(i ^ 1 if 12 <= i < 28 else i for i in keep)
            p = subset(self.ground, keep)
            x = improve(p)
        self.setup(p, x, keep, moves(tuple(graph(self.ground)), tuple(keep), extra))

    def setup(self, p, x, keep, space):
        self.p = p
        self.x = x
        self.start = p.evaluate(x)
        if not self.start.clear:
            raise ValueError("Failed initial screen")
        self.space = space
        self.offset = 2 * p.chord_count
        self.initial = np.ones(self.ground.m, dtype=int)
        self.initial[: self.offset] = x[: self.offset]
        self.initial[self.offset + np.array(keep)] = x[self.offset :]

        # Give the initial topology the same opportunity for collective sizing.
        _, root = self.resize(0)
        self.x, self.start = root
        self.initial[self.offset + np.array(keep)] = self.x[self.offset :]
        self.purchase = Board(p).purchase(self.x)

    def features(self):
        b = self.p.b
        bars = np.arange(self.ground.m - self.offset)
        baseline = np.array(self.space.layouts[0])
        peak_ratio = np.zeros(len(bars))
        peak_ratio[baseline] = self.start.ratios[:, self.offset :].max(0)
        ids = np.array(ROOF)
        geom = self.ground.lengths[self.offset + ids]
        x = self.initial[self.offset + ids]
        w = geom * RHO * AREA[x]
        info = np.r_[
            b.span / 30,
            b.depth / 5,
            b.gravity / 10,
            b.uplift / 12,
            b.travel_mm / 50,
            self.start.worst,
            x / 7,
            peak_ratio[ids],
        ]
        present = np.array([[i in k for i in ids] for k in self.space.layouts], float)
        change = present - present[0]
        nominal = -change @ w
        data = np.column_stack(
            [
                np.tile(info, (len(present), 1)),
                present,
                change,
                self.space.depth / 16,
                change.sum(1) / 3,
                nominal / 300,
            ]
        )
        return data.astype("f"), nominal

    def layout(self, i):
        return subset(self.ground, self.space.layouts[i])

    def resize(self, i):
        p = self.layout(i)
        ids = np.array(self.space.layouts[i])
        idx = self.offset + np.flatnonzero(np.isin(ids, ROOF))
        x = np.r_[self.x[: self.offset], self.initial[self.offset + ids]]
        strength = capacity(p.lengths[idx, None], np.arange(len(AREA)))
        tension = p.b.stress_mpa * 1000 * AREA
        winner = None
        for t in range(SCREENS):
            state = p.evaluate(x)
            if state.clear and (winner is None or state.kg < winner[1].kg):
                winner = (x.copy(), state)
            if t == SCREENS - 1:
                break
            axial = state.axial[:, idx]
            required = (
                (
                    (-axial.min(0)[:, None] > strength)
                    | (abs(axial).max(0)[:, None] > tension)
                )
                .sum(1)
                .clip(0, len(AREA) - 1)
            )
            if t == 0:
                x[idx] = required
            elif t == 1:
                x[idx] = np.maximum(required, x[idx])
            else:
                # Try a second initialization when the load path has changed.
                x[idx] = np.maximum(required, 2)
        return p, winner

    def enumerate(self):
        n = len(self.space.layouts)
        gains = np.full(n, -np.inf)
        purchases = np.zeros(n)
        gains[0] = purchases[0] = 0
        for i in range(1, n):
            p, winner = self.resize(i)
            if winner:
                x, state = winner
                gains[i] = self.start.kg - state.kg
                purchases[i] = self.purchase - Board(p).purchase(x)
        return gains, purchases


def paths(space, gains):
    """One passing path per reachable assignment. Only for the exhaustive audit."""
    paths = {0: (0,)}
    for i in range(len(gains)):
        if i in paths:
            for j in space.children[i]:
                if np.isfinite(gains[j]):
                    paths.setdefault(j, (*paths[i], j))
    return paths


ROOT = OUT / "rewire"
SPLITS = {
    "train": (3700000, 320),
    "validation": (3800000, 64),
    "test": (3900000, 160),
    "wide": (4000000, 64),
}


def build(job):
    split, seed, extra = job
    try:
        game = Game(seed, "test", bool(seed % 2), extra)
    except ValueError as e:
        return {"seed": seed, "unresolved": str(e)}
    gain, buy = game.enumerate()
    route = paths(game.space, gain)
    win = max(route, key=gain.__getitem__)
    x, nominal = game.features()
    edges = [(i, j) for i, c in enumerate(game.space.children) for j in c]
    np.savez_compressed(
        ROOT / split / f"{seed}.npz",
        gain=gain,
        purchase=buy,
        features=x,
        nominal=nominal,
        edges=edges,
        depth=game.space.depth,
        keep=game.space.layouts[0],
        sizes=game.x,
    )
    return {
        "seed": seed,
        "kg": game.start.kg,
        "purchase": game.purchase,
        "layouts": len(gain),
        "reachable": len(route),
        "best": float(gain[win]),
        "free_best": float(gain.max()),
        "winner": win,
        "path": route[win],
    }


if __name__ == "__main__":
    import argparse
    from concurrent.futures import ProcessPoolExecutor

    from .mechanics import save

    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument(
        "--splits", nargs="+", choices=list(SPLITS), default=list(SPLITS)
    )
    args = parser.parse_args()
    with ProcessPoolExecutor(args.workers) as pool:
        for split in args.splits:
            start, n = SPLITS[split]
            (ROOT / split).mkdir(parents=True, exist_ok=True)
            rows = []
            for r in pool.map(
                build,
                [
                    (split, s, 3 if split == "wide" else 2)
                    for s in range(start, start + n)
                ],
            ):
                rows.append(r)
                if len(rows) % 16 == 0:
                    print(
                        split,
                        len(rows),
                        sum(v.get("best", 0) > 1e-6 for v in rows),
                        sum("unresolved" in v for v in rows),
                        flush=True,
                    )
            save(ROOT / f"{split}.json", rows)
