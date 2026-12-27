"""Fresh spatial comparison and full solver replay for zoned edits."""

import argparse
import gzip
import json
import random
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from alpha_structure import OUT, SEEDS, TOL
from alpha_structure import plan as lightest
from open_truss import rust_audit
from strategy_portfolio import prepare, run_policy, selected
from transfer_data import brief
from zoned import finalist, plan

ROOT = OUT.parent / "zoned"
N = 192
EVOLUTION = [f"evolution-{s}" for s in SEEDS]
ARMS = ["physics", "lightest", "late", "mass", "force", *EVOLUTION]


def problem(i):
    if not 0 <= i < N:
        raise ValueError("Outside cohort")
    index = 850000 + i
    rng = random.Random(f"zones-v1/{index}")
    return dict(
        brief(index, f"{i // 2 % 16:04b}"),
        width=rng.uniform(6.2, 7.5),
        wind=rng.uniform(0.11, 0.18),
    )


def kg(run):
    r = selected(run)
    return r["kg"] if r else None


def difference(a, b):
    x, y = kg(a), kg(b)
    return 100 * (y - x) / y if x and y else 0.0


def evaluate(job):
    i, exe = job
    b = problem(i)
    data = prepare(b)
    row = {
        "physics": run_policy(b, data, "physics", 11),
        "lightest": lightest(b, "mass"),
        "late": plan(b, early=False),
        "mass": plan(b, "mass"),
        "force": plan(b),
    }
    for seed, name in zip(SEEDS, EVOLUTION, strict=True):
        row[name] = run_policy(b, data, "evolution", seed)
    if exe and difference(row["force"], row["physics"]) > 100 * TOL:
        row["rust"] = rust_audit(finalist(row["force"]), exe)
    return row


def report(rows):
    if len(rows) != N:
        raise ValueError("Incomplete cohort")
    out = {}
    ids = np.random.default_rng(850).integers(N, size=(10000, N))
    for name in [*ARMS, "evolution"]:
        arms = EVOLUTION if name == "evolution" else [name]
        runs = [r[a] for r in rows for a in arms]
        item = {
            "passes": sum(kg(run) is not None for run in runs) / len(arms),
            "calls": sum(len(run["trace"]) for run in runs) / len(arms),
        }
        if name in ("lightest", "late", "mass", "force"):
            prefix = "physics_calls" if name == "lightest" else "prefix"
            item.update(
                opportunities=sum(len(run["trace"]) > run[prefix] for run in runs),
                improved=sum(
                    difference(r[name], r["physics"]) > 100 * TOL for r in rows
                ),
                worse=sum(difference(r[name], r["physics"]) < -100 * TOL for r in rows),
            )
        for label, ref in (("vs_physics", "physics"), ("force_vs", None)):
            delta = np.array(
                [
                    [
                        difference(r[a], r[ref])
                        if ref
                        else difference(r["force"], r[a])
                        for a in arms
                    ]
                    for r in rows
                ]
            ).mean(1)
            item[label] = {
                "mean_pct": float(delta.mean()),
                "ci95": np.quantile(delta[ids].mean(1), [0.025, 0.975]).tolist(),
                "wins": int((delta > 100 * TOL).sum()),
                "ties": int((abs(delta) <= 100 * TOL).sum()),
                "losses": int((delta < -100 * TOL).sum()),
            }
        out[name] = item
    audits = []
    for r in rows:
        required = difference(r["force"], r["physics"]) > 100 * TOL
        if ("rust" in r) != required:
            raise ValueError("Incomplete Rust audit")
        if required:
            audit = r["rust"]
            if (
                not 0
                <= audit["max_inverse_error"]
                <= 1e-8 + 1e-5 * max(selected(r["force"])["inverse_factor"])
            ):
                raise ValueError("Rust disagreement")
            audits.append(audit)
    out["rust"] = {
        "count": len(audits),
        "max_error": max((a["max_inverse_error"] for a in audits), default=None),
        "warnings": sorted({w for a in audits for w in a["warnings"]}),
    }
    return out


def load(root=ROOT):
    return json.loads(gzip.decompress((root / "traces.json.gz").read_bytes()))


def compare(saved, fresh):
    """Allow floating point noise and symmetry ties in governing member IDs."""
    if isinstance(fresh, dict):
        if saved.keys() != fresh.keys():
            raise ValueError("Different fields")
        for k, v in fresh.items():
            if k != "governing":
                compare(saved[k], v)
    elif isinstance(fresh, (list, tuple)):
        for a, b in zip(saved, fresh, strict=True):
            compare(a, b)
    elif isinstance(fresh, float):
        if not np.isclose(saved, fresh, rtol=1e-8, atol=1e-10):
            raise ValueError("Different numeric response")
    elif saved != fresh:
        raise ValueError("Different path or decision")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path)
    parser.add_argument("--rust", type=Path)
    parser.add_argument("--workers", type=int, default=6)
    args = parser.parse_args()
    if args.run and not args.rust:
        parser.error("Generation needs --rust")
    root = args.run or ROOT
    exe = args.rust.resolve(strict=True) if args.rust else None
    with ProcessPoolExecutor(args.workers) as workers:
        rows = list(workers.map(evaluate, ((i, exe) for i in range(N))))
    if args.run:
        root.mkdir(parents=True, exist_ok=False)
        summary = report(rows)
        (root / "traces.json.gz").write_bytes(
            gzip.compress(
                json.dumps(rows, separators=(",", ":"), allow_nan=False).encode(),
                mtime=0,
            )
        )
        (root / "summary.json").write_text(
            json.dumps(summary, indent=2, allow_nan=False) + "\n"
        )
    else:
        saved = load()
        for old, new in zip(saved, rows, strict=True):
            if not exe and "rust" in old:
                new["rust"] = old["rust"]
            compare(old, new)
        summary = report(saved)
        compare(json.loads((root / "summary.json").read_text()), summary)
    print(json.dumps(summary, allow_nan=False))


if __name__ == "__main__":
    main()
