"""Run the beam feedback policy on one brief, without a precomputed catalogue of results."""

import argparse
import json
from pathlib import Path

import numpy as np
from beam_features import features
from brief import validate
from catalogue import STRESS, TRAVEL
from learning_data import CASES, SIZES, graph, planar_cases
from learning_score import mass
from solver_input import solver_input
from transfer_data import CELLS, brief, geometry, patterns
from transfer_score import search
from tubes import AREA, OPEN_CHECKS, TUBES


def proposals(b, points, applied, *, schedules=SIZES, graphs=None):
    """Generate geometry, mass and self-weight before any stiffness solve."""
    for web, edges, groups in patterns(b):
        lengths = np.linalg.norm(points[edges[:, 1]] - points[edges[:, 0]], axis=1)
        for i, sizes in enumerate(schedules):
            areas = AREA[sizes[groups]] * 1e-6
            weight = lengths * areas * 7850 * 0.00981
            nodal = np.bincount(
                edges.ravel(), weights=np.repeat(weight / 2, 2), minlength=len(points)
            )
            loads = {}
            for case, forces in zip(CASES, applied, strict=True):
                model = solver_input(points, edges, areas, forces - nodal, b["roller"])
                loads[case] = model["loads"]
            candidate = {"graph": graph(model), "loads": loads}
            if graphs is not None:
                graphs[f"{web}-{i}"] = candidate
            yield (
                f"{web}-{i}",
                {"kg": mass(candidate), "beam": features(candidate)[2]},
                (web, edges, groups, i),
            )


def design(b):
    validate(b, 3, None)
    n = b["panels"]
    if (
        type(n) is not int
        or n not in (8, 10, 12, 14)
        or type(b["roller"]) is not int
        or b["roller"] not in (n, n - 1)
        or b["web_direction"] not in ("U", "D")
        or b["load_pattern"] not in ("uniform", "patch")
    ):
        raise ValueError("Unsupported transfer brief")
    points, applied = geometry(b)
    estimates, options = {}, {}
    for key, estimate, option in proposals(b, points, applied):
        estimates[key] = estimate
        options[key] = option
    checked = []

    def query(key):
        web, edges, groups, i = options[key]
        ((_, _, row),) = planar_cases(
            points,
            applied,
            b["roller"],
            [(web, edges, groups)],
            schedules=SIZES[i : i + 1],
        )
        cases = {}
        for name, load in row["loads"].items():
            worst = max(load["members"], key=lambda m: m["ratio"])
            cases[name] = {
                "stress_ratio": load["max_mpa"] / STRESS,
                "travel_ratio": load["peak_vertical_mm"] / TRAVEL,
                "member_ratio": worst["ratio"],
                "governing_member": worst["member"],
            }
        risk = max(
            max(v["stress_ratio"], v["travel_ratio"], v["member_ratio"])
            for v in cases.values()
        )
        checked.append(
            {
                "key": key,
                "web": web,
                "tubes_mm": TUBES[SIZES[i]].tolist(),
                "mass_kg": row["mass_kg"],
                "beam_estimate": estimates[key]["beam"],
                "risk": risk,
                "passed": row["passed"],
                "loads": cases,
            }
        )
        return risk

    search(estimates, "beam", True, query)
    passing = [row for row in checked if row["passed"]]
    best = min(passing, key=lambda row: row["mass_kg"]) if passing else None
    return {
        "brief": b,
        "checked": checked,
        "selected": best["key"] if best else None,
        "eligible_for_design": False,
        "unevaluated": OPEN_CHECKS,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--brief", type=Path, help="JSON brief in the transfer study format"
    )
    parser.add_argument("--cell", choices=CELLS, default="1111")
    parser.add_argument("--index", type=int, default=0)
    args = parser.parse_args()
    spec = (
        json.loads(args.brief.read_text())
        if args.brief
        else brief(args.index, args.cell)
    )
    print(json.dumps(design(spec), indent=2, allow_nan=False))
