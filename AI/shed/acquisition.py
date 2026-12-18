"""Replay a fixed-budget training experiment on the 384 labelled shed briefs."""

import argparse
import json
from time import perf_counter

import numpy as np
import torch
from catalogue import DESIGNS, OUTPUT, SPLITS, fingerprint
from search import (
    KINDS,
    LIMITS,
    SEEDS,
    START,
    Transition,
    actions,
    fit,
    forecast,
    load,
    measure,
    quantities,
    ranked,
    state,
)

ROOT = OUTPUT / "acquisition"
BUDGETS = (24, 48, 96)
STRATEGIES = ("random", "coverage", "disagreement")
PERMUTATIONS = (20261218, 20261219, 20261220)


def cost(n):
    return 2 * (SPLITS["train"] + n * (len(DESIGNS) - 1))


def coverage(selected, features, size):
    chosen = list(selected)
    if (
        not chosen
        or not len(chosen) <= size <= len(features)
        or len(set(chosen)) != len(chosen)
        or min(chosen) < 0
        or max(chosen) >= len(features)
        or not np.isfinite(features).all()
    ):
        raise ValueError("Invalid coverage request")
    while len(chosen) < size:
        delta = features[:, None, :] - features[chosen]
        nearest = np.sum(delta**2, axis=-1).min(axis=1)
        nearest[chosen] = -1
        chosen.append(int(nearest.argmax()))
    return chosen


@torch.no_grad()
def score(nets, edits, before, mass):
    """Needs one known response and the design masses. No hidden label input."""
    predictions = torch.stack(
        [net(before.expand(len(edits), -1), edits)[0] for net in nets]
    )
    shortlist = ranked(mass, predictions.mean(0).exp().numpy())
    peak = predictions.numpy()[:, shortlist].max(axis=-1)
    return float(peak.std(axis=0).max())


def acquire(strategy, selected, size, x, masses, nets, edits, order):
    if strategy == "random":
        if order[: len(selected)] != selected:
            raise ValueError("Random prefix changed")
        return order[:size]
    if strategy == "coverage":
        return coverage(selected, x[:, :5].numpy(), size)
    if strategy != "disagreement":
        raise ValueError(strategy)
    values = [
        (-score(nets, edits, x[i : i + 1], masses[i]), i)
        for i in range(len(x))
        if i not in selected
    ]
    return [*selected, *[i for _, i in sorted(values)[: size - len(selected)]]]


def restore(path, chosen, source):
    data = torch.load(path, map_location="cpu", weights_only=True)
    if data["source"] != source or data["selected"] != chosen or data["seeds"] != SEEDS:
        raise ValueError("Training selection or source changed")
    nets = []
    for _, weights in zip(SEEDS, data["states"], strict=True):
        net = Transition()
        net.load_state_dict(weights)
        nets.append(net.eval())
    return nets


def ensemble(directory, label, kind, chosen, x, rows, source, check):
    path = directory / f"{label}-{kind}.pt"
    if check:
        return restore(path, chosen, source)
    target = torch.tensor(
        np.log(rows[chosen, :, 1:] / LIMITS), dtype=torch.float32
    ).reshape(-1, 4)
    nets = [fit(kind, seed, x[chosen], target).eval() for seed in SEEDS]
    data = {
        "source": source,
        "selected": chosen,
        "seeds": SEEDS,
        "states": [net.state_dict() for net in nets],
    }
    tmp = path.with_suffix(".tmp")
    torch.save(data, tmp)
    tmp.replace(path)
    return nets


def evaluate(nets, edits, dataset):
    result = {}
    for group, (briefs, rows) in dataset.items():
        counts = np.zeros(3, dtype=int)
        eligible = 0
        for b, table in zip(briefs, rows, strict=True):
            predicted = forecast(nets, edits, b, table[START, 1:])
            order = ranked(quantities(b), predicted)
            outcome = measure(table, order[:3], (3,))
            if outcome is not None:
                eligible += 1
                counts += outcome[0]
        result[group] = {
            "eligible": eligible,
            "pass": int(counts[0]),
            "within_one_percent": int(counts[1]),
            "exact": int(counts[2]),
        }
    return result


def folder(permutation):
    return ROOT if permutation == PERMUTATIONS[0] else ROOT / str(permutation)


def run(check, permutation):
    directory = folder(permutation)
    directory.mkdir(parents=True, exist_ok=True)
    source = fingerprint()
    pool, rows = load("train")
    x = state(pool, rows[:, START, 1:])
    order = np.random.default_rng(permutation).permutation(len(pool)).tolist()
    masses = [quantities(b) for b in pool]
    edits = actions()
    studies = []

    def train(label, chosen):
        if len(chosen) != len(set(chosen)) or not set(chosen) <= set(order):
            raise ValueError("Invalid training subset")
        print(label, len(chosen), cost(len(chosen)), flush=True)
        models = {
            kind: ensemble(directory, label, kind, chosen, x, rows, source, check)
            for kind in KINDS
        }
        studies.append((label, chosen, models))
        return models["direct"]

    initial = order[: BUDGETS[0]]
    shared = train("shared", initial)
    for strategy in STRATEGIES:
        selected = initial
        nets = shared
        for n in BUDGETS[1:]:
            selected = acquire(strategy, selected, n, x, masses, nets, edits, order)
            if len(selected) != n:
                raise ValueError("Incomplete selection")
            nets = train(f"{strategy}-{n}", selected)
    # Load the test sets only after every acquisition and fit is finished.
    tests = {key: load(key) for key in ("test", "long")}
    result = {}
    for label, chosen, models in studies:
        result[label] = {
            "training_load_cases": cost(len(chosen)),
            "train_indices": chosen,
            "scores": {
                kind: evaluate(nets, edits, tests) for kind, nets in models.items()
            },
        }
        print(label, result[label]["scores"], flush=True)
    path = directory / "results.json"
    if check:
        if result != json.loads(path.read_text()):
            raise ValueError("Saved acquisition replay changed")
    else:
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(result, allow_nan=False, indent=2) + "\n")
        tmp.replace(path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument(
        "--permutation",
        type=int,
        choices=PERMUTATIONS,
        help="Use one of the three predefined starting samples. Training defaults to the first. Checking defaults to all saved runs.",
    )
    args = parser.parse_args()
    start = perf_counter()
    permutations = [args.permutation or PERMUTATIONS[0]]
    if args.check and args.permutation is None:
        permutations = [
            p for p in PERMUTATIONS if (folder(p) / "results.json").is_file()
        ]
        if not permutations:
            parser.error("Train at least one sampling experiment before checking")
    for permutation in permutations:
        print("Starting permutation", permutation, flush=True)
        run(args.check, permutation)
    print(f"Elapsed {perf_counter() - start:.1f} s")
