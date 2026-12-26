"""Export structural inputs and solver targets separately, grouped by brief."""

import argparse
import gzip
import hashlib
import json
from collections import Counter
from contextlib import ExitStack
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from catalogue import OUTPUT, STRESS, TRAVEL, cohort
from families import layout, member_groups, solve_planar
from solver_input import solver_input
from spatial import model
from spatial_replay import REFERENCE, replay
from statics import grid
from statics import loads as nodal_loads
from tubes import AREA, OPEN_CHECKS, TUBES, checks

OUT = OUTPUT / "learning-v1"
SPLITS = {"train": 64, "validation": 16, "test": 16, "long": 16}
WEBS = ("DDDDD", "XDDDD", "DDXDD", "XDXDD", "XXXXX")
# Catalogue indices for top chord, bottom chord and web.
SIZES = np.array([[4, 4, 3], [4, 4, 4], [5, 5, 4]])
CASES = ("gravity", "uplift")


def graph(structure):
    # Node and element IDs are explicit. Avoid JSON's conversion of integer keys.
    return {
        key: list(structure[key].values())
        for key in ("nodes", "elements", "sections", "materials", "supports")
    }


def target(mass, loads, unevaluated, extra_check):
    if set(loads) != set(CASES):
        raise ValueError("Incomplete load cases")
    passed = all(
        load[key] == "pass"
        for load in loads.values()
        for key in ("vertical", "axial", extra_check)
    )
    return {
        "mass_kg": float(mass),
        "fabrication_cost": None,
        "loads": loads,
        "passed": passed,
        "eligible_for_design": False,
        "unevaluated": unevaluated,
        "cost": {"load_cases": len(loads), "elapsed_s": None},
    }


def planar(brief):
    yield from planar_cases(
        grid(brief),
        nodal_loads(brief),
        10,
        ((w, layout(w), member_groups(layout(w))) for w in WEBS),
    )


def planar_cases(points, applied_loads, roller, webs, *, schedules=SIZES):
    for web, edges, groups in webs:
        sections = schedules[:, groups]
        areas = AREA[sections]
        rows, forces, axial, _, _, lengths = solve_planar(
            points, edges, areas, applied_loads, roller
        )
        ratios, compression, tension = checks(axial, sections, lengths, groups, 1)
        for i, sizes in enumerate(schedules):
            loads, applied = {}, {}
            for j, name in enumerate(CASES):
                structure = solver_input(
                    points, edges, areas[i] * 1e-6, forces[i, j, 1::2], roller
                )
                applied[name] = structure["loads"]
                stress, travel = rows[i, 1 + 2 * j : 3 + 2 * j]
                members = []
                for k, nodes in enumerate(edges):
                    force = float(axial[i, k, j])
                    ratio = float(ratios[i, k, j])
                    members.append(
                        {
                            "member": k + 1,
                            "nodes": (nodes + 1).tolist(),
                            "group": ("top", "bottom", "web")[groups[k]],
                            "length_m": float(lengths[k]),
                            "axial_kn": force,
                            "capacity_kn": float(
                                compression[i, k] if force < 0 else tension[i, k]
                            ),
                            "mode": "compression" if force < 0 else "tension",
                            "ratio": ratio,
                            "passed": ratio <= 1,
                        }
                    )
                loads[name] = {
                    "peak_vertical_mm": float(travel),
                    "max_mpa": float(stress),
                    "vertical": "pass" if travel <= TRAVEL else "fail",
                    "stress": "pass" if stress <= STRESS else "fail",
                    "axial": "pass" if all(m["passed"] for m in members) else "fail",
                    "governing_member": int(ratios[i, :, j].argmax()) + 1,
                    "members": members,
                }
            edit = {"web": web, "tubes_mm": TUBES[sizes].tolist()}
            yield (
                f"{web}-{i}",
                {"edit": edit, "graph": graph(structure), "loads": applied},
                target(rows[i, 0], loads, OPEN_CHECKS, "stress"),
            )


def spatial(report):
    result = replay(report, members=True)
    for row in sorted(result["options"], key=lambda r: r["stations_m"]):
        stations = row["stations_m"]
        applied = {}
        for j, name in enumerate(CASES):
            structure, _ = model(
                report["brief"], report, tuple(x // 3 for x in stations), j
            )
            applied[name] = structure["loads"]
        key = "-".join(map(str, stations)) or "none"
        features = {
            "edit": {"stations_m": stations},
            "graph": graph(structure),
            "loads": applied,
        }
        label = target(row["mass_kg"], row["loads"], result["unevaluated"], "buckling")
        if label["passed"] != row["passed"]:
            raise ValueError("Spatial replay disagrees with exported outcome")
        yield key, features, label


def group(name, brief, source, control, examples):
    features, labels = {}, {}
    for key, inputs, outcome in examples:
        if key in features:
            raise ValueError("Duplicate candidate")
        features[key], labels[key] = inputs, outcome
    if control not in features:
        raise ValueError("Missing control")
    return (
        {
            "id": name,
            "brief": brief,
            "source": source,
            "control": control,
            "candidates": features,
        },
        {"id": name, "candidates": labels},
    )


def groups():
    for name, brief in cohort():
        split, index = name.split("-")
        if split in SPLITS and int(index) < SPLITS[split]:
            yield split, group(name, brief, "planar", "DDDDD-0", planar(brief))
    report = json.loads(REFERENCE.read_text())
    yield (
        "reference",
        group("spatial-30m", report["brief"], "spatial", "none", spatial(report)),
    )


def encode(obj):
    return (
        json.dumps(obj, allow_nan=False, sort_keys=True, separators=(",", ":")) + "\n"
    ).encode()


def write_dataset(out, *, samples=None, expected=None):
    counts = {}
    seen = set()
    with ExitStack() as stack:
        streams = {}
        for split, (inputs, labels) in groups() if samples is None else samples:
            identity = encode(inputs["brief"])
            if identity in seen:
                raise ValueError("Repeated brief across dataset")
            seen.add(identity)
            if split not in streams:
                streams[split] = [
                    stack.enter_context(
                        gzip.GzipFile(
                            out / f"{split}.{kind}.jsonl.gz",
                            "wb",
                            compresslevel=3,
                            mtime=0,
                        )
                    )
                    for kind in ("inputs", "targets")
                ]
                counts[split] = Counter()
            for stream, record in zip(streams[split], (inputs, labels), strict=True):
                stream.write(encode(record))
            rows = labels["candidates"].values()
            counts[split].update(
                briefs=1,
                candidates=len(rows),
                passing=sum(r["passed"] for r in rows),
                load_cases=sum(r["cost"]["load_cases"] for r in rows),
            )
    if {k: v["briefs"] for k, v in counts.items()} != (
        expected if expected is not None else {**SPLITS, "reference": 1}
    ):
        raise ValueError("Incomplete cohorts")
    manifest = {
        "schema": "shed-learning-v1",
        "splits": counts,
        "units": {
            "coordinates": "m",
            "area": "m2",
            "forces": "kN",
            "modulus": "MPa",
            "density_kg_m3": 7850,
        },
        "axial_screen": {"yield_mpa": 235, "curve": "c", "effective_length_factor": 1},
        "sources": {
            "planar": "families.solve_areas + tubes.checks",
            "spatial": "shed-spatial.json + spatial_members.screen_members",
        },
        "reference_sha256": hashlib.sha256(REFERENCE.read_bytes()).hexdigest(),
        "numpy": np.__version__,
        "limits": {
            "vertical_mm": TRAVEL,
            "planar_stress_mpa": STRESS,
            "spatial_factor_exclusive": 1,
            "axial_ratio": 1,
        },
        "sha256": {
            p.name: hashlib.sha256(p.read_bytes()).hexdigest()
            for p in sorted(out.glob("*.gz"))
        },
    }
    if samples is not None:
        manifest["sources"] = {"planar": "families.solve_planar + tubes.checks"}
        del manifest["reference_sha256"]
        del manifest["limits"]["spatial_factor_exclusive"]
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    return manifest


def export(out):
    out.parent.mkdir(parents=True, exist_ok=True)
    if out.exists():
        raise FileExistsError(f"Choose a new output directory with --out: {out}")
    with TemporaryDirectory(dir=out.parent) as tmp:
        path = Path(tmp) / "data"
        path.mkdir()
        manifest = write_dataset(path)
        path.rename(out)
    return manifest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=OUT)
    args = parser.parse_args()
    print(json.dumps(export(args.out)["splits"], indent=2))
