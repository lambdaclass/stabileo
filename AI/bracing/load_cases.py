"""Fresh irregular frames for testing load uncertainty in sparse response matching."""

import argparse
import hashlib
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from member_data import example, fingerprint, solve_variants
from member_grid import Grid

FRESH = range(40000, 41024)
CONFIRM = range(42000, 43024)
CHUNK = 16


def load_case(model, kind):
    """Change loads only. All elements, nodes and restraints remain untouched."""
    if kind not in ("horizontal", "localized"):
        raise ValueError(kind)
    x = {node["id"]: node["x"] for node in model["nodes"].values()}
    mid = (min(x.values()) + max(x.values())) / 2
    loads = []
    for item in model["loads"]:
        d = item["data"].copy()
        if kind == "horizontal":
            d["fz"] = 0.0
        elif x[d["nodeId"]] > mid:
            d["fz"] *= 1.10
        loads.append({"type": "nodal", "data": d})
    return {**model, "loads": loads}


def changed_columns(model, grid):
    """Perturb the reference column bending stiffness on both local axes."""
    sections = dict(model["sections"])
    ids = {e["sectionId"] for s, e in grid.present.items() if s.kind == "column"}
    if any(
        e["sectionId"] in ids for s, e in grid.present.items() if s.kind != "column"
    ):
        raise ValueError("Expected distinct column sections")
    for key, section in sections.items():
        if section["id"] in ids:
            sections[key] = {
                **section,
                "iy": 0.95 * section["iy"],
                "iz": 0.95 * section["iz"],
            }
    return {**model, "sections": sections}


def simulate(seed):
    model, _, index, adds = example(seed, "irregular")
    grid = Grid(model)
    nx, ny, nz = grid.shape
    ordered = {key: i for i, key in enumerate(sorted(grid.node_ids))}
    roof = [ordered[grid.ids[x, y, nz]] for y in (0, ny) for x in (0, nx)]
    arrays = {}
    meta = {"seed": seed, "removed": index, "diagnostics": {}, "solves": 0}
    trials = [
        ("nominal", model, adds),
        ("horizontal", load_case(model, "horizontal"), adds),
        ("localized", load_case(model, "localized"), [adds[index]]),
    ]
    if seed in CONFIRM:
        trials.append(("columns", changed_columns(model, grid), [adds[index]]))
    for name, case, trial in trials:
        u, flags = solve_variants(case, trial)
        meta["solves"] += 1 + len(trial)
        if u is None:
            meta["excluded"] = "LIN-SMALL-DISPLACEMENT"
            return meta, {}
        if not np.isfinite(u).all():
            raise ValueError(f"Nonfinite observation on {seed}")
        meta["diagnostics"][name] = flags
        arrays[f"{seed}_{name}"] = u[:, roof].reshape(len(u), -1) * 1000
        if name == "nominal":
            arrays[f"{seed}_observed"] = u[0].astype(np.float32)
    return meta, arrays


def shards(cohort=FRESH):
    for i in range(0, len(cohort), CHUNK):
        ids = cohort[i : i + CHUNK]
        yield Path(f"loads-{ids.start}.npz"), ids


def version_key(version):
    return hashlib.sha256(version.encode() + Path(__file__).read_bytes()).hexdigest()


def generate(resume, cohort):
    key = version_key(fingerprint())
    with ThreadPoolExecutor(3) as pool:
        for path, ids in shards(cohort):
            if resume and path.exists():
                with np.load(path, allow_pickle=False) as f:
                    if str(f["version"]) != key:
                        raise ValueError("Stale load cases. Rerun without --resume")
                continue
            rows = list(pool.map(simulate, ids))
            meta = json.dumps([row for row, _ in rows], allow_nan=False)
            tmp = path.with_suffix(".tmp")
            with tmp.open("wb") as f:
                np.savez(
                    f,
                    meta=meta,
                    version=key,
                    **{k: v for _, a in rows for k, v in a.items()},
                )
            tmp.replace(path)
            if (ids.stop - cohort.start) % 128 == 0:
                print(ids.stop - cohort.start, "load sensitivity frames", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--resume", action="store_true")
    parser.add_argument("--confirm", action="store_true")
    args = parser.parse_args()
    generate(args.resume, CONFIRM if args.confirm else FRESH)
