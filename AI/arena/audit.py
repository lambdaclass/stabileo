"""Held-out reversal of asymmetric cases, followed by spatial transfer."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from dataclasses import asdict

from .generate import conventional, reduce_steel, repair_sizes
from .mechanics import OUT, Brief, Design, evaluate, save
from .pair import LOADS, assemble, replay
from .verify import verify


def reverse(b, d):
    # Relabel pin and roller together. Under purely vertical loads the
    # horizontal reaction is zero and this changes the horizontal datum only.
    ids = [1, 0, *range(8, 1, -1), *range(9, len(d.points))]
    xy = [(b.span - d.points[i][0], d.points[i][1]) for i in ids]
    # Restore exact prescribed port coordinates after floating point reflection.
    xy[2:9] = b.ports()
    return Design.make(xy, [(ids[i], ids[j], s) for i, j, s in d.bars])


def restore(b, d):
    for _ in range(4):
        if evaluate(b, d).clear and evaluate(b, reverse(b, d)).clear:
            return d
        other, s = repair_sizes(b, reverse(b, d))
        if not s.clear:
            break
        d, s = repair_sizes(b, reverse(b, other))
        if not s.clear:
            break
    return None


def spatial(b, d):
    # Preorder by assembled steel, then stop at the first fully checked option.
    options = sorted(
        (assemble(b, d, 0, k, p)[1], p, k) for p in ("zig", "cross") for k in range(5)
    )
    history = []
    for kg, p, k in options:
        results = []
        for i in (3, 0, 1, 2):
            r = replay(b, d, i, k, p)
            results.append(r)
            if not r["clear"]:
                history.append([p, k, r["case"], round(r["peak_axial"], 5)])
                break
        if all(x["clear"] for x in results) and len(results) == len(LOADS):
            return {
                "kg": kg,
                "pattern": p,
                "size": k,
                "cases": results,
                "rejections": history,
            }
    return {"kg": None, "rejections": history}


def run(row):
    b, d = Brief(**row["brief"]), Design.make(**row["final"])
    s = evaluate(b, d)
    if not s.clear:
        raise ValueError("Invalid input")
    back = evaluate(b, reverse(b, d))
    fixed = restore(b, d)
    out = {
        "seed": row["seed"],
        "mode": row["mode"],
        "brief": row["brief"],
        "planar": s.summary(),
        "reverse": back.summary(),
        "input": row["final"],
        "repaired": None,
        "pair": None,
    }
    if fixed is not None:
        out["repaired"] = asdict(fixed)
        out["repair_kg"] = evaluate(b, fixed).mass - s.mass
        out["pair"] = spatial(b, fixed)
    return out


def evidence(b, d):
    records = []
    for trial in (d, reverse(b, d)):
        r = verify(b, trial)
        notes = r.pop("warnings")
        r.pop("brief")
        r.pop("design")
        rotations = [n for n in notes if "rotational restraint" in n]
        r["rotation_warnings"] = len(rotations)
        r["other_warnings"] = [n for n in notes if n not in rotations]
        if not r["study"]["clear"]:
            raise ValueError("Failed replay")
        records.append(r)
    return records


def report(rows):
    successful = [r for r in rows if r.get("pair") and r["pair"]["kg"] is not None]
    winner = min(successful, key=lambda r: r["pair"]["kg"])
    b = Brief(**winner["brief"])
    d = Design.make(**winner["repaired"])
    print(
        len(rows),
        "reversed failures",
        sum(not r["reverse"]["clear"] for r in rows),
        "spatial passes",
        len(successful),
        "winner",
        winner["mode"],
        winner["seed"],
        winner["pair"]["kg"],
        "max planar discrepancy",
        max(r["max_ratio_error"] for r in evidence(b, d)),
        flush=True,
    )


def baseline(b):
    d, _ = reduce_steel(b, conventional(b), 7)
    return {"seed": 0, "mode": "baseline", "brief": asdict(b), "final": asdict(d)}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--workers", type=int, default=2)
    p.add_argument("--name", choices=["layouts", "locked"], default="layouts")
    args = p.parse_args()
    rows = json.loads((OUT / f"{args.name}.json").read_text())
    starts = [r for r in rows if "study" in r]
    b = Brief(**starts[0]["brief"])
    with ProcessPoolExecutor(args.workers) as pool:
        verified = list(pool.map(run, [baseline(b), *starts]))
    save(OUT / f"{args.name}-audit.json", verified)
    report(verified)


if __name__ == "__main__":
    main()
