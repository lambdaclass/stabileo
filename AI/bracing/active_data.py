"""Fresh complete motion fields for testing where to take the next observation."""

import argparse
import hashlib
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from load_cases import changed_columns, load_case
from member_data import example, fingerprint, solve_variants
from member_grid import Grid

GROUPS = {
    "calibration": ("irregular", range(44000, 45024)),
    "regular": ("regular", range(46000, 47024)),
    "irregular": ("irregular", range(47024, 49072)),
}
DIRECTORY = Path("active")
CHUNK = 16


def version():
    h = hashlib.sha256(fingerprint().encode())
    for filename in ("active_data.py", "load_cases.py"):
        h.update(Path(__file__).with_name(filename).read_bytes())
    return h.hexdigest()


def batches(name):
    _, seeds = GROUPS[name]
    for i in range(0, len(seeds), CHUNK):
        ids = seeds[i : i + CHUNK]
        yield DIRECTORY / f"{name}-{ids[0]}.npz", ids


def simulate(seed, group):
    model, _, k, members = example(seed, group)
    grid = Grid(model)
    meta = {"seed": seed, "target": k, "diagnostics": {}, "solves": 0}
    outputs = {}
    # The policy only sees nominal fields. The last two pairs are reserved
    # for generating observations on a clean control and the hidden alternative.
    variants = [
        ("nominal", model, members),
        ("localized", load_case(model, "localized"), [members[k]]),
        ("columns", changed_columns(model, grid), [members[k]]),
    ]
    for label, structure, trial in variants:
        u, flags = solve_variants(structure, trial)
        meta["solves"] += 1 + len(trial)
        if u is None:
            meta["excluded"] = "LIN-SMALL-DISPLACEMENT"
            return meta, {}
        if not np.isfinite(u).all():
            raise ValueError(f"Invalid solver field {seed}")
        meta["diagnostics"][label] = flags
        outputs[f"{seed}_{label}"] = u.astype(np.float32)
    return meta, outputs


def read_batch(path, ids, expected=None):
    with np.load(path, allow_pickle=False) as z:
        if expected and str(z["version"]) != expected:
            raise ValueError(f"Incompatible solver or source in {path}")
        rows = json.loads(str(z["rows"]))
        if [r["seed"] for r in rows] != list(ids):
            raise ValueError(f"Incomplete batch {path}")
        for r in rows:
            fields = {}
            if "excluded" not in r:
                for label in ("nominal", "localized", "columns"):
                    data = z[f"{r['seed']}_{label}"]
                    if (
                        data.ndim != 3
                        or data.shape[-1] != 3
                        or not np.isfinite(data).all()
                        or len(data) != len(r["diagnostics"][label])
                    ):
                        raise ValueError("Bad motion archive")
                    fields[label] = data
            yield r, fields


def build(name, workers, resume):
    DIRECTORY.mkdir(exist_ok=True)
    source = version()
    group, seeds = GROUPS[name]
    solved = excluded = 0
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for path, ids in batches(name):
            if not (resume and path.is_file()):
                rows = []
                arrays = {}
                for row, results in pool.map(lambda seed: simulate(seed, group), ids):
                    rows.append(row)
                    arrays.update(results)
                tmp = path.with_suffix(".tmp")
                with tmp.open("wb") as out:
                    np.savez(out, version=source, rows=json.dumps(rows), **arrays)
                tmp.replace(path)
            for row, _ in read_batch(path, ids, source):
                solved += row["solves"]
                excluded += int("excluded" in row)
            n = ids.stop - seeds.start
            if n % 128 == 0 or n == CHUNK:
                print(
                    f"{name}: {n}/{len(seeds)}, {solved:,} solves, {excluded} excluded",
                    flush=True,
                )
    if version() != source:
        raise ValueError("Solver or generator changed during the run")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workers", type=int, choices=range(1, 9), default=2)
    parser.add_argument("--resume", action="store_true")
    parser.add_argument("--group", choices=GROUPS)
    args = parser.parse_args()
    for name in [args.group] if args.group else GROUPS:
        build(name, args.workers, args.resume)
