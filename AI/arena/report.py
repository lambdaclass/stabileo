"""Paired brief-level estimates. Average model seeds before bootstrapping."""

import json
from collections import Counter

import numpy as np

from .benchmark import BUDGETS, MODES
from .mechanics import OUT, save


def paired(delta):
    rng = np.random.default_rng(92711)
    means = rng.choice(delta, (5000, len(delta)), replace=True).mean(1)
    return [
        round(float(x), 7) for x in (delta.mean(), *np.quantile(means, [0.025, 0.975]))
    ]


def pack(x):
    return np.round(x, 7).tolist()


def compile_report(root):
    ranks = {}
    games = {}
    index = None
    oracle = None
    for method in ("random", "mass", "rule", "risk", "uniform", *MODES):
        keys = [f"{method}-{i}" for i in (1, 2, 3)] if method in MODES else [method]
        grouped = []
        for key in keys:
            item = json.loads((root / "eval" / f"{key}.json").read_text())
            rows = item["records"]
            if item["sims"] != 48:
                raise ValueError("Mismatched simulations")
            ids = [(r["id"], r["source"]) for r in rows]
            if index is None:
                index = ids
            if ids != index or len(set(ids)) != len(index):
                raise ValueError("Unpaired evaluation")
            if method != "uniform":
                best = np.array([r["ranking"]["oracle"] for r in rows])
                if oracle is None:
                    oracle = best
                np.testing.assert_allclose(oracle, best)
            grouped.append(rows)
        if method != "uniform":
            ranks[method] = np.array(
                [[r["ranking"]["budgets"] for r in rows] for rows in grouped]
            )
        if method in MODES or method == "uniform":
            games[method] = {
                k: np.array([[r["game"][k] for r in rows] for rows in grouped], float)
                for k in (
                    "saved",
                    "passed",
                    "miss",
                    "calls",
                    "utility",
                    "cache_saved",
                    "reverse_miss",
                    "repair_rescue",
                    "found_failure",
                    "had_failure",
                    "seconds",
                )
            }
    out = {
        "test_start": index[0][0],
        "n": len(index),
        "source": dict(Counter(src for _, src in index)),
        "budgets": BUDGETS,
        "oracle": round(float(oracle.mean()), 7),
        "ranking": {k: pack(x.mean((0, 1))) for k, x in ranks.items()},
        "game": {
            k: {col: round(float(v.mean()), 7) for col, v in table.items()}
            for k, table in games.items()
        },
        "per_seed": {k: pack(v["saved"].mean(1)) for k, v in games.items()},
        "jepa_game_minus": {
            k: paired((games["jepa"]["saved"] - v["saved"]).mean(0))
            for k, v in games.items()
            if k != "jepa"
        },
        "jepa_first_minus": {
            k: paired((ranks["jepa"] - v).mean(0)[:, 0])
            for k, v in ranks.items()
            if k != "jepa"
        },
    }
    return out


if __name__ == "__main__":
    data = compile_report(OUT / "main")
    save(OUT / "results.json", data)
    print(json.dumps(data, indent=2))
