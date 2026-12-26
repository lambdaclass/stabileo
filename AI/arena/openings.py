"""Roof redesign under geometric exclusions and asymmetric lateral restraint."""

from dataclasses import dataclass
from functools import lru_cache

import numpy as np

from .audit import restore
from .cuts import subset
from .generate import conventional, repair_sizes
from .mechanics import OUT, Brief, Design
from .resilience import Pair
from .rewire import Game, Moves, moves
from .robust import improve

ROOT = OUT / "openings"
KINDS = ("service", "paired", "skylight")


@dataclass(frozen=True)
class Roof(Brief):
    shift1: float = 0
    shift2: float = 0

    def ports(self):
        # Preserve reflection for the independent planar mirror checks.
        dx = (0, self.shift1, self.shift2, 0, -self.shift2, -self.shift1, 0)
        return [(x + a, z) for (x, z), a in zip(super().ports(), dx, strict=True)]


def geometry(seed, shift):
    rng = np.random.default_rng(seed)
    b = Roof(
        span=rng.uniform(31, 33),
        depth=rng.uniform(4.55, 5.05),
        gravity=rng.uniform(7, 10),
        uplift=rng.uniform(9, 13),
        travel_mm=rng.uniform(42, 53),
        seat_zone=1,
        shift1=rng.uniform(-0.26, 0.26),
        shift2=rng.uniform(-0.26, 0.26),
    )
    d = conventional(b, 4)
    pts = list(d.points)
    near, far = (
        rng.uniform(0.02, 0.14),
        rng.uniform(0.52, 0.78) if shift else rng.uniform(0.25, 0.46),
    )
    if rng.integers(2):
        near, far = far, near
    pts[0], pts[1] = (near, 0), (b.span - far, 0)
    for i in range(9, 14):
        pts[i] = (pts[i][0] + rng.uniform(-0.15, 0.15), rng.uniform(0.02, 0.28))
    d, _ = repair_sizes(b, Design.make(pts, d.bars))
    d = restore(b, d)
    if d is None:
        raise ValueError("No planar start")
    return Pair(b, d)


def release(p, node):
    # Both the dense model and the Rust template must free the same translation.
    p.template["supports"][node + 1]["ry"] = False
    p.free = np.sort(np.append(p.free, 3 * node + 1))
    i, j = p.ids.T
    xyz = np.array([[r[k] for k in "xyz"] for r in p.template["nodes"].values()])
    direction = (xyz[j] - xyz[i]) / p.lengths[:, None]
    incidence = np.eye(p.n)[j] - np.eye(p.n)[i]
    p.H = (incidence[:, :, None] * direction[:, None, :]).reshape(p.m, -1)[:, p.free]


def edges(p):
    # Retain a released bearing as a vertex even if its original index is zero.
    def vertex(i):
        return 0 if p.template["supports"][i + 1]["ry"] else int(i + 1)

    return tuple((vertex(i), vertex(j)) for i, j in p.ids[2 * p.chord_count :])


@lru_cache(maxsize=128)
def options(graph, start, blocked):
    raw = moves(graph, start, 3, blocked)
    # Remove dead ends based on connectivity and clearance alone.
    ok = set()
    for i in reversed(range(len(raw.layouts))):
        if set(blocked).isdisjoint(raw.layouts[i]) or any(
            j in ok for j in raw.children[i]
        ):
            ok.add(i)
    if not ok:
        raise ValueError("No route through connectivity graph")
    index = {i: k for k, i in enumerate(sorted(ok))}
    layouts = [raw.layouts[i] for i in index]
    children = [tuple(index[j] for j in raw.children[i] if j in ok) for i in index]
    return Moves(layouts, children, raw.depth[list(index)])


def apertures(bay, side, kind):
    """Clear rectangles expressed as fractions of a roof panel in plan."""
    if kind == "skylight":
        return [(bay, 0.2, 0.8, 0.2, 0.8)]
    if kind not in ("service", "paired"):
        raise ValueError(kind)
    bays = [bay] if kind == "service" else [bay, (bay + 3) % 6]
    y = 0.75 if side else 0.25
    return [(k, 0.15, 0.35, y - 0.1, y + 0.1) for k in bays]


def intersections(rectangles):
    # The only interior members are the diagonals y=x and y=1-x.
    blocked = set()
    for bay, x0, x1, y0, y1 in rectangles:
        if max(x0, y0) <= min(x1, y1):
            blocked.add(16 + 2 * bay)
        if max(x0, 1 - y1) <= min(x1, 1 - y0):
            blocked.add(17 + 2 * bay)
    return tuple(sorted(blocked))


class Retrofit(Game):
    def __init__(self, seed, kind, shift=False, *, restore_corner=False):
        self.seed, self.kind, self.shift = seed, kind, shift
        self.ground = p = geometry(seed, shift)
        rng = np.random.default_rng(seed + 135)
        side = int(rng.integers(2))
        end = int(rng.integers(2))
        # Orient both chains so that two diagonals meet at the released joint.
        top = [12 + side, 15 - side, *range(16 + side, 28, 2)]
        bottom = list(range(28 + side, 40, 2))
        keep = tuple(sorted([*range(12), *top, *bottom]))
        self.released = None
        if shift and not restore_corner:
            self.released = end + (side ^ end) * (p.n // 2)
            release(p, self.released)
        bay = int(rng.integers(6))
        self.rectangles = apertures(bay, side, kind)
        self.blocked = intersections(self.rectangles)
        space = options(edges(p), keep, self.blocked)
        self.goal = np.array([set(self.blocked).isdisjoint(a) for a in space.layouts])
        start = subset(p, keep)
        if np.min(p.lengths) <= 4 or np.max(p.lengths) > 12:
            raise ValueError("Stock length assumption failed")
        self.setup(start, improve(start), keep, space)


SPLITS = {
    "train": (4200000, 192),
    "validation": (4300000, 48),
    "test": (4400000, 96),
    "released": (4500000, 96),
    "restored": (4500000, 96),
}


def fixture(split, seed, kind):
    return Retrofit(
        seed,
        kind,
        split in ("released", "restored"),
        restore_corner=split == "restored",
    )


def table(split, seed):
    # The counterfactual reuses the same seeds, coordinates and loads.
    return (ROOT / "restored" if split == "restored" else ROOT) / f"{seed}.npz"


def build(job):
    split, seed, kind = job
    try:
        game = fixture(split, seed, kind)
    except ValueError as err:
        return {"seed": seed, "kind": kind, "unresolved": str(err)}
    gain, buy = game.enumerate()
    space = game.space
    np.savez_compressed(
        table(split, seed),
        gain=gain,
        buy=buy,
        layouts=np.asarray(
            [[i in layout for i in range(40)] for layout in space.layouts], bool
        ),
        sizes=game.x,
    )
    return {
        "seed": seed,
        "kind": kind,
        "layouts": len(gain),
        "targets": int(game.goal.sum()),
        "passed": int(np.isfinite(gain[game.goal]).sum()),
        "blocked": game.blocked,
        "released": game.released,
        "kg": game.start.kg,
    }


if __name__ == "__main__":
    import argparse
    from concurrent.futures import ProcessPoolExecutor

    from .mechanics import save

    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument(
        "--splits", nargs="+", choices=list(SPLITS), default=list(SPLITS)
    )
    args = parser.parse_args()
    (ROOT / "restored").mkdir(exist_ok=True, parents=True)
    with ProcessPoolExecutor(args.workers) as pool:
        for split in args.splits:
            start, count = SPLITS[split]
            jobs = [(split, start + i, KINDS[i % 3]) for i in range(count)]
            rows = []
            for row in pool.map(build, jobs):
                rows.append(row)
                if len(rows) % 16 == 0:
                    print(
                        split,
                        len(rows),
                        sum("unresolved" in r for r in rows),
                        sum(r.get("passed", 0) > 0 for r in rows),
                        flush=True,
                    )
            save(ROOT / f"{split}.json", rows)
