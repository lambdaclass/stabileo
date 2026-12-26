"""Independent planar, spatial, buckling and cutting checks on all selected assignments."""

import argparse
from concurrent.futures import ProcessPoolExecutor

import numpy as np

from .audit import evidence
from .hybrid_data import ROOT
from .mechanics import OUT, save
from .packing_game import Board, Edit, fixture
from .robust import design
from .stock import schedule
from .transfer import batch


def audit(p, x, purchase):
    state = p.evaluate(x)
    if not state.clear:
        raise ValueError("Unresolved static screen")
    planes = evidence(p.b, design(p, x))
    receipt = batch(p, x, state)
    if receipt["min_factor"] <= 1:
        raise ValueError("Insufficient global factor")
    bill = schedule(p, x, 12000, 4)
    np.testing.assert_allclose(bill["purchased_kg"], purchase, rtol=1e-9)
    return {**receipt, "planar": sum(r["rust_cases"] for r in planes)}


def replay(job):
    seed, indices = job
    p, x, keep = fixture(seed, "test")
    board = Board(p)
    results = []
    with np.load(ROOT / "test" / f"{seed}.npz", allow_pickle=False) as r:
        np.testing.assert_array_equal(x, r["base"])
        np.testing.assert_array_equal(keep, r["keep"])
        edits = [Edit(*map(int, a)) for a in r["actions"]]
        expected = r["gain"]
        peak = r["peak"]
    for idx in indices:
        sizes = board.apply(x, *[e for j, e in enumerate(edits) if idx & (1 << j)])
        result = board.solve(sizes)
        np.testing.assert_allclose(result.peak, peak[idx], rtol=1e-8)
        results.append(
            {
                "seed": int(seed),
                "index": int(idx),
                **audit(p, sizes, board.purchase(x) - expected[idx]),
            }
        )
    return results


def summarize(rows):
    return {
        "designs": len(rows),
        "spatial": sum(r["cases"] for r in rows),
        "planar": sum(r["planar"] for r in rows),
        "minimum_factor": min(r["min_factor"] for r in rows),
        "max_force_error": max(r["force_error"] for r in rows),
        "max_motion_error": max(r["motion_error"] for r in rows),
        "warnings": sorted({w for r in rows for w in r["warnings"]}),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()
    with np.load(ROOT / "selected.npz", allow_pickle=False) as table:
        selected = np.stack([table[k] for k in table if k != "seeds"], 1)
        jobs = [
            (int(seed), np.unique(ids))
            for seed, ids in zip(table["seeds"], selected, strict=True)
        ]
    rows = []
    with ProcessPoolExecutor(args.workers) as pool:
        for i, group in enumerate(pool.map(replay, jobs), 1):
            rows.extend(group)
            if i % 16 == 0:
                print(i, len(rows), flush=True)
    save(ROOT / "audit-rows.json", rows)
    result = summarize(rows)
    save(OUT / "hybrid-audit.json", result)
    print(result)
