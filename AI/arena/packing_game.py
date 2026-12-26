"""A two-turn purchasing game on paired trusses, against the worst linear incident."""

from dataclasses import dataclass
from itertools import combinations

import numpy as np

from .audit import restore, reverse
from .cuts import minimal, subset
from .generate import conventional, repair_sizes
from .mechanics import AREA, RHO, Brief, Design, capacity, evaluate
from .resilience import Pair
from .robust import design, improve

COST = AREA * RHO * 12


def count(lengths):
    """Exact 12 m stick count when every member exceeds 4 m. Lengths in mm."""
    if not lengths:
        return 0
    values = sorted(lengths)
    if not 4000 < values[0] <= values[-1] <= 12000:
        raise ValueError("Expected at most two pieces per stick")
    i, j = 0, len(values) - 1
    used = 0
    while i <= j:
        if i < j and values[i] + values[j] + 4 <= 12000:
            i += 1
        j -= 1
        used += 1
    return used


def fixture(seed, split):
    rng = np.random.default_rng(seed)
    lo, hi = {
        "train": (25.0, 29.0),
        "validation": (29.0, 30.0),
        "test": (30.0, 33.0),
        "replication": (30.0, 33.0),
    }[split]
    b = Brief(
        span=rng.uniform(lo, hi),
        depth=rng.uniform(4.3, 5.1),
        gravity=rng.uniform(7.0, 10.0),
        uplift=rng.uniform(9.0, 13.0),
        travel_mm=rng.uniform(42, 53),
        seat_zone=0.0,
    )
    d = conventional(b, 4)
    pts = list(d.points)
    for i in range(9, 14):
        pts[i] = (pts[i][0] + rng.uniform(-0.07, 0.07), rng.uniform(0.02, 0.24))
    d, _ = repair_sizes(b, Design.make(pts, d.bars))
    d = restore(b, d)
    if d is None:
        raise ValueError("No screened fixture")
    ground = Pair(b, d)
    keep, _ = minimal(ground, ground.lengths[2 * ground.chord_count :])
    pair = subset(ground, keep)
    return pair, improve(pair), keep


@dataclass(frozen=True)
class Edit:
    group: int
    grade: int


@dataclass
class Plan:
    x: np.ndarray
    kg: float
    installed: float
    peak: float
    pressure: np.ndarray
    strength: np.ndarray
    reserve: np.ndarray

    @property
    def clear(self):
        return self.peak <= 1


class Board:
    def __init__(self, pair):
        self.p = pair
        n = pair.chord_count
        self.groups = [(k, k + n) for k in range(n)] + [
            (k,) for k in range(2 * n, pair.m)
        ]
        self.g = np.array([a[0] for a in self.groups])
        self.mm = np.ceil(pair.lengths * 1000 - 1e-8).astype(int).tolist()
        self.cache = {}
        self.planar = {}
        self.solved = 0

    def purchase(self, x):
        sets = [[] for _ in COST]
        for a, k in zip(self.mm, x, strict=True):
            sets[k].append(a)
        return sum(v * count(items) for v, items in zip(COST, sets, strict=True))

    def apply(self, x, *edits):
        sizes = x.copy()
        for e in edits:
            sizes[list(self.groups[e.group])] = e.grade
        return sizes

    def solve(self, x):
        key = x.tobytes()
        if key in self.cache:
            return self.cache[key]
        p = self.p
        m = p.chord_count
        longitudinal = x[:m].tobytes()
        if longitudinal not in self.planar:
            d = design(p, x)
            self.planar[longitudinal] = max(
                evaluate(p.b, side).worst for side in (d, reverse(p.b, d))
            )
        s = p.evaluate(x)
        self.solved += 1

        def merge(a):
            return np.r_[np.maximum(a[:m], a[m : 2 * m]), a[2 * m :]]

        tension = merge(s.axial.max(0))
        compression = merge(-s.axial.min(0))
        lower = np.maximum(0, x[self.g] - 1)
        pressure = np.maximum(
            compression / capacity(p.lengths[self.g], lower),
            np.maximum(compression, tension) / (160000 * AREA[lower]),
        )
        plan = Plan(
            x,
            float(self.purchase(x)),
            s.kg,
            max(s.worst, self.planar[longitudinal]),
            pressure,
            merge(s.ratios.max(0)),
            -merge(-s.reserve),
        )
        self.cache[key] = plan
        return plan

    def edits(self, plan):
        for i, g in enumerate(self.g):
            for k in (int(plan.x[g]) - 1, int(plan.x[g]) + 1):
                if 0 <= k < len(COST):
                    yield Edit(i, k)

    def settle(self, x):
        """Descend to an actual all-single-edit local minimum."""
        current = self.solve(x)
        if not current.clear:
            raise ValueError("Invalid initial pair")
        while True:
            ranked = []
            for edit in self.edits(current):
                y = self.apply(current.x, edit)
                saving = current.kg - self.purchase(y)
                if saving > 1e-6:
                    ranked.append((-saving, edit))
            for _, e in sorted(ranked, key=lambda a: a[0]):
                trial = self.solve(self.apply(current.x, e))
                if trial.clear:
                    current = trial
                    break
            else:
                return current

    def pairs(self, base, *, shared_only=True):
        """List changes to two units, optionally sharing a stock grade. No elastic labels used."""
        options = []
        x = base.x
        for a, b in combinations(self.edits(base), 2):
            if a.group == b.group:
                continue
            u, v = x[self.g[a.group]], x[self.g[b.group]]
            if (
                shared_only
                and u != v
                and a.grade != b.grade
                and u != b.grade
                and v != a.grade
            ):
                continue
            y = self.apply(x, a, b)
            gain = float(base.kg - self.purchase(y))
            if gain <= 1e-6:
                continue
            risk = max(
                base.pressure[e.group] if x[self.g[e.group]] > e.grade else 0
                for e in (a, b)
            )
            options.append((gain, float(risk), a, b))
        return options
