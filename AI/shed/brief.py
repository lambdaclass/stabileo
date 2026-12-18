"""Screen one synthetic truss brief. Export selected cases for independent Rust replay."""

import argparse
import json
import math
import zipfile

import numpy as np
from catalogue import (
    DESIGNS,
    OUTPUT,
    ROOF_LEVELS,
    STRESS,
    TRAVEL,
    binary,
    fingerprint,
    request,
    roof_cases,
)
from compare import metrics
from solver_input import solver_input
from statics import direct, permitted


def validate(brief, max_sizes, cap):
    for key, low, high in [
        ("span", 20, 40),
        ("depth", 2.5, 6),
        ("lift", 0, 2),
        ("gravity", 1, 50),
        ("uplift", 1, 50),
    ]:
        if not low <= brief[key] <= high:
            raise ValueError(f"{key} must be in [{low}, {high}]")
    if max_sizes not in (1, 2, 3) or (
        cap is not None and (not math.isfinite(cap) or cap <= 0)
    ):
        raise ValueError("Choose 1, 2 or 3 sizes and a positive finite mass limit")


def search(brief, max_sizes, cap, exe, roof_percent=100):
    if roof_percent not in ROOF_LEVELS:
        raise ValueError(f"Choose one of {ROOF_LEVELS} for roof percent")
    levels = ROOF_LEVELS[: ROOF_LEVELS.index(roof_percent) + 1]
    briefs = [b for _, b in roof_cases("", brief)][: len(levels)]
    for b in briefs:
        validate(b, max_sizes, cap)
    tables = np.stack([direct(b) for b in briefs])
    if not np.isfinite(tables).all() or tables.shape != (len(levels), len(DESIGNS), 5):
        raise ValueError("Incomplete numerical comparison")
    verified = {}

    def verify(index):
        if index not in verified:
            mask, *sizes = DESIGNS[index]
            results = []
            for table, b in zip(tables, briefs, strict=True):
                obj = request(exe, "check", b, mask=mask, sizes=sizes)
                row = metrics(obj)
                np.testing.assert_allclose(row, table[index], atol=1e-6, rtol=0.0)
                table[index] = row
                results.append(obj)
            verified[index] = results
        return verified[index]

    # Settle near-boundary comparisons with Rust before making a negative claim.
    near = (abs(tables[:, :, 1::2] - STRESS) <= 1e-6).any(axis=(0, 2)) | (
        abs(tables[:, :, 2::2] - TRAVEL) <= 1e-6
    ).any(axis=(0, 2))
    mass = tables[0, :, 0]
    if cap is not None:
        near |= abs(mass - cap) <= 1e-6
    for index in np.flatnonzero(near):
        verify(int(index))
    ok = np.logical_and.reduce([permitted(rows) for rows in tables])
    within = mass <= (cap if cap is not None else math.inf)
    simple = np.array([len(set(d[1:])) <= max_sizes for d in DESIGNS])
    conventional = np.array([d[0] == 0 for d in DESIGNS])
    options = {}
    files = {}

    def record(name, allowed):
        keys = np.flatnonzero(ok & allowed)
        if not len(keys):
            return False
        index = int(keys[np.argmin(mass[keys])])
        results = verify(index)
        mask, *sizes = DESIGNS[index]
        model = results[0]["model"]
        info = {
            "layout": mask,
            "areas_mm2": dict(zip(("top", "bottom", "web"), sizes, strict=True)),
            "mass_kg": model["mass"],
            "cases": {},
        }
        for level, result in zip(levels, results, strict=True):
            for case_no, label in enumerate(("gravity", "uplift")):
                case = result["cases"][case_no]
                if level != 100:
                    label += f"-{level}"
                path = f"inputs/{index}-{label}.json"
                files[path] = solver_input(
                    model["nodes"], model["bars"], model["areas"], case["loads"]
                )
                stress = np.abs(case["axial"]) / model["areas"] / 1000
                movement = np.abs(case["uz"]) * 1000
                info["cases"][label] = {
                    "input": path,
                    "roof_percent": level,
                    "max_mpa": float(max(stress)),
                    "member_id": int(stress.argmax()) + 1,
                    "max_vertical_mm": float(max(movement)),
                    "joint_id": int(movement.argmax()) + 1,
                    "max_joint_residual_kn": case["residual"],
                    "diagnostics": case["warnings"],
                }
        options[name] = info
        return True

    conflict = []
    if record("selected", simple & within):
        record("conventional", simple & within & conventional)
    elif not np.any(ok):
        conflict = ["linear_filters"]
    elif not np.any(ok & within):
        conflict = ["mass_limit"]
        record("minimum_mass_before_optional_limits", np.ones(len(ok), dtype=bool))
    elif not np.any(ok & simple):
        conflict = ["size_count"]
        record("without_size_limit", within)
    else:
        conflict = ["mass_limit", "size_count"]
        record("without_mass_limit", simple)
        record("without_size_limit", within)
    summary = {
        "status": "no_screen_match" if conflict else "screen_match",
        "scope": "Synthetic linear trusses. No stability, connection, lateral restraint, serviceability or design-code checks. Witnesses are separate comparisons.",
        "brief_m_kn_per_m": brief,
        "max_sizes": max_sizes,
        "max_kg": cap,
        "max_stress_mpa": STRESS,
        "max_vertical_mm": TRAVEL,
        "tested": len(mass),
        "required_roof_percent": list(levels),
        "matches": int((ok & simple & within).sum()),
        "conflict": conflict,
        "rust_load_cases": 2 * len(levels) * len(verified),
        "source": fingerprint(),
        "options": options,
    }
    return summary, files


def export(path, summary, files):
    path.parent.mkdir(exist_ok=True, parents=True)
    tmp = path.with_suffix(".tmp")
    with zipfile.ZipFile(tmp, "w") as zip:
        for name, obj in {"summary.json": summary, **files}.items():
            zip.writestr(
                zipfile.ZipInfo(name),
                json.dumps(obj, allow_nan=False, indent=2) + "\n",
                compress_type=zipfile.ZIP_DEFLATED,
            )
    tmp.replace(path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key, default in [
        ("span", 30.0),
        ("depth", 3.5),
        ("lift", 0.0),
        ("gravity", 9.0),
        ("uplift", 12.0),
    ]:
        parser.add_argument("--" + key, type=float, default=default)
    parser.add_argument("--max-sizes", type=int, choices=[1, 2, 3], default=3)
    parser.add_argument("--max-kg", type=float)
    parser.add_argument(
        "--roof-percent",
        type=int,
        choices=ROOF_LEVELS,
        default=100,
        help="Require both loads at this and every lower listed percentage. Self-weight is unchanged.",
    )
    args = vars(parser.parse_args())
    sizes = args.pop("max_sizes")
    cap = args.pop("max_kg")
    roof = args.pop("roof_percent")
    try:
        validate(args, sizes, cap)
        report, models = search(args, sizes, cap, binary(), roof)
    except (ValueError, AssertionError, np.linalg.LinAlgError) as err:
        parser.error(f"Comparison unresolved. {err}")
    destination = OUTPUT / "brief.zip"
    export(destination, report, models)
    print(
        report["matches"],
        "matches in",
        report["tested"],
        "designs.",
        report["rust_load_cases"],
        "Rust load cases.",
    )
    if report["conflict"]:
        print(
            "No match in this catalogue. Conflict with", ", ".join(report["conflict"])
        )
    for name, choice in report["options"].items():
        print(
            name, "· layout", choice["layout"], "·", round(choice["mass_kg"], 2), "kg"
        )
    print(report["scope"])
    print(destination)
