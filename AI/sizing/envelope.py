"""Bounds for any uniform horizontal wind azimuth in the linear model."""

import numpy as np
from influence import AREA, INERTIA, world
from search import DRIFT_ATOL, EULER_RATIO, STRESS_MPA

# Last three right-hand sides include identical gravity and candidate brace weight.
EXTRA = [
    world.case_weights(0, 0),
    world.case_weights(0, 40),
    world.case_weights(90, 40),
]


def components(values):
    g, gx, gy = values[:, -3:].swapaxes(0, 1)
    return g, gx - g, gy - g


def upper(shift):
    """max ||g + M w|| <= ||g|| + sigma_max(M) for each column, ||w|| <= 1."""
    g, x, y = components(shift)
    a, b, c = (x * x).sum(-1), (x * y).sum(-1), (y * y).sum(-1)
    sigma = np.sqrt((a + c + np.hypot(a - c, 2 * b)) / 2)
    return (np.linalg.norm(g, axis=-1) + sigma).max(axis=1)


def profile(shift, count):
    g, x, y = components(shift)
    angle = (2 * np.pi * np.arange(count) / count)[None, :, None, None]
    field = g[:, None] + x[:, None] * np.cos(angle) + y[:, None] * np.sin(angle)
    return np.linalg.norm(field, axis=-1).max(axis=2)


def sample(shift, count=720):
    return profile(shift, count).max(axis=1)


def wind_checks(table, axial, bars, sizes):
    """Exact extrema for scalar brace force under uniform winds."""
    g, x, y = components(axial)
    amplitude = np.hypot(x, y)
    sections = np.repeat(sizes, table.stacks.shape[1], axis=1)
    pcr = np.pi**2 * table.modulus * INERTIA[sections] / table.length[bars] ** 2
    return (
        np.max((abs(g) + amplitude) * 0.001 / AREA[sections], axis=1),
        np.max(np.maximum(0, amplitude - g) / pcr, axis=1),
    )


def guarded(table, cat, ref, feasible):
    """Return the lightest candidate passing a sufficient all-angle test.
    The reference's sampled peak is a lower bound on its true maximum.
    Search up to the original mass. A failed bound doesn't imply infeasibility.
    """
    if not np.array_equal(table.weights[-3:], EXTRA):
        raise ValueError("Missing wind basis")
    baseline = table.drift_vectors(table.full(*cat.choice(ref)))
    threshold = sample(baseline[None])[0]

    def project(fields):
        return table.drift_vectors(fields).reshape(len(fields), -1)

    applied, dead, probes = map(project, (table.applied[-3:], table.dead, table.probes))
    keep = np.zeros_like(feasible)
    eligible = feasible & (cat.mass <= cat.mass[ref] + 1e-6)
    for edit in np.unique(cat.edits[eligible], axis=0):
        ids = np.flatnonzero(eligible & (cat.edits == edit).all(1))
        sizes = cat.sizes[ids]
        axial, bars, areas = table.solve(tuple(edit), sizes)
        stress, ratio = wind_checks(table, axial, bars, sizes)
        shift = (
            applied[None] + (areas @ dead[edit])[:, None] - axial[:, -3:] @ probes[bars]
        )
        limit = upper(shift.reshape(len(ids), 3, -1, 2))
        keep[ids] = (
            (limit <= threshold + DRIFT_ATOL)
            & (stress <= STRESS_MPA)
            & (ratio <= EULER_RATIO)
        )
        # An unchanged frame trivially meets its own drift limit.
        if ref in ids:
            j = np.flatnonzero(ids == ref)[0]
            keep[ref] = stress[j] <= STRESS_MPA and ratio[j] <= EULER_RATIO
    return cat.best(keep)
