"""Evaluate a fixed geometric mean of two shed forecasts on fresh synthetic briefs."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor

import confirm_sampling as study
import numpy as np

METHODS = ("jepa", "direct", "blend")
FIRST = 10000
SIZE = 512


def trial(b, pairs, edits, exe):
    table = study.direct(b)
    if not np.isfinite(table).all():
        raise ValueError("Non-finite result")
    mass = study.quantities(b)
    np.testing.assert_allclose(table[:, 0], mass, atol=1e-6, rtol=0)
    keys = {study.START}
    rows = []
    eligible = study.permitted(table).any()
    for jepa, direct in pairs:
        a = study.forecast(jepa, edits, b, table[study.START, 1:])
        z = study.forecast(direct, edits, b, table[study.START, 1:])
        orders = [study.ranked(mass, p)[:3] for p in (a, z, np.sqrt(a * z))]
        for order in orders:
            keys.update(map(int, order))
        if eligible:
            rows.append([study.measure(table, o, (3,))[0] for o in orders])
    calls = study.verify(exe, b, table, keys)
    return (np.array(rows) if eligible else None), calls


def run(exe):
    nets = study.frozen()
    pairs = list(zip(nets["coverage_jepa"], nets["coverage_direct"], strict=True))
    edits = study.actions()
    known = {
        tuple(b.values())
        for phase in ("train", "validation", "test", "long")
        for _, b in study.briefs(phase)
    }
    known.update(
        tuple(study.brief(g, n).values())
        for g in study.GROUPS
        for n in range(study.COUNT)
    )
    groups = []
    calls = 0
    summary = {}
    for group in study.GROUPS:
        batch = [study.brief(group, i) for i in range(FIRST, FIRST + SIZE)]
        keys = {tuple(b.values()) for b in batch}
        if len(keys) != SIZE or keys & known:
            raise ValueError("Repeated brief")
        known.update(keys)
        acc = []
        with ThreadPoolExecutor(2) as pool:
            for outcome, cost in pool.map(lambda b: trial(b, pairs, edits, exe), batch):
                calls += cost
                if outcome is not None:
                    acc.append(outcome)
        groups.append(np.stack(acc))
    for name, g in zip(
        (*study.GROUPS, "all"), [*groups, np.concatenate(groups)], strict=True
    ):
        summary[name] = {
            "eligible": len(g),
            "counts": {
                method: g[:, :, i].sum(axis=0).tolist()
                for i, method in enumerate(METHODS)
            },
        }
    return {
        "first_index": FIRST,
        "per_group": SIZE,
        "permutations": list(study.PERMUTATIONS),
        "metrics": ["pass", "within_one_percent", "exact"],
        "groups": summary,
        "rust_load_cases": calls,
        "paired_points": {
            f"blend minus {other}": study.interval(
                [(g[:, :, 2, 1] - g[:, :, i, 1]).mean(axis=1) for g in groups]
            )
            for i, other in enumerate(METHODS[:2])
        },
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--check",
        action="store_true",
        help="Recompute without Rust and compare with the saved run",
    )
    args = parser.parse_args()
    result = run(None if args.check else study.binary())
    path = study.ROOT / "blend.json"
    if args.check:
        if result != json.loads(path.read_text()):
            raise ValueError("Blend results changed")
    else:
        path.write_text(json.dumps(result, allow_nan=False, indent=2) + "\n")
    print(result["paired_points"])
