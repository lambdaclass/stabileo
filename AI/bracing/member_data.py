"""Paired beam and column omissions with independent Rust add-back analyses."""

import argparse
import hashlib
import json
import random
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from generate import check_response, invoke, sample
from member_grid import Grid
from pairs_generate import with_braces

COHORTS = {
    "train": range(20000, 28192),
    "validation": range(30000, 31024),
    "regular": range(32000, 33024),
    "irregular": range(34000, 35024),
}
SHARD = 32


def frame(seed, group):
    """Generate a new frame. Loads and geometry precede the omissions."""
    rng = random.Random(seed)
    tall = group in ("regular", "irregular")
    nx, ny = rng.choice(
        [(4, 5), (5, 4), (5, 5)] if tall else [(3, 3), (3, 4), (4, 3), (4, 4)]
    )
    nz = rng.choice([6, 7] if tall else [4, 5])
    model, ids, _, _ = sample(
        seed + 200000, plan=(nx, ny), stories=nz, geometry_only=True
    )
    # Use independent span lengths and story heights, retaining a rectilinear grid.
    coords = [
        np.r_[0.0, np.cumsum([rng.uniform(lo, hi) for _ in range(n)])]
        for n, lo, hi in ((nx, 4.0, 7.0), (ny, 4.0, 7.0), (nz, 2.8, 4.0))
    ]
    for ijk, key in ids.items():
        node = model["nodes"][key]
        for axis, k in enumerate("xyz"):
            node[k] = float(coords[axis][ijk[axis]])
    for load in model["loads"]:
        load["data"]["fz"] *= 0.65 + rng.random() * 0.7
    # Optional full and partial exterior stacks on independent sides.
    diagonals = []
    for axis, line in ((0, 0), (0, ny), (1, 0), (1, nx)):
        if rng.random() < 0.5:
            continue
        b = rng.randrange((nx, ny)[axis])
        for z in range(nz):
            if rng.random() < 0.15:
                continue
            for a, c in ((b, b + 1), (b + 1, b)):
                ends = (
                    ((a, line, z), (c, line, z + 1))
                    if not axis
                    else ((line, a, z), (line, c, z + 1))
                )
                diagonals.append([ids[p] for p in ends])
    return with_braces(model, diagonals)


def omissions(grid, seed, group):
    """Intended gaps form vertical runs, plus deliberate isolated exceptions."""
    rng = random.Random(seed + 700000)
    irregular = group == "irregular" or (
        group in ("train", "validation") and rng.random() < 0.5
    )
    levels = grid.shape[2]
    planned = set()
    # Keep at least one frame member at every joint. A truss alone leaves
    # unconstrained rotations and is outside this linear benchmark.
    degree = Counter(point for s in grid.slots for point in s.ends)
    for kind in ("beam", "column"):
        bottom = 2 if kind == "column" else 1
        lines = [s for s in grid.slots if s.kind == kind and s.story == bottom]
        selected = rng.sample(lines, rng.randint(2, 3) + (2 if irregular else 0))
        for i, line in enumerate(selected):
            # Isolated gaps are deliberately ambiguous. Do not disclose intent.
            length = (
                1
                if i < (2 if irregular else 1)
                else rng.randint(2, min(4, levels - bottom + 1))
            )
            first = rng.randint(bottom, levels - length + 1)
            for level in range(first, first + length):
                slot = line.at(level)
                if min(degree[p] for p in slot.ends) > 1:
                    planned.add(slot)
                    degree.subtract(slot.ends)
    kind = rng.choice(["beam", "column"])
    # Ground columns would leave isolated fixed nodes in this generator.
    options = [
        s
        for s in grid.slots
        if s.kind == kind
        and s not in planned
        and min(degree[p] for p in s.ends) > 1
        and not (s.axis == 2 and s.story == 1)
    ]
    return planned, rng.choice(options)


def supported(grid, gaps):
    """Require a frame-only path from each joint to the fixed base."""
    adjacency = {p: [] for p in grid.ids}
    for slot in grid.slots:
        if slot in gaps:
            continue
        i, j = slot.ends
        adjacency[i].append(j)
        adjacency[j].append(i)
    active = [p for p in adjacency if p[2] == 0]
    seen = set(active)
    while active:
        for p in adjacency[active.pop()]:
            if p not in seen:
                seen.add(p)
                active.append(p)
    return len(seen) == len(adjacency)


def example(seed, group):
    model = frame(seed, group)
    full = Grid(model)
    for attempt in range(20):
        planned, removed = omissions(full, seed + attempt * 1000000, group)
        gaps = planned | {removed}
        if supported(full, gaps):
            break
    else:
        raise RuntimeError(f"No connected layout for {seed}")
    missing = sorted(gaps)
    hidden = [full.present[s] for s in missing]
    for member in hidden:
        del model["elements"][member["id"]]
    # Neither gaps in element numbers nor insertion order encode the answer.
    model["elements"] = {
        i: dict(m, id=i) for i, m in enumerate(model["elements"].values(), 1)
    }
    new_id = len(model["elements"]) + 1
    additions = [dict(e, id=new_id) for e in hidden]
    return model, missing, missing.index(removed), additions


def solve_variants(model, additions):
    """First solve the observed graph, then add just one missing edge per variant."""
    cases = [[], *[[e] for e in additions]]
    results = invoke("--3d-batch", {"model": model, "additions": cases})
    if len(results) != len(cases):
        raise ValueError("Incomplete batch")
    for result in results:
        for field in ("solverDiagnostics", "diagnostics", "structuredDiagnostics"):
            if any(
                d.get("phase") == "LIN-SMALL-DISPLACEMENT"
                for d in result.get(field, [])
            ):
                # Never use a failed linearity screen as a training label.
                return None, None
    motion = []
    warnings = []
    for result in results:
        u, flags = check_response(model, result)
        codes = [
            d["code"] if d.get("code") == "sparse_fill_ratio" else d["phase"]
            for d in flags
        ]
        warnings.append(codes)
        motion.append(u)
    return np.asarray(motion), warnings


def simulate(seed, group):
    model, _, index, additions = example(seed, group)
    u, warnings = solve_variants(model, additions)
    if u is None:
        return {
            "seed": seed,
            "excluded": "LIN-SMALL-DISPLACEMENT",
            "solves": len(additions) + 1,
        }, None
    force = np.zeros_like(u[0])
    for item in model["loads"]:
        d = item["data"]
        force[d["nodeId"] - 1] += [d[k] for k in ("fx", "fy", "fz")]
    work = (force * u).sum((1, 2))
    if (
        not np.isfinite(u).all()
        or np.min(work) <= 0
        or (work[1:] > work[0] * (1 + 1e-8)).any()
    ):
        raise ValueError(f"Invalid displacement or compliance for seed {seed}")
    return {
        "seed": seed,
        "index": index,
        "work": work.tolist(),
        "warnings": warnings,
    }, u.astype(np.float32)


def shards(group):
    ids = COHORTS[group]
    for start in range(0, len(ids), SHARD):
        chunk = ids[start : start + SHARD]
        yield Path(f"{group}-{chunk[0]}.npz"), chunk


def fingerprint():
    from generate import SOLVER

    paths = [
        Path(__file__).with_name(name + ".py")
        for name in ("member_grid", "member_data", "generate", "pairs_generate")
    ]
    digest = hashlib.sha256()
    for path in [*paths, SOLVER]:
        digest.update(path.read_bytes())
    return digest.hexdigest()


def generate(group, workers, resume):
    version = fingerprint()
    counts = Counter()
    excluded = {}
    excluded_solves = 0
    total = 0
    with ThreadPoolExecutor(workers) as pool:
        for file, chunk in shards(group):
            if resume and file.exists():
                with np.load(file, allow_pickle=False) as saved:
                    if str(saved["version"]) != version:
                        raise ValueError(
                            "Dataset or solver changed. Regenerate without --resume"
                        )
                    meta = json.loads(str(saved["meta"]))
                    assert [v["seed"] for v in meta] == list(chunk)
            else:

                def run(seed):
                    try:
                        return simulate(seed, group)
                    except Exception as exc:
                        raise RuntimeError(
                            f"Solver failed on {group} seed {seed}"
                        ) from exc

                records = list(pool.map(run, chunk))
                meta = [r for r, _ in records]
                tmp = file.with_suffix(".tmp")
                with tmp.open("wb") as out:
                    np.savez(
                        out,
                        version=version,
                        meta=json.dumps(meta, allow_nan=False),
                        **{str(r["seed"]): v for r, v in records if v is not None},
                    )
                tmp.replace(file)
            for r in meta:
                if "excluded" in r:
                    excluded[r["seed"]] = r["excluded"]
                    excluded_solves += r["solves"]
                    continue
                for w in r["warnings"]:
                    total += 1
                    counts.update(w)
            if (
                chunk.stop % 256 == COHORTS[group].start % 256
                or chunk.stop == COHORTS[group].stop
            ):
                print(
                    group,
                    chunk.stop - COHORTS[group].start,
                    total,
                    "solves",
                    flush=True,
                )
    Path(f"{group}.json").write_text(
        json.dumps(
            {
                "n": len(COHORTS[group]) - len(excluded),
                "excluded": excluded,
                "excluded_solves": excluded_solves,
                "solves": total,
                "warnings": counts,
                "version": version,
            },
            indent=2,
        )
        + "\n"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("group", choices=COHORTS)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--resume", action="store_true")
    args = parser.parse_args()
    generate(args.group, args.workers, args.resume)
