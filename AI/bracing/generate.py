"""Synthetic 3D brace-placement experiment using Stabileo's linear solver."""

import json
import math
import os
import random
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

SOLVER = Path(
    os.environ.get(
        "SOLVER",
        Path(__file__).resolve().parents[2] / "target/release/examples/solve_json",
    )
).resolve()


def invoke(mode, payload):
    run = subprocess.run(
        [SOLVER, mode],
        check=False,
        input=json.dumps(payload, allow_nan=False),
        text=True,
        capture_output=True,
        timeout=30,
    )
    if run.returncode:
        raise RuntimeError(run.stdout + run.stderr)
    return json.loads(run.stdout)


def solve(model):
    return check_response(model, invoke("--3d", model))


def check_response(model, r):
    warnings = []
    for field in ("solverDiagnostics", "diagnostics", "structuredDiagnostics"):
        for d in r.get(field, []):
            if d.get("severity") == "info":
                continue
            if d.get("severity") == "warning" and (
                d.get("phase", "").startswith("LIN-SECOND-ORDER")
                or (
                    d.get("phase") == "factorization"
                    and d.get("code") == "sparse_fill_ratio"
                )
            ):
                warnings.append(d)
            else:
                raise ValueError(d)
    for axis in ("fx", "fy", "fz"):
        net = sum(d[axis] for d in r["reactions"]) + sum(
            d["data"][axis] for d in model["loads"]
        )
        if abs(net) > 1e-5:
            raise ValueError(f"Force imbalance: {axis} {net}")
    return [
        [d[k] for k in ("ux", "uy", "uz")]
        for d in sorted(r["displacements"], key=lambda d: d["nodeId"])
    ], warnings


def sample(seed, *, plan=None, geometry_only=False, stories=None):
    rng = random.Random(25800 + seed)
    test = seed >= 240
    nx, ny = (2, 2) if test else [(1, 1), (1, 2), (2, 1)][seed % 3]
    if plan is not None:
        nx, ny = plan
    nz = rng.choice([2, 3]) if stories is None else stories
    bay, h = rng.uniform(4, 7), rng.uniform(2.8, 4)
    angle = rng.uniform(0, 2 * math.pi)
    wind = rng.uniform(10, 40)
    ex, ey = rng.uniform(-1.5, 1.5), rng.uniform(-1.5, 1.5)
    nodes, supports, elements, loads = {}, {}, {}, []
    ids = {}
    # Ideal square hollow sections, torsion from closed thin-wall approximation.
    sections = {}
    for s, b, t in [
        (1, rng.uniform(0.22, 0.35), 0.012),
        (2, rng.uniform(0.2, 0.3), 0.01),
    ]:
        inertia = (b**4 - (b - 2 * t) ** 4) / 12
        sections[s] = {
            "id": s,
            "a": b * b - (b - 2 * t) ** 2,
            "iy": inertia,
            "iz": inertia,
            "j": t * (b - t) ** 3,
        }
    sections[3] = {"id": 3, "a": 0.002, "iy": 1e-6, "iz": 1e-6, "j": 1e-6}
    model = {
        "nodes": nodes,
        "supports": supports,
        "loads": loads,
        "elements": elements,
        "materials": {1: {"id": 1, "e": 210000, "nu": 0.3}},
        "sections": sections,
    }

    def add(i, j, section):
        ident = len(elements) + 1
        elements[ident] = {
            "id": ident,
            "type": "truss" if section == 3 else "frame",
            "nodeI": i,
            "nodeJ": j,
            "materialId": 1,
            "sectionId": section,
        }
        if section == 1:
            elements[ident].update(localYx=1.0, localYy=0.0, localYz=0.0)
        elif section == 2:
            elements[ident].update(localYx=0.0, localYy=0.0, localYz=1.0)

    for z in range(nz + 1):
        for x in range(nx + 1):
            for y in range(ny + 1):
                n = len(nodes) + 1
                ids[x, y, z] = n
                nodes[n] = {"id": n, "x": x * bay, "y": y * bay, "z": z * h}
                if not z:
                    supports[n] = {
                        "nodeId": n,
                        "rx": True,
                        "ry": True,
                        "rz": True,
                        "rrx": True,
                        "rry": True,
                        "rrz": True,
                    }
                    continue
                add(ids[x, y, z - 1], n, 1)
                if x:
                    add(ids[x - 1, y, z], n, 2)
                if y:
                    add(ids[x, y - 1, z], n, 2)
                f = wind * z / nz / ((nx + 1) * (ny + 1))
                loads.append(
                    {
                        "type": "nodal",
                        "data": {
                            "nodeId": n,
                            "fx": f * math.cos(angle) * (1 + ey * (y / ny - 0.5)),
                            "fy": f * math.sin(angle) * (1 + ex * (x / nx - 0.5)),
                            "fz": -30,
                            "mx": 0,
                            "my": 0,
                            "mz": 0,
                        },
                    }
                )

    if geometry_only:
        return model, ids, nz, h

    def drift(u):
        return max(
            math.dist(u[e["nodeI"] - 1][:2], u[e["nodeJ"] - 1][:2]) / h
            for e in elements.values()
            if e["sectionId"] == 1
        )

    u, warnings = solve(model)
    base = drift(u)
    options = []
    # One equal-length X-braced stack per facade. Pick bay before seeing response.
    for along_x in (True, False):
        offset = rng.randrange(nx if along_x else ny)
        for side in (0, ny if along_x else nx):
            start = len(elements)
            braces = []
            for z in range(nz):
                for d in (0, 1):
                    a, b = offset + d, offset + 1 - d
                    i = ids[a, side, z] if along_x else ids[side, a, z]
                    j = ids[b, side, z + 1] if along_x else ids[side, b, z + 1]
                    add(i, j, 3)
                    braces.append([i, j])
            v, flags = solve(model)
            options.append(
                {
                    "braces": braces,
                    "displacement": v,
                    "warnings": flags,
                    "drift": drift(v),
                }
            )
            while len(elements) > start:
                elements.popitem()
    return {
        "seed": seed,
        "split": "test" if test else "train",
        "layout": [nx, ny, nz],
        "model": model,
        "displacement": u,
        "warnings": warnings,
        "drift": base,
        "options": options,
    }


if __name__ == "__main__":
    with ThreadPoolExecutor(4) as pool, open("frames.jsonl.tmp", "w") as out:
        for i, record in enumerate(pool.map(sample, range(304))):
            print(json.dumps(record, allow_nan=False, separators=(",", ":")), file=out)
            if (i + 1) % 40 == 0:
                print(i + 1, flush=True)
    Path("frames.jsonl.tmp").replace("frames.jsonl")
