"""Independent matched rerun of the original pruning experiment."""

import argparse
import gzip
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import torch
from catalogue import HERE
from design_experiment import PolicyValue, forecasts, generate
from design_score import BASE, LEARNED, REF, SEEDS
from design_tree import search
from transfer_data import brief

COUNT = 128
START = 710000
SPLITS = ("0000", "1111")
OUT = HERE.parent / "reference/m7"


def run(root, workers):
    root.mkdir(parents=True, exist_ok=True)
    torch.set_num_threads(1)
    tasks = [(s, START + i - 30000) for s in SPLITS for i in range(COUNT)]
    with ProcessPoolExecutor(max_workers=workers) as pool:
        tables = list(pool.map(generate, tasks, chunksize=4))
    x, m, b, r = map(np.stack, zip(*tables, strict=True))
    models = {k: (None, None) for k in BASE}
    for seed in SEEDS:
        net = PolicyValue()
        with np.load(REF / f"planner-{seed}.npz", allow_pickle=False) as weights:
            net.load_state_dict({k: torch.from_numpy(v) for k, v in weights.items()})
        p, v = forecasts(net.eval(), torch.tensor(x, dtype=torch.float32))
        for k in LEARNED:
            models[f"{k}-{seed}"] = (p, v)
    rows = []
    for i, (split, index) in enumerate(tasks):
        paths = {}
        for key, (p, v) in models.items():
            args = (
                m[i],
                b[i],
                r[i].__getitem__,
                12,
                key.split("-")[0],
                None if p is None else p[i],
                None if v is None else v[i],
            )
            paths[key] = [search(*args, prune=flag)[0] for flag in (False, True)]
        rows.append(
            {
                "brief": brief(index + 30000, split),
                "mass": m[i].tolist(),
                "risk": r[i].tolist(),
                "paths": paths,
            }
        )
    (root / "confirmation.json.gz").write_bytes(
        gzip.compress(
            json.dumps(rows, allow_nan=False, separators=(",", ":")).encode(), mtime=0
        )
    )
    return rows


def metrics(row, key):
    m, r = np.asarray(row["mass"]), np.asarray(row["risk"])
    if (
        m.shape != (135,)
        or r.shape != m.shape
        or not np.all(np.isfinite([m, r]))
        or min(m.min(), r.min()) <= 0
    ):
        raise ValueError("Invalid catalogue")
    opt = min(m[r <= 1], default=np.inf)
    result = []
    for prune, path in enumerate(row["paths"][key]):
        if len(path) != len(set(path)) or not 1 <= len(path) <= 12:
            raise ValueError("Bad query count")
        bound = np.inf
        for i in path:
            if not 0 <= i < 135 or (prune and m[i] >= bound):
                raise ValueError("Invalid or dominated query")
            if r[i] <= 1:
                bound = min(bound, m[i])
        proof = np.isfinite(bound) and all(i in path for i in np.flatnonzero(m < bound))
        if len(path) < 12 and not (prune and proof):
            raise ValueError("Unjustified early stop")
        result.append(
            (
                np.isfinite(bound) and np.isclose(bound, opt, rtol=1e-9, atol=0),
                np.isfinite(bound),
                len(path),
                proof,
            )
        )
    return result


def summarize(rows):
    if len(rows) != COUNT * 2:
        raise ValueError("Incomplete study")
    result = {}
    rng = np.random.default_rng(7131)
    for j, split in enumerate(SPLITS):
        subset = rows[j * COUNT : (j + 1) * COUNT]
        if any(row["brief"] != brief(START + i, split) for i, row in enumerate(subset)):
            raise ValueError("Unexpected holdout")
        feasible = np.array([min(row["risk"]) <= 1 for row in subset])
        n = int(feasible.sum())
        ids = rng.integers(n, size=(10000, n))
        res = {"feasible": n, "methods": {}}
        for method in (*BASE, *LEARNED):
            keys = [method] if method in BASE else [f"{method}-{s}" for s in SEEDS]
            a = np.array([[metrics(row, k) for k in keys] for row in subset], dtype=int)
            delta = (a[feasible, :, 1, 0] - a[feasible, :, 0, 0]).mean(1)
            res["methods"][method] = {
                "original": a[:, :, 0].sum(0).tolist(),
                "pruned": a[:, :, 1].sum(0).tolist(),
                "delta_pp": [
                    round(100 * float(x), 3)
                    for x in (
                        delta.mean(),
                        *np.quantile(delta[ids].mean(1), [0.025, 0.975]),
                    )
                ],
            }
        result[split] = res
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path)
    parser.add_argument("--workers", type=int, default=4)
    args = parser.parse_args()
    root = args.run or OUT
    rows = (
        run(root, args.workers)
        if args.run
        else json.loads(gzip.decompress((root / "confirmation.json.gz").read_bytes()))
    )
    report = summarize(rows)
    path = root / "confirmation.json"
    if args.run:
        path.write_text(json.dumps(report, indent=2) + "\n")
    elif report != json.loads(path.read_text()):
        raise ValueError("Confirmation mismatch")
    print(report["1111"]["methods"]["feedback"])
