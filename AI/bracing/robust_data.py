"""Independent active-measurement confirmation with baseline sensitivity solves."""

import argparse
import hashlib
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from load_cases import changed_columns, load_case
from member_data import example, fingerprint, solve_variants
from member_grid import Grid

ROOT = Path("active/robust")
GROUPS = {"calibration": range(60000, 61024), "confirmation": range(62000, 64048)}
CHALLENGES = ("side", "inertia", "combined", "top")
CHUNK = 16


def source():
    h = hashlib.sha256(fingerprint().encode())
    for path in [Path(__file__), Path(__file__).with_name("load_cases.py")]:
        h.update(path.read_bytes())
    return h.hexdigest()


def perturb(model, grid, case):
    def selected(node):
        x, z = node["x"], node["z"]
        if case == "top":
            return z == grid.axes[2][-1]
        return (
            (x > grid.axes[0][-1] / 2) if case == "side" else (x < grid.axes[0][-1] / 2)
        )

    altered = model
    if case in ("inertia", "combined"):
        change = 0.03 if case == "inertia" else 0.04
        sections = changed_columns(model, grid)["sections"]
        for key, section in sections.items():
            if section != model["sections"][key]:
                for axis in ("iy", "iz"):
                    section[axis] = model["sections"][key][axis] * (1 - change)
        altered = {**model, "sections": sections}
    if case != "inertia":
        factor = {"side": 1.065, "combined": 1.07, "top": 1.10}[case]
        loads = []
        for item in model["loads"]:
            d = item["data"].copy()
            if selected(model["nodes"][d["nodeId"]]):
                d["fz"] *= factor
            loads.append({"type": "nodal", "data": d})
        altered = {**altered, "loads": loads}
    return altered


def simulate(seed):
    model, _, k, candidates = example(seed, "irregular")
    grid = Grid(model)
    header = {"seed": seed, "target": k, "warnings": {}, "solves": 0}
    data = {}
    # Only baseline sensitivity fields are available for inference. Never
    # perturb the hidden member while constructing a nuisance direction.
    cases = [
        ("nominal", model, candidates),
        ("horizontal", load_case(model, "horizontal"), []),
        ("right", load_case(model, "localized"), []),
        ("columns", changed_columns(model, grid), []),
    ]
    cases.extend(
        (case, perturb(model, grid, case), [candidates[k]]) for case in CHALLENGES
    )
    for name, variant, changes in cases:
        u, flags = solve_variants(variant, changes)
        header["solves"] += 1 + len(changes)
        if u is None:
            header["excluded"] = "LIN-SMALL-DISPLACEMENT"
            return header, {}
        if not np.isfinite(u).all():
            raise ValueError(f"Invalid motion on frame {seed}")
        header["warnings"][name] = flags
        data[f"{seed}_{name}"] = u.astype(np.float32)
    return header, data


def batches(group):
    seeds = GROUPS[group]
    for i in range(0, len(seeds), CHUNK):
        ids = seeds[i : i + CHUNK]
        yield ROOT / f"{group}-{ids[0]}.npz", ids


def records(path, ids, version):
    with np.load(path, allow_pickle=False) as archive:
        if str(archive["version"]) != version:
            raise ValueError("Incompatible sensitivity archive")
        rows = json.loads(str(archive["rows"]))
        if [r["seed"] for r in rows] != list(ids):
            raise ValueError(f"Bad batch {path}")
        for row in rows:
            fields = {}
            if "excluded" not in row:
                for name, flags in row["warnings"].items():
                    values = archive[f"{row['seed']}_{name}"]
                    if (
                        values.ndim != 3
                        or values.shape[2] != 3
                        or len(values) != len(flags)
                        or not np.isfinite(values).all()
                    ):
                        raise ValueError("Invalid stored array")
                    fields[name] = values
            yield row, fields


def build(group, workers, resume):
    ROOT.mkdir(exist_ok=True, parents=True)
    version = source()
    n = solves = excluded = 0
    with ThreadPoolExecutor(workers) as pool:
        for path, ids in batches(group):
            if not (resume and path.exists()):
                rows = []
                fields = {}
                for row, values in pool.map(simulate, ids):
                    rows.append(row)
                    fields.update(values)
                tmp = path.with_suffix(".tmp")
                with tmp.open("wb") as out:
                    np.savez(out, version=version, rows=json.dumps(rows), **fields)
                tmp.replace(path)
            for row, _ in records(path, ids, version):
                n += 1
                solves += row["solves"]
                excluded += int("excluded" in row)
            if n % 128 == 0 or n == CHUNK:
                print(group, n, solves, excluded, flush=True)
    if source() != version:
        raise ValueError("Source changed during generation")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workers", type=int, default=2, choices=range(1, 9))
    parser.add_argument("--resume", action="store_true")
    args = parser.parse_args()
    for group in GROUPS:
        build(group, args.workers, args.resume)
