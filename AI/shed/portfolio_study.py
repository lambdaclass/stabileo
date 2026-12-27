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
from transfer_data import brief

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


def validate_row(row, split, i):
    """Reconstruct blind inputs and check the sealed traces without solving again."""
    b = problem(split, i)
    if row["brief"] != b:
        raise ValueError("Unexpected problem")
    prepared = prepare(b)
    values = features(b, prepared)
    if values.shape != np.shape(row["features"]) or not np.allclose(
        values, row["features"], atol=1e-10, rtol=1e-10
    ):
        raise ValueError("Selector features disagree with brief")
    masses, designs = prepared[1], prepared[4]
    indices = {g.key(): k for k, g in enumerate(designs)}
    webs = {g.web for g in designs}
    cases = 4 if b["width"] else 2
    catalogue = row.get("catalogue")
    if split.startswith("test"):
        if catalogue is None or len(catalogue) != len(designs):
            raise ValueError("Incomplete catalogue")
        for k, (kg, risk, ok) in enumerate(catalogue):
            if (
                not np.isclose(kg, masses[k], rtol=1e-9, atol=0)
                or not 0 < risk < np.inf
                or (ok and risk > 1)
                or (not ok and risk < 1)
            ):
                raise ValueError("Invalid catalogue entry")
    for m in ARMS:
        result = row["results"][m]
        trace = result["trace"]
        pruned = m in ("physics", "tree", "jepa")
        if not 1 <= len(trace) <= BUDGET or (not pruned and len(trace) != BUDGET):
            raise ValueError("Invalid budget")
        seen = set()
        bound = np.inf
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
            key = g.key()
            if (
                key in seen
                or r["novel"] != (g.web not in webs)
                or (r["novel"] and (pruned or j < 3))
            ):
                raise ValueError("Repeated or mislabeled topology")
            seen.add(key)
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
            k = indices.get(key)
            if k is None:
                if not r["novel"]:
                    raise ValueError("Unknown catalogue design")
                kg = assemble(b, g)[-1]
            else:
                kg = masses[k]
                if catalogue is not None:
                    _, expected, passed = catalogue[k]
                    if passed != r["passed"] or not np.isclose(
                        expected, risk, rtol=1e-9, atol=0
                    ):
                        raise ValueError("Trace disagrees with catalogue")
            if not np.isclose(kg, r["kg"], rtol=1e-9, atol=0):
                raise ValueError("Trace mass disagrees with geometry")
            if pruned:
                if kg >= bound:
                    raise ValueError("Dominated query")
                if r["passed"]:
                    bound = kg
            elif j >= 3:
                a, c = r["parents"]
                if a == c or not 0 <= min(a, c) <= max(a, c) < (
                    j if m == "evolution" else 3
                ):
                    raise ValueError("Invalid lineage")
        if (
            pruned
            and len(trace) < BUDGET
            and (
                not np.isfinite(bound)
                or any(
                    designs[k].key() not in seen for k in np.flatnonzero(masses < bound)
                )
            )
        ):
            raise ValueError("Unjustified early stop")
    return values


def validate_decision(row, model, values):
    arm, scores = choose(model, values)
    np.testing.assert_allclose(scores, row["scores"], atol=1e-10)
    if arm != row["choice"]:
        raise ValueError("Invalid decision")


def validate(data, root):
    for split, (_, count) in COHORTS.items():
        if len(data[split]) != count:
            raise ValueError("Incomplete cohort")
    training = [
        {"features": validate_row(row, split, i), "results": row["results"]}
        for split in ("train2", "train3")
        for i, row in enumerate(data[split])
    ]
    model = fit_selector(training)
    with np.load(root / "selector.npz", allow_pickle=False) as saved:
        for key, v in model.items():
            np.testing.assert_allclose(saved[key], v, atol=1e-10)
    for split in ("test2", "test3"):
        for i, row in enumerate(data[split]):
            validate_decision(row, model, validate_row(row, split, i))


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
