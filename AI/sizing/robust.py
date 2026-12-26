"""Bound an entire family of uneven winds, with explicit comparison limits."""

import argparse
import itertools
import json
from collections import Counter
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from envelope import components, sample, upper, wind_checks
from influence import REFERENCE, ROOT, Influence, direct, world
from search import (
    DRIFT_ATOL,
    EULER_RATIO,
    FORCE_ATOL,
    STRESS_MPA,
    enumerate_designs,
    scenario,
)
from taper import catalogue, split

START = 620000
COUNT = 384
# Endpoint patterns in X with opposite Y gradients, then Y with opposite X gradients.
LOADS = [
    world.case_weights(0, 0),
    *[np.array([2, 0, s * 3, 0, 1]) for s in (-1, 1)],
    *[np.array([0, 2, 0, s * 3, 1]) for s in (-1, 1)],
]
CORNERS = [(3, i, j) for i, j in itertools.product((4, 5), (6, 7))]
TOL = np.array([DRIFT_ATOL, FORCE_ATOL, 1e-10, FORCE_ATOL])
# Always preserve drift and compression limits on each of the three original cases.
# A budget applies to four envelope maxima and two extra per-case checks.
BUDGETS = (0, 1, 3)


def channels(t, fields):
    b, c, _ = fields.shape
    n = len(t.row["model"]["supports"])
    drift = t.drift_vectors(fields.reshape(b * c, -1)).reshape(b, c, -1, 2)
    compression = -fields[:, :, 3 * t.n + t.columns]
    roof = fields[:, :, : 3 * t.n].reshape(b, c, -1, 3)[:, :, -n:, :2]
    reactions = fields[:, :, -6 * n :].reshape(b, c, n, 6)[:, :, :, 2]
    return drift, compression, roof, reactions


def maxima(values):
    d, p, u, r = values
    return np.stack(
        [
            np.linalg.norm(d, axis=-1).max(-1),
            np.maximum(0, p.max(-1)),
            np.linalg.norm(u, axis=-1).max(-1),
            abs(r).max(-1),
        ],
        axis=-1,
    )


def scalar_max(field, absolute):
    g, x, y = components(field)
    offset = abs(g) if absolute else g
    return np.maximum(0, (offset + np.hypot(x, y)).max(1))


def evaluate(t, fields, axial, bars, sizes, *, lower=False):
    values = channels(t, fields)
    bounds = []
    screens = []
    # For fixed azimuth, the response is affine in the two gradients. A convex
    # maximum over their rectangle is attained at a corner. Gravity is unchanged.
    norm = sample if lower else upper
    for corner in CORNERS:
        d, p, u, r = (v[:, corner] for v in values)
        bounds.append(
            np.stack(
                [norm(d), scalar_max(p, False), norm(u), scalar_max(r, True)], axis=1
            )
        )
        s, e = wind_checks(t, axial[:, corner], bars, sizes)
        screens.append((s <= STRESS_MPA) & (e <= EULER_RATIO))
    return (
        maxima([v[:, :3] for v in values]),
        np.max(bounds, axis=0),
        np.all(screens, axis=0),
    )


def fields_for(t, edit, sizes):
    axial, bars, areas = t.solve(edit, sizes)
    fields = (
        t.applied[None] + (areas @ t.dead[list(edit)])[:, None] - axial @ t.probes[bars]
    )
    return fields, axial, bars, sizes


def allowed(values, base, budget):
    cases, limits, screen = values
    original, bounds, _ = base
    scale = 1 + budget / 100
    threshold = original * np.array([1, 1, scale, scale])
    return (
        screen
        & (cases <= threshold + TOL).all(axis=(1, 2))
        & (limits <= bounds * scale + TOL).all(axis=1)
    )


def measure(t, cat, i):
    edit, sizes = cat.choice(i)
    audit, result = t.verify(edit, sizes, return_fields=True)
    cut = 3 * t.n + t.ne
    bars = np.arange(len(t.length))
    axial = result[None, :, cut : cut + len(bars)]
    return audit, (result[None], axial, bars, np.array([sizes]))


def compare(index):
    row, cases, weights = scenario(index, (index - START) % 3 == 2)
    base_table = Influence(row, weights)
    initial = enumerate_designs(base_table, np.array([[REFERENCE] * 4]))
    edit, _ = initial.choice(initial.original())
    t = Influence(split(row, edit), weights + LOADS)
    cat = catalogue(t)
    ref = cat.original()
    np.testing.assert_allclose(
        cat.drift[ref], initial.drift[initial.original()], rtol=0, atol=DRIFT_ATOL
    )
    ref_audit, reference = measure(t, cat, ref)
    base = evaluate(t, *reference, lower=True)
    feasible = cat.limits(ref)["strict"]
    ids = np.flatnonzero(feasible & (cat.mass < cat.mass[ref] - 1e-6))
    keep = np.zeros((len(BUDGETS), len(cat.mass)), bool)
    keep[:, ref] = base[2][0]
    selection = cat.choice(ref)[0]
    for offset in range(0, len(ids), 256):
        group = ids[offset : offset + 256]
        values = evaluate(t, *fields_for(t, selection, cat.sizes[group]))
        for k, budget in enumerate(BUDGETS):
            keep[k, group] = allowed(values, base, budget)
    picks = [cat.best(ok) for ok in keep]
    checks = {ref: ref_audit}
    probes = {}
    # Independent, off-axis, interior and edge samples of the box after selection.
    extra = [
        world.case_weights(cases[0][0] + offset, m, x, y)
        for offset, m, x, y in (
            (37, 40, 1.5, -1.5),
            (141, 40, -1.5, 1.5),
            (263, 31, 0.7, -0.6),
        )
    ]
    alerts = Counter()
    for i in sorted(set(picks + [ref]) - {None}):
        if i != ref:
            checks[i], measured = measure(t, cat, i)
        else:
            measured = reference
        values = evaluate(t, *measured)
        for k, budget in enumerate(BUDGETS):
            if picks[k] == i and i != ref and not allowed(values, base, budget)[0]:
                raise ValueError("Failed direct envelope comparison")
        response, notes = direct(t.row, *cat.choice(i), extra)
        alerts.update(notes)
        actual = maxima(channels(t, response[None]))
        if np.any(actual > values[1][:, None] + TOL):
            raise ValueError("A sample exceeded the bound")
        probes[i] = actual[0, :, 0]
    savings = []
    for i in picks:
        if i is None:
            savings.append(None)
        else:
            savings.append(
                [
                    float(100 * (1 - cat.mass[i] / cat.mass[ref])),
                    float(100 * (probes[i].max() / probes[ref].max() - 1)),
                ]
            )
    for audit in checks.values():
        alerts.update(audit["warnings"])
    return {
        "savings": savings,
        "valid_original": bool(base[2][0]),
        "direct": 11 * len(checks),
        "basis": base_table.solves + t.solves,
        "alerts": alerts + base_table.warnings + t.warnings,
    }


def report(rows):
    result = {
        "frames": len(rows),
        "first": START,
        "solver": world.digest(world.SOLVER),
        "reference_screened": sum(r["valid_original"] for r in rows),
        "direct": sum(r["direct"] for r in rows),
        "basis": sum(r["basis"] for r in rows),
        "alerts": dict(sum((r["alerts"] for r in rows), Counter())),
    }
    for k, budget in enumerate(BUDGETS):
        data = np.array([r["savings"][k] for r in rows if r["savings"][k] is not None])
        result[str(budget)] = {
            "eligible": len(data),
            "lighter": int((data[:, 0] > 1e-6).sum()),
            "mean_saved_pct": float(data[:, 0].mean()),
            "median_saved_pct": float(np.median(data[:, 0])),
            "new_triplet_worse": int((data[:, 1] > 1e-5).sum()),
            "max_new_triplet_increase_pct": float(data[:, 1].max()),
        }
    return result


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--workers", type=int, default=2)
    p.add_argument("--check", action="store_true")
    args = p.parse_args()
    rows = []
    with ProcessPoolExecutor(args.workers) as pool:
        for j, record in enumerate(pool.map(compare, range(START, START + COUNT)), 1):
            rows.append(record)
            if j % 48 == 0:
                print(j, flush=True)
    result = report(rows)
    print(result)
    path = ROOT / "robust.json"
    if args.check:
        if result != json.loads(path.read_text()):
            raise ValueError("Wind envelope replay mismatch")
    else:
        path.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
