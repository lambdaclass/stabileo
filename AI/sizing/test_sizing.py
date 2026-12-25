"""Offline algebra checks and optional full Rust comparison on smaller catalogues."""

import argparse
import itertools
import json
from collections import Counter
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from envelope import EXTRA, guarded, sample, upper
from influence import AREA, DENSITY, GRAVITY, ROOT, Influence, design, direct, world
from robust import LOADS, TOL, channels, evaluate, fields_for, maxima
from search import (
    CHOICES,
    DRIFT_ATOL,
    EULER_RATIO,
    STRESS_MPA,
    TERMINAL,
    enumerate_designs,
    scenario,
)
from study import checked
from taper import assignments, split


def algebra():
    rng = np.random.default_rng(123)
    shift = rng.normal(size=(30, 3, 4, 2))
    assert np.all(sample(shift) <= upper(shift) + 1e-12)
    shift[:, 0] = 0
    np.testing.assert_allclose(sample(shift), upper(shift), rtol=1e-5)
    assert len(CHOICES) * len(TERMINAL) == 43750
    for h, count in ((2, 18643), (3, 11756), (4, 18643)):
        candidates = assignments(h)
        assert candidates.shape == (count, 4 * h)
        assert np.all(np.diff(candidates.reshape(count, 4, h), axis=2) <= 0)
        assert (candidates == 2).all(1).sum() == 1
    row, _, weights = scenario(590008)
    with np.testing.assert_raises(ValueError):
        design(row, (0, 0), [1, 1], weights[0])
    with np.testing.assert_raises(ValueError):
        Influence(row, [[0] * 5])
    with np.testing.assert_raises(ValueError):
        design(row, (0,), [5], weights[0])


def live():
    row, _, weights = scenario(590001, True)
    t = Influence(row, weights + EXTRA)
    edit = (7, 2, 3, 0)
    sizes = [2, 1, 3, 4]
    for bad in ([1, 1, 1], [0.0, 1.0, 2.0, 3.0], [-1, 1, 1, 1], [0, 0, 0, 5]):
        with np.testing.assert_raises(ValueError):
            t.solve(edit, bad)
    model = design(row, edit, sizes, weights[0])
    gravity = -sum(load["data"]["fz"] for load in model["loads"])
    kg = AREA[sizes] @ t.stack_lengths[list(edit)] * DENSITY
    np.testing.assert_allclose(
        gravity, len(t.columns) * 30 + kg * GRAVITY / 1000, rtol=1e-12
    )
    t.verify(edit, sizes)
    t.verify((0,), [0])
    t.verify(tuple(range(8)), [4] * 8)
    cut = t.n * 3 + t.ne
    np.testing.assert_allclose(
        t.full(edit, sizes)[:, :cut],
        t.full(edit[::-1], sizes[::-1])[:, :cut],
        atol=1e-8,
    )
    fields = t.full(edit, sizes)
    shift = t.drift_vectors(fields)
    measured, _ = direct(
        row, edit, sizes, [world.case_weights(147, 40), world.case_weights(302, 40)]
    )
    assert (
        np.linalg.norm(t.drift_vectors(measured), axis=-1).max()
        <= upper(shift[None])[0] + DRIFT_ATOL
    )
    cat = enumerate_designs(t, count=3)
    ref = cat.original()
    for valid in cat.limits(ref).values():
        assert valid[ref] and cat.mass[cat.best(valid)] <= cat.mass[ref] + 1e-6
    checked(t, cat, ref)
    assert guarded(t, cat, ref, cat.limits(ref)["peak"]) is not None
    # The same four full stacks represented in independent story zones
    # have identical steel, columns and reaction fields.
    zones = split(row, edit)
    z = Influence(zones, weights + LOADS)
    active = tuple(range(len(zones["stacks"])))
    choice = np.repeat(sizes, row["layout"][2])
    np.testing.assert_allclose(
        z.full(active, choice)[:3], fields[:3], rtol=1e-8, atol=1e-8
    )
    trial = assignments(row["layout"][2])[508]
    z.verify(active, trial.tolist())
    _, limit, _ = evaluate(z, *fields_for(z, active, trial[None]))
    unseen = [
        world.case_weights(deg, wind, gx, gy)
        for deg, wind, gx, gy in (
            (32, 40, 1.5, 1.5),
            (307, 23, -1.1, 0.62),
            (79, 40, -1.5, 1.5),
            (104, 0, 0, 0),
        )
    ]
    raw, _ = direct(zones, active, trial.tolist(), unseen)
    assert np.all(maxima(channels(z, raw[None])) <= limit[:, None] + TOL)


def block(job):
    index, tall, edits = job
    row, _, weights = scenario(index, tall)
    t = Influence(row, weights + EXTRA)
    choices = np.array(list(itertools.product((0, 2), repeat=4)))
    cat = enumerate_designs(t, choices, edits, count=3)
    records = []
    for i in range(len(cat.mass)):
        edit, sizes = cat.choice(i)
        audit, fields = t.verify(edit, sizes, return_fields=True)
        # Independently reconstruct peak drift via story-major nodal indexing.
        n = len(row["model"]["supports"])
        u = fields[:, : 3 * t.n].reshape(6, -1, n, 3)
        drift = (
            np.linalg.norm(np.diff(u[:3, :, :, :2], axis=1), axis=3).max(axis=(1, 2))
            / t.points[n, 2]
        )
        np.testing.assert_allclose(cat.drift[i], drift, rtol=0, atol=DRIFT_ATOL)
        start = 3 * t.n + t.ne
        area = np.repeat(AREA[sizes], t.stacks.shape[1])
        forces = fields[:3, start : start + len(area)]
        stress = (abs(forces) / area).max() / 1000
        lengths = t.length.reshape(8, -1)[list(edit)].ravel()
        # Direct Euler ratio using the geometry of the two test sections.
        inertia = (
            np.where(area == AREA[0], (70**4 - 62**4) / 12, (110**4 - 100**4) / 12)
            * 1e-12
        )
        ratio = (
            np.maximum(0, -forces) * lengths**2 / (np.pi**2 * t.modulus * inertia)
        ).max()
        np.testing.assert_allclose(
            [cat.mass[i], cat.ratio[i], cat.stress[i]],
            [DENSITY * (area @ lengths), ratio, stress],
            atol=1e-9,
            rtol=1e-9,
        )
        assert cat.screened[i] == (stress <= STRESS_MPA and ratio <= EULER_RATIO)
        records.append(audit)
    return records


def exhaustive(workers):
    jobs = [
        (index, tall, TERMINAL[i : i + 10])
        for index, tall in [(595000, False), (595001, True)]
        for i in range(0, len(TERMINAL), 10)
    ]
    with ProcessPoolExecutor(workers) as pool:
        audits = list(itertools.chain.from_iterable(pool.map(block, jobs)))
    result = {
        "designs": len(audits),
        "rust_solves": 6 * len(audits),
        "warnings": dict(sum((Counter(a["warnings"]) for a in audits), Counter())),
        "max_difference": {
            k: max(a[k] for a in audits)
            for k in ("translation_m", "axial_kN", "reaction_components")
        },
    }
    ROOT.mkdir(exist_ok=True, parents=True)
    (ROOT / "audit.json").write_text(
        json.dumps(result, indent=2, allow_nan=False) + "\n"
    )
    print(result)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true")
    parser.add_argument("--exhaustive", action="store_true")
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()
    algebra()
    if args.live:
        live()
    if args.exhaustive:
        exhaustive(args.workers)
    print("Sizing checks passed")
