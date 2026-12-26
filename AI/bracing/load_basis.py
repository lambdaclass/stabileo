"""One additional horizontal-only analysis per retained training and validation frame."""

import argparse
import hashlib
import json
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from load_cases import load_case, version_key
from member_data import example, fingerprint, solve_variants
from member_grid import Grid
from sensor_data import roof_indices


def basis_version(member_version):
    return hashlib.sha256(
        version_key(member_version).encode() + Path(__file__).read_bytes()
    ).hexdigest()


def solve(group, seed):
    model, _, _, _ = example(seed, group)
    u, flags = solve_variants(load_case(model, "horizontal"), [])
    if u is None or not np.isfinite(u).all():
        raise ValueError(f"Invalid horizontal basis for {seed}")
    _, sites = roof_indices(Grid(model))
    return u[0, sites].reshape(-1) * 1000, flags[0]


def build(group, resume):
    path = Path(group + "-horizontal.npz")
    member_version = fingerprint()
    version = basis_version(member_version)
    with np.load(group + "-roof.npz", allow_pickle=False) as roof:
        if str(roof["version"]) != member_version:
            raise ValueError("Rebuild members and sensors with the same solver")
        seeds = roof["seed"]
    if resume and path.exists():
        with np.load(path, allow_pickle=False) as saved:
            if str(saved["version"]) == version and np.array_equal(
                seeds, saved["seed"]
            ):
                return
    warnings = Counter()
    responses = []
    with ThreadPoolExecutor(3) as pool:
        for u, flags in pool.map(lambda s: solve(group, int(s)), seeds):
            responses.append(u)
            warnings.update(flags)
            if len(responses) % 512 == 0:
                print(group, len(responses), "horizontal analyses", flush=True)
    print(group, len(responses), warnings, flush=True)
    tmp = path.with_suffix(".tmp")
    with tmp.open("wb") as out:
        np.savez(
            out,
            version=version,
            seed=seeds,
            horizontal=responses,
            warnings=json.dumps(warnings),
        )
    tmp.replace(path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--resume", action="store_true")
    args = parser.parse_args()
    for cohort in ("train", "validation"):
        build(cohort, args.resume)
