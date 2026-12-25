"""Certify the best listed pair of edits, with one counterexample per better price."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from time import perf_counter

import numpy as np

from .audit import evidence, reverse
from .mechanics import AREA, OUT, E, capacity, evaluate, save
from .packing_game import Board, Edit, fixture
from .packing_search import ROOT
from .robust import design
from .stock import schedule
from .transfer import batch


def incident(p, x, k):
    """Direct solve of one 3D case, including the actual edited gravity shares."""
    if not 0 <= k < 4 + 4 * p.m:
        raise ValueError("Invalid single case")
    case, loss = divmod(k - 4, p.m) if k >= 4 else (k, None)
    stiffness = E * AREA[x] / p.lengths
    weight = p.gravity(x)
    if loss is not None:
        stiffness[loss] = 0
        weight[loss] = 0
    f = p.external[case].copy() * (0.5 if k >= 4 else 1.0)
    f[:, 2] -= weight.sum(0)
    K = p.H.T @ (stiffness[:, None] * p.H)
    u = np.zeros(3 * p.n)
    u[p.free] = np.linalg.solve(K, f.ravel()[p.free])
    axial = (p.H @ u[p.free]) * stiffness
    ratio = np.maximum(
        -axial / capacity(p.lengths, x), abs(axial) / (p.b.stress_mpa * 1000 * AREA[x])
    )
    return max(
        float(ratio.max()),
        float(abs(u.reshape(-1, 3)[:, 1:]).max() * 1000 / p.b.travel_mm),
    )


class Screen:
    def __init__(self, p):
        self.p = p
        self.planar = {}
        self.solves = 0
        self.single = 0
        self.full = 0

    def plane(self, x):
        key = x[: self.p.chord_count].tobytes()
        if key not in self.planar:
            b, d = self.p.b, design(self.p, x)
            sides = [evaluate(b, y).peak for y in (d, reverse(b, d))]
            self.solves += sum(len(s) for s in sides)
            self.planar[key] = max(float(s.max()) for s in sides)
        return self.planar[key]

    def spatial(self, x):
        result = self.p.evaluate(x)
        self.solves += len(result.peaks)
        self.full += 1
        return result

    def prepare(self, x):
        s = self.spatial(x)
        peak = self.plane(x)
        if peak >= s.worst:
            return peak, -1
        return s.worst, int(s.peaks.argmax())

    def fail(self, x, first, second):
        # The predicted case only sets the order. A stale counterexample cannot
        # reject an assignment unless its recalculated response still fails.
        for peak, k in (first, second):
            if peak <= 1:
                continue
            if k == -1:
                if self.plane(x) > 1 + 1e-8:
                    return -1
            else:
                self.single += 1
                self.solves += 1
                if incident(self.p, x, k) > 1 + 1e-8:
                    return k
        if self.plane(x) > 1:
            return -1
        s = self.spatial(x)
        if not s.clear:
            return int(s.peaks.argmax())
        return None


def certify(row):
    seed = row["seed"]
    p, initial, keep = fixture(seed, "test")
    with np.load(ROOT / "test" / f"{seed}.npz", allow_pickle=False) as table:
        np.testing.assert_array_equal(keep, table["keep"])
        np.testing.assert_array_equal(initial, table["original"])
        base = table["x"]
        edits = [Edit(int(a), int(b)) for a, b in table["actions"]]
        options = table["pairs"]
    board = Board(p)
    selectors = options[:, :2].astype(int)
    cost = options[:, 2]
    screen = Screen(p)
    t = perf_counter()
    single = [screen.prepare(board.apply(base, a)) for a in edits]
    prep_time = perf_counter() - t
    prep = screen.solves
    screen.full = 0
    ratio = np.array([x[0] for x in single])[selectors].max(1)
    # Steel prices within 1e-6 kg are ties. Break ties by the worst single ratio.
    order = np.lexsort((ratio, -np.round(cost, 6)))
    witness = []
    winner = None
    t = perf_counter()
    for k in order:
        i, j = selectors[k]
        x = board.apply(base, edits[i], edits[j])
        bad = screen.fail(x, *sorted([single[i], single[j]], reverse=True))
        if bad is None:
            winner = int(k)
            break
        witness.append(bad)
    elapsed = perf_counter() - t
    # Unmask the all-pairs reference only after terminating the search.
    with np.load(ROOT / "test" / f"{seed}.npz", allow_pickle=False) as table:
        peak = table["peak"]
    if np.any(peak[order[: len(witness)]] <= 1):
        raise ValueError("False rejection")
    saved = 0 if winner is None else float(cost[winner])
    oracle = float(max(cost * (peak <= 1)))
    if abs(oracle - saved) > 1e-6:
        raise ValueError("Missed better design")
    candidates = len(witness) + int(winner is not None)
    checked = screen.solves - prep
    full = screen.full
    worst = screen.single
    save(
        ROOT / "certificates" / f"{seed}.json",
        {
            "indices": order[: len(witness)].tolist(),
            "failure": witness,
            "winner": winner,
        },
    )
    extra = None
    if winner is not None:
        state = p.evaluate(x)
        if not state.clear:
            raise ValueError("Unclear winner")
        check = evidence(p.b, design(p, x))
        summary = batch(p, x, state)
        if summary["min_factor"] <= 1:
            raise ValueError("Instability in finalist")
        pack = schedule(p, x, 12000, 4)
        np.testing.assert_allclose(
            pack["purchased_kg"], board.purchase(base) - saved, atol=1e-6
        )
        extra = {**summary, "planar": sum(r["rust_cases"] for r in check)}
    # Full-envelope cost is a case count. Vectorized batches have different latency.
    return {
        "seed": seed,
        "candidate_count": len(options),
        "checked": candidates,
        "rejected": len(witness),
        "full": full,
        "single_queries": worst,
        "planar_failures": witness.count(-1),
        "preparation": prep,
        "cases": checked,
        "exhaustive_spatial": len(options) * (4 + 4 * p.m),
        "saved": saved,
        "oracle": oracle,
        "prep_s": prep_time,
        "search_s": elapsed,
        "replay": extra,
    }


def report(records):
    totals = {
        k: sum(r[k] for r in records)
        for k in (
            "candidate_count",
            "checked",
            "rejected",
            "full",
            "single_queries",
            "planar_failures",
            "preparation",
            "cases",
            "exhaustive_spatial",
        )
    }
    verified = [r["replay"] for r in records if r["replay"]]
    return {
        **totals,
        "boards": len(records),
        "winners": len(verified),
        "rust_spatial": sum(r["cases"] for r in verified),
        "rust_planar": sum(r["planar"] for r in verified),
        "min_factor": min(r["min_factor"] for r in verified),
        "max_regret_kg": max(abs(r["oracle"] - r["saved"]) for r in records),
        "median_prep_s": float(np.median([r["prep_s"] for r in records])),
        "median_search_s": float(np.median([r["search_s"] for r in records])),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()
    manifest = json.loads((ROOT / "test.json").read_text())
    with ProcessPoolExecutor(args.workers) as pool:
        rows = []
        for r in pool.map(certify, [x for x in manifest if "unresolved" not in x]):
            rows.append(r)
            if len(rows) % 16 == 0:
                print(len(rows), sum(row["full"] for row in rows), flush=True)
    save(ROOT / "certificates.json", rows)
    result = report(rows)
    print(result)
    save(OUT / "certificate.json", result)
