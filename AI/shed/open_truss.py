"""Variable connectivity pin trusses, including asymmetric webs and inserted joints."""

import json
import subprocess
from dataclasses import dataclass

import numpy as np
from catalogue import STRESS, TRAVEL
from scipy.linalg import eigvalsh
from transfer_data import geometry
from tubes import AREA, R2, resistance


@dataclass(frozen=True)
class Genome:
    # D and U are single diagonals, X is unconnected, H joins four spokes.
    web: str
    sizes: tuple
    # Fractional along-panel location of each potential hub.
    offsets: tuple

    @classmethod
    def base(cls, half, sizes):
        return cls(
            half + half[::-1].translate(str.maketrans("DU", "UD")),
            tuple(map(int, sizes)),
            (0.5,) * (2 * len(half)),
        )

    def key(self):
        return (
            self.web,
            self.sizes,
            tuple(x for w, x in zip(self.web, self.offsets, strict=True) if w == "H"),
        )


def assemble(b, g):
    points, vertical = geometry(b)
    n = b["panels"]
    c = n + 1
    if (
        len(g.web) != n
        or len(g.offsets) != n
        or set(g.web) - set("DUXH")
        or len(g.sizes) != 3
        or not set(g.sizes) <= set(range(3, 6))
    ):
        raise ValueError("Invalid truss genome")
    nodes = points.tolist()
    top, bottom, web = g.sizes
    bars = [(i, i + c, web) for i in range(c)]
    hubs = []
    for i, kind in enumerate(g.web):
        bars.extend([(i, i + 1, bottom), (i + c, i + c + 1, top)])
        if kind in "DX":
            bars.append((i + c, i + 1, web))
        if kind in "UX":
            bars.append((i, i + c + 1, web))
        if kind == "H":
            t = g.offsets[i]
            if not 0.25 <= t <= 0.75:
                raise ValueError("Hub outside central half of panel")
            hub = len(nodes)
            mid = (points[i] + points[i + c]) * (1 - t) / 2 + (
                points[i + 1] + points[i + 1 + c]
            ) * t / 2
            nodes.append(mid.tolist())
            hubs.append((i, hub))
            bars.extend((hub, j, web) for j in (i, i + 1, i + c, i + c + 1))
    count = len(nodes)
    vertical = np.pad(vertical, ((0, 0), (0, count - 2 * c)))
    roller = b["roller"]
    if not b["width"]:
        xyz = np.asarray(nodes)
        fixed = [0, 1, 2 * roller + 1]
        loads = np.zeros((2, count, 2))
        loads[:, :, 1] = vertical
    else:
        xyz = np.array([(x, y, z) for y in (0, b["width"]) for x, z in nodes])
        bars += [(a + count, z + count, s) for a, z, s in bars]
        # Connect both chords and end frames. Each inserted joint needs
        # an independent out-of-plane restraint, not just a mirrored mate.
        bars.extend((i, i + count, 3) for i in range(count))
        for i, h in hubs:
            bars.append((h, i + c + count, 3))
        panels = [(i, i + 1) for i in range(2 * c - 1) if i != n] + [(0, c), (n, n + c)]
        for a, z in panels:
            bars.extend([(a, z + count, 3), (a + count, z, 3)])
        fixed = [
            3 * o + j
            for o in (0, count)
            for j in (0, 1, 2, 3 * roller + 1, 3 * roller + 2)
        ]
        loads = np.zeros((4, 2 * count, 3))
        loads[:2, :, 2] = np.tile(vertical, 2)
        loads[2:, :, 2] = loads[0, :, 2]
        # Wind on either long side, combined with full gravity.
        for k, o, sign in ((2, 0, 1), (3, count, -1)):
            loads[k, o : o + count, 1] = -sign * b["wind"] * vertical[0]
    a, z, sections = np.asarray(bars).T
    delta = xyz[z] - xyz[a]
    length = np.linalg.norm(delta, axis=1)
    mass = length * AREA[sections] * 7850e-6
    weight = np.bincount(
        np.r_[a, z], weights=np.tile(mass, 2) * 0.00981 / 2, minlength=len(xyz)
    )
    loads[:, :, -1] -= weight
    return xyz, np.asarray(bars), np.asarray(fixed), loads, float(mass.sum())


def solve(model, *, detail=False, grip=1.0):
    """An optional grip per bar softens its stiffness, never its strength."""
    xyz, bars, fixed, loads, kg = model
    a, z, s = bars.T
    delta = xyz[z] - xyz[a]
    length = np.linalg.norm(delta, axis=1)
    free = np.delete(np.arange(xyz.size), fixed)
    incidence = np.eye(len(xyz))[z] - np.eye(len(xyz))[a]
    B = (incidence[:, :, None] * (delta / length[:, None])[:, None, :]).reshape(
        len(s), -1
    )[:, free]
    stiffness = 200 * AREA[s] * grip / length
    K = B.T @ (stiffness[:, None] * B)
    f = loads.reshape(len(loads), -1)[:, free].T
    u = np.linalg.solve(K, f)
    axial = stiffness[:, None] * (B @ u)
    if not np.max(abs(B.T @ axial - f)) <= 1e-6:
        raise ValueError("Equilibrium residual")
    full = np.zeros((len(loads), xyz.size))
    full[:, free] = u.T
    full = full.reshape(loads.shape)
    utilization = np.maximum(
        -axial / resistance(length, s)[:, None],
        abs(axial) * 1000 / (AREA[s, None] * STRESS),
    )
    ratios = utilization.max(0)
    travel = (
        np.max(abs(full), axis=(1, 2)) * 1000 / TRAVEL
        if xyz.shape[1] == 3
        else np.max(abs(full[:, :, -1]), axis=1) * 1000 / TRAVEL
    )
    inverse = np.zeros(len(loads))
    if xyz.shape[1] == 3:
        # Transverse geometric stiffness: sum N/L (I - t t^T) per bar.
        for j, force in enumerate(axial.T):
            q = force / length
            laplacian = incidence.T @ (q[:, None] * incidence)
            geo = np.kron(laplacian, np.eye(3))[np.ix_(free, free)] - B.T @ (
                q[:, None] * B
            )
            inverse[j] = eigvalsh(-geo, K, subset_by_index=[len(free) - 1] * 2)[0]
    peak = float(np.max([ratios, travel, inverse]))
    if not 0 < peak < np.inf:
        raise ValueError("Invalid structural response")
    result = {
        "kg": kg,
        "risk": peak,
        "passed": bool(peak <= 1 and max(inverse) < 1),
        "axial": ratios.tolist(),
        "travel": travel.tolist(),
        "inverse_factor": inverse.tolist(),
        "governing": (utilization.argmax(0) + 1).tolist(),
    }
    if detail:
        return result, full, axial
    return result


def rust_audit(model, exe, grip=None):
    """Independent Rust stiffness, equilibrium, force and eigenvalue replay."""
    xyz, bars, fixed, loads, _ = model
    result, u, axial = solve(model, detail=True, grip=1.0 if grip is None else grip)
    elements = {}
    for k, (i, j, s) in enumerate(bars.tolist(), 1):
        e = {
            "id": k,
            "nodeI": i + 1,
            "nodeJ": j + 1,
            "sectionId": s + 1,
            "materialId": 1,
            "type": "truss",
        }
        if abs(xyz[i, 1] - xyz[j, 1]) > 0.99 * np.linalg.norm(xyz[i] - xyz[j]):
            e.update(localYx=1.0, localYy=0.0, localYz=0.0)
        elements[k] = e
    nodes = {
        k: {"id": k, "x": x, "y": y, "z": z}
        for k, (x, y, z) in enumerate(xyz.tolist(), 1)
    }
    sections = {
        i + 1: {
            "id": i + 1,
            "a": a * 1e-6,
            "iy": a * r * 1e-12,
            "iz": a * r * 1e-12,
            "j": 2 * a * r * 1e-12,
        }
        for i, (a, r) in enumerate(zip(AREA, R2, strict=True))
    }
    if grip is not None:
        # Rust has no connection stiffness, so each bar gets its own soft section.
        for k, (e, scale) in enumerate(zip(elements.values(), grip, strict=True), 1):
            soft = sections[e["sectionId"]]
            elements[k] = {**e, "sectionId": 100 + k}
            sections[100 + k] = {
                key: 100 + k if key == "id" else value * float(scale)
                for key, value in soft.items()
            }
    supports = {
        i + 1: {
            "nodeId": i + 1,
            "rx": 3 * i in fixed,
            "ry": 3 * i + 1 in fixed,
            "rz": 3 * i + 2 in fixed,
            "rrx": True,
            "rry": True,
            "rrz": True,
        }
        for i in range(len(nodes))
    }
    payload = {
        "model": {
            "nodes": nodes,
            "elements": elements,
            "sections": sections,
            "supports": supports,
            "materials": {1: {"id": 1, "e": 200000.0, "nu": 0.3}},
            "loads": [
                {
                    "type": "nodal",
                    "data": {
                        "nodeId": k,
                        "fx": 0.0,
                        "fy": 0.0,
                        "fz": 0.0,
                        "mx": 0.0,
                        "my": 0.0,
                        "mz": 0.0,
                    },
                }
                for k in nodes
            ],
        },
        "cases": [{"remove": None, "yz": load[:, 1:].tolist()} for load in loads],
    }
    run = subprocess.run(
        [exe],
        check=False,
        input=json.dumps(payload, allow_nan=False),
        capture_output=True,
        text=True,
        timeout=60,
    )
    if run.returncode:
        raise ValueError(run.stderr[:800])
    answer = json.loads(run.stdout)
    errors = []
    for j, (row, factor) in enumerate(
        zip(answer["results"], result["inverse_factor"], strict=True)
    ):
        np.testing.assert_allclose(row["u"], u[j], rtol=1e-6, atol=1e-8)
        np.testing.assert_allclose(row["axial"], axial[:, j], rtol=1e-6, atol=1e-6)
        np.testing.assert_allclose(1 / row["factor"], factor, rtol=1e-5, atol=1e-8)
        errors.append(abs(1 / row["factor"] - factor))
    return {"max_inverse_error": max(errors), "warnings": answer["warnings"]}
