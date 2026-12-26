"""Replay a pair of shed trusses with explicit lateral bracing in Rust."""

import argparse
import itertools
import json
import math
import os
import subprocess
import time
from pathlib import Path
from statistics import median

import numpy as np
from catalogue import HERE, OUTPUT
from families import layout, member_groups
from spatial_reference import dense
from statics import grid, loads

WIDTH = 6.0
TIE = (114.3, 4.0)


def tube(i, dimensions):
    d, t = (x / 1000 for x in dimensions)
    inertia = math.pi * (d**4 - (d - 2 * t) ** 4) / 64
    return {
        "id": i,
        "a": math.pi * t * (d - t),
        "iy": inertia,
        "iz": inertia,
        "j": 2 * inertia,
    }


def patterns():
    # Interior stations 1..4 reflect about 5. Station 5 is its own mirror.
    return [()] + [
        tuple(
            i for i in range(11) if i in (0, 10) or mask & (1 << (min(i, 10 - i) - 1))
        )
        for mask in range(32)
    ]


def model(brief, design, stations, case, divisions=2):
    """Two trusses with continuous chords and pin-ended webs."""
    if (
        brief["lift"] != 0
        or stations not in patterns()
        or case not in (0, 1)
        or divisions not in (1, 2, 4, 8)
    ):
        raise ValueError("Unsupported lift, spacing, load or chord mesh")
    edges = layout(design["web"])
    return assemble(
        design,
        stations,
        divisions,
        WIDTH,
        grid(brief),
        loads(brief)[case],
        edges,
        member_groups(edges),
    )


def assemble(design, stations, divisions, width, points, forces, edges, groups):
    """Build two matching trusses from lower then upper chord stations."""
    count = len(points) // 2
    offset_y = 2 * count
    if (
        len(points) != offset_y
        or count < 3
        or not width > 0
        or divisions < 1
        or (
            stations
            and (
                stations[0] != 0
                or stations[-1] != count - 1
                or list(stations) != sorted(set(stations))
            )
        )
    ):
        raise ValueError("Invalid chord grid or bracing stations")
    xyz, applied = [], []
    elements, supports = {}, {}
    sections = {i: tube(i, s) for i, s in enumerate([*design["tubes_mm"], TIE], 1)}
    masses = [0.0] * 4

    def node(point, load=0.0):
        xyz.append(tuple(map(float, point)))
        applied.append(float(load))
        return len(xyz)

    def add(a, b, s):
        length = math.dist(xyz[a - 1], xyz[b - 1])
        kg = length * sections[s]["a"] * 7850
        masses[s - 1] += kg
        for end in [a, b]:
            applied[end - 1] -= kg * 0.00981 / 2
        i = len(elements) + 1
        elements[i] = {
            "id": i,
            "nodeI": a,
            "nodeJ": b,
            "type": "frame" if s < 3 else "truss",
            "sectionId": s,
            "materialId": 1,
        }
        if abs(xyz[a - 1][1] - xyz[b - 1][1]) > 0.99 * length:
            elements[i].update(localYx=1.0, localYy=0.0, localYz=0.0)

    for y in (0.0, width):
        for (x, z), load in zip(points, forces, strict=True):
            node([x, y, z], load)
    for offset in [1, 1 + offset_y]:
        for i in [0, count - 1, count]:
            # Restrain one twist per continuous chord. Bottom supports pin / slide.
            n = offset + i
            supports[n] = {
                "nodeId": n,
                "rx": i == 0,
                "ry": i != count,
                "rz": i != count,
                "rrx": i != count - 1,
                "rry": False,
                "rrz": False,
            }
        for pair, g in zip(edges, groups, strict=True):
            a, b = (offset + int(k) for k in pair)
            left = a
            if g < 2:
                for j in range(1, divisions):
                    new = node(
                        [
                            (x * (divisions - j) + y * j) / divisions
                            for x, y in zip(xyz[a - 1], xyz[b - 1], strict=True)
                        ]
                    )
                    add(left, new, int(g) + 1)
                    left = new
            add(left, b, int(g) + 1)

    # X panels in the roof, vertical end planes and optionally the lower plane.
    def cross(a, b):
        add(a, b + offset_y, 4)
        add(a + offset_y, b, 4)

    for i in range(count + 1, offset_y + 1):
        add(i, i + offset_y, 4)
        if i > count + 1:
            cross(i - 1, i)
    for i in (1, count):
        cross(i, i + count)
    for i in stations[1:-1]:
        add(i + 1, i + 1 + offset_y, 4)
    for a, b in itertools.pairwise(stations):
        cross(a + 1, b + 1)
    return {
        "nodes": {
            i: {"id": i, "x": x, "y": y, "z": z} for i, (x, y, z) in enumerate(xyz, 1)
        },
        "loads": [
            {
                "type": "nodal",
                "data": {
                    "nodeId": i,
                    "fx": 0.0,
                    "fy": 0.0,
                    "fz": v,
                    "mx": 0.0,
                    "my": 0.0,
                    "mz": 0.0,
                },
            }
            for i, v in enumerate(applied, 1)
        ],
        "sections": sections,
        "supports": supports,
        "materials": {1: {"id": 1, "e": 200000.0, "nu": 0.3}},
        "elements": elements,
    }, masses


def invoke(exe, payload):
    run = subprocess.run(
        [exe, "--3d"],
        input=json.dumps(payload, allow_nan=False),
        text=True,
        capture_output=True,
        timeout=30,
        check=False,
    )
    if run.returncode:
        raise RuntimeError(run.stdout + run.stderr)
    return json.loads(run.stdout)


def warnings(result):
    found = set()
    for key in ("structuredDiagnostics", "solverDiagnostics", "diagnostics"):
        for d in result.get(key, []):
            if d["severity"] == "info":
                continue
            if (
                d["severity"] != "warning"
                or d["code"] != "known_issue"
                or d["phase"] not in ("LIN-SECOND-ORDER-UNBOUNDED", "BU-ACCURACY")
            ):
                raise ValueError(d)
            found.add(d["phase"])
    return sorted(found)


def factor(exe, m):
    result = invoke(exe, {"model": m, "analysis": "buckling", "numModes": 1})
    first = result["modes"][0]
    value = first["loadFactor"]
    if not math.isfinite(value) or value <= 0:
        raise ValueError("Invalid multiplier")
    return value, warnings(result)


def verify(exe, m, value):
    reference, u = dense(m)
    np.testing.assert_allclose(value, reference, rtol=1e-6, atol=0)
    linear = invoke(exe, m)
    alerts = warnings(linear)
    report = linear["equilibrium"]
    if not report["residualOk"] or not report["equilibriumOk"]:
        raise ValueError("Unbalanced preload")
    rows = sorted(linear["displacements"], key=lambda d: d["nodeId"])
    if [r["nodeId"] for r in rows] != list(m["nodes"]):
        raise ValueError("Missing displacement")
    rust = np.array([[r[k] for k in ("ux", "uy", "uz")] for r in rows])
    np.testing.assert_allclose(rust, u, atol=1e-9, rtol=0)
    return {
        "dense_factor": reference,
        "peak_vertical_mm": 1000 * float(abs(u[:, 2]).max()),
        "linear_warnings": alerts,
    }


def length(stations):
    """Only the lower-plane bars change. Their mass is proportional to length."""
    if not stations:
        return 0.0
    return WIDTH * (len(stations) - 2) + 2 * math.fsum(
        math.hypot(WIDTH, 3 * (b - a)) for a, b in itertools.pairwise(stations)
    )


def compare(exe, exhaustive=False, audit=False, threshold=1.0):
    if not math.isfinite(threshold) or threshold < 1:
        raise ValueError("Choose a finite study threshold of at least one")
    seed = json.loads((HERE.parent / "reference/shed-tubes.json").read_text())[0]
    brief = seed["brief"]
    design = seed["families"]["outer"]["axial"]["best"]
    if brief["span"] != 30 or brief["lift"] != 0:
        raise ValueError("Only the flat 30 m comparison has a mass ordering")
    catalogue = sorted(patterns(), key=lambda s: (round(length(s), 9), s))
    options = []
    best = None
    for stations in catalogue:
        loads_by_name = {}
        for case, name in ((1, "uplift"), (0, "gravity")):
            m, masses = model(brief, design, stations, case)
            if abs(sum(masses[:3]) - 2 * design["kg"]) > 1e-4:
                raise ValueError("Seed truss mass mismatch")
            value, alerts = factor(exe, m)
            item = {"factor": value, "warnings": alerts}
            if audit:
                item.update(verify(exe, m, value))
                fine, _ = model(brief, design, stations, case, divisions=4)
                refined, w = factor(exe, fine)
                if abs(refined / value - 1) > 0.01 or (value > threshold) != (
                    refined > threshold
                ):
                    raise ValueError(
                        f"Mesh-sensitive result for {stations} under {name}"
                    )
                item.update(refined=refined, refined_warnings=w)
            loads_by_name[name] = item
            if not exhaustive and value <= threshold:
                break
        if options and sum(masses) < options[-1]["mass_kg"] - 1e-7:
            raise ValueError("Layout ordering no longer agrees with assembled mass")
        match = len(loads_by_name) == 2 and all(
            r["factor"] > threshold for r in loads_by_name.values()
        )
        options.append(
            {
                "stations_m": [3 * i for i in stations],
                "mass_kg": sum(masses),
                "cross_plane_kg": masses[3],
                "loads": loads_by_name,
                "above_threshold": match,
            }
        )
        if match and best is None:
            best = options[-1]["stations_m"]
            if not exhaustive:
                break
    return {
        "brief": brief,
        "web": design["web"],
        "tubes_mm": design["tubes_mm"],
        "width_m": WIDTH,
        "tie_mm": list(TIE),
        "audited": audit,
        "eligible_for_design": False,
        "threshold": threshold,
        "catalogue": len(catalogue),
        "exhaustive": exhaustive,
        "options": options,
        "lightest_match_m": best,
        "screen_solves": sum(len(row["loads"]) for row in options),
    }


def summary(report):
    best = report["lightest_match_m"]
    if best is None:
        print("No layout cleared both study thresholds.")
    else:
        match = next(r for r in report["options"] if r["stations_m"] == best)
        print(
            f"Lightest match at {match['mass_kg']:.1f} kg with lower X panel boundaries at {best} m."
        )
    print(
        f"{report['screen_solves']} Rust buckling solves in the search across a catalogue of {report['catalogue']} layouts. Both factors must exceed {report['threshold']:g}."
    )
    for row in report["options"]:
        line = "-".join(map(str, row["stations_m"])) or "none"
        print(
            f"{line:32} {row['mass_kg']:8.1f} kg   "
            + "  ".join(
                f"{name} {load['factor']:.3f}" for name, load in row["loads"].items()
            )
        )
    print(
        "Experimental linearized factors only. Design eligibility remains unresolved."
    )
    print(
        "Warnings",
        sorted(
            {
                w
                for row in report["options"]
                for case in row["loads"].values()
                for w in case["warnings"]
            }
        ),
    )


def measure(exe, repeats=7):
    samples = {"ordered": [], "exhaustive": []}
    for run in range(repeats):
        reports = {}
        for key in list(samples) if run % 2 == 0 else list(reversed(samples)):
            start = time.perf_counter()
            report = compare(exe, exhaustive=key == "exhaustive")
            samples[key].append(round((time.perf_counter() - start) * 1000, 3))
            reports[key] = report
        if (
            reports["ordered"]["lightest_match_m"]
            != reports["exhaustive"]["lightest_match_m"]
        ):
            raise ValueError("Early stop changed the answer")
    return {
        key: {
            "ms": values,
            "median_ms": median(values),
            "solves": reports[key]["screen_solves"],
            "stations_m": reports[key]["lightest_match_m"],
        }
        for key, values in samples.items()
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--full", action="store_true", help="Solve every layout under both loads"
    )
    parser.add_argument(
        "--audit",
        action="store_true",
        help="Check all preloads, dense eigenvalues and finer meshes",
    )
    parser.add_argument("--threshold", type=float, default=1.0)
    parser.add_argument(
        "--time",
        action="store_true",
        help="Repeat both methods seven times on the default brief",
    )
    parser.add_argument(
        "--solver",
        type=Path,
        default=os.getenv(
            "SOLVER", HERE.parents[1] / "target/release/examples/solve_json"
        ),
    )
    args = parser.parse_args()
    OUTPUT.mkdir(exist_ok=True, parents=True)
    if args.time:
        if args.full or args.audit or args.threshold != 1:
            parser.error(
                "--time compares both search methods at the default threshold without the separate audit"
            )
        report = measure(args.solver)
        print(json.dumps(report, indent=2))
        name = "spatial-timing"
    else:
        start = time.perf_counter()
        report = compare(
            args.solver, args.full or args.audit, args.audit, args.threshold
        )
        elapsed = (time.perf_counter() - start) * 1000
        summary(report)
        print(f"Comparison including Rust processes {elapsed:.1f} ms")
        name = (
            "spatial-audit"
            if args.audit
            else "spatial-full"
            if args.full
            else "spatial"
        )
    (OUTPUT / f"{name}.json").write_text(
        json.dumps(report, indent=2, allow_nan=False) + "\n"
    )
