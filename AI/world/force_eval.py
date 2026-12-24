"""Replay paired brace moves on fresh frames under three different loads."""

import argparse
import json

import numpy as np
import torch
from force_data import CASES, GROUPS, OUT, read, scenario
from force_model import HEADS, SCALE, features, frozen, trained
from model import SEEDS
from plan import label


def predictors():
    return frozen(), {kind: [trained(kind, s) for s in SEEDS] for kind in HEADS}


@torch.no_grad()
def predict(row, edits, weights, ensemble, heads):
    """Return each move's change from the first layout, by load, line and story."""
    if len(edits) < 2:
        raise ValueError("Expected a starting layout and at least one revision")
    weights = np.atleast_2d(weights)
    inputs = tuple(x.unsqueeze(0) for x in features(row, edits, ensemble))
    estimates = {"reduced": inputs[-1]}
    for key, nets in heads.items():
        estimates[key] = torch.stack([m(*inputs) for m in nets]).mean(0)
    combined = {}
    for key, scaled in estimates.items():
        values = (scaled[0] * SCALE).double()
        values[:, 4] += inputs[3][0]
        result = np.einsum("cb,abns->acns", weights, values.numpy())
        n = len(row["model"]["supports"])
        target = 30 * row["layout"][2] * n * weights[:, 4]
        np.testing.assert_allclose(
            result[..., -1].sum(-1),
            np.broadcast_to(target, result.shape[:2]),
            atol=1e-4,
        )
        if not np.isfinite(result).all():
            raise ValueError("Nonfinite force forecast")
        combined[key] = result[1:] - result[:1]
    return combined


def metrics(row, prediction, target):
    n = len(row["model"]["supports"])
    nz = row["layout"][2]
    error = np.abs(prediction - target)
    pred = prediction[:n, :nz]
    truth = target[:n, :nz]
    diff = error[:n, :nz]
    line, story = np.unravel_index(diff.argmax(), diff.shape)
    order = np.argsort(-pred.ravel(), kind="stable")
    # One shared order of column lines and stories for all methods.
    best = truth.argmax()
    result = {
        "mae": diff.mean(),
        "support_mae": error[:n, -1].mean(),
        "max": float(diff.max()),
        "worst": {
            "base_node": int(line + 1),
            "story": int(story + 1),
            "predicted": pred[line, story],
            "rust": truth[line, story],
        },
        "rank": int(np.flatnonzero(order == best)[0]) + 1,
        "miss": truth.max() - truth.ravel()[order[0]],
        "columns": truth.size,
    }
    for threshold in (1, 5):
        significant = abs(truth) >= threshold
        result[f"total_{threshold}"] = int(significant.sum())
        result[f"wrong_{threshold}"] = int((significant & (truth * pred <= 0)).sum())
        result[f"false_{threshold}"] = int(
            ((abs(pred) >= threshold) & (truth * pred <= 0)).sum()
        )
        result[f"predicted_{threshold}"] = int((abs(pred) >= threshold).sum())
    return result


def summarize(records):
    report = {}
    for key in records[0]["methods"]:
        data = [r["methods"][key] for r in records]
        worst = max(range(len(data)), key=lambda i: data[i]["max"])
        m = {
            k: sum(d[k] for d in data)
            for k in data[0]
            if k.startswith(("wrong_", "total_", "false_", "predicted_"))
            or k == "columns"
        }
        report[key] = {
            **m,
            "first": sum(d["rank"] == 1 for d in data),
            "top3": sum(d["rank"] <= 3 for d in data),
            "cases_error_ge_5": sum(d["max"] >= 5 for d in data),
            **{
                k: np.mean([d[k] for d in data]) for k in ("mae", "support_mae", "miss")
            },
            "worst": {
                "frame": records[worst]["frame"],
                "case": records[worst]["case"],
                "error": data[worst]["max"],
                **data[worst]["worst"],
            },
        }
    return report


def paired(records):
    """Each bootstrap draw resamples whole buildings, including all load cases."""
    frames = {}
    for r in records:
        m = r["methods"]
        frames.setdefault(r["frame"], []).append(
            m["correction"]["mae"] - m["reduced"]["mae"]
        )
    differences = np.array([np.mean(v) for v in frames.values()])
    rng = np.random.default_rng(390)
    draws = rng.choice(differences, size=(5000, len(differences))).mean(1)
    return [differences.mean(), *np.quantile(draws, [0.025, 0.975])]


def evaluate():
    models = predictors()
    meta = {group: read(group)[1] for group in ("train", "dev")}
    primary, stress = [], []
    for group in ("fresh", "tall", "stress"):
        start, size = GROUPS[group]
        labels, meta[group] = read(group)
        for i in range(start, start + size):
            row, edits, weights = scenario(group, i)
            predictions = predict(row, edits, weights, *models)
            truth = labels[i - start, 1:] - labels[i - start, :1]
            records = stress if group == "stress" else primary
            for j, after in enumerate(edits[1:]):
                for c, case in enumerate(CASES):
                    records.append(
                        {
                            "frame": row["id"],
                            "index": i,
                            "group": ("near", "control")[j]
                            if group == "stress"
                            else group,
                            "case": case,
                            "layouts": [label(edits[0]), label(after)],
                            "methods": {
                                k: metrics(row, p[j, c], truth[j, c])
                                for k, p in predictions.items()
                            },
                        }
                    )
    if len({m["solver"] for m in meta.values()}) != 1:
        raise ValueError("Inconsistent solver versions across splits")
    summary = {
        "labels": meta,
        "all": summarize(primary),
        "correction_minus_reduced_mae": paired(primary),
    }
    records = primary + stress
    for group in ("fresh", "tall", "near", "control"):
        subset = [r for r in records if r["group"] == group]
        summary[group] = {
            case: summarize([r for r in subset if r["case"] == case]) for case in CASES
        }
        summary[group]["all"] = summarize(subset)
    return records, summary


if __name__ == "__main__":
    torch.set_num_threads(1)
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--check", action="store_true")
    args = p.parse_args()
    records, report = evaluate()
    for name, obj in (("records", records), ("metrics", report)):
        path = OUT / f"{name}.json"
        if args.check:
            if json.loads(path.read_text()) != obj:
                raise ValueError(f"Force experiment differs in {name}")
        else:
            path.write_text(json.dumps(obj, indent=2, allow_nan=False) + "\n")
    print(json.dumps(report["all"], indent=2))
    print("Paired MAE difference", report["correction_minus_reduced_mae"])
