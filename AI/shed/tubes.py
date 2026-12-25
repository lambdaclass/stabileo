"""Separate catalogue effects from axial member checks on the mirrored shed."""

import argparse
import json
import subprocess
from itertools import product
from pathlib import Path

import numpy as np
from brief import validate
from catalogue import HERE, OUTPUT, STRESS, TRAVEL, reference
from families import FAMILIES, family, layout, member_groups, solve_areas
from statics import permitted

# Outside diameter and wall in mm. These are trial dimensions, not a stock list.
TUBES = np.array(
    [
        (60.3, 3.2),
        (76.1, 4),
        (88.9, 4),
        (114.3, 4),
        (139.7, 5),
        (168.3, 6.3),
        (193.7, 8),
        (219.1, 10),
    ]
)
CHOICES = np.array(list(product(range(len(TUBES)), repeat=3)))
STAGES = ("linear", "axial", "longer_bottom")
OPEN_CHECKS = [
    "design_load_combinations",
    "restraint_verification",
    "global_stability",
    "connection_design",
    "support_capacity",
    "applicable_serviceability_limits",
]


def section_table():
    d, t = TUBES.T
    area = np.pi * (d - t) * t
    # I/A for an annulus. Keep mm and MPa throughout the independent calculation.
    r2 = (d * d + (d - 2 * t) ** 2) / 16
    return area, r2


AREA, R2 = section_table()


def resistance(lengths, section):
    """Axial screen with the fixed curve c and no hole deductions of this study."""
    slender = 1000 * lengths / np.pi * np.sqrt(235 / (200000 * R2[section]))
    phi = 0.5 * (1 + 0.49 * (slender - 0.2) + slender**2)
    chi = np.where(
        slender <= 0.2, 1.0, 1 / (phi + np.sqrt(np.maximum(0, phi**2 - slender**2)))
    )
    return AREA[section] * 0.235 * chi


def checks(axial, sections, lengths, groups, factor):
    effective = lengths * np.where(groups == 1, factor, 1.0)
    compression = resistance(effective, sections)
    tension = AREA[sections] * 0.235
    ratio = np.maximum(-axial / compression[..., None], axial / tension[..., None])
    if not np.isfinite(ratio).all():
        raise ValueError("Missing axial check")
    return ratio, compression, tension


def screen(brief):
    validate(brief, 3, None)
    result = {
        name: {s: {"count": 0, "choice": None} for s in STAGES} for name in FAMILIES
    }
    for pattern in product("DUX", repeat=5):
        web = "".join(pattern)
        edges = layout(web)
        groups = member_groups(edges)
        sections = CHOICES[:, groups]
        rows, _, axial, _, _, lengths = solve_areas(brief, edges, AREA[sections])
        if np.any(abs(rows[:, 1:] - [STRESS, TRAVEL] * 2) < 1e-7):
            raise ValueError(f"Unresolved linear boundary for {web}")
        linear = permitted(rows)
        for stage, factor in zip(STAGES, (None, 1, 2), strict=True):
            valid = linear
            if factor:
                peak = checks(axial, sections, lengths, groups, factor)[0].max(
                    axis=(1, 2)
                )
                if np.any(abs(peak - 1) < 1e-9):
                    raise ValueError(f"Unresolved member boundary for {web}")
                valid = linear & (peak <= 1.0)
            candidates = np.flatnonzero(valid)
            entry = result[family(web)][stage]
            entry["count"] += len(candidates)
            if len(candidates):
                idx = int(candidates[rows[candidates, 0].argmin()])
                key = (float(rows[idx, 0]), web, idx)
                if entry["choice"] is None or key < entry["choice"]:
                    entry["choice"] = key
    return result


def replay(exe, brief, key, factor):
    kg, web, idx = key
    edges = layout(web)
    groups = member_groups(edges)
    sections = CHOICES[idx, groups]
    request = {
        "brief": brief,
        "web": web,
        "tubes_mm": TUBES[CHOICES[idx]].tolist(),
        "bottom_factor": factor,
    }
    raw = subprocess.check_output(
        [exe], input=json.dumps(request, allow_nan=False).encode()
    )
    rust = json.loads(raw)
    rows, forces, axial, u, free, lengths = solve_areas(
        brief, edges, AREA[sections][None, :]
    )
    ratio, compression, tension = checks(axial[0], sections, lengths, groups, factor)
    np.testing.assert_allclose([rust["kg"], rows[0, 0]], kg, atol=1e-7, rtol=0)
    if not permitted(rows)[0] or len(rust["cases"]) != 2:
        raise ValueError("Incomplete or invalid linear replay")
    summary = []
    for j, case in enumerate(rust["cases"]):
        response, records = case["response"], case["checks"]
        if [r["member"] for r in records] != list(range(1, len(edges) + 1)):
            raise ValueError("Missing or unordered member")
        np.testing.assert_array_equal([r["nodes"] for r in records], edges + 1)
        np.testing.assert_allclose(
            response["loads"], forces[0, j, 1::2], atol=1e-9, rtol=0
        )
        np.testing.assert_allclose(response["axial"], axial[0, :, j], atol=1e-7, rtol=0)
        uz = np.zeros(44)
        uz[free] = u[0, :, j]
        np.testing.assert_allclose(response["uz"], uz[1::2], atol=1e-9, rtol=0)
        np.testing.assert_allclose(
            [r["compression_kn"] for r in records], compression, atol=1e-7, rtol=0
        )
        rust_ratio = np.array(
            [max(r["tension_ratio"], r["compression_ratio"]) for r in records]
        )
        np.testing.assert_allclose(rust_ratio, ratio[:, j], atol=1e-8, rtol=0)
        np.testing.assert_array_equal([r["pass"] for r in records], ratio[:, j] <= 1)
        for k, r in enumerate(records):
            r["tension_kn"] = float(tension[k])
            r["tube_mm"] = TUBES[sections[k]].tolist()
        worst = records[int(rust_ratio.argmax())]
        stress = max(abs(np.array(response["axial"])) * 1000 / AREA[sections])
        travel = max(abs(np.array(response["uz"]))) * 1000
        if stress > STRESS or travel > TRAVEL:
            raise ValueError("Rust rejected linear filters")
        summary.append(
            {
                "load": ("gravity", "uplift")[j],
                "max_mpa": round(float(stress), 5),
                "max_mm": round(float(travel), 5),
                "member": worst["member"],
                "axial_kn": round(worst["axial_kn"], 5),
                "peak_ratio": round(float(rust_ratio.max()), 6),
                "failed": sum(not r["pass"] for r in records),
            }
        )
    return {
        "web": web,
        "kg": round(kg, 5),
        "tubes_mm": request["tubes_mm"],
        "cases": summary,
    }, {"request": request, **rust}


def study(brief, exe):
    results = screen(brief)
    evidence = {}
    for name, stages in results.items():
        original = stages["axial"]["choice"]
        for stage, entry in stages.items():
            key = entry.pop("choice")
            entry["best"] = None
            if key is None:
                continue
            factor = 2 if stage == "longer_bottom" else 1
            best, detail = replay(exe, brief, key, factor)
            if stage != "linear" and any(c["failed"] for c in best["cases"]):
                raise ValueError("Axial screen disagrees with Rust")
            entry["best"] = best
            evidence[f"{name}/{stage}"] = detail
        if original is not None:
            fixed, detail = replay(exe, brief, original, 2)
            stages["axial"]["fixed_under_longer_bottom"] = fixed["cases"]
            evidence[f"{name}/fixed_under_longer_bottom"] = detail
    return {
        "brief": brief,
        "sections_mm": TUBES.tolist(),
        "designs": 3**5 * len(CHOICES),
        "assumptions": {
            "E_mpa": 200000,
            "fy_mpa": 235,
            "fu_mpa": 360,
            "net_area": "gross",
            "gamma_m0_m1_m2": [1, 1, 1.25],
            "buckling_curve": "c",
            "section_class": 1,
            "load_cases": ["gravity", "uplift"],
            "with_self_weight": True,
            "max_mpa": STRESS,
            "max_mm": TRAVEL,
            "bottom_lateral_length_factors": [1, 2],
        },
        "eligible_for_design": False,
        "unevaluated": OPEN_CHECKS,
        "families": results,
    }, evidence


def binary():
    output = subprocess.check_output(
        [
            "cargo",
            "build",
            "--locked",
            "--release",
            "--example",
            "tubes",
            "--message-format=json-render-diagnostics",
        ],
        cwd=HERE,
        text=True,
    )
    for line in output.splitlines():
        item = json.loads(line)
        if item.get("executable") and item["target"]["name"] == "tubes":
            return Path(item["executable"])
    raise RuntimeError("Missing tubes example")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--exe", type=Path)
    choice = parser.add_mutually_exclusive_group()
    choice.add_argument("--lift", type=float, default=0.0)
    choice.add_argument(
        "--check", action="store_true", help="Check all three saved briefs"
    )
    args = parser.parse_args()
    exe = args.exe or binary()
    fixtures = (
        json.loads((HERE.parent / "reference/shed-tubes.json").read_text())
        if args.check
        else [None]
    )
    lifts = (0.0, 0.75, 1.5) if args.check else (args.lift,)
    OUTPUT.mkdir(exist_ok=True, parents=True)
    for lift, saved in zip(lifts, fixtures, strict=True):
        report, details = study(reference(lift), exe)
        if args.check and report != saved:
            raise ValueError(f"Tube comparison changed at lift {lift:g} m")
        dest = OUTPUT / f"tubes-{lift:g}.json"
        dest.write_text(
            json.dumps({**report, "evidence": details}, allow_nan=False) + "\n"
        )
        print(
            f"Lift {lift:g} m | {report['designs']:,} designs | linear / axial / longer bottom chord (kg)"
        )
        for group, entries in report["families"].items():
            values = [
                f"{s['best']['web']} {s['best']['kg']:.2f}" if s["best"] else "no match"
                for s in entries.values()
            ]
            print(group.ljust(8), " / ".join(values))
        print("Unevaluated:", ", ".join(report["unevaluated"]))
        print(dest)
