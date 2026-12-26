"""Independent Rust replay of starts, reachable optima and all selected endpoints."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor

import numpy as np

from .hybrid_audit import audit, summarize
from .mechanics import OUT, save
from .opening_model import load
from .openings import ROOT


def selected(row):
    picks = {0, row["route"], row["endpoint"]}
    for r in row["plans"].values():
        picks.update(r["ids"])
    picks.discard(None)
    return sorted(picks)


def replay(job):
    split, row = job
    game, gain, buy = load(job)
    records = []
    for i in selected(row):
        if i:
            if not game.goal[i]:
                raise ValueError("Blocked endpoint")
            pair, (sizes, state) = game.resize(i)
        else:
            pair, sizes, state = game.p, game.x, game.start
        np.testing.assert_allclose(game.start.kg - state.kg, gain[i], atol=1e-7)
        receipt = audit(pair, sizes, game.purchase - buy[i])
        records.append({"seed": game.seed, "index": i, **receipt})
    save(
        ROOT
        / ("audit-restored" if split == "restored" else "audit")
        / f"{game.seed}.json",
        records,
    )
    return records


def load_rows(split):
    if split == "restored":
        return [
            dict(seed=r["seed"], kind=r["kind"], plans={}, **r["restored"])
            for r in json.loads((ROOT / "paired.json").read_text())
        ]
    return json.loads((ROOT / f"{split}-results.json").read_text())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()
    out = {}
    with ProcessPoolExecutor(args.workers) as pool:
        for split in ("test", "released", "restored"):
            rows = load_rows(split)
            print(split, "planned", sum(len(selected(r)) for r in rows), flush=True)
            results = []
            for i, items in enumerate(pool.map(replay, [(split, r) for r in rows]), 1):
                results.extend(items)
                if i % 12 == 0:
                    print(split, i, len(results), flush=True)
            out[split] = summarize(results)
    save(OUT / "opening-audit.json", out)
    print(out)
