"""From roof load points and seat windows to variable-joint graphs and discrete tubes."""

import warnings
from itertools import pairwise

import numpy as np

from .mechanics import (
    AREA,
    FIXED,
    RHO,
    Design,
    G,
    Mechanism,
    capacity,
    evaluate,
    external,
    free_dofs,
    geometry,
    ground,
)


def conventional(b, section=5):
    """Fixed six-bay X comparator, using the same load points and tube list."""
    points = [
        (0, 0),
        (b.span, 0),
        *b.ports(),
        *((b.span * i / 6, 0) for i in range(1, 6)),
    ]
    lower = [0, 9, 10, 11, 12, 13, 1]
    edges = [(v, k + 2, section) for k, v in enumerate(lower)]
    for k, (i, j) in enumerate(pairwise(lower)):
        edges.extend(
            [
                (i, j, section),
                (k + 2, k + 3, section),
                (i, k + 3, section),
                (j, k + 2, section),
            ]
        )
    return Design.make(points, edges)


def seed_points(b, rng, locked=False):
    """No initial edges. Sample interior joint counts, heights and nonuniform positions."""
    seat = 0 if locked else b.seat_zone
    lo, hi = rng.uniform(0, seat), b.span - rng.uniform(0, seat)
    count = int(rng.integers(4, 8))
    fraction = (np.arange(1, count + 1) + rng.uniform(-0.28, 0.28, count)) / (count + 1)
    x = lo + (hi - lo) * fraction
    amplitude = rng.uniform(0.03, 0.35)
    z = b.depth * amplitude * (0.25 + rng.uniform(0, 0.7, count))
    return [(lo, 0), (hi, 0), *b.ports(), *zip(x, z, strict=True)]


def relaxation(b, points, edges):
    """Joint equilibrium LP, including steel weight. A seed only, not elastic verification."""
    from scipy.optimize import OptimizeWarning, linprog
    from scipy.sparse import block_diag, csr_matrix, eye, hstack, vstack

    lengths, ends, B = geometry(points, edges)
    free = free_dofs(len(points), FIXED)
    H = B[:, free]
    m = len(edges)
    f = np.zeros((3, 2 * len(points)))
    f[:, 1::2] = external(b, len(points))[:3]
    kg_per_mm2 = lengths * RHO * 1e-6
    weight = np.zeros_like(B)
    weight[:, 1::2] = 0.5 * G * kg_per_mm2[:, None] * ends
    rows = 3 * m
    equilibrium = hstack(
        [
            csr_matrix(np.tile(weight[:, free].T, (3, 1))),
            block_diag([csr_matrix(H.T)] * 3),
        ]
    )
    bound = -b.stress_mpa / 1000 * vstack([eye(m)] * 3)
    limits = vstack([hstack([bound, eye(rows)]), hstack([bound, -eye(rows)])])
    # SciPy forwards this HiGHS option but warns because it is solver-specific.
    with warnings.catch_warnings():
        warnings.filterwarnings(
            "ignore",
            message="Unrecognized options detected.*threads",
            category=OptimizeWarning,
        )
        result = linprog(
            np.r_[kg_per_mm2, np.zeros(rows)],
            A_eq=equilibrium,
            b_eq=f[:, free].ravel(),
            A_ub=limits,
            b_ub=np.zeros(2 * rows),
            bounds=[(0, None)] * m + [(None, None)] * rows,
            method="highs",
            options={"threads": 1},
        )
    if not result.success:
        raise ValueError(result.message)
    if max(abs(result.eqlin.residual)) > 1e-6 or min(result.ineqlin.residual) < -1e-6:
        raise ValueError("LP primal residual")
    return result.x[:m], float(result.fun)


def resize(d, sizes):
    return Design.make(
        d.points, [(i, j, s) for (i, j, _), s in zip(d.bars, sizes, strict=True)]
    )


def repair_sizes(b, d, steps=14):
    """Inverse sizing from force envelopes, alternating discrete sizing and reanalysis."""
    best = None
    for _ in range(steps):
        s = evaluate(b, d)
        if best is None or (s.worst, s.mass) < (best[1].worst, best[1].mass):
            best = (d, s)
        if s.clear:
            return d, s
        sizes = np.array([k for _, _, k in d.bars])
        compression = np.minimum(
            capacity(s.lengths[:, None], np.arange(len(AREA))),
            AREA * b.stress_mpa * 1000,
        )
        acceptable = (compression >= -s.axial.min(axis=0)[:, None]) & (
            AREA * b.stress_mpa * 1000 >= s.axial.max(axis=0)[:, None]
        )
        target = np.where(acceptable.any(1), acceptable.argmax(1), len(AREA) - 1)
        new = np.maximum(sizes, target)
        if np.array_equal(new, sizes):
            # Stiffness or redistribution controls. Try the largest strain-energy contributors.
            energy = s.lengths * s.axial[s.peak.argmax()] ** 2 / AREA[sizes]
            possible = np.flatnonzero(sizes < len(AREA) - 1)
            if not len(possible):
                break
            order = possible[np.argsort(-energy[possible])]
            new[order[:3]] += 1
        d = resize(d, new)
    return best


def reduce_steel(b, d, passes=2):
    """Greedy control. Order changes by saved mass, retaining every previous check."""
    state = evaluate(b, d)
    if not state.clear:
        raise ValueError("Expected a screened starting point")
    for _ in range(passes):
        changes = 0
        sizes = np.array([k for _, _, k in d.bars])
        gain = state.lengths * (AREA[sizes] - AREA[np.maximum(0, sizes - 1)])
        for k in np.argsort(-gain, kind="stable"):
            if sizes[k] == 0:
                continue
            new = sizes.copy()
            new[k] -= 1
            trial = resize(d, new)
            tested = evaluate(b, trial)
            if tested.clear:
                changes += 1
                d, state, sizes = trial, tested, new
        if not changes:
            break
    return d, state


def build(b, points, rng, use_lp=False):
    edges = ground(b, points)
    if len(edges) < 2 * len(points) - 2:
        raise Mechanism("Insufficient candidate bars")
    lengths, _, B = geometry(points, edges)
    H = B[:, free_dofs(len(points), FIXED)]
    # The diagonal leverage of the compatibility matrix measures how much each
    # bar contributes to rank. A leverage of one means a single point of failure.
    rank = np.linalg.matrix_rank(H)
    if rank != H.shape[1]:
        raise Mechanism("Disconnected joint pattern")
    if use_lp:
        areas, lower = relaxation(b, points, edges)
    else:
        areas, lower = np.zeros(len(edges)), None
    score = lengths * (1 + rng.uniform(-0.25, 0.25, len(edges))) / (1 + areas / 500)
    chosen = np.ones(len(edges), dtype=bool)
    for k in np.argsort(-score):
        if rng.random() < 0.16:
            continue
        chosen[k] = False
        A = H[chosen]
        if len(A) <= rank:
            chosen[k] = True
            break
        q, r = np.linalg.qr(A, mode="reduced")
        if abs(np.diag(r)).min() < 1e-7 or (q * q).sum(1).max() > 0.986:
            chosen[k] = True
    bars = [
        (i, j, int(np.clip(np.searchsorted(AREA, a * 1e-6), 2, 7)))
        for (i, j), a in zip(edges[chosen], areas[chosen], strict=True)
    ]
    d = Design.make(points, bars)
    d, s = repair_sizes(b, d)
    return d, s, lower


def generate(b, seed, count, *, use_lp=False, locked=False):
    rng = np.random.default_rng(seed)
    results = []
    for _ in range(count * 20):
        try:
            item = build(b, seed_points(b, rng, locked), rng, use_lp)
        except Mechanism:
            continue
        if item[1].clear:
            results.append(item)
        if len(results) == count:
            break
    return results
