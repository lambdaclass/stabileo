"""Can a small menu of successful training patterns improve three-check ranking?"""

import argparse
import itertools
import json

import numpy as np
import torch
from influence import world
from proposal import METHODS, SEEDS, checkpoint, load, predict
from proposal_check import replay
from proposal_data import OUT, actions, path, read
from proposal_eval import TEMPERATURES, choose, fixed_portfolio

SIZES = (8, 32, 128, 512)
CONFIGS = list(itertools.product(SIZES, TEMPERATURES, (0, 1, 2)))
REPEAT = ("repeat", "repeat_tall", "given", "given_tall")


def menu(train, h):
    """Always include the greedy three, then add high-yield training patterns."""
    fixed = fixed_portfolio(train, h)[:3]
    _, saved = actions(h)
    valid = train["valid"][train["height"] == h, : len(saved)]
    value = valid.sum(axis=0) * saved
    eligible = np.flatnonzero((value > 0) & (saved > 1e-8))
    ranked = eligible[np.argsort(-value[eligible], kind="stable")]
    return np.array(list(dict.fromkeys(fixed + ranked.tolist()))[: max(SIZES)])


def ranks(ids, saved, logits, config):
    limit, temp, keep = config
    scores = logits[:, :limit].copy()
    choices = ids[:limit]
    scores[:, :keep] = -np.inf
    order = choose(scores, saved[choices], temp)[:, : 3 - keep]
    return np.column_stack([np.tile(ids[:keep], (len(scores), 1)), choices[order]])


def forecast(models, menus, data, h):
    idx = np.flatnonzero(data["height"] == h)
    if not len(idx):
        return idx, None
    logits = np.concatenate(
        [
            predict(models, h, data["geometry"][block], data["force"][block], menus[h])
            for block in np.array_split(idx, max(1, len(idx) // 12))
        ]
    )
    return idx, logits


def tune(models, menus, dev):
    total = np.zeros(len(CONFIGS))
    for h, ids in menus.items():
        _, saved = actions(h)
        idx, logits = forecast(models, menus, dev, h)
        truth = dev["valid"][idx]
        for k, config in enumerate(CONFIGS):
            order = ranks(ids, saved, logits, config)
            total[k] += (
                (np.take_along_axis(truth, order, axis=1) * saved[order]).max(1).sum()
            )
    return list(CONFIGS[int(total.argmax())])


def paired(v):
    delta = 100 * v
    means = np.random.default_rng(952).choice(delta, (5000, len(delta))).mean(1)
    return [float(delta.mean()), *np.quantile(means, [0.025, 0.975]).tolist()]


def evaluate(models, menus, settings, group):
    data = read(group)
    records = []
    achieved = {m: [] for m in ("fixed", *METHODS, "direct_alt", "jepa_alt", "best")}
    for h, ids in menus.items():
        idx = np.flatnonzero(data["height"] == h)
        if not len(idx):
            continue
        _, saved = actions(h)
        picks = {"fixed": np.tile(ids[:3], (len(idx), 1))}
        for key, ensemble in models.items():
            _, logits = forecast(ensemble, menus, data, h)
            picks[key] = ranks(ids, saved, logits, settings[key])
            other = "jepa" if key == "direct" else "direct"
            picks[key + "_alt"] = ranks(ids, saved, logits, settings[other])
        valid = data["valid"][idx, : len(saved)]
        achieved["best"].extend((valid * saved).max(1))
        for name, order in picks.items():
            achieved[name].extend(
                (np.take_along_axis(valid, order, axis=1) * saved[order]).max(1)
            )
        for k, i in enumerate(idx):
            records.append(
                {
                    "index": int(data["id"][i]),
                    "edit": data["edit"][i].tolist(),
                    "picks": {m: order[k].tolist() for m, order in picks.items()},
                }
            )
    values = {k: np.array(v) for k, v in achieved.items()}
    report = {"frames": len(records)}
    for name, v in values.items():
        report[name] = {
            "mean_pct": float(100 * v.mean()),
            "lighter": int((v > 1e-8).sum()),
            "optimal_lighter": int(((v > 1e-8) & (v >= values["best"] - 1e-8)).sum()),
        }
    for first, second in (
        ("direct", "fixed"),
        ("jepa", "fixed"),
        ("jepa", "direct"),
        ("jepa", "direct_alt"),
        ("jepa_alt", "direct"),
    ):
        report[first + "_minus_" + second + "_pp"] = paired(
            values[first] - values[second]
        )
    print(group, report, flush=True)
    return report, records


def study(workers):
    train, dev = read("train"), read("dev")
    menus = {h: menu(train, h) for h in (2, 3, 4)}
    models = {m: [load(m, s) for s in SEEDS] for m in METHODS}
    settings = {m: tune(networks, menus, dev) for m, networks in models.items()}
    print(settings, flush=True)
    meta = {
        g: json.loads(path(g).with_suffix(".json").read_text())
        for g in ("train", "dev", *REPEAT)
    }
    if len({(m["solver"], m["basis_solver"]) for m in meta.values()}) != 1:
        raise ValueError("Inconsistent solver versions")
    result = {
        "settings": settings,
        "available": {str(k): len(v) for k, v in menus.items()},
        "sources": meta,
        "weights": [world.digest(checkpoint(m, s)) for m in METHODS for s in SEEDS],
    }
    records = {}
    for group in REPEAT:
        result[group], records[group] = evaluate(models, menus, settings, group)
    result["audit"] = replay(workers, records)
    return result, records


if __name__ == "__main__":
    torch.set_num_threads(1)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()
    result, records = study(args.workers)
    for name, value in (("portfolio", result), ("portfolio-picks", records)):
        file = OUT / f"{name}.json"
        if args.check:
            if json.loads(file.read_text()) != value:
                raise ValueError("Portfolio replay mismatch")
        else:
            file.write_text(
                json.dumps(
                    value, indent=2 if name == "portfolio" else None, allow_nan=False
                )
                + "\n"
            )
