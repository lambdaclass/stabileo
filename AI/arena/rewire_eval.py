"""Compare planners with equal budgets and separate direct redesign from viable routes."""

import json
from functools import lru_cache

import numpy as np
import torch

from .mechanics import OUT, save
from .report import pack, paired
from .rewire import ROOT, paths
from .rewire_search import best_first, dataset, puct
from .rewire_train import SEEDS, Policy, guide

BUDGETS = (16, 24, 32, 48, 96)


@lru_cache(maxsize=2)
def players(mode, width):
    models = []
    for seed in SEEDS:
        net = Policy(width)
        net.load_state_dict(
            torch.load(
                ROOT / f"{mode}-{seed}" / "model.pt",
                map_location="cpu",
                weights_only=True,
            )
        )
        models.append(net.eval())
    return models


def forecasts(mode, view):
    result = np.mean(
        [net.infer(view.x) for net in players(mode, view.x.shape[1])], axis=0
    )
    return guide(view, *result) if mode == "guided" else result


def compare(view, ask, limit):
    orientation = view.orientation()
    zero = np.zeros(len(view.x))
    guided = forecasts("guided", view)
    return {
        "mass": best_first(view, ask, view.nominal, limit),
        "depth": best_first(view, ask, view.depth, limit),
        "orientation": best_first(view, ask, orientation, limit),
        "uniform_tree": puct(view, ask, zero, zero, limit),
        "orientation_tree": puct(view, ask, *guide(view, zero, zero), limit),
        "learned_tree": puct(view, ask, *forecasts("policy", view), limit),
        "guided_best": best_first(view, ask, guided[0], limit),
        "guided_tree": puct(view, ask, *guided, limit),
    }


def barrier(view, gains):
    """Smallest possible maximum extra installed mass on a passing route to each state."""
    cost = np.full(len(gains), np.inf)
    cost[0] = 0
    for i, children in enumerate(view.children):
        for j in children:
            cost[j] = min(cost[j], max(cost[i], -gains[j]))
    return cost


def record(item):
    view, gain = item.view, item.gain
    trials = compare(view, gain.__getitem__, BUDGETS[-1])
    # Reveal the tables for scoring only once the searches finish.
    routes = paths(view, gain)
    hurdle = barrier(view, gain)
    possible = np.flatnonzero(np.isfinite(hurdle))
    best = int(possible[np.argmax(gain[possible])])
    (mirror,) = np.flatnonzero(view.depth == 16)
    direct = int(mirror) if gain[mirror] > 1e-6 else 0
    depths = [view.depth[j] for j in possible if gain[j] > 1e-6]
    record = {
        "seed": item.seed,
        "best": best,
        "kg": gain[best],
        "free": float(gain.max()),
        "direct": direct,
        "direct_kg": gain[direct],
        "direct_reachable": direct in routes,
        "root_best": float(gain[view.depth == 1].max(initial=0)),
        "first_depth": int(min(depths, default=0)),
        "depth": int(view.depth[best]),
        "barrier": float(hurdle[best]),
        "any_barrier": float(hurdle[gain > 1e-6].min()) if depths else 0,
        "layouts": len(gain),
        "methods": {},
    }
    for name, t in trials.items():
        ids = np.array([0, *t.ids])
        winners = [int(ids[np.argmax(gain[ids[: b + 1]])]) for b in BUDGETS]
        if len(set(t.ids)) != len(t.ids) or any(i not in routes for i in winners):
            raise ValueError("Invalid trace")
        record["methods"][name] = {
            "gains": gain[winners].tolist(),
            "purchased": item.purchase[winners].tolist(),
            "winners": winners,
            "checked": len(t.ids),
            "path": t.path(winners[-1]),
        }
    return record


def report(rows):
    best = np.array([r["kg"] for r in rows])
    pos = best > 1e-6
    direct = np.array([r["direct_kg"] for r in rows])
    free = np.array([r["free"] for r in rows])
    out = {
        "briefs": len(rows),
        "layouts": sum(r["layouts"] for r in rows),
        "positive": int(pos.sum()),
        "optimum_kg": float(best.mean()),
        "need_increase": sum(r["any_barrier"] > 1e-6 for r in rows),
        "median_minimum_increase_kg": float(
            np.median([r["any_barrier"] for r in rows if r["any_barrier"] > 1e-6])
        ),
        "first_depth": np.bincount(
            [r["first_depth"] for r in rows], minlength=17
        ).tolist(),
        "best_depth": np.bincount([r["depth"] for r in rows], minlength=17).tolist(),
        "unrestricted_kg": float(free.mean()),
        "unrestricted_positive": int((free > 1e-6).sum()),
        "direct_kg": float(direct.mean()),
        "direct_positive": int((direct > 1e-6).sum()),
        "direct_unreachable": sum(not r["direct_reachable"] for r in rows),
        "direct_best": int(((abs(free - direct) < 1e-6) & (free > 1e-6)).sum()),
        "methods": {},
    }
    results = {}
    for name in rows[0]["methods"]:
        records = [r["methods"][name] for r in rows]
        kg = np.array([m["gains"] for m in records])
        results[name] = kg
        out["methods"][name] = {
            "kg": pack(kg.mean(0)),
            "optima": (abs(kg[pos] - best[pos, None]) < 1e-6).sum(0).tolist(),
            "positive": (kg > 1e-6).sum(0).tolist(),
            "purchase_kg": pack(np.mean([r["purchased"] for r in records], axis=0)),
            "checked": pack(
                np.minimum(
                    np.array([m["checked"] for m in records])[:, None], BUDGETS
                ).mean(0)
            ),
        }
    for name in ("orientation", "orientation_tree", "guided_best"):
        out["guided_tree_minus_" + name] = [
            paired(a) for a in (results["guided_tree"] - results[name]).T
        ]
    return out


if __name__ == "__main__":
    torch.set_num_threads(1)
    out = {"budgets": BUDGETS, "training": {}}
    for mode in ("policy", "guided"):
        out["training"][mode] = [
            json.loads((ROOT / f"{mode}-{k}" / "history.json").read_text())
            for k in SEEDS
        ]
    for split in ("test", "wide"):
        rows = [record(item) for item in dataset(split)]
        save(ROOT / f"{split}-results.json", rows)
        result = report(rows)
        out[split] = result
        print(split, result["positive"], result["optimum_kg"], flush=True)
        for name, r in result["methods"].items():
            print(name, r["kg"], flush=True)
    save(OUT / "rewire.json", out)
