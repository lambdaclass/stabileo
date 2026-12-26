"""Exact length optimization under transverse rank constraints, then strength repair."""

import argparse
from concurrent.futures import ProcessPoolExecutor

from .audit import evidence
from .cuts import graph, minimal, subset, violations
from .mechanics import OUT, Brief, Design, save
from .resilience import Pair
from .robust import audit, design, improve, jobs


def bridges(pair):
    e = graph(pair)
    bad = violations(e, range(len(e)))
    if any(k is None for k, _ in bad):
        raise ValueError("Unstable without damage")
    found = sorted(k + 2 * pair.chord_count for k, _ in bad)
    if found != pair.mechanisms():
        raise ValueError("Mismatch between graph and matrix")
    return found


def plan(pair):
    lengths = pair.lengths[2 * pair.chord_count :]
    keep, solver = minimal(pair, lengths)
    sparse = subset(pair, keep)
    if bridges(sparse):
        raise ValueError("Rank failure after optimization")
    sizes = improve(sparse)
    state = sparse.evaluate(sizes)
    if not state.clear:
        raise ValueError("No compliant synthetic candidate")
    return (
        sparse,
        sizes,
        state,
        {
            "keep": keep,
            "milp": solver,
            "braces_before": len(lengths),
            "braces_after": len(keep),
            "length_before": float(lengths.sum()),
            "length_after": float(lengths[keep].sum()),
            "uniform": sparse.evaluate(sparse.sizes).summary(),
        },
    )


def run(job):
    label, r = job
    b, d = Brief(**r["brief"]), Design.make(**r["design"])
    original = Pair(b, d, r["pair"]["pattern"], r["pair"]["size"])
    pair = Pair(b, d)
    sparse, sizes, state, info = plan(pair)
    check = evidence(b, design(sparse, sizes))
    return {
        **info,
        "seed": r["seed"],
        "label": label,
        "initial_bridges": bridges(original),
        "sizes": sizes.tolist(),
        "final": state.summary(),
        "planar_checks": sum(x["rust_cases"] for x in check),
        "checks": audit(sparse, sizes, state),
        "eligible_for_design": False,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()
    with ProcessPoolExecutor(args.workers) as pool:
        results = list(pool.map(run, jobs()))
    for r in results:
        print(r["label"], r["final"]["kg"], r["checks"]["min_factor"])
    save(OUT / "sparse.json", results)
