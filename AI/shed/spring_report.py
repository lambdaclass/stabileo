"""Reproduce a support-spring reporting discrepancy separately from layout selection."""

import json

from challenge import PATH, SOLVER, build, save, seed
from spatial import invoke, warnings


def probe(exe):
    m, _ = build(*seed(), (0, 4, 6, 10), "gravity", (1,))
    m["supports"][1]["ky"] = 100.0
    result = invoke(exe, m)
    report = result["equilibrium"]
    reactions = result["reactions"]
    reaction = sum(r["fy"] for r in reactions)
    spring = next(r["fy"] for r in reactions if r["nodeId"] == 1)
    displacement = next(d["uy"] for d in result["displacements"] if d["nodeId"] == 1)
    return m, {
        "individual_sum_y_kn": reaction,
        "spring_y_kn": spring,
        "minus_ky_uy_kn": -100.0 * displacement,
        "aggregate_y_kn": report["reactionForceSum"][1],
        "equilibrium_ok": report["equilibriumOk"],
        "residual_ok": report["residualOk"],
        "warnings": warnings(result),
        "used_in_ranking": False,
    }


if __name__ == "__main__":
    request, report = probe(SOLVER)
    save(PATH / "spring-input.json", request)
    save(PATH / "spring-report.json", report)
    print(json.dumps(report, indent=2))
