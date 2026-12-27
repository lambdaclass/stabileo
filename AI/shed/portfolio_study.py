"""Run the frozen portfolio experiment or replay saved traces without training networks."""

import argparse
import gzip
import json
import random
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import torch
from open_truss import Genome, assemble, solve
from strategy_portfolio import (
    BUDGET,
    METHODS,
    REF,
    choose,
    features,
    fit_selector,
    prepare,
    quality,
    run_policy,
    selected,
)
from transfer_data import brief, patterns

ARMS = (*METHODS, "frozen")
COHORTS = {
    "train2": (720000, 128),
    "train3": (730000, 128),
    "test2": (740000, 96),
    "test3": (750000, 96),
}


def problem(split, i):
    start, count = COHORTS[split]
    if not 0 <= i < count:
        raise ValueError("Outside cohort")
    index = start + i
    b = brief(index, f"{i // 2 % 16:04b}")
    rng = random.Random(f"spatial-v1/{index}")
    width, wind = 0.0, 0.0
    if split == "train3":
        width, wind = rng.uniform(4, 6), rng.uniform(0.04, 0.10)
    if split == "test3":
        width, wind = rng.uniform(6.2, 7.5), rng.uniform(0.11, 0.18)
    return dict(b, width=width, wind=wind)


def evaluate(job):
    split, i, model = job
    b = problem(split, i)
    data = prepare(b)
    x = features(b, data).tolist()
    row = {"brief": b, "features": x}
    order = ARMS
    if model is not None:
        arm, scores = choose(model, x)
        row.update(choice=arm, scores=scores)
        order = (arm, *(m for m in ARMS if m != arm))
    seed = COHORTS[split][0] + i
    row["results"] = {m: run_policy(b, data, m, seed) for m in order}
    if model is not None:
        rows = [solve(assemble(b, g)) for g in data[4]]
        row["catalogue"] = [[r["kg"], r["risk"], r["passed"]] for r in rows]
    return row


def run(root, workers):
    root.mkdir(exist_ok=True, parents=True)
    torch.set_num_threads(1)
    data = {}
    model = None
    with ProcessPoolExecutor(max_workers=workers) as pool:
        for split, (_, n) in COHORTS.items():
            print(split, flush=True)
            data[split] = list(
                pool.map(evaluate, ((split, i, model) for i in range(n)))
            )
            if split == "train3":
                model = fit_selector(data["train2"] + data["train3"])
                np.savez_compressed(root / "selector.npz", **model)
            (root / f"{split}.json.gz").write_bytes(
                gzip.compress(
                    json.dumps(
                        data[split], allow_nan=False, separators=(",", ":")
                    ).encode(),
                    mtime=0,
                )
            )
    return data


def load(root):
    return {
        s: json.loads(gzip.decompress((root / f"{s}.json.gz").read_bytes()))
        for s in COHORTS
    }


def validate(data, root):
    model = fit_selector(data["train2"] + data["train3"])
    with np.load(root / "selector.npz", allow_pickle=False) as saved:
        for key, v in model.items():
            np.testing.assert_allclose(saved[key], v, atol=1e-10)
    for split, rows in data.items():
        if len(rows) != COHORTS[split][1]:
            raise ValueError("Incomplete cohort")
        for i, row in enumerate(rows):
            if row["brief"] != problem(split, i):
                raise ValueError("Unexpected problem")
            if split.startswith("test"):
                arm, scores = choose(model, row["features"])
                np.testing.assert_allclose(scores, row["scores"], atol=1e-10)
                if arm != row["choice"] or len(row["catalogue"]) != 135:
                    raise ValueError("Invalid decision or audit")
            webs = {Genome.base(w, (3, 3, 3)).web for w, _, _ in patterns(row["brief"])}
            cases = 4 if row["brief"]["width"] else 2
            if "catalogue" in row:
                for kg, risk, ok in row["catalogue"]:
                    if (
                        not (0 < kg < np.inf and 0 < risk < np.inf)
                        or (ok and risk > 1)
                        or (not ok and risk < 1)
                    ):
                        raise ValueError("Invalid catalogue entry")
            for m in ARMS:
                result = row["results"][m]
                trace = result["trace"]
                if not 1 <= len(trace) <= BUDGET:
                    raise ValueError("Invalid budget")
                if m in ("evolution", "frozen") and len(trace) != BUDGET:
                    raise ValueError("Incomplete population")
                seen = set()
                best = min(
                    (j for j, r in enumerate(trace) if r["passed"]),
                    key=lambda j: trace[j]["kg"],
                    default=None,
                )
                if best != result["pick"]:
                    raise ValueError("Invalid finalist")
                for j, r in enumerate(trace):
                    d = r["design"]
                    g = Genome(d["web"], tuple(d["sizes"]), tuple(d["offsets"]))
                    if (
                        g.key() in seen
                        or r["novel"] != (g.web not in webs)
                        or (r["novel"] and (m not in ("evolution", "frozen") or j < 3))
                    ):
                        raise ValueError("Repeated or mislabeled topology")
                    seen.add(g.key())
                    for name in ("axial", "travel", "inverse_factor", "governing"):
                        if len(r[name]) != cases or not np.isfinite(r[name]).all():
                            raise ValueError("Missing load case")
                    risk = max(*r["axial"], *r["travel"], *r["inverse_factor"])
                    if (
                        not 0 < r["kg"] < np.inf
                        or risk != r["risk"]
                        or r["passed"] != (risk <= 1 and max(r["inverse_factor"]) < 1)
                    ):
                        raise ValueError("Inconsistent verification")
                    if m in ("evolution", "frozen") and j >= 3:
                        a, b = r["parents"]
                        if a == b or not 0 <= min(a, b) <= max(a, b) < (
                            j if m == "evolution" else 3
                        ):
                            raise ValueError("Invalid lineage")


def interval(d):
    ids = np.random.default_rng(7913).integers(len(d), size=(10000, len(d)))
    return [
        round(float(x) * 100, 5)
        for x in (d.mean(), *np.quantile(d[ids].mean(1), [0.025, 0.975]))
    ]


def report(train, test):
    base = METHODS[np.stack([quality(r["results"]) for r in train]).mean(0).argmax()]
    stats = {"constant": base, "choices": dict(Counter(r["choice"] for r in test))}
    ref = np.array(
        [min((kg for kg, _, ok in r["catalogue"] if ok), default=np.inf) for r in test]
    )
    stats["catalogue_pass"] = int(np.isfinite(ref).sum())
    arms = {
        m: [r["results"][m if m != "selector" else r["choice"]] for r in test]
        for m in (*ARMS, "selector")
    }
    masses = {
        m: np.array([row["kg"] if (row := selected(a)) else np.inf for a in runs])
        for m, runs in arms.items()
    }
    lightest = np.min([masses[m] for m in METHODS], axis=0)
    scores = {
        m: np.divide(
            lightest,
            v,
            out=np.zeros(len(test)),
            where=np.isfinite(v) & np.isfinite(lightest),
        )
        for m, v in masses.items()
    }
    for m, runs in arms.items():
        v = masses[m]
        winners = [r for a in runs if (r := selected(a))]
        trials = [r for a in runs for r in a["trace"]]
        stats[m] = {
            "passes": len(winners),
            "calls": len(trials),
            "failed_checks": sum(not r["passed"] for r in trials),
            "utility": round(float(scores[m].mean()), 8),
            "best_or_better": int(
                np.sum(np.isfinite(v) & (v <= lightest * (1 + 1e-9)))
            ),
            "beats_catalogue": int(np.sum(np.isfinite(ref) & (v < ref * (1 - 1e-9)))),
            "rescues": int(np.sum(~np.isfinite(ref) & np.isfinite(v))),
            "novel_pass": sum(r["novel"] and r["passed"] for r in trials),
            "hub_pass": sum("H" in r["design"]["web"] and r["passed"] for r in trials),
            "novel_pick": sum(r["novel"] for r in winners),
            "hub_pick": sum("H" in r["design"]["web"] for r in winners),
        }
    for a, b in (("selector", base), ("evolution", "physics"), ("evolution", "frozen")):
        d = scores[a] - scores[b]
        stats[f"{a}-{b}"] = {
            "delta_pp": interval(d),
            "wins": int((d > 1e-9).sum()),
            "losses": int((d < -1e-9).sum()),
        }
    return stats


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path)
    parser.add_argument("--workers", type=int, default=6)
    args = parser.parse_args()
    root = args.run or REF
    data = run(root, args.workers) if args.run else load(root)
    validate(data, root)
    summary = {d: report(data["train" + d], data["test" + d]) for d in ("2", "3")}
    path = root / "portfolio.json"
    if args.run:
        path.write_text(json.dumps(summary, indent=2) + "\n")
    elif json.loads(path.read_text()) != summary:
        raise ValueError("Portfolio mismatch")
    print(summary)
