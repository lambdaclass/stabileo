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
    demo_briefs,
    fingerprint,
    generate,
    read,
    request,
    roof_cases,
)


def passes(row):
    return max(row[1::2]) <= STRESS and max(row[2::2]) <= TRAVEL


RULES = (
    lambda d: d[0] == 0,
    lambda d: True,
    lambda d: len(set(d[1:])) <= 2,
    lambda d: len(set(d[1:])) == 1,
)


def choices(rows, *extra):
    if any(len(table) != len(DESIGNS) for table in (rows, *extra)):
        raise ValueError("Partial search cannot establish a catalogue minimum")
    candidates = sorted(
        (r[0], key)
        for key, r in enumerate(rows)
        if passes(r) and all(passes(t[key]) for t in extra)
    )
    return len(candidates), [
        next((k for _, k in candidates if rule(DESIGNS[k])), None) for rule in RULES
    ]


def exclusions(tables, indices):
    """Explain every lighter alternative under each rule. Check stress first."""
    rows = tables[0]
    counts = []
    for rule, best in zip(RULES, indices, strict=True):
        stress = movement = 0
        for k, design in enumerate(DESIGNS):
            if rows[k][0] >= rows[best][0] or not rule(design):
                continue
            if any(max(table[k][1::2]) > STRESS for table in tables):
                stress += 1
            elif any(max(table[k][2::2]) > TRAVEL for table in tables):
                movement += 1
            else:
                raise ValueError("Found a lighter passing alternative")
        counts.append({"stress": stress, "movement": movement})
    return counts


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


def replay(exe, briefs, tables, level, key):
    mask, *sizes = DESIGNS[key]
    scenarios = []
    for i, (b, rows) in enumerate(zip(briefs, tables, strict=True)):
        result = request(
            exe, "detail" if i == level else "check", b, mask=mask, sizes=sizes
        )
        values = metrics(result)
        if not all(
            math.isclose(a, b, abs_tol=1e-7)
            for a, b in zip(values, rows[key], strict=True)
        ) or passes(values) != passes(rows[key]):
            raise ValueError("Fresh solve disagrees with catalogue")
        if i <= level and not passes(values):
            raise ValueError("Design fails a required roof load")
        scenarios.append({"metrics": values[1:], "passes": passes(values)})
        if i == level:
            detail = result
    model = detail["model"]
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
        "mass": model["mass"],
        "cases": cases,
        "scenarios": scenarios,
    }, model["nodes"]


def compare():
    source = fingerprint()
    exe = binary()
    results = []
    for name, brief in islice(cohort(), 3):
        briefs, tables = [], []
        for label, b in roof_cases(name, brief):
            briefs.append(b)
            tables.append(
                read(OUTPUT / "catalogues" / f"{label}.json", b, source)["rows"]
            )
        levels = []
        for i, b in enumerate(briefs):
            count, indices = choices(*tables[: i + 1])
            if None in indices:
                raise ValueError("A reference option has no passing design")
            options = {}
            for k in dict.fromkeys(indices):
                options[k], nodes = replay(exe, briefs, tables, i, k)
            levels.append(
                {
                    "percent": round(100 * b["gravity"] / brief["gravity"]),
                    "count": count,
                    "indices": indices,
                    "excluded": exclusions(tables[: i + 1], indices),
                    "options": options,
                }
            )
        results.append({"brief": brief, "nodes": nodes, "levels": levels})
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
    generate(2, demo_briefs(), args.resume)
    data = compact(compare())
    path = OUTPUT / "comparison.json"
    path.write_text(json.dumps(data, allow_nan=False, separators=(",", ":")) + "\n")
    print(path)
    for row in data["results"]:
        for level in row["levels"]:
            option = level["options"][level["indices"][1]]
            print(
                f"{row['brief']['lift']} m · {level['percent']}% · {level['count']} pass · {option['mass']:.2f} kg"
            )
