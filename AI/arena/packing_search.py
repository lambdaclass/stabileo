"""Two-ply PUCT, with transpositions and an exact worst-incident opponent."""

import json
from dataclasses import dataclass

import numpy as np

from .packing_data import ROOT


@dataclass
class Position:
    seed: int
    singles: np.ndarray
    ends: np.ndarray
    features: np.ndarray
    gain: np.ndarray
    peak: np.ndarray
    base: float

    @classmethod
    def load(cls, split, row):
        with np.load(ROOT / split / f"{row['seed']}.npz", allow_pickle=False) as data:
            pairs = data["pairs"]
            edges = pairs[:, :2].astype(int)
            x = data["singles"]
            gain = pairs[:, 2]
            # The change in each partner’s demand is measured under the other
            # edit in isolation. No terminal response enters these features.
            features = np.column_stack(
                [
                    gain / 250,
                    pairs[:, 3],
                    np.minimum(pairs[:, 4], pairs[:, 5]),
                    np.maximum(pairs[:, 4], pairs[:, 5]),
                    pairs[:, 6:8],
                ]
            ).astype(np.float32)
            return cls(row["seed"], x, edges, features, gain, data["peak"], row["base"])

    def answer(self, k):
        return float(self.gain[k] if self.peak[k] <= 1 else 0)


def dataset(split):
    manifest = json.loads((ROOT / f"{split}.json").read_text())
    return [Position.load(split, row) for row in manifest if "unresolved" not in row]


def heuristic(p, limit):
    # All methods have the same table of single-edit responses.
    ratio = p.singles[p.ends, 11].max(1)
    return np.lexsort((ratio, -p.gain, np.maximum(0, ratio - limit)))


def scores(p, indices):
    return np.maximum.accumulate([p.answer(i) for i in indices])


def softmax(a):
    w = np.exp(a - a.max())
    return w / w.sum()


def tree(p, outputs, budget, rng=None):
    """Select a first unit, then a compatible second one. Back up guaranteed saving.

    The second player has an exact minimizing response over all prescribed
    incidents, so terminal utility already includes the opponent's move.
    Testing (a,b) removes both (a,b) and (b,a) from the frontier.
    """
    size = len(p.singles)
    u, v = p.ends.T
    if outputs is None:
        logits = np.zeros(size)
        value = np.zeros(size)
        second = np.zeros((2, len(u)))
    else:
        logits, value, second = outputs
    # Stable group indices avoid rescanning the whole pair table at each visit.
    index = np.r_[u, v]
    edge = np.tile(np.arange(len(u)), 2)
    perm = index.argsort(kind="stable")
    degree = np.bincount(index, minlength=size)
    ends = degree.cumsum()
    starts = ends - degree
    active = degree > 0
    prior = np.zeros(size)
    prior[active] = softmax(logits[active])
    if rng is not None:
        prior[active] = 0.75 * prior[active] + 0.25 * rng.dirichlet(
            np.full(active.sum(), 0.2)
        )
    visits = np.zeros(size, int)
    q = value.copy()
    seen = np.zeros(len(u), bool)
    trace = []
    branches = []
    directed = second.reshape(-1)
    for t in range(min(budget, len(u))):
        bonus = 2.0 * prior * np.sqrt(1 + t) / (1 + visits)
        first = int(np.argmax(np.where(degree, q + bonus, -np.inf)))
        # A PUCT frontier with exact terminal values. Previously evaluated
        # terminal actions are cached, so only new leaves spend a solve.
        choices = perm[starts[first] : ends[first]]
        choices = choices[~seen[edge[choices]]]
        if rng is not None and rng.random() < 0.25:
            at = int(rng.choice(choices))
        else:
            at = int(choices[np.argmax(directed[choices])])
        k = int(edge[at])
        seen[k] = True
        degree[p.ends[k]] -= 1
        trace.append(k)
        branches.append(first)
        utility = p.answer(k) / 250
        visits[first] += 1
        q[first] += (utility - q[first]) / visits[first]
    return np.array(trace), np.array(branches)
