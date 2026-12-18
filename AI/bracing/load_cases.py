"""Fresh irregular frames for testing load uncertainty in sparse response matching."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from member_data import example, fingerprint, solve_variants
from member_grid import Grid

FRESH = range(40000, 41024)
CHUNK = 16


def load_case(model, kind):
    """Change loads only. All elements, nodes and restraints remain untouched."""
    if kind not in ("horizontal", "localized"):
        raise ValueError(kind)
    mid = max(node["x"] for node in model["nodes"].values()) / 2
    loads = []
    for item in model["loads"]:
        d = item["data"].copy()
        if kind == "horizontal":
            d["fz"] = 0.0
        elif model["nodes"][d["nodeId"]]["x"] > mid:
            d["fz"] *= 1.10
        loads.append({"type": "nodal", "data": d})
    return {**model, "loads": loads}


def simulate(seed):
    model, _, index, adds = example(seed, "irregular")
    grid = Grid(model)
    nx, ny, nz = grid.shape
    roof = [grid.ids[x, y, nz] - 1 for y in (0, ny) for x in (0, nx)]
    arrays = {}
    meta = {"seed": seed, "removed": index, "diagnostics": {}, "solves": 0}
    for name, case, trial in (
        ("nominal", model, adds),
        ("horizontal", load_case(model, "horizontal"), adds),
        ("localized", load_case(model, "localized"), [adds[index]]),
    ):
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


def shards():
    for i in range(0, len(FRESH), CHUNK):
        ids = FRESH[i : i + CHUNK]
        yield Path(f"loads-{ids.start}.npz"), ids


def generate(resume):
    import hashlib

    key = hashlib.sha256(
        fingerprint().encode() + Path(__file__).read_bytes()
    ).hexdigest()
    with ThreadPoolExecutor(3) as pool:
        for path, ids in shards():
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
            if (ids.stop - FRESH.start) % 128 == 0:
                print(ids.stop - FRESH.start, "load sensitivity frames", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--resume", action="store_true")
    generate(parser.parse_args().resume)
