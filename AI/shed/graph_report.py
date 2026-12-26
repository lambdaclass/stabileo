"""Freeze graph rankings, then reveal the two unseen panel counts."""

from collections import defaultdict

import numpy as np
import torch
from challenge import save
from graph_cases import OUT, read, removed, support
from graph_rank import (
    METHODS,
    SEEDS,
    batch,
    interval,
    mirror,
    predict,
    shortlist,
    width,
)
from interaction_data import TRIPLES
from interaction_search import metrics


def role(spec, action):
    """Register each interior action to the heavy end and side-loaded truss."""
    loss, bearing, sign = action
    n = spec["panels"]
    i, j = sorted(removed(spec, loss))
    if spec["far"]:
        i, j = j, i
        sign = -sign
    x, y = ((p - 1) % (n + 1) for p in (i, j))
    b = support(spec, bearing)
    return (
        int((loss > 2) != spec["right"]),
        int((x > y) != spec["right"]),
        int(((b - 1) % (n + 1) > 0) != spec["right"]),
        int((b > 2 * (n + 1)) != spec["far"]),
        sign,
    )


def labels(group):
    _, rows, cutoff = group
    return np.array(
        [
            (width(rows, a), lo <= cutoff < hi)
            for a in TRIPLES
            for lo, hi in [interval(rows, a)]
        ]
    )


def baselines(training, groups, data):
    counts = defaultdict(list)
    for g in training:
        for a, value in zip(TRIPLES, labels(g), strict=True):
            counts[role(g[0], a)].append(value)
    means = {k: np.mean(v, axis=0) for k, v in counts.items()}
    table = np.array([[means[role(spec, a)] for a in TRIPLES] for spec, _, _ in groups])
    # Additive log margins and a five-neighbor prediction from the same global features.
    ctx = data[2]
    single = 2 * ctx[:, 0] - ctx[:, 1:4].sum(1)
    contexts = torch.cat([batch([g], False)[2] for g in training])
    nearest = torch.cdist(ctx, contexts).topk(5, largest=False).indices.numpy()
    y = np.concatenate([labels(g) for g in training])
    estimate = y[nearest].mean(1).reshape(table.shape)
    return {
        "additive": np.repeat(single.numpy().reshape(*table.shape[:2], 1), 2, axis=2),
        "role": table,
        "nearest": estimate,
    }


def recovered(widths, score, k):
    if not np.isfinite(score).all():
        raise ValueError("Invalid score")
    order = np.argsort(-score, axis=1, kind="stable")[:, :k]
    best = np.take_along_axis(widths, order, axis=1).max(1)
    optimum = widths.max(1)
    return best[optimum > 0] / optimum[optimum > 0]


def summarize(groups, scores):
    widths = np.stack([labels(g)[:, 0] for g in groups])
    oracle = widths.max(1)
    result = {
        "layouts": len(groups),
        "warnings": sorted(
            {w for _, rows, _ in groups for r in rows.values() for w in r["warnings"]}
        ),
        "positive_intervals": int((oracle > 0).sum()),
        "median_best_width_percent": round(float(np.median(oracle)) * 100, 4),
        "positive_at_cutoff": sum(bool(labels(g)[:, 1].any()) for g in groups),
        "mesh_disagreements": sum(
            (r["factor"] > c) != (r["refined"] > c)
            for _, rows, c in groups
            for r in rows.values()
        ),
        "max_mesh_change": round(
            max(
                abs(r["factor"] / r["refined"] - 1)
                for _, rows, _ in groups
                for r in rows.values()
            ),
            8,
        ),
        "methods": {},
        "seeds": {},
    }
    for name, s in scores.items():
        if "_" in name:
            result["seeds"][name] = round(
                100 * float(recovered(widths, s[:, :, 0], 2).mean()), 2
            )
            continue
        entry = {}
        for k in (1, 2, 4):
            fraction = recovered(widths, s[:, :, 0], k)
            entry[str(k)] = {
                "mean_recovered_percent": round(100 * float(fraction.mean()), 2),
                "within_ten_percent": int((fraction >= 0.9).sum()),
            }
        raw = [shortlist(v, False) for v in s[:, :, 0]]
        selected = [shortlist(v, True) for v in s[:, :, 0]]
        distinct = np.array(
            [
                max(w[TRIPLES.index(a)] for a in actions)
                for w, actions in zip(widths, selected, strict=True)
            ]
        )
        ratios = distinct[oracle > 0] / oracle[oracle > 0]
        entry["distinct"] = {
            "mirrors_in_original": sum(a == mirror(b) for a, b in raw),
            "mean_recovered_percent": round(100 * float(ratios.mean()), 2),
            "within_ten_percent": int((ratios >= 0.9).sum()),
            "nonempty": int((distinct > 0).sum()),
        }
        entry["fixed_cutoff"] = metrics(groups, -s[:, :, 1])[0]["confirmed"]
        result["methods"][name] = entry
    rng = np.random.default_rng(312)
    result["random_mean_percent"] = {
        str(k): round(
            100
            * float(
                np.mean(
                    [recovered(widths, rng.random(widths.shape), k) for _ in range(100)]
                )
            ),
            2,
        )
        for k in (1, 2, 4)
    }
    return result


def study(training, groups, cohort):
    data = batch(groups, False)
    scores = baselines(training, groups, data)
    for method in METHODS:
        for seed in SEEDS:
            scores[f"{method}_{seed}"] = predict(method, seed, data)
        scores[method] = np.mean([scores[f"{method}_{s}"] for s in SEEDS], axis=0)
    np.savez(OUT / cohort / "scores.npz", **scores)
    return summarize(groups, scores)


if __name__ == "__main__":
    torch.set_num_threads(1)
    training = read("train")
    report = {"eligible_for_design": False, "training_layouts": len(training)}
    for cohort in ("test", "repeat", "holdout"):
        report[cohort] = study(training, read(cohort), cohort)
        print(cohort, report[cohort])
    save(OUT / "report.json", report)
