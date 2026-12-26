"""Repeat the two-zone study on unseen frames with extra outcomes after selection."""

import argparse
import json
from collections import Counter
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from influence import REFERENCE, ROOT, Influence, direct, world
from search import DRIFT_ATOL, enumerate_designs, scenario
from second_order import analysis
from taper import run, split, summarize

START = 610000
COUNT = 384


def probe(row, weights, solution):
    fields, alerts = direct(row, solution["edit"], solution["sizes"], weights)
    n = len(row["model"]["supports"])
    nz = row["layout"][2]
    xyz = fields[:, : 3 * n * (nz + 1)].reshape(len(weights), nz + 1, n, 3)
    drift = (
        np.linalg.norm(np.diff(xyz[..., :2], axis=1), axis=-1).max(axis=(1, 2))
        / row["model"]["nodes"][n + 1]["z"]
    )
    np.testing.assert_allclose(drift[:3], solution["drift"], atol=DRIFT_ATOL, rtol=0)
    roof = np.linalg.norm(xyz[:3, -1, :, :2], axis=-1).max(axis=1)
    support = fields[:3, -6 * n :].reshape(3, n, 6)
    vertical = np.abs(support[:, :, 2]).max(axis=1)
    pd = []
    warnings = Counter()
    for w, expected in zip(weights[:3], drift[:3], strict=True):
        val, notes = analysis(row, solution, w, expected)
        pd.append(val)
        warnings.update(notes)
    return (
        {
            "roof": roof,
            "vertical": vertical,
            "pdelta": np.array(pd),
            "extra_wind": drift[3:],
        },
        alerts,
        warnings,
    )


def compare(index):
    tall = (index - START) % 3 == 2
    row, cases, w = scenario(index, tall)
    table = Influence(row, w)
    baseline = enumerate_designs(table, np.array([[REFERENCE] * 4]))
    ref = baseline.original()
    if ref is None:
        raise ValueError("Frame missing a qualifying baseline")
    result = run(
        {
            "index": index,
            "tall": tall,
            "solutions": {"0": baseline.record(ref)},
            "ids": {"original": 0},
        }
    )
    # The additional eccentric winds are unavailable to the optimizer.
    extra = [
        world.case_weights(cases[0][0] + offset, 40, x, y)
        for offset, x, y in ((45, 1.5, 1.5), (135, -1.5, 1.5), (270, 1.5, -1.5))
    ]
    test = split(row, result["edit"])
    measurements = {}
    calls = Counter()
    alerts = Counter()
    warnings = Counter()
    for name in ("original", "strict", "protected"):
        i = result["ids"][name]
        if i is None:
            raise ValueError("Missing finalist")
        if i not in measurements:
            measurements[i], a, b = probe(test, w + extra, result["checks"][i])
            calls["direct"] += 6
            calls["pdelta"] += 3
            alerts.update(a)
            warnings.update(b)
    outcomes = {}
    for name in ("strict", "protected"):
        revised = measurements[result["ids"][name]]
        base = measurements[result["ids"]["original"]]
        outcomes[name] = {
            k: [
                float(100 * (v.max() / base[k].max() - 1)),
                float(100 * (v / base[k] - 1).max()),
            ]
            for k, v in revised.items()
        }
    for solution in result["checks"].values():
        calls["direct"] += 6
        alerts.update(solution["audit"]["warnings"])
    alerts.update(result["basis_alerts"])
    alerts.update(table.warnings)
    calls["basis_rhs"] += result["basis_rhs"] + table.solves
    return result, outcomes, calls, alerts, warnings


def report(records):
    out = {
        "solver": world.digest(world.SOLVER),
        "first": START,
        "savings": summarize([r[0] for r in records]),
    }
    for i, name in enumerate(("calls", "linear_warnings", "pdelta_warnings"), 2):
        out[name] = dict(sum((r[i] for r in records), Counter()))
    for name in ("strict", "protected"):
        out[name] = {}
        for key in records[0][1][name]:
            values = np.array([r[1][name][key] for r in records])
            out[name][key] = {
                "worse_peak": int((values[:, 0] > 1e-5).sum()),
                "worse_one_or_more": int((values[:, 1] > 1e-5).sum()),
                "max_peak_increase_pct": float(values[:, 0].max()),
                "peak_over_one_pct": int((values[:, 0] > 1).sum()),
            }
    return out


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--workers", type=int, default=2)
    p.add_argument("--check", action="store_true")
    args = p.parse_args()
    rows = []
    with ProcessPoolExecutor(args.workers) as pool:
        for i, r in enumerate(pool.map(compare, range(START, START + COUNT)), 1):
            rows.append(r)
            if i % 48 == 0:
                print(i, flush=True)
    summary = report(rows)
    print(summary)
    path = ROOT / "confirmation.json"
    if args.check:
        if json.loads(path.read_text()) != summary:
            raise ValueError("Confirmation replay mismatch")
    else:
        path.write_text(json.dumps(summary, indent=2, allow_nan=False) + "\n")
