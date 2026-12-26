"""Frozen synthetic catalogue benchmark with fresh Rust checks for every finalist."""

import argparse
import json
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from time import perf_counter

import numpy as np
from envelope import EXTRA, guarded, profile, sample, upper, wind_checks
from influence import BINARY, ROOT, Influence, world
from search import (
    CHOICES,
    DRIFT_ATOL,
    EULER_RATIO,
    FORCE_ATOL,
    STRESS_MPA,
    TERMINAL,
    brace_checks,
    enumerate_designs,
    scenario,
)

START = 600000
FRAMES = 384
METHODS = ("uniform", "fixed", "peak", "case", "strict", "guarded")


def checked(table, cat, i):
    edit, sizes = cat.choice(i)
    audit, fields = table.verify(edit, sizes, return_fields=True)
    shift = table.drift_vectors(fields)
    drift = np.linalg.norm(shift, axis=2).max(axis=1)
    compression = np.maximum(0, -fields[:, 3 * table.n + table.columns].min(axis=1))
    brace = 3 * table.n + table.ne
    width = table.stacks.shape[1]
    axial = fields[None, :, brace : brace + len(edit) * width]
    bars = (np.array(edit)[:, None] * width + np.arange(width)).ravel()
    sections = np.array([sizes])
    stress, ratio = brace_checks(table, axial[:, :3], bars, sections)
    np.testing.assert_allclose(cat.drift[i], drift[:3], rtol=0, atol=DRIFT_ATOL)
    np.testing.assert_allclose(
        cat.compression[i], compression[:3], rtol=0, atol=FORCE_ATOL
    )
    np.testing.assert_allclose(
        [cat.stress[i], cat.ratio[i]], [stress[0], ratio[0]], rtol=1e-8, atol=1e-10
    )
    if stress[0] > STRESS_MPA or ratio[0] > EULER_RATIO:
        raise ValueError("Candidate failed direct screen")
    s, r = wind_checks(table, axial, bars, sections)
    return {
        **cat.record(i),
        "drift": drift[:3].tolist(),
        "compression_kN": compression[:3].tolist(),
        "wind_peak": float(sample(shift[None])[0]),
        "wind_curve": profile(shift[None], 72)[0].tolist(),
        "wind_bound": float(upper(shift[None])[0]),
        "wind_screen": bool(s[0] <= STRESS_MPA and r[0] <= EULER_RATIO),
        "audit": audit,
    }


def run(index):
    start = perf_counter()
    tall = (index - START) % 3 == 2
    row, _, weights = scenario(index, tall)
    table = Influence(row, weights + EXTRA)
    cat = enumerate_designs(table, count=3)
    record = {
        "index": index,
        "layout": row["layout"],
        "tall": tall,
        "eligible": int(cat.screened.sum()),
        "rhs": table.solves,
        "basis_alerts": table.warnings,
    }
    ref = cat.original()
    if ref is None:
        return record
    limits = cat.limits(ref)
    peak = limits["peak"]
    # Blind shortlist evaluation reads these labels only after producing its ranks.
    record["uniform_drift"] = cat.peak[cat.reference].tolist()
    record["best_by_layout"] = (
        np.where(peak, cat.mass, cat.mass[ref])
        .reshape(len(TERMINAL), len(CHOICES))
        .min(axis=1)
        .tolist()
    )
    ids = {
        "original": ref,
        "uniform": cat.best(peak & cat.uniform),
        "fixed": cat.best(peak & (cat.edits == cat.edits[ref]).all(1)),
        **{name: cat.best(ok) for name, ok in limits.items()},
        "guarded": guarded(table, cat, ref, peak),
    }
    record["search_seconds"] = perf_counter() - start
    checks = {i: checked(table, cat, i) for i in sorted(set(ids.values()) - {None})}
    record["solutions"] = checks
    record["ids"] = ids
    base = checks[ref]
    for name, i in ids.items():
        if i is None:
            continue
        pick = checks[i]
        if max(pick["drift"]) > max(base["drift"]) + DRIFT_ATOL:
            raise ValueError("Peak drift failed")
        if name in ("case", "strict") and np.any(
            np.array(pick["drift"]) > np.array(base["drift"]) + DRIFT_ATOL
        ):
            raise ValueError("Case drift failed")
        if name == "strict" and np.any(
            np.array(pick["compression_kN"])
            > np.array(base["compression_kN"]) + FORCE_ATOL
        ):
            raise ValueError("Column compression failed")
        if name == "guarded" and (
            not pick["wind_screen"]
            or (i != ref and pick["wind_bound"] > base["wind_peak"] + DRIFT_ATOL)
        ):
            raise ValueError("All-angle guard failed")
    record["total_seconds"] = perf_counter() - start
    return record


def summarize(records):
    selected = [r for r in records if "ids" in r]
    out = {"frames": len(records), "with_reference": len(selected)}
    for name in METHODS:
        pairs = [
            (r["solutions"][r["ids"]["original"]], r["solutions"][r["ids"][name]])
            for r in selected
            if r["ids"][name] is not None
        ]
        if not pairs:
            out[name] = {"eligible": 0}
            continue
        savings = np.array([100 * (1 - b["kg"] / a["kg"]) for a, b in pairs])
        wind = np.array([100 * (b["wind_peak"] / a["wind_peak"] - 1) for a, b in pairs])
        out[name] = {
            "eligible": len(pairs),
            "lighter": int((savings > 1e-6).sum()),
            "mean_saved_pct": float(savings.mean()),
            "median_saved_pct": float(np.median(savings)),
            "mean_saved_kg": float(np.mean([a["kg"] - b["kg"] for a, b in pairs])),
            "worse_case": sum(
                any(y > x + DRIFT_ATOL for x, y in zip(a["drift"], b["drift"]))
                for a, b in pairs
            ),
            "higher_compression": sum(
                any(
                    y > x + FORCE_ATOL
                    for x, y in zip(a["compression_kN"], b["compression_kN"])
                )
                for a, b in pairs
            ),
            "worse_wind_peak": int((wind > 1e-5).sum()),
            "max_wind_increase_pct": float(wind.max()),
            "failed_wind_check": sum(not b["wind_screen"] for _, b in pairs),
            "reference_failed_wind_check": sum(not a["wind_screen"] for a, _ in pairs),
        }
    return out


def report(records):
    audits = [s["audit"] for r in records for s in r.get("solutions", {}).values()]
    return {
        "first": START,
        "catalogue": len(TERMINAL) * len(CHOICES),
        "solver": world.digest(world.SOLVER),
        "basis_solver": world.digest(BINARY),
        "basis_rhs": sum(r["rhs"] for r in records),
        "basis_alerts": dict(
            sum((Counter(r["basis_alerts"]) for r in records), Counter())
        ),
        "direct_solves": len(audits) * 6,
        "direct_alerts": dict(sum((Counter(a["warnings"]) for a in audits), Counter())),
        "max_difference": {
            k: max(a[k] for a in audits)
            for k in ("translation_m", "axial_kN", "reaction_components")
        },
        "all": summarize(records),
        "ordinary": summarize([r for r in records if not r["tall"]]),
        "tall": summarize([r for r in records if r["tall"]]),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    ROOT.mkdir(parents=True, exist_ok=True)
    path = ROOT / "metrics.json"
    with ProcessPoolExecutor(args.workers) as pool:
        records = []
        for i, r in enumerate(pool.map(run, range(START, START + FRAMES)), 1):
            records.append(r)
            if i % 32 == 0:
                print(i, flush=True)
    summary = report(records)
    print(json.dumps(summary["all"], indent=2))
    for key in ("search_seconds", "total_seconds"):
        print(key, np.median([r[key] for r in records if key in r]))
    if args.check:
        stored = json.loads((ROOT / "frames.json").read_text())
        fresh = json.loads(json.dumps(records, allow_nan=False))
        for row in stored + fresh:
            for key in ("search_seconds", "total_seconds"):
                row.pop(key, None)
        if stored != fresh:
            raise ValueError("Finalist records changed")
        if summary != json.loads(path.read_text()):
            raise ValueError("Sizing replay mismatch")
    else:
        path.write_text(json.dumps(summary, indent=2, allow_nan=False) + "\n")
        (ROOT / "frames.json").write_text(json.dumps(records, allow_nan=False) + "\n")


if __name__ == "__main__":
    main()
