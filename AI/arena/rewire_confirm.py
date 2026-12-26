"""Matched allowance comparison after fixing the heavy-end rule on earlier results."""

import argparse
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import torch

from .cuts import graph
from .mechanics import OUT, save
from .report import pack, paired
from .rewire import ROOT, Game, moves, paths
from .rewire_eval import forecasts
from .rewire_search import View, best_first, heavy_priority, puct

BUDGETS = (16, 24, 32, 48)


def route_scores(game, space, view, gain):
    guided = forecasts("guided", view)
    plans = {
        "graph": best_first(view, gain.__getitem__, view.orientation(), BUDGETS[-1]),
        "heavy": best_first(
            view, gain.__getitem__, heavy_priority(game, space, view), BUDGETS[-1]
        ),
        "rank": best_first(view, gain.__getitem__, guided[0], BUDGETS[-1]),
        "tree": puct(view, gain.__getitem__, *guided, BUDGETS[-1]),
    }
    route = paths(space, gain)
    best = max(route, key=gain.__getitem__)
    out = {"ceiling": gain[best], "winner": best}
    for name, t in plans.items():
        choices = [max([0, *t.ids[:b]], key=gain.__getitem__) for b in BUDGETS]
        out[name] = {"kg": gain[choices].tolist(), "ids": choices, "first": t.ids[0]}
    return out


def trial(seed):
    torch.set_num_threads(1)
    game = Game(seed, "test", bool(seed % 2), 3)
    full = game.space
    gain, _ = game.enumerate()
    x, nominal = game.features()
    idx = {a: i for i, a in enumerate(full.layouts)}
    row = {"seed": seed}
    for extra in (2, 3):
        space = moves(tuple(graph(game.ground)), full.layouts[0], extra)
        ids = [idx[a] for a in space.layouts]
        view = View(x[ids], space.children, space.depth, nominal[ids])
        row[str(extra)] = route_scores(game, space, view, gain[ids])
    if row["2"]["ceiling"] > row["3"]["ceiling"] + 1e-6:
        raise ValueError("Larger graph lost a viable path")
    save(ROOT / "matched" / f"{seed}.json", row)
    return row


def report(rows):
    out = {"start": rows[0]["seed"], "count": len(rows), "budgets": BUDGETS}
    opt = {}
    for key in ("2", "3"):
        cohort = [r[key] for r in rows]
        best = np.array([r["ceiling"] for r in cohort])
        opt[key] = best
        result = {"kg": float(best.mean()), "positive": int(np.sum(best > 1e-6))}
        gains = {}
        for method in ("graph", "heavy", "rank", "tree"):
            values = np.array([r[method]["kg"] for r in cohort])
            result[method] = {
                "kg": pack(values.mean(0)),
                "optima": (
                    (abs(values - best[:, None]) < 1e-6) & (best[:, None] > 1e-6)
                )
                .sum(0)
                .tolist(),
            }
            gains[method] = values
        result["heavy_rank_agree_first"] = sum(
            r["rank"]["first"] == r["heavy"]["first"] for r in cohort
        )
        for other in ("graph", "rank", "tree"):
            result[other + "_minus_heavy"] = [
                paired(v) for v in (gains[other] - gains["heavy"]).T
            ]
        out[key] = result
    delta = opt["3"] - opt["2"]
    out["change"] = {
        "paired": paired(delta),
        "better": int(np.sum(delta > 1e-6)),
        "unlocked": int(np.sum((opt["2"] <= 1e-6) & (opt["3"] > 1e-6))),
    }
    return out


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()
    with ProcessPoolExecutor(args.workers) as pool:
        rows = []
        for r in pool.map(trial, range(4100000, 4100096)):
            rows.append(r)
            if len(rows) % 8 == 0:
                print(len(rows), flush=True)
    result = report(rows)
    save(OUT / "rewire-matched.json", result)
    print(result)
