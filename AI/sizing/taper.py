"""Two vertical zones per fixed X stack. Test the limits of constant sizing."""

import argparse
import itertools
import json
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache

import numpy as np
from envelope import EXTRA, guarded
from influence import AREA, REFERENCE, ROOT, Influence, world
from search import DRIFT_ATOL, FORCE_ATOL, Catalogue, enumerate_designs, scenario
from study import checked

RULES = ("constant", "each", "strict", "protected")


@lru_cache
def assignments(stories):
    # At the middle floor (rounded up), allow a change to any smaller section.
    lower = (stories + 1) // 2
    zones = [(i, j) for i in range(len(AREA)) for j in range(i + 1)]
    groups = np.array(list(itertools.product(zones, repeat=4)))
    sizes = np.repeat(groups, [lower, stories - lower], axis=2).reshape(len(groups), -1)
    # Include every tie at the reference mass, exclude heavier designs.
    return sizes[AREA[sizes].sum(1) <= 4 * stories * AREA[REFERENCE] + 1e-12]


def split(row, selection):
    stacks = [
        row["stacks"][i][j : j + 2]
        for i in selection
        for j in range(0, len(row["stacks"][i]), 2)
    ]
    if len(selection) != 4 or any(len(s) != 2 for s in stacks):
        raise ValueError("Expected four full stacks of X braces")
    return {**row, "stacks": stacks}


def catalogue(table):
    stories = table.row["layout"][2]
    edit = tuple(range(4 * stories))
    choices = assignments(stories)
    batches = [
        enumerate_designs(table, choices[i : i + 512], [edit], count=3)
        for i in range(0, len(choices), 512)
    ]
    return Catalogue(
        *(
            np.concatenate([getattr(b, k) for b in batches])
            for k in Catalogue.__annotations__
        )
    )


def run(record):
    base = record["solutions"][str(record["ids"]["original"])]
    row, _, weights = scenario(record["index"], record["tall"])
    stories = row["layout"][2]
    table = Influence(split(row, base["edit"]), weights + EXTRA)
    cat = catalogue(table)
    ref = cat.original()
    np.testing.assert_allclose(cat.mass[ref], base["kg"], atol=1e-6, rtol=0)
    np.testing.assert_allclose(cat.drift[ref], base["drift"], atol=DRIFT_ATOL, rtol=0)
    same = cat.sizes.reshape(len(cat.mass), 4, stories)
    constant = (same == same[:, :, :1]).all(axis=(1, 2))
    limits = cat.limits(ref)
    ids = {
        "original": ref,
        "constant": cat.best(limits["strict"] & constant),
        "each": cat.best(limits["case"]),
        "strict": cat.best(limits["strict"]),
        "protected": guarded(table, cat, ref, limits["strict"]),
    }
    checks = {i: checked(table, cat, i) for i in sorted(set(ids.values()) - {None})}
    for key, i in ids.items():
        if i is None:
            continue
        x = checks[i]
        if np.any(np.array(x["drift"]) > np.array(base["drift"]) + DRIFT_ATOL):
            raise ValueError("Per-case movement increased")
        if key != "each" and np.any(
            np.array(x["compression_kN"])
            > np.array(base["compression_kN"]) + FORCE_ATOL
        ):
            raise ValueError("Peak compression increased")
        if key == "protected" and (
            not x["wind_screen"]
            or (i != ref and x["wind_bound"] > checks[ref]["wind_peak"] + DRIFT_ATOL)
        ):
            raise ValueError("Uniform wind guard failed")
    return {
        "index": row["id"],
        "stories": stories,
        "edit": base["edit"],
        "checks": checks,
        "ids": ids,
        "designs": len(cat.mass),
        "basis_rhs": table.solves,
        "basis_alerts": table.warnings,
    }


def summarize(records):
    out = {"frames": len(records)}
    for key in RULES:
        savings = []
        for record in records:
            i = record["ids"][key]
            if i is None:
                continue
            checks = record["checks"]
            savings.append(
                100 * (1 - checks[i]["kg"] / checks[record["ids"]["original"]]["kg"])
            )
        values = np.array(savings)
        out[key] = {
            "eligible": len(values),
            "lighter": int((values > 1e-6).sum()),
            "mean_pct": values.mean(),
            "median_pct": np.median(values),
        }
    return out


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--workers", type=int, default=2)
    p.add_argument("--check", action="store_true")
    args = p.parse_args()
    records = json.loads((ROOT / "frames.json").read_text())
    if json.loads((ROOT / "metrics.json").read_text())["solver"] != world.digest(
        world.SOLVER
    ):
        raise ValueError("Mismatched solver build")
    with ProcessPoolExecutor(args.workers) as pool:
        result = []
        for i, r in enumerate(pool.map(run, (x for x in records if "ids" in x)), 1):
            result.append(r)
            if i % 48 == 0:
                print(i, flush=True)
    audits = [s["audit"] for r in result for s in r["checks"].values()]
    data = {
        "all": summarize(result),
        "by_height": {
            str(h): summarize([r for r in result if r["stories"] == h])
            for h in (2, 3, 4)
        },
        "catalogue_solves": sum(r["designs"] for r in result),
        "direct_solves": 6 * len(audits),
        "basis_rhs": sum(r["basis_rhs"] for r in result),
        "basis_alerts": dict(
            sum((Counter(r["basis_alerts"]) for r in result), Counter())
        ),
        "direct_alerts": dict(sum((Counter(a["warnings"]) for a in audits), Counter())),
    }
    print(data["all"])
    path = ROOT / "taper.json"
    if args.check:
        if json.loads((ROOT / "taper-frames.json").read_text()) != json.loads(
            json.dumps(result, allow_nan=False)
        ):
            raise ValueError("Tapered finalists changed")
        if json.loads(path.read_text()) != data:
            raise ValueError("Taper replay mismatch")
    else:
        path.write_text(json.dumps(data, indent=2, allow_nan=False) + "\n")
        (ROOT / "taper-frames.json").write_text(
            json.dumps(result, allow_nan=False) + "\n"
        )


if __name__ == "__main__":
    main()
