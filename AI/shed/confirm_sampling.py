"""Frozen comparison of three 96-brief methods on new, independently generated cases."""

import argparse
import json
import random
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from acquisition import PERMUTATIONS, ROOT, coverage, folder, restore
from catalogue import DESIGNS, STRESS, TRAVEL, binary, fingerprint, request
from compare import metrics, passes
from search import (
    LIMITS,
    START,
    actions,
    briefs,
    forecast,
    measure,
    quantities,
    ranked,
    state,
)
from statics import direct, permitted, winner

METHODS = ("coverage_jepa", "random_jepa", "coverage_direct")
GROUPS = ("regular", "long")
COUNT = 512


def brief(group, index):
    rng = random.Random(f"shed-confirm-1/{group}-{index}")

    def draw(a, b):
        return round(rng.uniform(a, b), 5)

    return {
        "span": draw(33, 37) if group == "long" else draw(24, 32),
        "depth": draw(3, 5),
        "lift": draw(0, 1.5),
        "gravity": draw(5, 11),
        "uplift": draw(7, 14),
    }


def frozen():
    pool = [b for _, b in briefs("train")]
    features = state(pool, np.tile(LIMITS, (len(pool), 1)))[:, :5].numpy()
    source = fingerprint()
    nets = {name: [] for name in METHODS}
    for seed in PERMUTATIONS:
        order = np.random.default_rng(seed).permutation(len(pool)).tolist()
        choices = {"coverage": coverage(order[:24], features, 96), "random": order[:96]}
        for name in METHODS:
            mode, kind = name.split("_")
            nets[name].append(
                restore(folder(seed) / f"{mode}-96-{kind}.pt", choices[mode], source)
            )
    return nets


def verify(exe, b, table, selected):
    borderline = np.any(abs(table[:, 1::2] - STRESS) <= 1e-6, axis=1) | np.any(
        abs(table[:, 2::2] - TRAVEL) <= 1e-6, axis=1
    )
    keys = set(selected).union(map(int, np.flatnonzero(borderline)))
    best = winner(table)
    if best is not None:
        keys.add(best)
    if exe is None:
        # Reconstruct the expected cost as part of a saved replay.
        return 2 * len(keys)
    for key in sorted(keys):
        mask, *sizes = DESIGNS[key]
        row = metrics(request(exe, "check", b, mask=mask, sizes=sizes))
        np.testing.assert_allclose(row, table[key], atol=1e-6, rtol=0)
        if passes(row) != passes(table[key]):
            raise ValueError("Unresolved boundary case")
    return 2 * len(keys)


def trial(exe, nets, edits, b):
    table = direct(b)
    if not np.isfinite(table).all():
        raise ValueError("Non-finite case")
    mass = quantities(b)
    np.testing.assert_allclose(mass, table[:, 0], atol=1e-6, rtol=0)
    orders = [
        ranked(mass, forecast(model, edits, b, table[START, 1:]))[:3]
        for method in METHODS
        for model in nets[method]
    ]
    keys = {START, *(int(index) for order in orders for index in order)}
    calls = verify(exe, b, table, keys)
    if not permitted(table).any():
        return None, calls
    outcomes = np.array([measure(table, order, (3,))[0] for order in orders])
    return outcomes.reshape(len(METHODS), len(PERMUTATIONS), 3), calls


def interval(groups):
    """Bootstrap paired differences within span ranges, keeping replicates together."""
    rng = np.random.default_rng(2140)
    n = sum(map(len, groups))
    draws = np.zeros(5000)
    for values in groups:
        for batch in draws.reshape(-1, 100):
            batch += values[
                rng.integers(len(values), size=(len(batch), len(values)))
            ].sum(axis=1)
    return [
        round(float(v) * 100, 3)
        for v in (
            sum(v.sum() for v in groups) / n,
            *np.quantile(draws / n, [0.025, 0.975]),
        )
    ]


def run(exe, workers):
    nets = frozen()
    edits = actions()
    groups = {}
    results = {}
    known = {
        tuple(b.values())
        for phase in ("train", "validation", "test", "long")
        for _, b in briefs(phase)
    }
    with ThreadPoolExecutor(workers) as pool:
        for group in GROUPS:
            examples = [brief(group, i) for i in range(COUNT)]
            keys = {tuple(b.values()) for b in examples}
            if len(keys) != COUNT or keys & known:
                raise ValueError("Repeated brief")
            known.update(keys)
            rows = []
            calls = 0
            for n, (outcome, cost) in enumerate(
                pool.map(lambda b: trial(exe, nets, edits, b), examples), 1
            ):
                if outcome is not None:
                    rows.append(outcome)
                calls += cost
                if n % 64 == 0:
                    print(group, n, calls, flush=True)
            groups[group] = np.stack(rows)
            results[group] = {
                "briefs": COUNT,
                "eligible": len(rows),
                "rust_load_cases": calls,
                "counts": {
                    name: groups[group][:, i].sum(axis=0).tolist()
                    for i, name in enumerate(METHODS)
                },
            }
    paired = {}
    for i, other in enumerate(METHODS[1:], 1):
        diff = [(g[:, 0, :, 1] - g[:, i, :, 1]).mean(axis=1) for g in groups.values()]
        paired["coverage_jepa minus " + other] = interval(diff)
    return {
        "permutations": list(PERMUTATIONS),
        "metrics": ["pass", "within_one_percent", "exact"],
        "groups": results,
        "paired_points": paired,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--solver", type=Path, help="Prebuilt stabileo-shed executable")
    parser.add_argument("--workers", type=int, choices=range(1, 5), default=2)
    parser.add_argument(
        "--check",
        action="store_true",
        help="Replay counts without repeating Rust verification",
    )
    args = parser.parse_args()
    path = ROOT / "confirmation.json"
    data = run(None if args.check else args.solver or binary(), args.workers)
    if args.check:
        expected = json.loads(path.read_text())
        if data != expected:
            raise ValueError("Sampling confirmation changed")
    else:
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(data, allow_nan=False, indent=2) + "\n")
        tmp.replace(path)
    print(data)
