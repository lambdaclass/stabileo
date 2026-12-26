"""Summarize audited cases and export standalone Rust inputs for the critical edits."""

import json
import math

from challenge import CASES, PATH, SOLVER, build, changes, save, seed
from spatial import factor, patterns


def read(name):
    return json.loads((PATH / (name + ".json")).read_text())


def summarize(rows, audits):
    brief, design = seed()
    if len(rows) != len(patterns()) or {tuple(r["stations"]) for r in rows} != set(
        patterns()
    ):
        raise ValueError("Incomplete catalogue")
    summaries = []
    errors = []
    for row, audit in zip(rows, audits, strict=True):
        stations = tuple(row["stations"])
        m, kg = build(brief, design, stations, "gravity", ())
        if abs(kg - row["kg"]) > 1e-6 or row["stations"] != audit["stations"]:
            raise ValueError("Inconsistent layout")
        expected = [(case, edit) for case in CASES for edit in changes(m)]
        trials = row["trials"]
        for t, a, key in zip(trials, audit["trials"], expected, strict=True):
            if any((r["case"], tuple(r["edit"])) != key for r in (t, a)):
                raise ValueError("Incorrect trial ordering")
            value = t["factor"]
            if not all(
                math.isfinite(v) and v > 0
                for v in (value, a["refined"], a["dense_factor"])
            ):
                raise ValueError("Invalid factor")
            delta = abs(a["refined"] / value - 1)
            if (
                delta > 0.01
                or (value > 1) != (a["refined"] > 1)
                or abs(a["dense_factor"] / value - 1) > 1e-6
            ):
                raise ValueError("Numerically unresolved challenge")
            errors.append(delta)
        # Stable tiebreak for transverse reflections with numerical roundoff.
        worst = min(trials, key=lambda t: round(t["factor"], 9))
        summaries.append(
            {
                "stations_m": [i * 3 for i in stations],
                "kg": round(kg, 5),
                "intact": round(min(t["factor"] for t in trials if not t["edit"]), 8),
                "cases": len(trials),
                "failed": sum(t["factor"] <= 1 for t in trials),
                "failed_by_type": {
                    name: sum(t["factor"] <= 1 and len(t["edit"]) == n for t in trials)
                    for n, name in enumerate(("intact", "release", "loss"))
                },
                "worst": {
                    "case": worst["case"],
                    "edit": worst["edit"],
                    "factor": round(worst["factor"], 8),
                    "warnings": worst["warnings"],
                },
            }
        )
    winners = [s for s in summaries if not s["failed"]]
    base = min((s for s in summaries if s["intact"] > 1), key=lambda s: s["kg"])
    lightest = min((s["kg"] for s in winners), default=None)
    ties = [s for s in winners if s["kg"] == lightest]
    best = max(ties, key=lambda s: s["worst"]["factor"], default=None)
    return {
        "eligible_for_design": False,
        "layouts": len(rows),
        "cases": len(errors),
        "intact_above_one": sum(s["intact"] > 1 for s in summaries),
        "all_above_one": len(winners),
        "max_relative_mesh_change": round(max(errors), 8),
        "incumbent": base,
        "minimum_mass_ties": ties,
        "redesign": best,
        "layouts_by_mass": summaries,
    }


def retrofit_summary(data):
    best = data["best"]
    if not best:
        return None
    m, kg = build(
        *seed(),
        (0, 4, 6, 10),
        "gravity",
        (),
        additions=[tuple(p) for p in best["extra"]],
    )
    required = {(c, edit) for c in CASES for edit in changes(m)}
    observed = {(t["case"], tuple(t["edit"])) for t in best["records"]}
    if (
        required != observed
        or len(required) != best["solves"]
        or abs(kg - best["kg"]) > 1e-6
        or best["match"] is not True
        or best["solves"] != len(best["records"])
        or any(not (t["factor"] > 1 and t["refined"] > 1) for t in best["records"])
    ):
        raise ValueError("Incomplete retrofit")
    t = best["worst_checked"]
    if t != min(best["records"], key=lambda r: r["factor"]):
        raise ValueError("Incorrect controlling retrofit record")
    return {
        "extra": best["extra"],
        "added_kg": round(best["added_kg"], 5),
        "kg": round(best["kg"], 5),
        "cases": best["solves"],
        "worst": {
            "case": t["case"],
            "edit": t["edit"],
            "factor": round(t["factor"], 8),
        },
        "catalogue": data["catalogue"],
        "tested": len(data["trials"]),
        "screen_solves": sum(r["solves"] for r in data["trials"]),
    }


def export(exe, report):
    brief, design = seed()
    for name in ("incumbent", "redesign", "retrofit"):
        result = report[name]
        if not result:
            continue
        t = result["worst"]
        stations = tuple(
            x // 3 for x in result.get("stations_m", report["incumbent"]["stations_m"])
        )
        extra = [tuple(p) for p in result.get("extra", [])]
        for kind, edit in (("intact", ()), ("challenged", tuple(t["edit"]))):
            m, _ = build(brief, design, stations, t["case"], edit, additions=extra)
            value, _ = factor(exe, m)
            if edit and abs(value - t["factor"]) > 1e-6:
                raise ValueError("Replay mismatch")
            save(
                PATH / f"{name}-{kind}.json",
                {"analysis": "buckling", "numModes": 1, "model": m},
            )


if __name__ == "__main__":
    report = summarize(read("cases"), read("audit"))
    report["retrofit"] = retrofit_summary(read("retrofit"))
    report["ranking"] = read("ranking")
    export(SOLVER, report)
    save(PATH / "report.json", report)
    for name in ("incumbent", "redesign", "retrofit"):
        print(name, report[name])
    print(
        "Research only. Unverified member capacities, restraints, connections and nonlinear stability."
    )
