"""Reconstruct and independently check every design in the selected order."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor

import numpy as np

from .fleet_data import ROOT, cases
from .fleet_order import FEE
from .hybrid_audit import audit, summarize
from .mechanics import OUT, save
from .openings import fixture
from .packing_game import Board


def chosen(fee=FEE):
    indices = json.loads((ROOT / f"choice-{fee}.json").read_text())
    return [
        (r["kind"], r["plans"][i])
        for r, i in zip(cases(len(indices)), indices, strict=True)
    ]


def replay(job):
    kind, spec = job
    game = fixture(spec["support"], spec["seed"], kind)
    index = spec["index"]
    if not game.goal[index]:
        raise ValueError("Opening blocked")
    p = game.layout(index)
    x = np.asarray(spec["sizes"])
    if spec["mm"] != Board(p).mm:
        raise ValueError("Member lengths changed")
    state = p.evaluate(x)
    np.testing.assert_allclose(state.kg, spec["kg"], atol=1e-7, rtol=0)
    checks = audit(p, x, spec["stock"])
    record = {
        "seed": game.seed,
        "plan": spec,
        "kind": kind,
        "peak": state.worst,
        "ends": p.ids.tolist(),
        **checks,
    }
    save(ROOT / "audit" / f"{game.seed}.json", record)
    return {k: v for k, v in record.items() if k not in ("plan", "ends")}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()
    with ProcessPoolExecutor(args.workers) as pool:
        rows = []
        for r in pool.map(replay, chosen()):
            rows.append(r)
            if len(rows) % 25 == 0:
                print(len(rows), flush=True)
    out = summarize(rows)
    out["highest_static_ratio"] = max(r["peak"] for r in rows)
    save(OUT / "fleet-audit.json", out)
    print(out)
