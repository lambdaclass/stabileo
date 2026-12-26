"""Graph search with one charged sizing attempt per newly exposed roof topology."""

import json
from dataclasses import dataclass

import numpy as np

from .rewire import ROOF, ROOT


@dataclass
class View:
    x: np.ndarray
    children: list
    depth: np.ndarray
    nominal: np.ndarray

    def onward(self, values):
        """Best possible descendant by a graph-only priority."""
        best = values.copy()
        for i in reversed(range(len(best))):
            for j in self.children[i]:
                best[i] = max(best[i], best[j])
        return best

    def orientation(self):
        # Prefer a path toward reversing every diagonal. Fall back to other deep branches.
        flip = self.onward((self.depth == 16).astype(float))
        return flip * 3 + self.depth / 16 + self.nominal / 3000


@dataclass
class Table:
    seed: int
    view: View
    gain: np.ndarray
    purchase: np.ndarray


def load(split, seed):
    with np.load(ROOT / split / f"{seed}.npz", allow_pickle=False) as data:
        x = data["features"]
        children = [[] for _ in x]
        for i, j in data["edges"].tolist():
            children[i].append(j)
        view = View(x, children, data["depth"], data["nominal"])
        return Table(seed, view, data["gain"], data["purchase"])


def dataset(split):
    rows = json.loads((ROOT / f"{split}.json").read_text())
    if any("unresolved" in r for r in rows):
        raise ValueError("Inspect unresolved starting layouts")
    return [load(split, r["seed"]) for r in rows]


@dataclass
class Trace:
    ids: list
    parent: dict
    visits: np.ndarray | None
    earned: np.ndarray | None

    def path(self, i):
        route = [i]
        while i:
            i = self.parent[i]
            route.append(i)
        return route[::-1]


def heavy_priority(game, space, view):
    """Try the interior diagonal at the heavy end first, then work across the roof."""
    root = space.layouts[0]
    (left,) = set(root) & {12, 13}
    (right,) = set(root) & {14, 15}
    from_right = game.initial[game.offset + right] > game.initial[game.offset + left]
    # Order from the nearer end to the other side. Within each end, take
    # the interior diagonal first. Prefer removing a redundant member to
    # carrying a third extra brace.
    position = [*range(7), 0, 0, 6, 6, *[j + 0.5 for j in range(6) for _ in range(2)]]
    weight = {
        i: (v if from_right else 6 - v) for i, v in zip(ROOF, position, strict=True)
    }
    priority = []
    for layout in space.layouts:
        changed = set(layout) ^ set(root)
        near = sum(weight[i] for i in changed)
        bonus = (
            int((27 if 27 not in root else 26) in changed)
            if from_right
            else int((17 if 17 not in root else 16) in changed)
        )
        priority.append(
            1000 * len(changed) - 150 * (len(layout) - len(root)) + near + bonus
        )
    hint = view.onward((view.depth == 16).astype(float))
    return 1e5 * hint + np.array(priority)


def best_first(view, ask, priority, limit):
    frontier = {j: 0 for j in view.children[0]}
    checked = {}
    ids = []
    while frontier and len(ids) < limit:
        i = max(frontier, key=priority.__getitem__)
        checked[i] = frontier.pop(i)
        ids.append(i)
        if np.isfinite(ask(i)):
            for j in view.children[i]:
                if j not in checked:
                    frontier.setdefault(j, i)
    return Trace(ids, checked, None, None)


def puct(view, ask, logits, value, limit, rng=None):
    """Open only verified prefixes. A transposition belongs to its first checked path."""
    n = len(view.x)
    prior = {}
    visits = np.zeros(n, int)
    total = np.zeros(n)
    earned = np.zeros(n)
    closed = set()
    parent = {}
    ids = []

    def descend(i):
        options = view.children[i]
        if not options:
            closed.add(i)
            return None
        if i not in prior:
            scores = logits[list(options)]
            e = np.exp(scores - scores.max())
            p = e / e.sum()
            if rng is not None:
                p = 0.72 * p + 0.28 * rng.dirichlet(np.full(len(p), 0.5))
            prior[i] = dict(zip(options, p, strict=True))
        weight = 1.5 * np.sqrt(1 + visits[i])

        def priority(j):
            return (value[j] + total[j] + weight * prior[i][j]) / (1 + visits[j])

        while True:
            active = [j for j in options if j not in closed and parent.get(j, i) == i]
            if not active:
                closed.add(i)
                return None
            child = max(active, key=priority)
            if child not in parent:
                parent[child] = i
                return child
            result = descend(child)
            if result is not None:
                return result

    for _ in range(limit):
        i = descend(0)
        if i is None:
            break
        ids.append(i)
        gain = ask(i)
        if not np.isfinite(gain):
            closed.add(i)
            result = 0
        else:
            result = max(gain / 200, value[i] if view.children[i] else 0)
        observed = max(gain / 200, 0)
        while True:
            visits[i] += 1
            total[i] += result
            earned[i] = max(earned[i], observed)
            if not i:
                break
            i = parent[i]
    return Trace(ids, parent, visits, earned)


def targets(view, trace):
    """Normalize visits only over children reached through this parent."""
    records = []
    for i in [0, *trace.ids]:
        children = [j for j in view.children[i] if trace.parent.get(j, i) == i]
        visits = trace.visits[children]
        if len(children) > 1 and visits.sum():
            records.append((children, visits / visits.sum()))
    return records
