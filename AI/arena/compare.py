"""Blind comparison after changing the feedback available during training."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from time import monotonic

import numpy as np
import torch

from .anytime import BUDGETS, search
from .audit import restore
from .benchmark import MODES
from .counterfactual import ROOT, observation
from .game import problem
from .mechanics import OUT, save
from .network import encode
from .report import pack, paired
from .train import load


def policy(model):
    def order(game, moves):
        view = encode(
            game, observation(game, game.root, game.reverse_states[game.root.d]), moves
        )
        if model is None:
            risk = view.actions[:, :, 9].max(1)
            score = view.actions[:, 0, 10] - 2 * np.maximum(0, risk - 1)
        else:
            score, _ = model.infer(view)
        return np.argsort(-score, kind="stable")

    return order


def run(job):
    torch.set_num_threads(1)
    method, rep, start, count = job
    model = None
    if method in MODES:
        history = json.loads((ROOT / f"{method}-{rep}" / "history.json").read_text())
        if len(history) != 8:
            raise ValueError("Expected eight complete epochs")
        model = load(ROOT / f"{method}-{rep}" / "model.pt")
    order = policy(model) if method in (*MODES, "both") else method
    rows = []
    for seed in range(start, start + count):
        b, d, src = problem(seed, "test")
        d = restore(b, d)
        if d is None:
            raise ValueError(f"No valid root for {seed}")
        t = monotonic()
        game = search(b, d, order, None, seed, max(BUDGETS))
        rows.append(
            {
                "seed": seed,
                "source": src,
                "calls": game.calls,
                "extra": game.reversals,
                "elapsed": monotonic() - t,
                "savings": [game.curve[min(n, game.calls) - 1] for n in BUDGETS],
            }
        )
    save(ROOT / f"eval-{method}-{rep}.json", rows)
    return method, rep, rows


def summarize(items):
    methods = sorted({r[0] for r in items})
    reference = [r["seed"] for r in items[0][2]]
    means = {}
    costs = {}
    individual = {}
    for method in methods:
        runs = [r for name, _, r in items if name == method]
        if any([r["seed"] for r in run] != reference for run in runs):
            raise ValueError("Unpaired test")
        scores = np.array([[r["savings"] for r in run] for run in runs])
        means[method] = scores.mean(0)
        individual[method] = pack(scores.mean(1))
        costs[method] = {
            key: round(float(np.mean([row[key] for run in runs for row in run])), 6)
            for key in ("calls", "extra", "elapsed")
        }
    return {
        "start": reference[0],
        "n": len(reference),
        "budgets": BUDGETS,
        "training": json.loads((ROOT / "manifest.json").read_text()),
        "scores": {k: pack(v.mean(0)) for k, v in means.items()},
        "costs": costs,
        "per_seed": individual,
        "against_both": {
            k: [paired(delta) for delta in (v - means["both"]).T]
            for k, v in means.items()
            if k != "both"
        },
        "jepa_control": {
            k: [paired(delta) for delta in (means["jepa"] - means[k]).T]
            for k in ("shuffled", "direct", "policy")
        },
    }


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--start", type=int, default=970000)
    p.add_argument("--count", type=int, default=512)
    p.add_argument("--workers", type=int, default=2)
    args = p.parse_args()
    cells = [(m, rep) for m in MODES for rep in (1, 2, 3)] + [
        (k, 0) for k in ("both", "risk", "mass", "random")
    ]
    with ProcessPoolExecutor(args.workers) as pool:
        rows = list(
            pool.map(run, [(m, rep, args.start, args.count) for m, rep in cells])
        )
    result = summarize(rows)
    save(OUT / "comparison.json", result)
    print(json.dumps(result["scores"], indent=1))
