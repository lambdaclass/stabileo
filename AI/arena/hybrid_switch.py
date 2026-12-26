"""Freeze a four-check stall trigger, then compare it on fresh 24-action briefs."""

import argparse
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import torch

from .hybrid_audit import audit, summarize
from .hybrid_data import ROOT, select
from .hybrid_live import World, explore
from .mechanics import OUT, save
from .packing_game import Board, fixture
from .report import paired


def play(seed):
    torch.set_num_threads(1)
    p, x, _ = fixture(seed, "test")
    board = Board(p)
    start = board.solve(x)
    if not start.clear:
        raise ValueError("Invalid initial pair")
    world = World(board, start, select(board, start, 24))
    data = {"seed": seed, "preparation": board.solved, "methods": {}}
    selected = {}
    for mode in ("physics", "jepa"):
        for key in ("best", "tree", "switch"):
            steps = explore(world, mode, key == "tree", 32, switch=key == "switch")
            if len({i[0] for i in steps}) != 32:
                raise ValueError("Incomplete comparison")
            _, idx, gain, calls = steps[-1]
            data["methods"][mode + "-" + key] = {
                "winner": idx,
                "kg": gain,
                "forecasts": calls,
            }
            selected[idx] = gain
    data["checks"] = [
        audit(p, world.sizes(i), start.kg - gain) for i, gain in selected.items()
    ]
    save(ROOT / "switch" / f"{seed}.json", data)
    return data


def report(rows):
    out = {
        "start": rows[0]["seed"],
        "count": len(rows),
        "budget": 32,
        "preparation": sum(r["preparation"] for r in rows),
        "audit": summarize([check for r in rows for check in r["checks"]]),
        "methods": {},
    }
    gains = {}
    for name in rows[0]["methods"]:
        v = [r["methods"][name] for r in rows]
        gains[name] = np.array([m["kg"] for m in v])
        out["methods"][name] = {
            "kg": float(gains[name].mean()),
            "forecasts": float(np.mean([m["forecasts"] for m in v])),
        }
    for mode in ("physics", "jepa"):
        for key in ("tree", "switch"):
            d = gains[mode + "-" + key] - gains[mode + "-best"]
            out[mode + "_" + key + "_minus_best"] = {
                "paired": paired(d),
                "wins": int(np.sum(d > 1e-6)),
                "ties": int(np.sum(abs(d) <= 1e-6)),
                "losses": int(np.sum(d < -1e-6)),
            }
    return out


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()
    rows = []
    with ProcessPoolExecutor(args.workers) as pool:
        for row in pool.map(play, range(3500000, 3500096)):
            rows.append(row)
            if len(rows) % 8 == 0:
                print(len(rows), flush=True)
    result = report(rows)
    save(OUT / "hybrid-switch.json", result)
    print(result)
