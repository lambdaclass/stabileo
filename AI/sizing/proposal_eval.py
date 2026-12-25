"""Charge one check for a complete three-load size assignment. Use hidden labels last."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import torch
from influence import AREA, INERTIA, REFERENCE, world
from proposal import METHODS, SEEDS, checkpoint, load, predict
from proposal_data import OUT, actions, path, read

BUDGETS = (1, 3, 10)
TEMPERATURES = (0.25, 0.5, 1, 2, 4)


def fixed_portfolio(train, h):
    """Greedy marginal savings over training frames with the same story count."""
    _, saved = actions(h)
    ids = train["height"] == h
    valid = train["valid"][ids, : len(saved)]
    entries, counts = np.nonzero(valid)
    current = np.zeros(len(valid))
    selected = []
    for _ in range(max(BUDGETS)):
        gains = np.bincount(
            counts,
            weights=np.maximum(saved[counts] - current[entries], 0),
            minlength=len(saved),
        )
        gains[saved <= 1e-8] = -np.inf
        gains[selected] = -np.inf
        winner = int(gains.argmax())
        current = np.maximum(current, saved[winner] * valid[:, winner])
        selected.append(winner)
    return selected


def rank(score, saved):
    return np.argsort(-np.where(saved > 1e-8, score, -np.inf), axis=1, kind="stable")[
        :, : max(BUDGETS)
    ]


def energy(h, force, length):
    """Frozen-force compliance proxy. Estimate zone energy from peak brace forces."""
    zones, saved = actions(h)
    area = AREA[zones] / AREA[REFERENCE]
    values = force.reshape(-1, 4, 2, 3, 3) * 30
    peak = np.max(abs(values[:, :, :, :2]), axis=3)
    counts = np.array([(h + 1) // 2, h // 2])
    weight = (peak**2 * counts[None, None, :, None]).reshape(len(force), 8, 3)
    weight /= weight.sum(axis=1, keepdims=True).clip(min=1e-8)
    cost = np.einsum("ij,bjc->bic", (1 / area - 1).reshape(len(area), 8), weight).max(2)
    compression = np.maximum(-values[:, :, :, 0].min(3), 0)
    pcr = np.pi**2 * 210000000 * INERTIA[zones]
    ratio = np.maximum.reduce(
        [
            compression[:, i, j, None] * length[:, None] ** 2 / pcr[None, :, i, j]
            for i in range(4)
            for j in range(2)
        ]
    )
    return rank(-cost - np.maximum(0, ratio / 0.5 - 1), saved)


def choose(logit, saved, temperature):
    return rank(saved / (1 + np.exp(np.clip(-logit / temperature, -60, 60))), saved)


def forecast(job):
    torch.set_num_threads(1)
    method, group = job
    models = [load(method, seed) for seed in SEEDS]
    data = read(group)
    results = {}
    for h in (2, 3, 4):
        ids = np.flatnonzero(data["height"] == h)
        if not len(ids):
            continue
        pieces = []
        for start in range(0, len(ids), 6):
            subset = ids[start : start + 6]
            pieces.append(
                predict(models, h, data["geometry"][subset], data["force"][subset])
            )
        results[str(h)] = np.concatenate(pieces)
    return method, group, results


def temperature(outputs, dev):
    totals = np.zeros(len(TEMPERATURES))
    for key, logits in outputs.items():
        h = int(key)
        _, saved = actions(h)
        valid = dev["valid"][dev["height"] == h, : len(saved)]
        for i, value in enumerate(TEMPERATURES):
            selected = choose(logits, saved, value)[:, :3]
            totals[i] += (
                (np.take_along_axis(valid, selected, axis=1) * saved[selected])
                .max(1)
                .sum()
            )
    return TEMPERATURES[totals.argmax()]


def score(group, outputs, portfolios, temperatures):
    data = read(group)
    results = []
    rows = []
    for h in (2, 3, 4):
        ids = np.flatnonzero(data["height"] == h)
        if not len(ids):
            continue
        _, saved = actions(h)
        picks = {"fixed": np.tile(portfolios[h], (len(ids), 1))}
        picks["energy"] = np.concatenate(
            [
                energy(h, data["force"][part], data["length"][part])
                for part in np.array_split(ids, max(1, len(ids) // 16))
            ]
        )
        for method in METHODS:
            picks[method] = choose(
                outputs[method, group][str(h)], saved, temperatures[method]
            )
        picks["random"] = rank(
            np.random.default_rng(194 + h).random((len(ids), len(saved))), saved
        )
        # Only now reveal which assigned sections actually passed every case.
        valid = data["valid"][ids, : len(saved)]
        best = np.max(valid * saved, axis=1)
        counts = {"best": best}
        for name, order in picks.items():
            achieved = np.take_along_axis(valid, order, axis=1) * saved[order]
            for budget in BUDGETS:
                counts[name + str(budget)] = achieved[:, :budget].max(axis=1)
        results.append(counts)
        for i, j in enumerate(ids):
            rows.append(
                {
                    "index": int(data["id"][j]),
                    "edit": data["edit"][j].tolist(),
                    "picks": {name: order[i].tolist() for name, order in picks.items()},
                }
            )
    values = {k: np.concatenate([r[k] for r in results]) for k in results[0]}
    best = values["best"]
    report = {
        "frames": len(best),
        "possible": int((best > 0).sum()),
        "best_pct": float(best.mean() * 100),
    }
    for budget in BUDGETS:
        outcomes = {}
        for name in picks:
            v = values[name + str(budget)]
            outcomes[name] = {
                "mean_saved_pct": float(100 * v.mean()),
                "fraction_of_mean": float(v.mean() / best.mean()),
                "lighter": int((v > 1e-8).sum()),
                "optimal_lighter": int(((best > 0) & (v >= best - 1e-8)).sum()),
            }
        for other in ("direct", "fixed"):
            delta = 100 * (values["jepa" + str(budget)] - values[other + str(budget)])
            means = np.random.default_rng(739).choice(delta, (5000, len(delta))).mean(1)
            outcomes["jepa_minus_" + other + "_pp"] = [
                float(delta.mean()),
                *np.quantile(means, [0.025, 0.975]).tolist(),
            ]
        report[str(budget)] = outcomes
    print(group, report["possible"], report["best_pct"], report["3"], flush=True)
    return report, rows


def study(workers):
    meta = {
        g: json.loads(path(g).with_suffix(".json").read_text())
        for g in ("train", "dev", "fresh", "tall")
    }
    if len({(m["solver"], m["basis_solver"]) for m in meta.values()}) != 1:
        raise ValueError("Solver build changed between groups")
    outputs = {}
    with ProcessPoolExecutor(workers) as pool:
        jobs = [(m, g) for g in ("dev", "fresh", "tall") for m in METHODS]
        for method, group, result in pool.map(forecast, jobs):
            outputs[method, group] = result
            print("predictions", group, method, flush=True)
    dev = read("dev")
    temps = {m: temperature(outputs[m, "dev"], dev) for m in METHODS}
    train = read("train")
    fixed = {h: fixed_portfolio(train, h) for h in (2, 3, 4)}
    result = {
        "temperatures": temps,
        "sources": meta,
        "weights": [
            world.digest(checkpoint(method, s)) for method in METHODS for s in SEEDS
        ],
    }
    picks = {}
    for g in ("fresh", "tall"):
        result[g], picks[g] = score(g, outputs, fixed, temps)
    return result, picks


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--workers", type=int, default=2)
    p.add_argument("--check", action="store_true")
    args = p.parse_args()
    result, picks = study(args.workers)
    for name, content in (("metrics", result), ("shortlists", picks)):
        filename = OUT / f"{name}.json"
        if args.check:
            if json.loads(filename.read_text()) != content:
                raise ValueError("Proposal replay mismatch")
        else:
            filename.write_text(
                json.dumps(
                    content, indent=2 if name == "metrics" else None, allow_nan=False
                )
                + "\n"
            )
