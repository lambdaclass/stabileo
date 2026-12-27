"""Independent Rust replay of spatial finalists and passing inserted-joint examples."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from open_truss import Genome, assemble, rust_audit, solve
from portfolio_study import REF, load, validate
from strategy_portfolio import selected


def cases(rows):
    for i, row in enumerate(rows):
        designs = {}
        for method, result in row["results"].items():
            winner = selected(result)
            if winner:
                designs[method, result["pick"]] = winner
            if method == "evolution":
                hubs = [
                    (j, r)
                    for j, r in enumerate(result["trace"])
                    if "H" in r["design"]["web"] and r["passed"]
                ]
                if hubs:
                    j, r = min(hubs, key=lambda p: p[1]["kg"])
                    designs[method, j] = r
        seen = set()
        for (method, j), r in designs.items():
            d = r["design"]
            g = Genome(d["web"], tuple(d["sizes"]), tuple(d["offsets"]))
            if g.key() in seen:
                continue
            seen.add(g.key())
            yield i, method, j, row["brief"], g, r


def replay(job):
    exe, (i, method, j, b, g, r) = job
    model = assemble(b, g)
    check = solve(model)
    for key in ("kg", "risk", "travel", "inverse_factor", "axial"):
        np.testing.assert_allclose(check[key], r[key], atol=1e-10, rtol=1e-9)
    if not check["passed"]:
        raise ValueError("Finalist failed recalculation")
    return {
        "roof": i,
        "method": method,
        "query": j,
        "hub": "H" in g.web,
        **rust_audit(model, exe),
    }


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("binary", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--workers", type=int, default=4)
    args = p.parse_args()
    data = load(REF)
    validate(data, REF)
    jobs = list(cases(data["test3"]))
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        results = list(pool.map(replay, ((args.binary.resolve(), job) for job in jobs)))
    args.output.write_text(json.dumps(results, indent=2) + "\n")
    print(
        len(results),
        "designs",
        len(results) * 4,
        "load cases",
        max(r["max_inverse_error"] for r in results),
    )
