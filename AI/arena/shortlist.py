"""Select five different joint counts and retain complete replay inputs."""

import json
from collections import Counter
from statistics import median

import numpy as np

from .audit import evidence, reverse, spatial
from .mechanics import OUT, TUBES, Brief, Design, evaluate, save
from .verify import check_derivatives


def inventory(row):
    d = Design.make(**row["repaired"])
    n = len(d.points)
    pair = row["pair"]
    # Six roof, two end and n - 8 lower panels.
    panels = n
    braces = n - 2 + panels * (1 if pair["pattern"] == "zig" else 2)
    return {
        "joints": 2 * n,
        "members": 2 * len(d.bars) + braces,
        "sizes": len({s for _, _, s in d.bars} | {pair["size"]}),
        "bracing_kg": pair["kg"] - 2 * (row["planar"]["kg"] + row["repair_kg"]),
    }


def summarize(name):
    inputs = json.loads((OUT / f"{name}.json").read_text())
    rows = json.loads((OUT / f"{name}-audit.json").read_text())
    stats = {}
    for mode in ("regular", "free", "lp"):
        start = [r for r in inputs if r["mode"] == mode]
        cohort = [r for r in rows if r["mode"] == mode]
        pairs = [r["pair"]["kg"] for r in cohort if r["pair"] and r["pair"]["kg"]]
        mass = [r["planar"]["kg"] for r in cohort]
        stats[mode] = {
            "starts": len(start),
            "generated": len(mass),
            "best_kg": min(mass),
            "median_kg": median(mass),
            "reverse_failures": sum(not r["reverse"]["clear"] for r in cohort),
            "paired": len(pairs),
            "best_pair_kg": min(pairs) if pairs else None,
            "median_pair_kg": median(pairs) if pairs else None,
            "accepted_edits": dict(
                Counter(t["kind"] for r in start for t in r.get("trace", []))
            ),
        }
    by_mass = sorted(
        [r for r in rows if r["pair"] and r["pair"]["kg"] and r["mode"] != "baseline"],
        key=lambda x: x["pair"]["kg"],
    )
    return stats, rows[0], by_mass


def select(rows):
    chosen = []
    counts = set()
    for r in rows:
        n = len(r["repaired"]["points"])
        if n not in counts:
            counts.add(n)
            chosen.append(r)
        if len(chosen) == 5:
            return chosen
    raise ValueError("Need five distinct successful joint counts. Increase --count.")


def record(r):
    b = Brief(**r["brief"])
    d = Design.make(**r["repaired"])
    before = Design.make(**r["input"])
    # Store each original proposal, with the final areas recoverable from the
    # sparse list of changes. The bar order is fixed throughout the repair.
    np.testing.assert_allclose(d.points, before.points, rtol=0, atol=1e-9)
    changes = []
    for k, ((i, j, s), (a, c, t)) in enumerate(zip(before.bars, d.bars, strict=True)):
        if (i, j) != (a, c) or t < s:
            raise ValueError("Unexpected topology change")
        if s != t:
            changes.append([k, s, t])
    return {
        "seed": r["seed"],
        "mode": r["mode"],
        "brief": r["brief"],
        "design": r["repaired"],
        "initial_kg": r["planar"]["kg"],
        "initial_reverse": r["reverse"],
        "changes": changes,
        "checks": evidence(b, d),
        "inventory": inventory(r),
        "pair": r["pair"],
    }


def replay(row):
    b = Brief(**row["brief"])
    d = Design.make(**row["design"])
    if not evaluate(b, d).clear or not evaluate(b, reverse(b, d)).clear:
        raise ValueError("Planar check failed")
    checks = evidence(b, d)
    pair = spatial(b, d)
    if not pair["kg"] or abs(pair["kg"] - row["pair"]["kg"]) > 1e-5:
        raise ValueError("Pair mass or pattern changed")
    return checks, pair


def main():
    stats, base, ordered = summarize("layouts")
    fixed, _, locked = summarize("locked")
    data = {
        "movable": stats,
        "locked": fixed,
        "tubes_mm": TUBES.tolist(),
        "reference": record(base),
        "fixed_winner": record(locked[0]),
        "alternatives": [record(r) for r in select(ordered)],
        "derivatives": check_derivatives(
            Brief(), Design.make(**ordered[0]["repaired"])
        ),
        "eligible_for_design": False,
    }
    save(OUT / "shortlist.json", data)
    print("Reference pair", base["pair"]["kg"])
    for r in data["alternatives"]:
        print(r["mode"], r["seed"], r["inventory"], r["pair"]["kg"])


if __name__ == "__main__":
    main()
