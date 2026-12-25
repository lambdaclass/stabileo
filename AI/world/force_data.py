"""Paired brace moves and signed Rust force labels for the frozen world model."""

import argparse
import json
import random
from collections import Counter
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from data import (
    BASIS,
    COUNT,
    LINES,
    ROOT,
    SOLVER,
    SPLITS,
    STORIES,
    building,
    case_weights,
    digest,
    solver_input,
)
from generate import check_response, invoke

OUT = ROOT / "force-study"
GROUPS = {k: SPLITS[k] for k in ("train", "dev")} | {
    "fresh": (380000, 384),
    "tall": (390000, 192),
    "stress": (400000, 192),
}
# Independent splits for prioritizing subsequent Rust checks. Each challenge
# index maps to its own block of 100 candidate frames (430000 through 468399).
REVIEW_GROUPS = {
    "calibration": (470000, 576),
    "audit": (480000, 1536),
    "challenge": (400300, 384),
    "alternatives": (490000, 384),
    "repeat": (500000, 384),
}
UPDATE_GROUPS = {
    "transfer": (510000, 768),
    "oblique": (520000, 384),
}
ALL_GROUPS = GROUPS | REVIEW_GROUPS | UPDATE_GROUPS
CASES = ("moderate", "edge", "gravity")


def stress_move(index):
    """Compare destinations on the same facade, only one touching the weak line."""
    rng = random.Random(f"weak-line/{index}")
    # Disjoint candidate ranges make the sample independent of solver outcomes.
    start = GROUPS["stress"][0]
    first = start + 100 * (index - start)
    for i in range(first, first + 100):
        row = building(i, (3, 3), 4)
        weak = next(
            e["nodeI"]
            for e in row["model"]["elements"].values()
            if e["sectionId"] == 4 and e["nodeI"] <= 16
        )
        ends = [(s[0][0], s[1][0]) for s in row["stacks"]]

        def facade(pair):
            a, b = pair
            return ("x", (a - 1) // 4) if b - a == 1 else ("y", (a - 1) % 4)

        choices = [
            (a, b)
            for a, u in enumerate(ends)
            for b, v in enumerate(ends)
            if weak in u and weak not in v and facade(u) == facade(v)
        ]
        if choices:
            near, control = rng.choice(choices)
            pool = [
                j for j, pair in enumerate(ends) if weak not in pair and j != control
            ]
            a, b, c, d = rng.sample(pool, 4)
            return row, [tuple(sorted((a, b, c, j))) for j in (d, near, control)]
    raise ValueError("Unable to find eligible frame")


def scenario(group, index):
    start, size = ALL_GROUPS[group]
    if not start <= index < start + size:
        raise ValueError("Frame index outside dataset split")
    rng = random.Random(f"column-move/{index}")
    edits = []
    while len(edits) < (4 if group in ("train", "dev") else 2):
        a, b, c, d, e = rng.sample(range(COUNT), 5)
        pair = [tuple(sorted((a, b, c, i))) for i in (d, e)]
        if not set(edits).intersection(pair):
            edits.extend(pair)
    angle = rng.uniform(0, 360)
    weights = np.stack(
        [
            case_weights(
                angle, rng.uniform(15, 35), rng.uniform(-1, 1), rng.uniform(-1, 1)
            ),
            case_weights(
                angle + 90, 40, rng.choice((-1.5, 1.5)), rng.choice((-1.5, 1.5))
            ),
            case_weights(0, 0),
        ]
    )
    # Keep the same load sampling sequence for every evaluation group.
    if group in ("stress", "challenge"):
        row, edits = stress_move(index)
    else:
        tall = group in ("tall", "oblique") or (
            (group in REVIEW_GROUPS or group == "transfer") and (index - start) % 3 == 2
        )
        row = building(index, (3, 3), 4) if tall else building(index)
    if group == "oblique":
        # All four stories, a withheld plan/story combination and two near-parallel winds.
        weights = np.stack(
            [
                case_weights(angle, 38, 1.4, -1.4),
                case_weights(angle + 20, 32, -1.4, 1.4),
                case_weights(0, 0),
            ]
        )
    if group in ("alternatives", "repeat") or group in UPDATE_GROUPS:
        initial = edits[0]
        edits = [initial] + [
            tuple(sorted((set(initial) - {outgoing}) | {incoming}))
            for outgoing in initial
            for incoming in range(COUNT)
            if incoming not in initial
        ]
    return row, edits, weights


def pack(row, compression, reaction):
    """Columns in story order followed by vertical support reaction, in kN."""
    n = len(row["model"]["supports"])
    values = np.zeros((LINES, STORIES + 1))
    elems = row["model"]["elements"]
    for key, value in compression.items():
        level, line = divmod(elems[key]["nodeI"] - 1, n)
        values[line, level] = value
    values[:n, -1] = reaction
    return values


def labels(job):
    group, index = job
    row, edits, weights = scenario(group, index)
    if group in ("train", "dev"):
        weights = BASIS
    counts = Counter()
    results = []
    n = len(row["model"]["supports"])
    for edit in edits:
        cases = []
        for w in weights:
            m = solver_input(row, edit, w)
            r = invoke("--3d", m)
            _, warnings = check_response(m, r)
            counts.update(d["phase"] for d in warnings)
            columns = {
                v["elementId"]: -v["nStart"]
                for v in r["elementForces"]
                if m["elements"][v["elementId"]]["sectionId"] in (1, 4)
            }
            support = {v["nodeId"]: v["fz"] for v in r["reactions"]}
            if len(columns) != n * row["layout"][2] or len(support) != n:
                raise ValueError("Missing Rust response")
            cases.append(pack(row, columns, [support[i + 1] for i in range(n)]))
        results.append(cases)
    values = np.array(results)
    if not np.isfinite(values).all():
        raise ValueError("Nonfinite Rust response")
    return values, counts


def generate(group, workers):
    start, size = ALL_GROUPS[group]
    OUT.mkdir(exist_ok=True, parents=True)
    counts = Counter()
    rows = []
    with ProcessPoolExecutor(workers) as pool:
        jobs = ((group, k) for k in range(start, start + size))
        for i, (v, warnings) in enumerate(pool.map(labels, jobs), 1):
            rows.append(v)
            counts.update(warnings)
            if i % 384 == 0 or i == size:
                print(group, i, size, flush=True)
    path = OUT / f"{group}.npy"
    np.save(path, np.stack(rows))
    meta = {
        "start": start,
        "size": size,
        "solves": size * len(v) * len(v[0]),
        "solver": digest(SOLVER),
        "archive": digest(path),
        "warnings": dict(counts),
    }
    path.with_suffix(".json").write_text(json.dumps(meta, indent=2) + "\n")


def read(group):
    path = OUT / f"{group}.npy"
    meta = json.loads(path.with_suffix(".json").read_text())
    if (meta["start"], meta["size"]) != ALL_GROUPS[group] or meta["archive"] != digest(
        path
    ):
        raise ValueError("Inconsistent force labels")
    return np.load(path, mmap_mode="r"), meta


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--workers", type=int, choices=range(1, 9), default=2)
    mode = p.add_mutually_exclusive_group()
    mode.add_argument(
        "--update",
        action="store_true",
        help="Generate the one-observation test frames.",
    )
    mode.add_argument(
        "--review",
        action="store_true",
        help="Only generate independent warning study frames.",
    )
    args = p.parse_args()
    groups = UPDATE_GROUPS if args.update else REVIEW_GROUPS if args.review else GROUPS
    for group in groups:
        generate(group, args.workers)
