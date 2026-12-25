"""Blind paired test of one solver-informed update on the other fifteen edits."""

import argparse
import json

import numpy as np
import torch
from force_update import (
    CACHE,
    SEEDS,
    UPDATE_GROUPS,
    labels,
    remaining,
    stored,
    take,
    trained,
)


def sharing(ids, choice):
    same = ids == take(ids, choice)[:, None]
    return same[..., 0].long() + 2 * same[..., 1].long()


def slopes(inputs, truth):
    """Least-squares transfer for three possible relations between two moves."""
    residual = truth - inputs[1]
    numer = torch.zeros(3, dtype=torch.float64)
    denom = numer.clone()
    for first in range(16):
        choice = torch.full((len(truth),), first)
        category = sharing(inputs[3], choice)
        obs = residual[:, first : first + 1]
        for kind in range(3):
            member = (category == kind)[:, :, None, None, None]
            numer[kind] += (obs * residual * member).sum(dtype=torch.float64)
            denom[kind] += (obs.square() * member).sum(dtype=torch.float64)
    return torch.cat([(numer / denom).float(), torch.ones(1)])


@torch.no_grad()
def alternatives(inputs, choice, observed, networks, coeff):
    """Only observation allowed is the selected move, with the same three loads."""
    pred = inputs[1]
    shift = (observed - take(pred, choice))[:, None]
    category = sharing(inputs[3], choice)
    learned = torch.stack([net(inputs, choice, observed) for net in networks]).mean(0)
    return {
        "frozen": pred,
        "copy": pred + shift,
        "half": pred + 0.5 * shift,
        "shared": pred + coeff[category][:, :, None, None, None] * shift,
        "learned": learned,
    }


def metrics(pred, truth, active):
    valid = active.expand_as(truth).bool()
    err = (pred - truth).abs() * valid
    mae = err.sum((1, 2, 3, 4)) / valid.sum((1, 2, 3, 4))
    maxes = err.amax((2, 3, 4))
    wrong = (pred * truth <= 0) & (truth.abs() >= 5) & valid

    # Match the column with the largest signed increase separately for each wind.
    def critical(x):
        return x.masked_fill(~valid, -torch.inf).flatten(-2).argmax(-1)

    hits = (critical(pred) == critical(truth)) & valid.any((-1, -2))
    return torch.stack(
        [
            mae,
            maxes.amax(1),
            (maxes >= 5).sum(1),
            wrong.sum((1, 2, 3, 4)),
            hits.sum((1, 2)),
        ],
        1,
    )


def paired(a, b):
    rng = np.random.default_rng(781)
    delta = np.asarray(a - b, dtype=np.float64)
    means = rng.choice(delta, (5000, len(delta))).mean(1)
    return [delta.mean(), *np.quantile(means, [0.025, 0.975])]


def evaluate(group, networks, coeff, policy):
    inputs = stored(group)
    n = len(inputs[0])
    if policy == "warning":
        choice = inputs[2].argmax(1)
    elif policy == "random":
        choice = torch.from_numpy(np.random.default_rng(402).integers(0, 16, n))
    else:
        raise ValueError("Expected warning or random selection")
    truth, meta = labels(group)
    observed = take(truth, choice)
    collected = {}
    for ids in torch.arange(n).split(16):
        batch = tuple(x[ids] for x in inputs)
        predictions = alternatives(batch, choice[ids], observed[ids], networks, coeff)
        active = remaining(batch, choice[ids])
        for name, p in predictions.items():
            collected.setdefault(name, []).append(metrics(p, truth[ids], active))
    values = {k: torch.cat(v).double().numpy() for k, v in collected.items()}
    base = values["frozen"]
    methods = {}
    for key, v in values.items():
        methods[key] = {
            "mae_kN": v[:, 0].mean(),
            "worst_kN": v[:, 1].max(),
            "large_errors": int(v[:, 2].sum()),
            "wrong_sign_ge5": int(v[:, 3].sum()),
            "critical_hits": int(v[:, 4].sum()),
            "frames_improved": int((v[:, 0] < base[:, 0]).sum()),
            "frames_worse": int((v[:, 0] > base[:, 0]).sum()),
            "paired_mae_change_kN": paired(v[:, 0], base[:, 0]),
        }
    return {
        "selection": policy,
        "frames": n,
        "untested_moves": n * 15,
        "load_cases": n * 45,
        "methods": methods,
        "learned_minus_shared_kN": paired(
            values["learned"][:, 0], values["shared"][:, 0]
        ),
        "warnings": meta["warnings"],
        "solver": meta["solver"],
    }


def study():
    networks = [trained(s) for s in SEEDS]
    train, meta = labels("alternatives")
    coeff = slopes(stored("alternatives"), train)
    result = {"slopes": coeff.tolist()}
    for group in UPDATE_GROUPS:
        result[group] = {}
        for policy in ("warning", "random"):
            record = evaluate(group, networks, coeff, policy)
            if record["solver"] != meta["solver"]:
                raise ValueError("Solver changed between training and evaluation")
            result[group][policy] = record
            print(
                group,
                policy,
                [
                    (
                        name,
                        round(r["mae_kN"], 4),
                        r["large_errors"],
                        r["wrong_sign_ge5"],
                        r["frames_improved"],
                    )
                    for name, r in record["methods"].items()
                ],
                flush=True,
            )
    return result


if __name__ == "__main__":
    torch.set_num_threads(1)
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--check", action="store_true")
    args = p.parse_args()
    path = CACHE / "metrics.json"
    result = study()
    if args.check:
        if json.loads(path.read_text()) != result:
            raise ValueError("Update replay mismatch")
    else:
        path.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
