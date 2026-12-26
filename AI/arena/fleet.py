"""Choose one checked design per roof and match tube cuts across the portfolio."""

import warnings

import numpy as np
from scipy.optimize import Bounds, LinearConstraint, milp
from scipy.sparse import coo_matrix, csr_matrix, vstack

from .packing_game import COST

STOCK = 12000
GAP = 4
LIMIT = STOCK - GAP
HALF = LIMIT // 2


def packing_bound(hist):
    """Minimum sticks and a witnessing long-piece threshold, by tube section."""
    # All pieces are >4 m. Small pieces can always pair with each other.
    # For each length t above half, every piece >=t needs a distinct
    # partner <=LIMIT-t, or must ship alone. These neighborhoods are nested.
    prefix = np.cumsum(hist, axis=1)
    totals = prefix[:, -1]
    long = totals[:, None] - prefix[:, HALF:-1]
    partners = np.pad(prefix[:, HALF - 1 :: -1], ((0, 0), (0, STOCK - LIMIT)))
    deficit = long - partners
    arg = deficit.argmax(1)
    missing = deficit[np.arange(len(hist)), arg]
    return (totals + np.maximum(missing, 0) + 1) // 2, np.where(
        missing > 0, arg + HALF + 1, 0
    )


def manifest(plans):
    """Pair longest first with the shortest compatible member of the same size."""
    bins = [[] for _ in COST]
    for plan in plans:
        for i, (length, k) in enumerate(zip(plan["mm"], plan["sizes"], strict=True)):
            if not 4000 < length <= STOCK or not 0 <= k < len(COST):
                raise ValueError("Unsupported tube")
            bins[k].append((length, plan["seed"], i))
    for k, items in enumerate(bins):
        items.sort()
        a, b = 0, len(items) - 1
        while a <= b:
            stick = [items[b]]
            if a < b and items[a][0] + items[b][0] <= LIMIT:
                stick.append(items[a])
                a += 1
            yield k, stick
            b -= 1


class Portfolio:
    def __init__(self, rows):
        if not rows or any(not r["plans"] for r in rows):
            raise ValueError("No passing design for at least one brief")
        self.plans = [p for r in rows for p in r["plans"]]
        self.n = n = len(self.plans)
        self.m = m = len(rows)
        self.section_count = s = len(COST)
        self.groups = np.repeat(np.arange(m), [len(r["plans"]) for r in rows])
        self.start = np.flatnonzero(np.r_[True, np.diff(self.groups) != 0])
        self.assign = coo_matrix(
            (np.ones(n), (self.groups, np.arange(n))), shape=(m, n + s)
        ).tocsr()
        self.restored = np.array(
            [p["support"] == "restored" for p in self.plans], float
        )
        self.ids = np.repeat(np.arange(n), [len(p["sizes"]) for p in self.plans])
        self.grade = np.concatenate([p["sizes"] for p in self.plans])
        self.mm = np.concatenate([p["mm"] for p in self.plans])
        if (
            len(self.ids) != len(self.mm)
            or self.mm.min() <= 4000
            or self.mm.max() > STOCK
            or self.grade.min() < 0
            or self.grade.max() >= s
        ):
            raise ValueError("Unsupported cutting instance")
        self.codes = self.grade * (STOCK + 1) + self.mm
        self.rows = {}
        self.add_cuts(np.zeros(s, int))
        self.add_cuts(np.full(s, HALF + 1))

    def add_cuts(self, thresholds):
        before = len(self.rows)
        for k, t in enumerate(thresholds.tolist()):
            if (k, t) in self.rows:
                continue
            keep = self.grade == k
            lengths = self.mm[keep]
            weight = np.ones(len(lengths))
            if t:
                weight += lengths >= t
                weight -= lengths <= LIMIT - t
            a = np.bincount(
                self.ids[keep], weights=weight, minlength=self.n + self.section_count
            )
            a[self.n + k] = -2
            self.rows[k, t] = csr_matrix(a.reshape(1, -1))
        return len(self.rows) - before

    def choose(self, values):
        # Deterministic first maximum per roof.
        maxima = np.maximum.reduceat(values, self.start)
        return np.minimum.reduceat(
            np.where(values == maxima[self.groups], np.arange(self.n), self.n),
            self.start,
        )

    def counts(self, chosen):
        if not np.array_equal(self.groups[chosen], np.arange(self.m)):
            raise ValueError("Expected one plan per brief")
        mask = np.zeros(self.n, bool)
        mask[chosen] = True
        hist = np.bincount(
            self.codes[mask[self.ids]], minlength=self.section_count * (STOCK + 1)
        )
        return packing_bound(hist.reshape(self.section_count, -1))

    def solve(self, penalty, initial, seconds=5, rounds=8):
        """Generate valid inequalities for violated packing limits and keep a feasible order."""
        if not np.isfinite(penalty) or penalty < 0:
            raise ValueError("Negative or invalid support cost")
        c = np.r_[penalty * self.restored, COST]
        bounds = Bounds(
            np.zeros(len(c)), np.r_[np.ones(self.n), np.full(len(COST), np.inf)]
        )
        best = initial.copy()
        sticks, threshold = self.counts(best)
        upper = float(sticks @ COST + penalty * self.restored[best].sum())
        self.add_cuts(threshold)
        lower = 0.0
        for it in range(rounds):
            constraints = [
                LinearConstraint(self.assign, 1, 1),
                LinearConstraint(vstack(list(self.rows.values())), -np.inf, 0),
            ]
            with warnings.catch_warnings():
                warnings.filterwarnings(
                    "ignore",
                    message="Unrecognized options detected.*threads",
                    category=RuntimeWarning,
                )
                result = milp(
                    c,
                    integrality=np.ones_like(c),
                    bounds=bounds,
                    constraints=constraints,
                    options={"threads": 1, "mip_rel_gap": 1e-6, "time_limit": seconds},
                )
            if result.status not in (0, 1) or result.x is None:
                raise RuntimeError(result.message)
            lower = max(lower, float(result.mip_dual_bound))
            chosen = self.choose(result.x[: self.n])
            counts, threshold = self.counts(chosen)
            value = float(counts @ COST + penalty * self.restored[chosen].sum())
            if value < upper:
                upper, best = value, chosen
            if lower > upper + 1e-4:
                raise ValueError("Inconsistent lower bound")
            if not self.add_cuts(threshold) or upper - lower <= 1e-5:
                break
        return best, {
            "lower_kg_eq": lower,
            "upper_kg_eq": upper,
            "gap": max(0.0, 1 - lower / upper),
            "rounds": it + 1,
            "cuts": len(self.rows),
        }
