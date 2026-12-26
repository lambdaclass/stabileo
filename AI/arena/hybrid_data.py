"""Finite planning problems with a physical forecast and independent full response labels."""

import argparse
from concurrent.futures import ProcessPoolExecutor

import numpy as np

from .audit import reverse
from .mechanics import AREA, OUT, capacity, evaluate, save
from .packing_game import Board, fixture
from .robust import design

ROOT = OUT / "hybrid"
# Hold out both span and the number of available changes.
SPLITS = {
    "train": (3100000, 512, 10),
    "validation": (3200000, 80, 10),
    "test": (3300000, 160, 12),
}
DIM = 22


def masks(n):
    if n > 12:
        raise ValueError("Use sparse predictions for larger action spaces")
    return ((np.arange(1 << n)[:, None] >> np.arange(n)) & 1).astype(bool)


def select(board, start, n):
    """Choose distinct groups using only isolated edits. Include reinforcements."""
    if not 6 <= n <= 24:
        raise ValueError("Expected 6 to 24 changes")
    edits = list(board.edits(start))
    children = {e: board.solve(board.apply(start.x, e)) for e in edits}
    down = [e for e in edits if e.grade < start.x[board.g[e.group]]]
    up = [e for e in edits if e not in down]
    chosen = []

    def add(source, limit):
        for e in source:
            if len(chosen) >= limit:
                return
            if all(e.group != a.group for a in chosen):
                chosen.append(e)

    passing = sorted(
        (e for e in down if children[e].clear),
        key=lambda e: (children[e].kg, -children[e].peak),
    )
    failing = sorted(
        (e for e in down if not children[e].clear), key=lambda e: children[e].peak
    )
    add(passing, n - 4)
    add(failing, n - 2)
    add(passing, n - 2)
    add(sorted(up, key=lambda e: (children[e].peak, children[e].kg)), n)
    if len(chosen) != n:
        raise ValueError("Insufficient distinct changes")
    return chosen


def groups(m, spatial):
    intact = 4 if spatial else 5
    return [
        slice(0, intact),
        *[
            slice(i, i + m)
            for i in range(intact, intact + (4 if spatial else 2) * m, m)
        ],
    ]


def fields(p, x, side):
    if side == 0:
        r = p.evaluate(x)
        return (
            r.axial,
            r.u[:, :, 1:].reshape(len(r.axial), -1) * 1000 / p.b.travel_mm,
            p.lengths,
            x,
        )
    d = design(p, x)
    if side == 2:
        d = reverse(p.b, d)
    s = evaluate(p.b, d)
    return (
        s.axial,
        s.disp[:, 1::2] * 1000 / p.b.travel_mm,
        s.lengths,
        np.array(d.bars)[:, 2],
    )


def strength(b, lengths, x):
    tension = b.stress_mpa * 1000 * AREA[x]
    return np.minimum(capacity(lengths, x), tension), tension


def response(p, x, side):
    f, u, l, k = fields(p, x, side)
    c, t = strength(p.b, l, k)
    ratio = np.maximum(-f / c, f / t)
    return [
        v
        for g in groups(len(k), side == 0)
        for v in (ratio[g].max(), np.abs(u[g]).max())
    ]


def measurements(p, basis, side):
    """Combine signed effects at critical components, update actual capacities."""
    data = [fields(p, x, side) for x in basis]
    f, u, _, k = map(np.stack, zip(*data, strict=True))
    lengths = data[0][2]
    c, t = strength(p.b, lengths, k)
    ratio = np.maximum(-f / c[:, None], f / t[:, None])

    def columns(a):
        return np.unique(a.reshape(len(k), -1).argmax(1))

    rows = []
    for g in groups(len(lengths), side == 0):
        idx = columns(ratio[:, g])
        bars = idx % len(lengths)
        disp = u[:, g].reshape(len(k), -1)
        rows.append(
            (
                f[:, g].reshape(len(k), -1)[:, idx],
                c[:, bars],
                t[:, bars],
                disp[:, columns(abs(disp))],
            )
        )
    return rows


def project(points, active):
    def combine(values):
        return values[0] + active @ (values[1:] - values[0])

    rows = []
    for forces, c, t, u in points:
        f = combine(forces)
        demand = np.maximum(-f / combine(c), f / combine(t))
        rows.extend([demand.max(1), abs(combine(u)).max(1)])
    return np.stack(rows, axis=1)


def prepare(board, start, edits):
    """No combined candidate has been solved at this point."""
    p = board.p
    basis = np.stack([start.x, *[board.apply(start.x, e) for e in edits]])
    if (np.count_nonzero(basis[1:] != start.x, axis=0) > 1).any():
        raise ValueError("Overlapping edits")
    points = [point for side in range(3) for point in measurements(p, basis, side)]
    feat = []
    for i, e in enumerate(edits):
        j = board.g[e.group]
        k = start.x[j]
        child = board.solve(basis[i + 1])
        feat.append(
            [
                e.group < p.chord_count,
                k / 7,
                e.grade - k,
                p.lengths[j] / 10,
                start.reserve[e.group],
                start.strength[e.group],
                child.reserve[e.group],
                child.strength[e.group],
                (start.kg - child.kg) / 250,
                (start.installed - child.installed) / 250,
            ]
        )
    return basis, points, np.array(feat, np.float32)


def inputs(board, start, edits):
    active = masks(len(edits))
    basis, points, features = prepare(board, start, edits)
    sizes = start.x + active @ (basis[1:] - start.x)
    gain = np.array([start.kg - board.purchase(x) for x in sizes])
    return sizes, gain, project(points, active), features


def labels(p, sizes):
    memo = {}
    labels = []
    for x in sizes:
        key = x[: p.chord_count].tobytes()
        if key not in memo:
            memo[key] = response(p, x, 1) + response(p, x, 2)
        labels.append(response(p, x, 0) + memo[key])
    return np.array(labels)


def generate(job):
    split, seed, n = job
    p, x, keep = fixture(seed, split)
    board = Board(p)
    start = board.solve(x)
    if not start.clear:
        raise ValueError("Failed initial screen")
    edits = select(board, start, n)
    prep = board.solved
    sizes, gain, prior, feat = inputs(board, start, edits)
    actual = labels(p, sizes)
    known = masks(n).sum(1) <= 1
    np.testing.assert_allclose(prior[known], actual[known], rtol=1e-8)
    if not np.isfinite(actual).all() or not np.isfinite(prior).all():
        raise ValueError("Nonfinite state")
    np.savez_compressed(
        ROOT / split / f"{seed}.npz",
        base=x,
        keep=keep,
        actions=[[e.group, e.grade] for e in edits],
        gain=gain,
        features=feat,
        prior=prior.astype("f"),
        actual=actual.astype("f"),
        peak=actual.max(1),
    )
    return {"seed": seed, "preparation": prep, "kg": start.kg, "span": p.b.span}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument(
        "--splits", nargs="+", choices=list(SPLITS), default=list(SPLITS)
    )
    args = parser.parse_args()
    with ProcessPoolExecutor(args.workers) as pool:
        for split in args.splits:
            start, count, n = SPLITS[split]
            (ROOT / split).mkdir(parents=True, exist_ok=True)
            rows = []
            for item in pool.map(
                generate, [(split, s, n) for s in range(start, start + count)]
            ):
                rows.append(item)
                if len(rows) % 16 == 0:
                    print(split, len(rows), flush=True)
            save(ROOT / f"{split}.json", rows)
