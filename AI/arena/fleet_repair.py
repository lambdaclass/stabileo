"""Fixed-layout sensitivity. Increase sections for both original and scaled demands."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from dataclasses import replace

import numpy as np

from .audit import evidence, restore
from .fleet_audit import chosen
from .fleet_data import ROOT
from .fleet_study import group_order
from .mechanics import OUT, save
from .openings import fixture
from .packing_game import Board
from .resilience import reinforce
from .robust import design, rust_case

FACTOR = 1.05


def resize(pair, original):
    external = pair.external
    x = np.array(original)
    n = pair.chord_count
    try:
        for _ in range(8):
            before = x.copy()
            for factor in (FACTOR, 1.0):
                pair.external = external * factor
                x, state = reinforce(pair, x)
                if not state.clear:
                    return None
                b = replace(
                    pair.b,
                    gravity=pair.b.gravity * factor,
                    uplift=pair.b.uplift * factor,
                )
                fixed = restore(b, design(pair, x))
                if fixed is None:
                    return None
                x[: 2 * n] = np.maximum(
                    x[: 2 * n], np.tile(np.array(fixed.bars)[:, 2], 2)
                )
            if np.array_equal(before, x):
                return x
        return None
    finally:
        pair.external = external


def repair(job):
    kind, spec = job
    game = fixture(spec["support"], spec["seed"], kind)
    p = game.layout(spec["index"])
    x = resize(p, spec["sizes"])
    if x is None:
        return None
    state = p.evaluate(x)
    receipt = json.loads((ROOT / "audit" / f"{game.seed}.json").read_text())
    if receipt["plan"] != spec:
        raise ValueError("Unmatched baseline")
    checks = [rust_case(p, x, state, int(state.peaks.argmax()))]
    p.external = p.external * FACTOR
    high = p.evaluate(x)
    if not state.clear or not high.clear or np.any(x < spec["sizes"]):
        raise ValueError("Invalid sizing")
    for i in sorted({int(high.peaks.argmax()), receipt["lowest_index"]}):
        checks.append(rust_case(p, x, high, i))
    planes = evidence(
        replace(p.b, gravity=p.b.gravity * FACTOR, uplift=p.b.uplift * FACTOR),
        design(p, x),
    )
    return {
        **spec,
        "stock": float(Board(p).purchase(x)),
        "checks": checks,
        "planar": sum(r["rust_cases"] for r in planes),
        "sizes": x.tolist(),
        "kg": state.kg,
        "peak": state.worst,
        "raised_peak": high.worst,
        "changed": int(np.sum(x != spec["sizes"])),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()
    jobs = chosen()
    with ProcessPoolExecutor(args.workers) as pool:
        repairs = list(pool.map(repair, jobs))
    save(ROOT / "repairs.json", repairs)
    before = [p for (_, p), r in zip(jobs, repairs, strict=True) if r is not None]
    after = [r for r in repairs if r is not None]
    result = {
        "factor": FACTOR,
        "count": len(jobs),
        "passed": len(after),
        "unresolved": [
            p["seed"] for (_, p), r in zip(jobs, repairs, strict=True) if r is None
        ],
        "spatial": sum(len(r["checks"]) for r in after),
        "planar": sum(r["planar"] for r in after),
        "warnings": sorted(
            {w for r in after for c in r["checks"] for w in c["warnings"]}
        ),
        "changed_designs": sum(r["changed"] > 0 for r in after),
        "changed_members": sum(r["changed"] for r in after),
        "before_kg": sum(p["kg"] for p in before),
        "after_kg": sum(r["kg"] for r in after),
        "before_stock": group_order(before)[0],
        "after_stock": group_order(after)[0],
    }
    save(OUT / "fleet-repair.json", result)
    print(result)
