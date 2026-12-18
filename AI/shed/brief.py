"""Screen one synthetic truss brief. Export selected cases for independent Rust replay."""

import argparse
import json
import math
import zipfile

import numpy as np
from catalogue import DESIGNS, OUTPUT, STRESS, TRAVEL, binary, fingerprint, request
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


def search(brief, max_sizes, cap, exe):
    validate(brief, max_sizes, cap)
    rows = direct(brief)
    if not np.isfinite(rows).all() or len(rows) != len(DESIGNS):
        raise ValueError("Incomplete numerical comparison")
    verified = {}

    def verify(index):
        if index not in verified:
            mask, *sizes = DESIGNS[index]
            obj = request(exe, "check", brief, mask=mask, sizes=sizes)
            row = metrics(obj)
            np.testing.assert_allclose(row, rows[index], atol=1e-6, rtol=0.0)
            rows[index] = row
            verified[index] = obj
        return verified[index]

    # Settle near-boundary comparisons with Rust before making a negative claim.
    near = (abs(rows[:, 1::2] - STRESS) <= 1e-6).any(axis=1) | (
        abs(rows[:, 2::2] - TRAVEL) <= 1e-6
    ).any(axis=1)
    if cap is not None:
        near |= abs(rows[:, 0] - cap) <= 1e-6
    for index in np.flatnonzero(near):
        verify(int(index))
    ok = permitted(rows)
    within = rows[:, 0] <= (cap if cap is not None else math.inf)
    simple = np.array([len(set(d[1:])) <= max_sizes for d in DESIGNS])
    conventional = np.array([d[0] == 0 for d in DESIGNS])
    options = {}
    files = {}

    def record(name, allowed):
        keys = np.flatnonzero(ok & allowed)
        if not len(keys):
            return False
        index = int(keys[np.argmin(rows[keys, 0])])
        result = verify(index)
        mask, *sizes = DESIGNS[index]
        model = result["model"]
        info = {
            "layout": mask,
            "areas_mm2": dict(zip(("top", "bottom", "web"), sizes, strict=True)),
            "mass_kg": model["mass"],
            "cases": {},
        }
        for case_no, label in enumerate(("gravity", "uplift")):
            case = result["cases"][case_no]
            path = f"inputs/{index}-{label}.json"
            files[path] = solver_input(
                model["nodes"], model["bars"], model["areas"], case["loads"]
            )
            stress = np.abs(case["axial"]) / model["areas"] / 1000
            movement = np.abs(case["uz"]) * 1000
            info["cases"][label] = {
                "input": path,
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
        "tested": len(rows),
        "matches": int((ok & simple & within).sum()),
        "conflict": conflict,
        "rust_load_cases": 2 * len(verified),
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
    args = vars(parser.parse_args())
    sizes = args.pop("max_sizes")
    cap = args.pop("max_kg")
    try:
        validate(args, sizes, cap)
        report, models = search(args, sizes, cap, binary())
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
