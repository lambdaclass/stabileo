"""Re-rank the audited 30 m shed catalogue with optional fresh member checks."""

import argparse
import json
import math
from pathlib import Path

REFERENCE = Path(__file__).resolve().parents[1] / "reference/shed-spatial.json"
CASES = ("uplift", "gravity")


def number(value):
    return type(value) in (float, int) and math.isfinite(value)


def check_load(load, threshold, limit_mm):
    factors = [load.get(key) for key in ("factor", "dense_factor", "refined")]
    travel = load.get("peak_vertical_mm")
    if not all(number(x) and x > 0 for x in factors):
        raise ValueError("Missing or invalid buckling evidence")
    if not number(travel) or travel < 0:
        raise ValueError("Missing or invalid vertical displacement")
    base, dense, refined = factors
    if abs(base / dense - 1) > 1e-6 or abs(refined / base - 1) > 0.01:
        raise ValueError("Buckling evidence outside the spatial audit tolerances")
    warnings = {}
    for key in ("warnings", "linear_warnings", "refined_warnings"):
        items = load.get(key)
        if not isinstance(items, list) or not all(isinstance(w, str) for w in items):
            raise ValueError(f"Missing or invalid {key}")
        warnings[key] = items
    # A new threshold can split previously agreeing discretizations.
    if min(factors) > threshold:
        buckling = "pass"
    elif max(factors) <= threshold:
        buckling = "fail"
    else:
        buckling = "unresolved"
    return {
        "buckling": buckling,
        "vertical": "pass" if travel <= limit_mm else "fail",
        "factor": base,
        "dense_factor": dense,
        "refined": refined,
        "peak_vertical_mm": travel,
        **warnings,
    }


def replay(report, threshold=1.0, limit_mm=45.0, *, members=False):
    if not number(threshold) or threshold < 1 or not number(limit_mm) or limit_mm <= 0:
        raise ValueError(
            "Require a finite factor >= 1 and positive finite travel limit"
        )
    if report.get("audited") is not True or report.get("exhaustive") is not True:
        raise ValueError("Need the exhaustive spatial audit")
    options = report["options"]
    if len(options) != 33 or report["catalogue"] != 33:
        raise ValueError("Expected all 33 layouts")
    seen = set()
    rows = []
    for option in options:
        stations = tuple(option["stations_m"])
        if stations in seen or (
            stations
            and (
                stations[0] != 0
                or stations[-1] != 30
                or stations != tuple(sorted(set(stations)))
                or any(x not in range(0, 31, 3) for x in stations)
                or stations != tuple(30 - x for x in reversed(stations))
            )
        ):
            raise ValueError(f"Duplicate or invalid layout {stations}")
        seen.add(stations)
        mass = option["mass_kg"]
        if not number(mass) or mass <= 0 or set(option["loads"]) != set(CASES):
            raise ValueError(f"Invalid mass or load cases for {stations}")
        loads = {
            case: check_load(option["loads"][case], threshold, limit_mm)
            for case in CASES
        }
        passed = all(
            load[key] == "pass"
            for load in loads.values()
            for key in ("buckling", "vertical")
        )
        rows.append(
            {
                "stations_m": list(stations),
                "mass_kg": mass,
                "loads": loads,
                "passed": passed,
            }
        )
    rows.sort(key=lambda row: (row["mass_kg"], row["stations_m"]))
    if members:
        from spatial_members import screen_members

        screen_members(report, rows)
    matches = [row for row in rows if row["passed"]]
    return {
        "brief": report["brief"],
        "member_screen": "pin-ended axial, curve c, K=1" if members else None,
        "threshold_exclusive": threshold,
        "vertical_limit_mm_inclusive": limit_mm,
        "passing_layouts": len(matches),
        "lightest_match_m": matches[0]["stations_m"] if matches else None,
        "eligible_for_design": False,
        "unevaluated": [
            "member_interaction",
            *([] if members else ["brace_buckling"]),
            "effective_length_verification",
            "connections",
            "support_capacity",
            "imperfections",
            "nonlinear_response",
            "design_load_combinations",
            "applicable_serviceability_limits",
        ],
        "options": rows,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--threshold", type=float, default=1.0)
    parser.add_argument("--limit-mm", type=float, default=45.0)
    parser.add_argument("--json", action="store_true")
    parser.add_argument(
        "--members",
        action="store_true",
        help="Recompute pin-ended axial checks with NumPy",
    )
    args = parser.parse_args()
    result = replay(
        json.loads(REFERENCE.read_text()),
        args.threshold,
        args.limit_mm,
        members=args.members,
    )
    if args.json:
        print(json.dumps(result, indent=2, allow_nan=False))
    else:
        print(f"{result['passing_layouts']} of 33 layouts pass the research screen.")
        winner = next((row for row in result["options"] if row["passed"]), None)
        if winner:
            print(
                f"Lightest passing layout: {winner['stations_m']} m, {winner['mass_kg']:.2f} kg"
            )
        print("Design eligibility unresolved. Use --json for checks and warnings.")
