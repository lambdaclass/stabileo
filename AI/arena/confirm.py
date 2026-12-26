"""Tune a transparent control on validation briefs, then time a fresh paired test."""

import argparse
import json
from time import perf_counter

import numpy as np
import torch

from .anytime import search
from .audit import restore
from .compare import policy
from .counterfactual import ROOT, observation
from .game import problem
from .mechanics import AREA, OUT, capacity, save
from .report import paired
from .train import load


def predicted(limit):
    def ordering(game, moves):
        p = observation(game, game.root, game.reverse_states[game.root.d])
        compression = -p.s.axial.min(0)
        tension = p.s.axial.max(0)
        i, j, _ = np.array(p.d.bars).T
        points = np.array([a.proposal.points for a in moves])
        length = np.linalg.norm(points[:, i] - points[:, j], axis=-1)
        k = np.array([a.proposal.bars for a in moves])[:, :, 2]
        mass = (AREA[k] * length).sum(1)
        stress = game.b.stress_mpa * 1000 * AREA[k]
        ratio = np.maximum(
            compression / np.minimum(stress, capacity(length, k)), tension / stress
        ).max(1)
        # First try the lightest projected pass. Then try the least overload.
        return np.lexsort((mass, np.maximum(0, ratio - limit)))

    return ordering


def prepared(seed, split):
    b, d, _ = problem(seed, split)
    root = restore(b, d)
    if root is None:
        raise ValueError("No feasible root")
    return b, root


def tune(count):
    limits = (0.85, 0.9, 0.95, 0.98, 0.99, 1.0, 1.01, 1.02, 1.05, 1.10, 1.2)
    savings = {k: [] for k in limits}
    for seed in range(860000, 860000 + count):
        b, d = prepared(seed, "validation")
        for k in limits:
            g = search(b, d, predicted(k), None, seed, 3)
            savings[k].append(g.curve[-1])
    return {k: float(np.mean(v)) for k, v in savings.items()}


def timed(start, count, limit, compact=False):
    methods = {"tuned": predicted(limit), "penalty": policy(None)}
    if compact:
        from .tiny import policy as tiny

        methods = {"tuned": predicted(limit), "tiny": tiny(OUT / "tiny.json")}
    for key in ("direct",) if compact else ("direct", "jepa", "shuffled"):
        methods[key] = policy(load(ROOT / f"{key}-1" / "model.pt"))
    cells = [(m, q) for m in methods for q in (3, 8)]
    by_cell = {f"{m}-{q}": [] for m, q in cells}
    rng = np.random.default_rng(812723)
    for i in range(start - 4, start + count):
        b, d = prepared(i, "test")
        rng.shuffle(cells)
        for m, q in cells:
            t = perf_counter()
            game = search(b, d, methods[m], None, i, q)
            ms = (perf_counter() - t) * 1000
            if i >= start:
                by_cell[f"{m}-{q}"].append(
                    [game.curve[-1], ms, game.calls, game.reversals]
                )
    metrics = {
        k: {
            "saving": float(np.mean(x, axis=0)[0]),
            "median_ms": float(np.median(x, axis=0)[1]),
            "p90_ms": float(np.quantile(x, 0.9, axis=0)[1]),
            "calls": float(np.mean(x, axis=0)[2]),
            "reversals": float(np.mean(x, axis=0)[3]),
        }
        for k, x in by_cell.items()
    }
    differences = {}
    for key, values in by_cell.items():
        if key.startswith("tuned-"):
            continue
        control = "tuned-" + key[-1]
        delta = np.array(values) - np.array(by_cell[control])
        differences[key] = {"saving": paired(delta[:, 0]), "ms": paired(delta[:, 1])}
    save(ROOT / ("compact-timed.json" if compact else "timed.json"), by_cell)
    return {
        "start": start,
        "count": count,
        "metrics": metrics,
        "minus_tuned": differences,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--validation", type=int, default=128)
    parser.add_argument("--test", type=int, default=512)
    parser.add_argument("--compact", action="store_true")
    args = parser.parse_args()
    torch.set_num_threads(1)
    if args.compact:
        result = timed(1010000, args.test, 0.99, True)
        save(OUT / "compact.json", result)
        print(json.dumps(result["metrics"], indent=1))
        raise SystemExit
    scores = tune(args.validation)
    best = max(scores, key=scores.get)
    print("Chosen limit", best, flush=True)
    result = timed(990000, args.test, best)
    save(
        OUT / "confirmation.json",
        {"validation": args.validation, "scores": scores, "chosen": best, **result},
    )
    print(json.dumps(result["metrics"], indent=1))
