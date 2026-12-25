"""Generate and improve independent trusses, preserving feasible incumbents."""

import argparse
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from dataclasses import asdict
from time import monotonic

import numpy as np

from .edits import mutate
from .generate import conventional, generate, reduce_steel, repair_sizes
from .mechanics import OUT, Brief, Mechanism, save


def optimise(job):
    seed, steps, mode, b = job
    rng = np.random.default_rng(seed + 900000)
    if mode == "regular":
        d, s = repair_sizes(b, conventional(b, 4))
        lp = None
    else:
        results = generate(b, seed, 1, use_lp=mode == "lp")
        if not results:
            return {"seed": seed, "mode": mode, "failure": "generator"}
        d, s, lp = results[0]
    start = s.summary()
    d, s = reduce_steel(b, d, 7)
    initial = asdict(d)
    trace = []
    counts = Counter()
    kinds = [
        "seat",
        "move",
        "move",
        "move",
        "connect",
        "cut",
        "resize",
        "swap",
        "birth",
        "death",
        "shape",
    ]
    for step in range(steps):
        scale = rng.choice([0.08, 0.25, 0.7, 1.5])
        kind = str(rng.choice(kinds))
        counts[kind] += 1
        try:
            candidate = mutate(b, d, rng, kind, scale)
            if candidate == d:
                counts["noop"] += 1
                continue
            nd, ns = repair_sizes(b, candidate, 4)
            if ns.clear and ns.mass < 1.16 * s.mass:
                nd, ns = reduce_steel(b, nd, 1)
            if ns.clear and ns.mass < s.mass - 1e-4:
                trace.append({"step": step, "kind": kind, "kg": round(ns.mass, 4)})
                d, s = nd, ns
            elif not ns.clear:
                counts["overload"] += 1
        except Mechanism:
            counts["mechanism"] += 1
        except ValueError:
            counts["invalid"] += 1
    d, s = reduce_steel(b, d, 7)
    return {
        "seed": seed,
        "mode": mode,
        "brief": asdict(b),
        "lp": lp,
        "start": start,
        "initial": initial,
        "trace": trace,
        "counts": dict(counts),
        "final": asdict(d),
        "study": s.summary(),
    }


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--workers", type=int, default=2)
    p.add_argument("--count", type=int, default=4)
    p.add_argument("--steps", type=int, default=60)
    p.add_argument("--seed", type=int, default=100)
    p.add_argument("--name", default="layouts")
    p.add_argument("--locked", action="store_true")
    args = p.parse_args()
    b = Brief(seat_zone=0 if args.locked else 1.25)
    jobs = [
        (k, args.steps, m, b)
        for k in range(args.seed, args.seed + args.count)
        for m in ["regular", "free", "lp"]
    ]
    t = monotonic()
    out = []
    with ProcessPoolExecutor(args.workers) as pool:
        for row in pool.map(optimise, jobs):
            out.append(row)
            print(
                row["mode"],
                row["seed"],
                row.get("study", {}).get("kg"),
                round(monotonic() - t, 2),
                flush=True,
            )
            if len(out) % 12 == 0:
                save(OUT / f"{args.name}.json", out)
    save(OUT / f"{args.name}.json", out)


if __name__ == "__main__":
    main()
