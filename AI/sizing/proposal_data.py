"""One known baseline, a finite set of lighter two-zone changes and hidden outcomes."""

import argparse
import json
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache

import numpy as np
from influence import AREA, BINARY, REFERENCE, ROOT, Influence, direct, world
from search import EULER_RATIO, STRESS_MPA, enumerate_designs, scenario
from taper import assignments, catalogue, split

OUT = ROOT / "proposal"
GROUPS = {
    "train": (630000, 2048),
    "dev": (640000, 256),
    "fresh": (650000, 512),
    "tall": (660000, 256),
    "repeat": (670000, 512),
    "repeat_tall": (680000, 256),
    "given": (690000, 512),
    "given_tall": (700000, 256),
}
SAMPLE = 192
WIDTH = max(len(assignments(h)) for h in (2, 3, 4))


@lru_cache
def actions(h):
    sizes = assignments(h)
    area = AREA[sizes]
    saved = 1 - area.mean(1) / AREA[REFERENCE]
    zones = sizes.reshape(len(sizes), 4, h)[:, :, [0, -1]]
    return zones, saved


def zone_forces(axial, h):
    # Each diagonal pair appears in the generator's fixed end order.
    values = axial.reshape(len(axial), 3, 4, h, 2).transpose(0, 2, 1, 3, 4)
    split_at = (h + 1) // 2
    features = []
    for zone in (values[:, :, :, :split_at], values[:, :, :, split_at:]):
        features.extend(
            [
                zone.min(axis=(-1, -2)),
                zone.max(axis=(-1, -2)),
                (zone[..., 0] - zone[..., 1]).mean(axis=-1),
            ]
        )
    return np.concatenate(features, -1) / 30


def baseline(row, edit, weights):
    """Only the initial three Rust results are visible to the policy."""
    fields, alerts = direct(row, edit, [REFERENCE] * 4, weights)
    return (*observation(row, edit, fields), alerts)


def observation(row, edit, fields):
    m = row["model"]
    nx, ny, h = row["layout"]
    n = len(m["supports"])
    bay = m["nodes"][2]["y"]
    height = m["nodes"][n + 1]["z"]
    length = np.hypot(height, bay)
    cut = 3 * n * (h + 1) + len(m["elements"])
    axial = fields[None, :, cut : cut + 8 * h]
    force = zone_forces(axial, h)[0]
    u = fields[:, : 3 * n * (h + 1)].reshape(3, h + 1, n, 3)
    step = np.diff(u[..., :2], axis=1)
    peak = np.linalg.norm(step, axis=-1).max(axis=(1, 2))
    weak = next(
        e["nodeI"] - 1
        for e in m["elements"].values()
        if e["sectionId"] == 4 and e["nodeI"] <= n
    )
    geometry = []
    for i in edit:
        a, b = (row["stacks"][i][j][0] - 1 for j in (0, 1))
        x, y = np.array([divmod(a, ny + 1), divmod(b, ny + 1)]).mean(axis=0)
        axis = int(b - a == 1)
        motion = step[:, :, [a, b], axis].mean(-1) / peak[:, None]
        geometry.append(
            [
                axis,
                2 * x / nx - 1,
                2 * y / ny - 1,
                int(weak in (a, b)),
                nx - 2,
                ny - 2,
                h - 3,
                float(h == 3),
                height - 3.4,
                bay - 5.5,
                m["sections"][1]["iy"] * 5000,
                m["sections"][2]["iy"] * 5000,
                *motion[:, 0],
                *motion[:, -1],
                *np.log(peak * 1000),
            ]
        )
    return np.array(geometry), force, length


def given_layout(row):
    """First two randomly ordered candidate bays per axis, independent of results."""
    selected = []
    for axis in (0, 1):
        match = [
            i
            for i, s in enumerate(row["stacks"])
            if int(s[1][0] - s[0][0] == 1) == axis
        ]
        selected.extend(match[:2])
    if len(selected) != 4:
        raise ValueError("Missing two potential bays on each axis")
    return tuple(sorted(selected))


def examples(group, index):
    row, _, w = scenario(index, group.endswith("tall"))
    if group.startswith("given"):
        table = None
        edit = given_layout(row)
    else:
        table = Influence(row, w)
        initial = enumerate_designs(table, np.array([[REFERENCE] * 4]))
        edit, _ = initial.choice(initial.original())
    geometry, force, length, warnings = baseline(row, edit, w)
    h = row["layout"][2]
    t = Influence(split(row, edit), w)
    cat = catalogue(t)
    ref = cat.original()
    if ref is None:
        raise ValueError(f"Starting frame {index} exceeded a screen")
    if table is not None:
        np.testing.assert_allclose(
            cat.drift[ref], initial.drift[initial.original()], rtol=0, atol=1e-11
        )
    zones, saved = actions(h)
    lighter = saved > 1e-8
    valid = cat.limits(ref)["strict"] & lighter
    truth = np.zeros(WIDTH, dtype=bool)
    truth[: len(valid)] = valid
    rng = np.random.default_rng(index)
    # Near misses and feasible changes are oversampled only for model fitting.
    # Evaluation always scores the full lighter catalogue.
    drift = (cat.drift / cat.drift[ref] - 1) / 0.02
    compression = (cat.compression / cat.compression[ref] - 1) / 0.01
    screen = np.maximum(cat.ratio / EULER_RATIO, cat.stress / STRESS_MPA) - 1
    margin = np.column_stack([drift, compression, screen])
    penalty = np.maximum(margin.max(1), 0)
    priority = penalty - 0.15 * saved + rng.uniform(0, 0.04, len(valid))
    hard = np.argsort(np.where(lighter, priority, np.inf))[:128]
    ids = np.r_[
        hard, rng.choice(np.flatnonzero(lighter), SAMPLE - len(hard), replace=False)
    ]
    axial, _, _ = t.solve(cat.choice(ref)[0], cat.sizes[ids])
    after = zone_forces(axial, h)
    item = {
        "id": index,
        "height": h,
        "edit": edit,
        "length": length,
        "geometry": geometry.astype("f"),
        "force": force.astype("f"),
        "future": after.astype("f"),
        "valid": np.packbits(truth),
        "zones": zones[ids].astype(np.int8),
        "target": np.arcsinh(margin[ids]).astype("f"),
        "pass": valid[ids],
        "saved": saved[ids].astype("f"),
    }
    return (
        item,
        warnings + (table.warnings if table is not None else Counter()) + t.warnings,
        (table.solves if table is not None else 0) + t.solves,
        len(cat.mass),
    )


def path(group):
    return OUT / f"{group}.npz"


def read(group):
    file = path(group)
    meta = json.loads(file.with_suffix(".json").read_text())
    if meta["archive"] != world.digest(file):
        raise ValueError("Data digest mismatch")
    with np.load(file, allow_pickle=False) as f:
        arrays = dict(f)
    start, size = GROUPS[group]
    np.testing.assert_array_equal(arrays["id"], np.arange(start, start + size))
    arrays["valid"] = np.unpackbits(arrays["valid"], axis=1, count=WIDTH).astype(bool)
    return arrays


def generate(group, workers):
    start, size = GROUPS[group]
    warnings = Counter()
    cases = 0
    designs = 0
    records = []
    with ProcessPoolExecutor(workers) as pool:
        for item, alerts, solves, count in pool.map(
            examples, [group] * size, range(start, start + size)
        ):
            records.append(item)
            warnings.update(alerts)
            cases += solves
            designs += count
            if len(records) % 128 == 0:
                print(group, len(records), flush=True)
    OUT.mkdir(parents=True, exist_ok=True)
    file = path(group)
    np.savez(file, **{k: np.stack([item[k] for item in records]) for k in records[0]})
    file.with_suffix(".json").write_text(
        json.dumps(
            {
                "solver": world.digest(world.SOLVER),
                "basis_solver": world.digest(BINARY),
                "archive": world.digest(file),
                "basis_rhs": cases,
                "direct": size * 3,
                "catalogue": designs,
                "warnings": warnings,
            },
            indent=2,
        )
        + "\n"
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--group", choices=GROUPS)
    p.add_argument("--workers", type=int, default=2)
    args = p.parse_args()
    for group in GROUPS if args.group is None else [args.group]:
        generate(group, args.workers)
