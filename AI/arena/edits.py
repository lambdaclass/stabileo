"""Topology and shape edits. Unchanged roof ports are a hard constraint."""

import numpy as np

from .mechanics import AREA, RHO, Design, ground
from .verify import adjoint


def move(b, d, k, delta):
    points = list(d.points)
    x, z = points[k]
    if k in (0, 1):
        lo = 0 if k == 0 else b.span - b.seat_zone
        x = np.clip(x + delta[0], lo, lo + b.seat_zone)
        z = 0
    elif k >= 9:
        x = np.clip(x + delta[0], 0, b.span)
        z = np.clip(z + delta[1], 0, b.depth)
    else:
        raise ValueError("The roof is fixed")
    points[k] = (float(x), float(z))
    return Design.make(points, d.bars)


def shape_step(b, d, scale, weight):
    """Descend mass + weight * downward midpoint displacement in mm (kg/mm)."""
    du, _ = adjoint(b, d)
    gradient = -1000 * weight * du
    for i, j, k in d.bars:
        diff = np.subtract(d.points[j], d.points[i])
        g = RHO * AREA[k] * diff / np.linalg.norm(diff)
        gradient[j] += g
        gradient[i] -= g
    gradient[2:9] = 0
    gradient[:2, 1] = 0
    delta = -scale * gradient / max(abs(gradient).max(), 1e-12)
    for i in (0, 1, *range(9, len(d.points))):
        d = move(b, d, i, delta[i])
    return d


def unused(b, d):
    existing = {(i, j) for i, j, _ in d.bars}
    return [(int(i), int(j)) for i, j in ground(b, d.points) if (i, j) not in existing]


def birth(b, d, point):
    points = [*d.points, point]
    k = len(d.points)
    links = [
        (np.linalg.norm(np.subtract(point, points[i])), int(i))
        for i, j in ground(b, points)
        if j == k
    ]
    if len(links) < 3:
        raise ValueError("No redundant connections")
    return Design.make(points, [*d.bars, *[(i, k, 2) for _, i in sorted(links)[:5]]])


def death(b, d, k):
    if not 9 <= k < len(d.points):
        raise ValueError("Only free joints can be removed")
    points = list(d.points)
    points.pop(k)
    neighbours = set()
    edges = {}
    for i, j, t in d.bars:
        a, c = i - int(i > k), j - int(j > k)
        if k in (i, j):
            neighbours.add(a if j == k else c)
        else:
            edges[a, c] = t
    for i, j in ground(b, points):
        if i in neighbours and j in neighbours:
            edges.setdefault((i, j), 3)
    return Design.make(points, [(i, j, t) for (i, j), t in edges.items()])


def mutate(b, d, rng, kind, scale):
    n = len(d.points)
    if kind == "birth":
        return birth(b, d, (rng.uniform(1, b.span - 1), rng.uniform(0, b.depth)))
    if kind == "death":
        return death(b, d, int(rng.integers(9, n)))
    if kind == "shape":
        return shape_step(b, d, scale, float(rng.choice([2, 6, 12, 20])))
    if kind in ("move", "seat"):
        k = int(rng.integers(0, 2) if kind == "seat" else rng.integers(9, n))
        return move(b, d, k, rng.normal(size=2) * scale)
    if kind == "resize":
        bars = list(d.bars)
        k = int(rng.integers(len(bars)))
        i, j, t = bars[k]
        bars[k] = (i, j, np.clip(t + rng.choice([-2, -1, 1]), 0, 7))
        return Design.make(d.points, bars)
    bars = list(d.bars)
    if kind in ("cut", "swap"):
        bars.pop(rng.integers(len(bars)))
    if kind in ("connect", "swap"):
        choices = unused(b, d)
        if not choices:
            raise ValueError("No link available")
        i, j = choices[rng.integers(len(choices))]
        bars.append((i, j, 2))
    return Design.make(d.points, bars)
