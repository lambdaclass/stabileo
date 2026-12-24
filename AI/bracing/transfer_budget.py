"""Spend 2,048 solver calls on pairs with different levels of coverage per building."""

import argparse
import json
from itertools import islice

import numpy as np
import torch
from transfer_data import PAIRS, ROOT, path, rows
from transfer_eval import compare, excess, predict, report, top3
from transfer_features import INPUTS, sample
from transfer_model import Ranker, teacher
from transfer_train import BUDGETS, SEEDS, arrays, optimize, restore

COUNTS = {"full": 15, "seven": 7, "three": 3, "cover": 3}
RUNS = (
    "seven",
    "three",
    "cover",
    "full_jepa",
    "full_response",
    "three_jepa",
    "three_response",
)
CHALLENGES = ("repeat", "combined")


def selections(policy, seed):
    k = COUNTS[policy]
    frames = 2048 // (1 + k)
    rng = np.random.default_rng(seed + 6200)
    for _ in range(frames):
        if policy == "cover":
            match = rng.permutation(6).reshape(3, 2)
            yield [PAIRS.index(tuple(sorted(edge))) for edge in match]
        elif policy == "full":
            yield list(range(len(PAIRS)))
        else:
            yield rng.permutation(len(PAIRS))[:k].tolist()


def restrict(row, selected):
    # Expose only acquired actions and matching solutions to the training code.
    batch = {k: row[k] for k in ("layout", "model", "stacks", "base")}
    for k in ("actions", "results"):
        batch[k] = [row[k][i] for i in selected]
    return batch


def fit(method, seed):
    if method not in RUNS:
        raise ValueError(method)
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    model = Ranker()
    policy, _, aux = method.partition("_")
    target = teacher(model) if aux == "jepa" else None
    idx = list(selections(policy, seed))
    n = len(idx)
    if sum(1 + len(ids) for ids in idx) != 2048:
        raise ValueError("Different simulation costs")
    samples = []
    for raw, ids in zip(islice(rows("train"), n), idx, strict=True):
        row = restrict(raw, ids)
        item = sample(row, False)
        if aux:
            item["after"] = sample(row, True)["after"]
        samples.append(item)
    data = {
        k: torch.tensor(np.stack([r[k] for r in samples]), dtype=torch.float32)
        for k in samples[0]
    }
    source = json.loads(path("train").with_suffix(".json").read_text())["data_sha256"]
    optimize(
        method,
        seed,
        n,
        model,
        target,
        [data[k] for k in INPUTS],
        data["ratio"],
        {"train": source},
        BUDGETS[128],
        after=data.get("after"),
    )


def score(group):
    torch.set_num_threads(1)
    x, truth, source = arrays(group)
    errors = {}
    for method in ("full", *RUNS, "response", "jepa", "equal_cost"):
        tag = "scratch" if method == "full" else method
        n = (
            len(list(selections(method.split("_")[0], SEEDS[0])))
            if method in RUNS
            else 128
        )
        logits = np.stack([predict(restore(tag, seed, n)[0], x) for seed in SEEDS])
        errors[method] = excess(top3(logits), truth.numpy())
    contrasts = [("three", "full"), ("seven", "full"), ("cover", "three")]
    for policy in ("three", "full"):
        contrasts.extend(
            [
                (policy + "_jepa", policy),
                (policy + "_response", policy),
                (policy + "_jepa", policy + "_response"),
            ]
        )
    return {
        "group": group,
        "frames": len(truth),
        "data_sha256": source,
        "seeds": list(SEEDS),
        "metrics": {k: report(v) for k, v in errors.items()},
        "paired": {
            f"{a} minus {b}": compare(errors[a], errors[b]) for a, b in contrasts
        },
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("phase", choices=("fit", "score", "check"))
    parser.add_argument("--method", choices=RUNS)
    parser.add_argument("--seed", type=int, choices=SEEDS)
    args = parser.parse_args()
    if args.phase == "fit":
        for method in [args.method] if args.method else RUNS:
            for seed in [args.seed] if args.seed else SEEDS:
                fit(method, seed)
    else:
        for group in CHALLENGES:
            data = score(group)
            dest = ROOT / f"budget-{group}.json"
            if args.phase == "check":
                if data != json.loads(dest.read_text()):
                    raise ValueError("Fixed-budget study changed")
            else:
                dest.write_text(json.dumps(data, allow_nan=False, indent=2) + "\n")
            print(
                group,
                {k: round(v["within"] * 100, 2) for k, v in data["metrics"].items()},
            )
