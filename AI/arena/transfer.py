"""Does a three-attempt planar ranking gain survive spatial bracing and repair?"""

import argparse
import json
import os
import subprocess
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from pathlib import Path

import numpy as np
import torch

from .anytime import search
from .audit import evidence
from .compare import policy
from .confirm import predicted, prepared
from .counterfactual import ROOT
from .mechanics import OUT, REFERENCE, evaluate, save
from .mechanics import ROOT as AI
from .pair import dense
from .report import paired
from .resilience import Pair
from .robust import design
from .sparse import plan
from .tiny import policy as compact
from .train import load


def batch(pair, sizes, state):
    exe = Path(
        os.environ.get("PAIR_SOLVER", AI / "shed/target/release/examples/arena_pair")
    )
    model = pair.model(sizes, 0)
    cases = []
    for i in range(len(state.peaks)):
        just = pair.model(sizes, i)
        cases.append(
            {
                "remove": None if i < 4 else (i - 4) % pair.m + 1,
                "yz": [[v["data"]["fy"], v["data"]["fz"]] for v in just["loads"]],
            }
        )
    proc = subprocess.run(
        [exe],
        input=json.dumps({"model": model, "cases": cases}, allow_nan=False),
        capture_output=True,
        check=False,
        text=True,
        timeout=120,
    )
    if proc.returncode:
        raise RuntimeError(proc.stderr[-800:])
    out = json.loads(proc.stdout)
    if len(out["results"]) != len(cases):
        raise ValueError("Incomplete replay")
    u = np.array([r["u"] for r in out["results"]])
    axial = np.array([r["axial"] for r in out["results"]])
    factors = np.array([r["factor"] for r in out["results"]])
    np.testing.assert_allclose(u, state.u, atol=1e-9, rtol=0)
    np.testing.assert_allclose(axial, state.axial, atol=1e-6, rtol=1e-7)
    k = int(factors.argmin())
    val, _ = dense(pair.model(sizes, k))
    np.testing.assert_allclose(val, factors[k], rtol=1e-6)
    return {
        "cases": len(cases),
        "min_factor": float(factors[k]),
        "lowest_index": k,
        "dense_error": abs(float(factors[k]) - val),
        "force_error": float(abs(axial - state.axial).max()),
        "motion_error": float(abs(u - state.u).max()),
        "warnings": out["warnings"],
    }


@lru_cache(maxsize=1)
def methods():
    torch.set_num_threads(1)
    out = {"tuned": predicted(0.99), "tiny": compact(REFERENCE / "tiny.json")}
    for k in ("direct", "jepa", "shuffled"):
        out[k] = policy(load(ROOT / f"{k}-1" / "model.pt"))
    return out


def trial(b, d):
    try:
        pair, sizes, state, info = plan(Pair(b, d))
    except ValueError as e:
        return {"unresolved": str(e)}
    check = evidence(b, design(pair, sizes))
    result = batch(pair, sizes, state)
    return {
        **result,
        "planar_cases": sum(x["rust_cases"] for x in check),
        "kg": state.kg,
        "peak": state.worst,
        "keep": info["keep"],
        "sizes": sizes.tolist(),
        "unresolved": None if result["min_factor"] > 1 else "factor",
    }


def run(seed):
    b, d = prepared(seed, "test")
    plans = {"base": d}
    for key, order in methods().items():
        plans[key] = search(b, d, order, None, seed, 3).best
    unique = list(dict.fromkeys(plans.values()))
    rows = [trial(b, c) for c in unique]
    by_method = {k: unique.index(v) for k, v in plans.items()}
    result = {
        "seed": seed,
        "plans": by_method,
        "rows": rows,
        "planar_kg": [evaluate(b, c).mass for c in unique],
    }
    save(OUT / "transfer" / f"{seed}.json", result)
    return result


def report(items):
    valid = [x for x in items if x["rows"][0]["unresolved"] is None]
    checked = [r for x in items for r in x["rows"] if "cases" in r]
    out = {
        "start": items[0]["seed"],
        "briefs": len(items),
        "valid_roots": len(valid),
        "unique_pairs": sum(len(x["rows"]) for x in items),
        "verified_pairs": len(checked),
        "cases": sum(r["cases"] for r in checked),
        "planar_cases": sum(r["planar_cases"] for r in checked),
        "force_error": max(r["force_error"] for r in checked),
        "motion_error": max(r["motion_error"] for r in checked),
        "minimum_factor": min(r["min_factor"] for r in checked),
        "warnings": sorted({msg for r in checked for msg in r["warnings"]}),
    }
    values = {}
    for label in methods():
        rows = [x["rows"][x["plans"][label]] for x in valid]
        initial = np.array([x["rows"][0]["kg"] for x in valid])
        masses = np.array(
            [
                r["kg"] if r["unresolved"] is None else w
                for r, w in zip(rows, initial, strict=True)
            ]
        )
        values[label] = np.maximum(0, 1 - masses / initial)
        out[label] = {
            "saving": float(values[label].mean()),
            "planar": float(
                np.mean(
                    [
                        1 - x["planar_kg"][x["plans"][label]] / x["planar_kg"][0]
                        for x in valid
                    ]
                )
            ),
            "unresolved": sum(r["unresolved"] is not None for r in rows),
            "heavier": int((masses > initial + 1e-6).sum()),
        }
    for k, v in values.items():
        out[k]["paired_minus_tuned"] = paired(v - values["tuned"])
    out["excluded"] = {
        str(x["seed"]): [
            m for m, k in x["plans"].items() if not x["rows"][k]["unresolved"]
        ]
        for x in items
        if x["rows"][0]["unresolved"] is not None
    }
    out["jepa_minus_direct"] = paired(values["jepa"] - values["direct"])
    out["jepa_minus_shuffled"] = paired(values["jepa"] - values["shuffled"])
    return out


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--start", type=int, default=1200000)
    parser.add_argument("--count", type=int, default=256)
    args = parser.parse_args()
    with ProcessPoolExecutor(args.workers) as pool:
        items = []
        for item in pool.map(run, range(args.start, args.start + args.count)):
            items.append(item)
            print(
                item["seed"],
                len(item["rows"]),
                [r["unresolved"] for r in item["rows"]],
                flush=True,
            )
    result = report(items)
    save(OUT / "transfer.json", result)
    print(json.dumps(result, indent=1))
