"""Choose two independent rankings on validation frames and replay on taller grids."""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import torch
from member_model import INPUTS, MODES, dataset, load, predict

RULES = ("continuity", "movement", "stiffness")
METHODS = (*RULES, *MODES)


def rules(x):
    # An uninterrupted stack except for the current gap scores highest.
    context = x["context"]
    return {
        "continuity": context[..., 3] + context[..., 4],
        "movement": x["proxies"][..., 0],
        "stiffness": x["proxies"][..., 1],
    }


def predictions(data):
    output = {name: (value, value) for name, value in rules(data).items()}
    for name in MODES:
        nets = load(name)
        batches = [
            predict(nets, {key: data[key][i : i + 128] for key in INPUTS})
            for i in range(0, len(data["valid"]), 128)
        ]
        output[name] = tuple(torch.cat(batch) for batch in zip(*batches, strict=True))
    return output


def tie_order(context):
    # Use the candidate lengths to break ties without favoring beams, relying
    # on the generator seed or changing the ordering between replay and live.
    lengths = np.asarray(context[:, 9], dtype="<f4")
    key = int.from_bytes(hashlib.sha256(lengths.tobytes()).digest()[:8], "little")
    return np.random.default_rng(key).permutation(len(lengths))


def rank(scores, order):
    return order[np.argsort(-scores[order], kind="stable")]


def measures(data, omit_scores, effect_scores):
    scores = omit_scores.numpy()
    impacts = effect_scores.numpy()
    effects = data["effect"].numpy()
    column = data["context"][..., 0].bool().numpy()
    output = []
    for i, (seed, count, removed) in enumerate(
        zip(
            data["seed"].tolist(),
            data["count"].tolist(),
            data["removed"].tolist(),
            strict=True,
        )
    ):
        order = tie_order(data["context"][i, :count])
        guesses = rank(scores[i], order)
        proposed = rank(impacts[i], order)
        result = {
            "first": int(guesses[0] == removed),
            "first_three": int(removed in guesses[:3]),
        }
        for label, kind in (("all", None), ("beam", False), ("column", True)):
            subset = proposed if kind is None else proposed[column[i, proposed] == kind]
            gains = effects[i, subset]
            best = gains.max()
            if best <= 0:
                raise ValueError(f"No positive effect on frame {seed}")
            result[label + "_largest"] = int(gains[0] == best)
            result[label + "_share"] = gains[0] / best
            result[label + "_share_three"] = gains[:3].max() / best
        result["balanced_share"] = (result["beam_share"] + result["column_share"]) / 2
        output.append(result)
    return {k: np.array([r[k] for r in output]) for k in output[0]}


def summary(values, columns):
    report = {k: float(v.mean()) for k, v in values.items()}
    for name, mask in (("beam", ~columns), ("column", columns)):
        for k in ("first", "first_three"):
            report[f"{name}_{k}"] = float(values[k][mask].mean())
    return report


def differences(metrics):
    # Paired percentile intervals over independent buildings, fixed networks.
    labels = []
    values = []
    for k in ("first_three", "balanced_share"):
        for a, b in (
            ("response", "context"),
            ("jepa", "response"),
            ("jepa", "movement"),
            ("jepa", "continuity"),
        ):
            labels.append(f"{k}_{a}_minus_{b}")
            values.append(metrics[a][k] - metrics[b][k])
    paired = np.stack(values, axis=1)
    samples = np.random.default_rng(42).integers(len(paired), size=(5000, len(paired)))
    draws = np.concatenate([paired[ix].mean(1) for ix in np.array_split(samples, 50)])
    bounds = np.quantile(draws, [0.025, 0.975], axis=0)
    return {
        name: [float(paired[:, i].mean()), *bounds[:, i].tolist()]
        for i, name in enumerate(labels)
    }


def compare(group):
    data = dataset(group)
    removed = data["removed"]
    columns = data["context"][torch.arange(len(removed)), removed, 0].bool().numpy()
    metrics = {name: measures(data, *v) for name, v in predictions(data).items()}
    scores = {name: summary(v, columns) for name, v in metrics.items()}
    print(
        group,
        "localization top 1, top 3, effect share for beams, columns, balanced",
        flush=True,
    )
    for name, v in scores.items():
        print(
            name,
            *(
                round(v[k] * 100, 2)
                for k in (
                    "first",
                    "first_three",
                    "beam_share",
                    "column_share",
                    "balanced_share",
                )
            ),
            flush=True,
        )
    return {
        "n": len(columns),
        "removed_columns": int(columns.sum()),
        "mean_candidates": float(data["count"].double().mean()),
        "scores": scores,
        "differences": differences(metrics),
    }


def write(path, report, check):
    if not check:
        path.write_text(json.dumps(report, allow_nan=False, indent=2) + "\n")
    elif json.loads(path.read_text()) != report:
        raise ValueError(f"Replay differs from {path}")


def evaluate(phase, check):
    selection = Path("selection.json")
    if phase == "select":
        report = compare("validation")
        scores = report["scores"]
        report["omission"] = max(
            METHODS,
            key=lambda name: (scores[name]["first_three"], scores[name]["first"]),
        )
        report["effect"] = max(
            METHODS,
            key=lambda name: (
                scores[name]["balanced_share"],
                scores[name]["all_share"],
            ),
        )
        print("Selected", report["omission"], report["effect"])
        write(selection, report, check)
    else:
        selected = json.loads(selection.read_text())
        report = {k: selected[k] for k in ("omission", "effect")}
        for group in ("regular", "irregular"):
            report[group] = compare(group)
        write(Path("metrics.json"), report, check)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("phase", choices=["select", "test"])
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    evaluate(args.phase, args.check)
