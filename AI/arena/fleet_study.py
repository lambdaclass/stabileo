"""Separate layout, resizing, pooling and portfolio effects. Check the buying assumptions."""

import json

import numpy as np

from .fleet import Portfolio, manifest
from .fleet_data import BUDGETS, ROOT, START, SUPPORTS, cases
from .fleet_order import FEE, receipt
from .mechanics import OUT, save
from .packing_game import COST

BATCHES = (1, 2, 4, 8, 16, 32, 64, 128, 250, 500, 1000)


def group_order(plans):
    counts = np.zeros(len(COST), int)
    mixed = 0
    for k, pieces in manifest(plans):
        counts[k] += 1
        mixed += len({i[1] for i in pieces}) > 1
    return float(counts @ COST), mixed


def batches(plans):
    rows = []
    for size in BATCHES:
        if size > len(plans):
            continue
        sub = [group_order(plans[i : i + size]) for i in range(0, len(plans), size)]
        stock = sum(v for v, _ in sub)
        mixed = sum(n for _, n in sub)
        rows.append({"batch": size, "stock": stock, "mixed": mixed})
    np.testing.assert_allclose(rows[0]["stock"], sum(p["stock"] for p in plans))
    return rows


def rank_report(rows):
    data = [r for r in rows if r["seed"] >= START + 96]
    out = {"fresh": len(data), "budgets_per_support": BUDGETS}
    for name in ("network", "nominal"):
        a = []
        for r in data:
            values = np.array(
                [r[s].get(name, [None] * len(BUDGETS)) for s in SUPPORTS], float
            )
            a.append(np.min(np.nan_to_num(values, nan=np.inf), axis=0))
        out[name] = np.isfinite(a).sum(0).tolist()
    return out


def summarize(rows, indices):
    p = Portfolio(rows)
    chosen = p.start + np.array(indices)
    plans = [p.plans[i] for i in chosen]
    assigned = receipt(p, chosen, FEE)
    same_options = p.choose(-np.array([v["kg"] for v in p.plans]) - p.restored * FEE)
    alone = p.choose(-np.array([v["stock"] for v in p.plans]) - p.restored * FEE)
    # Use complete lists of settled alternatives to quote standalone thresholds.
    thresholds = []
    for row in rows:
        sides = [
            min((q["stock"] for q in row["plans"] if q["support"] == s), default=None)
            for s in SUPPORTS
        ]
        if None not in sides:
            thresholds.append(sides[0] - sides[1])
    return {
        "briefs": len(rows),
        "shortlist": p.n,
        "ranking": rank_report(rows),
        "layouts": sum(r[s].get("layouts", 0) for r in rows for s in SUPPORTS),
        "passed": sum(r[s].get("passed", 0) for r in rows for s in SUPPORTS),
        "repair_needed": sum(not r[s].get("passed", 0) for r in rows for s in SUPPORTS),
        "section_checks": sum(
            r[s].get("section_checks", 0) for r in rows for s in SUPPORTS
        ),
        "supports_available": len(thresholds),
        "break_even_kg_eq_p10_median_p90": np.quantile(
            thresholds, [0.1, 0.5, 0.9]
        ).tolist(),
        "lightest_same_shortlist": receipt(p, same_options, FEE),
        "members": sum(len(v["mm"]) for v in plans),
        "selected": assigned,
        "joint_batches": batches(plans),
        "independent_batches": batches([p.plans[i] for i in alone]),
    }


if __name__ == "__main__":
    ids = json.loads((ROOT / f"choice-{FEE}.json").read_text())
    result = summarize(cases(len(ids)), ids)
    save(OUT / "fleet-study.json", result)
    print(result)
