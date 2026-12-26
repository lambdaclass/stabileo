"""Held-out, paired comparisons of game play and fixed-budget design ranking."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from time import monotonic

import numpy as np
import torch

from .audit import reverse
from .game import Game, mass, problem
from .mechanics import OUT, evaluate, save
from .network import encode
from .search import episode, summary
from .train import load

MODES = ("policy", "direct", "jepa", "shuffled")
BUDGETS = (1, 3, 5, 10)


def ordered(game, net, method, seed):
    actions = game.moves(game.root)
    if method == "random":
        return np.random.default_rng(seed).permutation(len(actions))
    if method == "mass":
        return np.argsort([mass(a.proposal) for a in actions], kind="stable")
    if method == "rule":
        # Largest bundle on the force and compression ranked list first.
        ordering = [
            "trim-15",
            "trim-10",
            "trim-6",
            "trim-3",
            "trim-1",
            "lower",
            "seat-0",
            "seat-1",
            "heavy-3",
            "heavy-8",
            "double",
        ]
        return np.argsort([ordering.index(a.name) for a in actions])
    if method == "risk":
        view = encode(game, game.root, actions)
        # Rank by weight with a penalty for frozen-force compression overload.
        ratio = view.actions[:, :, 9].max(1)
        return np.argsort(
            -view.actions[:, 0, 10] + 2 * np.maximum(0, ratio - 1), kind="stable"
        )
    if net is None:
        raise ValueError("Missing policy")
    prior, _ = net.infer(encode(game, game.root, actions))
    return np.argsort(-prior, kind="stable")


def best(game):
    return min(
        (d for d, s in game.cache.items() if s is not None and s.clear),
        key=lambda d: game.cache[d].mass,
    )


def ranking(b, d, net, method, seed):
    game = Game(b, d)
    t0 = monotonic()
    order = ordered(game, net, method, seed)
    moves = game.moves(game.root)
    curve = []
    chosen = []
    kg = game.root.s.mass
    start = kg
    for i in order:
        p = game.play(game.root, moves[i])
        if p is not None and p.s.clear:
            kg = min(kg, p.s.mass)
        curve.append(1 - kg / start)
        chosen.append(moves[i].name)
    if len(order) < max(BUDGETS):
        curve.extend([curve[-1]] * (max(BUDGETS) - len(curve)))
    return {
        "budgets": [curve[n - 1] for n in BUDGETS],
        "order": chosen,
        "oracle": curve[-1],
        "seconds": monotonic() - t0,
    }


def match(b, d, net, sims):
    t0 = monotonic()
    game, p, path, _ = episode(b, d, net, sims)
    metrics = summary(game, p, path)
    metrics["seconds"] = monotonic() - t0
    metrics["cache_saved"] = 1 - game.cache[best(game)].mass / game.root.s.mass
    metrics["reverse_miss"] = (
        game.verified(p) and not evaluate(b, reverse(b, p.d)).clear
    )
    metrics["repair_rescue"] = False
    metrics["found_failure"] = False
    metrics["had_failure"] = False
    if p is not None:
        a = next(a for a in game.moves(game.root) if a.name == path[0])
        edited = game.play(game.root, a)
        metrics["had_failure"] = edited.s.worst > 1 and edited.peak() <= 1
        metrics["found_failure"] = (
            metrics["had_failure"] and float(edited.s.peak[p.case]) > 1
        )
        metrics["repair_rescue"] = not edited.s.clear and game.verified(p)
    return metrics


def worker(args):
    name, method, seed, start, count, sims = args
    torch.set_num_threads(1)
    dest = OUT / name / "eval"
    dest.mkdir(parents=True, exist_ok=True)
    key = method if not seed else f"{method}-{seed}"
    net = load(OUT / name / key / "model.pt") if method in MODES else None
    records = []
    for i in range(start, start + count):
        b, d, source = problem(i, "test")
        row = {"id": i, "source": source}
        if method in MODES or method == "uniform":
            row["game"] = match(b, d, net, sims)
        if method != "uniform":
            row["ranking"] = ranking(b, d, net, method, i)
        records.append(row)
    result = {"key": key, "sims": sims, "records": records}
    save(dest / f"{key}.json", result)
    return key


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--name", default="main")
    p.add_argument("--count", type=int, default=160)
    p.add_argument("--start", type=int, default=900000)
    p.add_argument("--simulations", type=int, default=48)
    p.add_argument("--seeds", type=int, nargs="+", default=[1, 2, 3])
    p.add_argument("--workers", type=int, default=2)
    args = p.parse_args()
    tasks = [(m, 0) for m in ("random", "mass", "rule", "risk", "uniform")] + [
        (m, s) for m in MODES for s in args.seeds
    ]
    for m, s in tasks:
        if s:
            h = json.loads((OUT / args.name / f"{m}-{s}" / "training.json").read_text())
            if len(h["history"]) != h["config"]["rounds"]:
                raise ValueError("Wait for completed training")
    with ProcessPoolExecutor(args.workers) as pool:
        for key in pool.map(
            worker,
            [
                (args.name, m, s, args.start, args.count, args.simulations)
                for m, s in tasks
            ],
        ):
            print(key, flush=True)


if __name__ == "__main__":
    main()
