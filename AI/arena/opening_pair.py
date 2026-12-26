"""Same geometry, loads and opening with one lateral bearing free or restrained."""

import argparse
from concurrent.futures import ProcessPoolExecutor

import numpy as np

from .mechanics import OUT, save
from .opening_model import jobs, load
from .opening_search import certify
from .openings import KINDS, ROOT
from .report import paired


def compare(job):
    results = {}
    for split, row in job:
        game, gain, buy = load((split, row))
        if split == "released":
            original = game
        else:
            if (
                game.ground.d.points != original.ground.d.points
                or game.ground.b != original.ground.b
                or game.blocked != original.blocked
                or game.space.layouts[0] != original.space.layouts[0]
            ):
                raise ValueError("Unmatched inputs")
            np.testing.assert_allclose(game.ground.external, original.ground.external)
        data = {"start": game.start.kg}
        for direct, key in ((False, "route"), (True, "endpoint")):
            valid = certify(
                game.space, game.goal, gain, list(range(1, len(gain))), direct
            )
            winner = max(valid, key=gain.__getitem__, default=None)
            data[key] = winner
            if winner is not None:
                data[key + "_kg"] = game.start.kg - gain[winner]
                data[key + "_stock"] = game.purchase - buy[winner]
        results[split] = data
    return {"seed": game.seed, "kind": game.kind, **results}


def report(rows):
    out = {"count": len(rows)}
    for key in ("route", "endpoint"):
        table = {}
        for split in ("restored", "released"):
            table[split] = sum(r[split][key] is not None for r in rows)
        shared = [
            r
            for r in rows
            if all(r[k][key] is not None for k in ("restored", "released"))
        ]
        table["both"] = len(shared)
        if shared:

            def difference(field, shared=shared):
                return np.array(
                    [r["released"][field] - r["restored"][field] for r in shared]
                )

            installed = difference(key + "_kg")
            ordered = difference(key + "_stock")
            start = difference("start")
            table.update(
                released_minus_restored_kg=paired(installed),
                released_minus_restored_stock=paired(ordered),
                starting_difference_kg=paired(start),
                incremental_difference_kg=paired(installed - start),
                restored_lighter_but_buys_more=int(
                    np.sum((installed > 1e-6) & (ordered < -1e-6))
                ),
            )
        out[key] = table
    return out


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()
    with ProcessPoolExecutor(args.workers) as pool:
        rows = list(
            pool.map(compare, zip(jobs("released"), jobs("restored"), strict=True))
        )
    save(ROOT / "paired.json", rows)
    summary = report(rows)
    summary["families"] = {
        k: report([r for r in rows if r["kind"] == k]) for k in KINDS
    }
    save(OUT / "opening-pair.json", summary)
    print(summary["route"], summary["endpoint"])
