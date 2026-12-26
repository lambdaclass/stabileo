"""Find counterexamples to the 30 m shed selection and reselect under all challenges."""

import argparse
import json
import math
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from catalogue import HERE, OUTPUT
from spatial import invoke, length, model, patterns, warnings
from statics import loads

CASES = ("gravity", "uplift_left", "uplift_right")
SUPPORTS = (1, 11, 23, 33)
PATH = OUTPUT / "challenge"
SOLVER = Path(
    os.environ.get("SOLVER", HERE.parents[1] / "target/release/examples/solve_json")
)


def seed():
    data = json.loads((HERE.parent / "reference/shed-tubes.json").read_text())[0]
    return data["brief"], data["families"]["outer"]["axial"]["best"]


def lower(m):
    """Identify lower-plane ties and diagonals by endpoints, independent of mesh IDs."""
    return {
        (e["nodeI"], e["nodeJ"]): k
        for k, e in m["elements"].items()
        if e["sectionId"] == 4 and all((e[n] - 1) % 22 < 11 for n in ("nodeI", "nodeJ"))
    }


def changes(m):
    return [(), *((i,) for i in SUPPORTS), *lower(m)]


def install(m, pair):
    a, b = pair
    if not (1 <= a <= 11 and 23 <= b <= 33) or any(
        set(pair) == set(p) for p in lower(m)
    ):
        raise ValueError("Expected a new lower-plane member")
    k = max(m["elements"]) + 1
    m["elements"][k] = {
        "id": k,
        "nodeI": a,
        "nodeJ": b,
        "type": "truss",
        "sectionId": 4,
        "materialId": 1,
    }
    if a + 22 == b:
        m["elements"][k].update(localYx=1.0, localYy=0.0, localYz=0.0)
    kg = member_mass(m, pair)
    for n in pair:
        m["loads"][n - 1]["data"]["fz"] -= kg * 0.00981 / 2
    return kg


def member_mass(m, pair):
    a, b = ([m["nodes"][i][axis] for axis in "xyz"] for i in pair)
    return math.dist(a, b) * 7850 * m["sections"][4]["a"]


def build(brief, design, stations, case, edit, divisions=2, additions=()):
    if case not in CASES:
        raise ValueError("Unknown load")
    m, masses = model(brief, design, stations, int(case != "gravity"), divisions)
    for pair in additions:
        masses[3] += install(m, pair)
    if case == "uplift_right":
        # Reverse the roof load only. Self-weight stays on the physical nodes.
        q = loads(brief)[1, 11:]
        for start in (11, 33):
            for j, delta in enumerate(q[::-1] - q):
                m["loads"][start + j]["data"]["fz"] += float(delta)
    if edit not in changes(m):
        raise ValueError("Invalid challenge")
    if len(edit) == 1:
        m["supports"][edit[0]].update(ry=False)
    elif len(edit) == 2:
        del m["elements"][lower(m)[edit]]
        kg = member_mass(m, edit)
        masses[3] -= kg
        for i in edit:
            m["loads"][i - 1]["data"]["fz"] += kg * 0.00981 / 2
    return m, sum(masses)


def solve(exe, brief, design, stations, case, edit):
    m, _ = build(brief, design, stations, case, edit)
    result = invoke(exe, {"analysis": "buckling", "numModes": 1, "model": m})
    mode = result["modes"][0]
    value = mode["loadFactor"]
    u = {d["nodeId"]: d["uy"] for d in mode["displacements"]}
    # Lateral mode magnitude for each pair of lower chord joints, sign invariant.
    lateral = np.array([max(abs(u[i]), abs(u[i + 22])) for i in range(1, 12)])
    if not (np.isfinite(lateral).all() and math.isfinite(value) and value > 0):
        raise ValueError("Invalid buckling mode")
    lateral /= max(lateral.max(), 1e-12)
    return {
        "case": case,
        "edit": list(edit),
        "factor": value,
        "mode": lateral.tolist(),
        "warnings": warnings(result),
    }


def generate(exe):
    brief, design = seed()
    rows = []
    with ThreadPoolExecutor(max_workers=2) as pool:
        for n, stations in enumerate(
            sorted(patterns(), key=lambda s: (round(length(s), 9), s)), 1
        ):
            m, kg = build(brief, design, stations, "gravity", ())
            jobs = [(case, edit) for case in CASES for edit in changes(m)]

            def check(job, stations=stations):
                return solve(exe, brief, design, stations, *job)

            trials = list(pool.map(check, jobs))
            rows.append({"stations": list(stations), "kg": kg, "trials": trials})
            print(
                n,
                stations,
                len(trials),
                round(min(t["factor"] for t in trials), 4),
                flush=True,
            )
    return rows


def save(path, data):
    path.parent.mkdir(exist_ok=True, parents=True)
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(data, allow_nan=False, indent=2) + "\n")
    temp.replace(path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--generate", action="store_true")
    args = parser.parse_args()
    if args.generate:
        save(PATH / "cases.json", generate(SOLVER))
