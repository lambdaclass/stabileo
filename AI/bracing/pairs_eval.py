"""Compare shortlists on fresh buildings, with paired uncertainty over buildings."""

import argparse
import json
from collections import Counter

import numpy as np
import torch
from pairs_train import ROOT, Model, tensors


def outcomes(scores, y):
    order = np.argsort(-scores, axis=1)
    ranked = np.take_along_axis(y, order, axis=1)
    excess = np.minimum.accumulate(ranked, axis=1) / y.min(1, keepdims=True) - 1
    return np.stack(
        [
            excess[:, 0] == 0,
            excess[:, 2] == 0,
            excess[:, 2] <= 0.01,
            excess[:, 2],
            excess[:, 0],
        ],
        axis=1,
    )


def estimate(d):
    rng = np.random.default_rng(203)
    boot = d[rng.integers(0, len(d), (5000, len(d)))].mean(1)
    return [float(d.mean()), *np.quantile(boot, [0.025, 0.975]).tolist()]


@torch.no_grad()
def evaluate(rows):
    truth = np.array([[o["drift"] for o in r["results"]] for r in rows])
    assert np.all(np.isfinite(truth)) and (truth > 0).all()
    # Exclude every edited solution and warning before computing input features.
    public = [{k: r[k] for k in ("base", "model", "stacks")} for r in rows]
    ctx = tensors(public)[:5]
    features = ctx[4].numpy()
    energy = features[:, :, 0]
    parallel = features[:, :, 10]
    scores = {
        "motion": [energy],
        "orthogonal": [energy - (energy.max(1, keepdims=True) + 1) * parallel],
    }
    for mode in ("mlp", "gnn", "jepa"):
        scores[mode] = []
        for seed in range(3):
            model = Model(mode)
            model.load_state_dict(
                torch.load(ROOT / f"{mode}{seed}.pt", weights_only=True)
            )
            scores[mode].append(model.eval()(*ctx)[0].numpy())
    obs = {
        k: np.mean([outcomes(v, truth) for v in runs], axis=0)
        for k, runs in scores.items()
    }
    metrics = {}
    for k, runs in scores.items():
        metrics[k] = dict(
            zip(
                [
                    "first_best",
                    "three_best",
                    "three_within_1pct",
                    "three_excess",
                    "first_excess",
                ],
                obs[k].mean(0).tolist(),
            )
        )
        metrics[k]["three_excess_by_seed"] = [
            float(outcomes(v, truth)[:, 3].mean()) for v in runs
        ]
        print(k, np.round(100 * obs[k].mean(0), 3))
    for k in ("motion", "orthogonal", "gnn", "mlp"):
        diff = obs["jepa"] - obs[k]
        metrics["jepa_minus_" + k] = {
            name: estimate(diff[:, i])
            for i, name in [(2, "three_within_1pct"), (3, "three_excess")]
        }
        print("vs", k, "excess pp", np.round(100 * np.array(estimate(diff[:, 3])), 4))
    ranks = [
        {
            "id": r["id"],
            "order": {k: np.argsort(-v[0][i]).tolist() for k, v in scores.items()},
        }
        for i, r in enumerate(rows)
    ]
    return metrics, ranks


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--check",
        action="store_true",
        help="Compare with saved results without replacing them.",
    )
    args = parser.parse_args()
    rows = [json.loads(line) for line in (ROOT / "frames.jsonl").open()]
    assert len(rows) == 536 and {r["id"] for r in rows} == set(range(536))
    for r in rows:
        expected = "train" if r["id"] < 320 else "same" if r["id"] < 416 else "larger"
        assert r["split"] == expected
        assert (max(r["layout"][:2]) == 3) == (expected == "larger")
    assert all(len(r["results"]) == 15 for r in rows)
    flags = Counter(
        w for r in rows for m in [r["base"], *r["results"]] for w in m["warnings"]
    )
    print(flags)
    result = {"warnings": flags}
    rankings = []
    for group, n in [("same", 96), ("larger", 120)]:
        print(
            group,
            "   first_best   three_best   three_within_1pct   three_excess   first_excess (%)",
        )
        held = [r for r in rows if r["split"] == group]
        assert len(held) == n and all(
            (max(r["layout"][:2]) == 3) == (group == "larger") for r in held
        )
        result[group], ranks = evaluate(held)
        rankings.extend(ranks)
    for name, values in (("metrics.json", result), ("ranking.json", rankings)):
        path = ROOT / name
        if args.check:
            assert json.loads(path.read_text()) == values, f"Replay differs from {path}"
        else:
            path.write_text(
                json.dumps(
                    values,
                    indent=2 if name == "metrics.json" else None,
                    allow_nan=False,
                )
                + "\n"
            )
