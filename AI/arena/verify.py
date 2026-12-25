"""Fresh Rust reassembly of every case in the planar arena."""

import json
import os
import subprocess
from dataclasses import asdict
from pathlib import Path

import numpy as np

from .mechanics import (
    AREA,
    FIXED,
    LIFT,
    RHO,
    ROOT,
    TUBES,
    G,
    evaluate,
    external,
)


def request(b, d, adjoint=None):
    d.validate(b)
    m = len(d.bars)
    f = external(b, len(d.points))
    cases = []
    for i in range(5 + 2 * m):
        cases.append(
            {
                "seats": LIFT if i == 4 else FIXED,
                "forces": f[i if i < 5 else 5 + (i - 5) // m].tolist(),
                "removed": None if i < 5 else (i - 5) % m,
                "adjoint": adjoint if i == 0 else None,
            }
        )
    return {
        "nodes": d.points,
        "bars": [(i, j) for i, j, _ in d.bars],
        "tubes": TUBES[[s for _, _, s in d.bars]].tolist(),
        "cases": cases,
    }


def rust(payload):
    exe = Path(
        os.environ.get("ARENA_SOLVER", ROOT / "shed/target/release/examples/arena")
    )
    run = subprocess.run(
        [exe],
        input=json.dumps(payload, allow_nan=False) + "\n",
        text=True,
        capture_output=True,
        timeout=60,
        check=False,
    )
    if run.returncode:
        raise RuntimeError(run.stderr[-1200:])
    output = json.loads(run.stdout)
    if len(output) != len(payload["cases"]):
        raise ValueError("Incomplete Rust replay")
    return output


def verify(b, d):
    state = evaluate(b, d)
    spec = request(b, d)
    results = rust(spec)
    notes = set()
    peaks = []
    residual = 0.0
    for i, (case, result) in enumerate(zip(spec["cases"], results, strict=True)):
        r = result["response"]
        residual = max(residual, r["residual"])
        notes.update(r["warnings"])
        active = np.arange(len(d.bars))
        if case["removed"] is not None:
            active = np.delete(active, case["removed"])
        area = AREA[[d.bars[k][2] for k in active]]
        kg = float(state.lengths[active] @ area * RHO)
        np.testing.assert_allclose(result["kg"], kg, rtol=1e-9)
        np.testing.assert_allclose(
            sum(r["reactions"]), G * kg - sum(case["forces"]), atol=1e-6, rtol=0
        )
        np.testing.assert_allclose(
            r["axial"], state.axial[i, active], atol=1e-6, rtol=1e-7
        )
        np.testing.assert_allclose(result["ux"], state.disp[i, ::2], atol=1e-9, rtol=0)
        np.testing.assert_allclose(r["uz"], state.disp[i, 1::2], atol=1e-9, rtol=0)
        np.testing.assert_allclose(
            result["ratios"], state.ratios[i, active], atol=1e-7, rtol=1e-6
        )
        peaks.append(
            max(
                max(result["ratios"]),
                float((np.abs(r["axial"]) / (area * b.stress_mpa * 1000)).max()),
                float(np.abs(r["uz"]).max() * 1000 / b.travel_mm),
            )
        )
    np.testing.assert_allclose(peaks, state.peak, atol=1e-7, rtol=1e-6)
    if (max(peaks) <= 1) != state.clear or residual > 1e-6:
        raise ValueError("Unresolved replay")
    return {
        "brief": asdict(b),
        "design": asdict(d),
        "study": state.summary(),
        "rust_cases": len(peaks),
        "warnings": sorted(notes),
        "max_joint_residual_kn": residual,
        "max_ratio_error": float(np.max(abs(state.peak - peaks))),
        "eligible_for_design": False,
    }


def adjoint(b, d, target=5):
    p = request(b, d, target)
    p["cases"] = p["cases"][:1]
    r = rust(p)[0]
    return np.array(r["adjoint"]["du_dpoint"]), np.array(r["adjoint"]["du_darea"])


def check_derivatives(b, d):
    shape, area = adjoint(b, d)
    # Perturb the raw FEM independently of the generator's geometric masks.
    p = request(b, d)
    p["cases"] = p["cases"][:1]
    errors = []
    for k in range(len(d.points)):
        for axis in range(2):

            def disp(h, k=k, axis=axis):
                points = np.array(d.points)
                points[k, axis] += h
                return rust(dict(p, nodes=points.tolist()))[0]["response"]["uz"][5]

            fd = (disp(1e-5) - disp(-1e-5)) / 2e-5
            np.testing.assert_allclose(fd, shape[k, axis], atol=2e-8, rtol=1e-4)
            errors.append(abs(fd - shape[k, axis]))
    errors_a = []
    for k, (_, _, s) in enumerate(d.bars):
        # A proportional OD and thickness change gives the prescribed area.
        def disp_a(h, k=k):
            sections = np.array(p["tubes"])
            sections[k] *= np.sqrt(1 + h)
            return rust(dict(p, tubes=sections.tolist()))[0]["response"]["uz"][5]

        fd = (disp_a(1e-5) - disp_a(-1e-5)) / (2e-5 * AREA[s])
        np.testing.assert_allclose(fd, area[k], atol=2e-6, rtol=1e-4)
        errors_a.append(abs(fd - area[k]))
    return {
        "shape_components": len(errors),
        "areas": len(errors_a),
        "max_shape_error": float(max(errors)),
        "max_area_error": float(max(errors_a)),
    }
