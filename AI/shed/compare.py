"""Resolve a finite brief and reanalyse every option shown in the offline demo."""

import argparse
import json
import math
from itertools import islice

from catalogue import (
    DESIGNS,
    OUTPUT,
    STRESS,
    TRAVEL,
    binary,
    cohort,
    fingerprint,
    generate,
    read,
    request,
)


def passes(row):
    return max(row[1::2]) <= STRESS and max(row[2::2]) <= TRAVEL


def choices(rows):
    if len(rows) != len(DESIGNS):
        raise ValueError("Partial search cannot establish a catalogue minimum")
    candidates = sorted((r[0], key) for key, r in enumerate(rows) if passes(r))

    def find(predicate):
        return next((k for _, k in candidates if predicate(DESIGNS[k])), None)

    return len(candidates), [
        find(lambda d: d[0] == 0),
        find(lambda d: True),
        find(lambda d: len(set(d[1:])) <= 2),
        find(lambda d: len(set(d[1:])) == 1),
    ]


def metrics(detail):
    model = detail["model"]
    row = [model["mass"]]
    for case in detail["cases"]:
        if case["residual"] > 1e-6:
            raise ValueError("Joint balance failed")
        row.extend(
            [
                max(
                    abs(n) / a / 1000
                    for n, a in zip(case["axial"], model["areas"], strict=True)
                ),
                max(abs(z) * 1000 for z in case["uz"]),
            ]
        )
    return row


def replay(exe, brief, rows, key):
    mask, *sizes = DESIGNS[key]

    def solve(task, b):
        return request(exe, task, b, mask=mask, sizes=sizes)

    detail = solve("detail", brief)
    row = metrics(detail)
    if not passes(row) or not all(
        math.isclose(a, b, abs_tol=1e-7) for a, b in zip(row, rows[key], strict=True)
    ):
        raise ValueError("Fresh solve disagrees with catalogue")
    model = detail["model"]
    challenged = []
    for factor in [1.05, 1.10]:
        result = solve(
            "check",
            {
                **brief,
                "gravity": brief["gravity"] * factor,
                "uplift": brief["uplift"] * factor,
            },
        )
        changed = metrics(result)
        challenged.append(
            {"factor": factor, "metrics": changed[1:], "passes": passes(changed)}
        )
    cases = []
    for case, gradient, edits in zip(
        detail["cases"], detail["gradients"], detail["edits"], strict=True
    ):
        if not any("only truss connections" in msg for msg in case["warnings"]):
            raise ValueError("Review new solver diagnostics before updating demo")
        cases.append(
            {
                "loads": case["loads"],
                "reactions": case["reactions"],
                "axial": case["axial"],
                "uz": [v * 1000 for v in case["uz"]],
                "gradient": gradient,
                "edits": edits,
                "secondOrderWarning": any(
                    "LIN-SECOND-ORDER-UNBOUNDED" in msg for msg in case["warnings"]
                ),
            }
        )
    return {
        "mask": mask,
        "sizes": sizes,
        "bars": model["bars"],
        "metrics": row,
        "cases": cases,
        "challenges": challenged,
    }, model["nodes"]


def compare():
    source = fingerprint()
    exe = binary()
    results = []
    for name, brief in islice(cohort(), 3):
        table = read(OUTPUT / "catalogues" / f"{name}.json", brief, source)
        count, indices = choices(table["rows"])
        if None in indices:
            raise ValueError("A reference option has no passing design")
        options = {}
        for k in dict.fromkeys(indices):
            options[k], nodes = replay(exe, brief, table["rows"], k)
        results.append(
            {
                "brief": brief,
                "nodes": nodes,
                "count": count,
                "indices": indices,
                "options": options,
            }
        )
    return {
        "total": len(DESIGNS),
        "stress": STRESS,
        "travel": TRAVEL,
        "results": results,
    }


def compact(obj):
    if isinstance(obj, list):
        return [compact(v) for v in obj]
    if isinstance(obj, dict):
        return {k: compact(v) for k, v in obj.items()}
    if isinstance(obj, float):
        return round(obj, 8) or 0
    return obj


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--resume", action="store_true")
    args = parser.parse_args()
    generate(2, False, args.resume)
    data = compact(compare())
    path = OUTPUT / "comparison.json"
    path.write_text(json.dumps(data, allow_nan=False, separators=(",", ":")) + "\n")
    print(path)
    for row in data["results"]:
        print(f"{row['brief']['lift']} m · {row['count']} pass")
        for o in row["options"].values():
            print(
                o["mask"],
                o["sizes"],
                round(o["metrics"][0], 2),
                [c["passes"] for c in o["challenges"]],
            )
