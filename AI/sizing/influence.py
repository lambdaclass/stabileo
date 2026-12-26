"""Recover linear 3D responses for added axial braces from one base factorization."""

import copy
import json
import os
import subprocess
import sys
from collections import Counter
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "world"))
import data as world
from data import loaded
from generate import check_response, invoke
from pairs_generate import with_braces

ROOT = world.ROOT.parent / "sizing"
BINARY = Path(
    os.environ.get("SIZING_SOLVER", HERE / "target/release/stabileo-sizing")
).resolve()
# Ideal sharp-cornered hollow squares, outer width and wall thickness in mm.
SIZES = ((70, 4), (90, 4), (110, 5), (130, 6), (160, 6))
AREA = np.array([b * b - (b - 2 * t) ** 2 for b, t in SIZES]) * 1e-6
INERTIA = np.array([(b**4 - (b - 2 * t) ** 4) / 12 for b, t in SIZES]) * 1e-12
REFERENCE = 2
DENSITY = 7850.0
GRAVITY = 9.80665
PROBE_AREA = 0.002


def nodal(node, force):
    x, y, z = force
    return {
        "type": "nodal",
        "data": {
            "nodeId": int(node),
            "fx": x,
            "fy": y,
            "fz": z,
            "mx": 0,
            "my": 0,
            "mz": 0,
        },
    }


def coordinates(model):
    return np.array(
        [
            [model["nodes"][i + 1][axis] for axis in "xyz"]
            for i in range(len(model["nodes"]))
        ]
    )


def gravity_loads(points, stack, area):
    # Lump half of each brace's weight at each joint, including support nodes.
    loads = []
    for a, b in stack:
        length = np.linalg.norm(points[b - 1] - points[a - 1])
        f = -0.5 * length * area * DENSITY * GRAVITY / 1000.0
        loads.extend([nodal(v, (0.0, 0.0, f)) for v in (a, b)])
    return loads


def design(row, edit, sizes, weight):
    """Independently assemble a complete Rust model for a particular load and layout."""
    if len(edit) != len(sizes) or len(set(edit)) != len(edit):
        raise ValueError("Expected exactly one size per unique stack")
    if any(i not in range(len(row["stacks"])) for i in edit) or any(
        i not in range(len(SIZES)) for i in sizes
    ):
        raise ValueError("Invalid stack or section")
    model = loaded(row, weight)
    points = coordinates(model)
    model["sections"] = model["sections"].copy()
    pairs = []
    sections = []
    for i, k in zip(edit, sizes):
        s = int(k) + 5
        model["sections"][s] = {
            "id": s,
            "a": AREA[k],
            "iy": INERTIA[k],
            "iz": INERTIA[k],
            "j": INERTIA[k],
        }
        stack = row["stacks"][i]
        model["loads"].extend(gravity_loads(points, stack, AREA[k]))
        pairs.extend(stack)
        sections.extend([s] * len(stack))
    first = len(model["elements"]) + 1
    result = with_braces(model, pairs)
    for j, s in enumerate(sections, first):
        result["elements"][j]["sectionId"] = s
    return result


def response(model, r):
    u, warnings = check_response(model, r)
    axial = (
        dict(r["axial"])
        if "axial" in r
        else {e["elementId"]: e["nStart"] for e in r["elementForces"]}
    )
    forces = np.array([axial[i + 1] for i in range(len(model["elements"]))])
    support = {
        s["nodeId"]: [s[k] for k in ("fx", "fy", "fz", "mx", "my", "mz")]
        for s in r["reactions"]
    }
    reactions = np.array([support[i] for i in sorted(model["supports"])])
    vector = np.concatenate([np.asarray(u).ravel(), forces, reactions.ravel()])
    if not np.isfinite(vector).all():
        raise ValueError("Non-finite Rust response")
    return vector, Counter(d["phase"] for d in warnings)


def direct(row, edit, sizes, weights):
    values = []
    alerts = Counter()
    for w in weights:
        model = design(row, edit, sizes, w)
        result, warnings = response(model, invoke("--3d", model))
        values.append(result)
        alerts.update(warnings)
    return np.stack(values), alerts


def solve_basis(model, cases):
    run = subprocess.run(
        [BINARY],
        check=False,
        input=json.dumps({"model": model, "cases": cases}, allow_nan=False),
        capture_output=True,
        text=True,
        timeout=90,
    )
    if run.returncode:
        raise ValueError(run.stderr[:1000])
    results = json.loads(run.stdout)
    if len(results) != len(cases):
        raise ValueError("Incomplete influence table")
    values = []
    alerts = Counter()
    for i, (loads, r) in enumerate(zip(cases, results)):
        try:
            value, warnings = response({**model, "loads": loads}, r)
        except ValueError as e:
            raise ValueError(f"Invalid basis case {i}") from e
        values.append(value)
        alerts.update(warnings)
    return np.stack(values), alerts


class Influence:
    """Fixed base frame, load cases and prospective stack locations.
    For each candidate solve (diag(L/EA) + B K^-1 B^T) N = B u0.
    Positive N denotes tension. B maps node translations to first-order extensions.
    """

    def __init__(self, row, weights):
        self.row = copy.deepcopy(row)
        model = self.row["model"]
        if model["loads"] or any(
            not all(s[k] for k in ("rx", "ry", "rz", "rrx", "rry", "rrz"))
            for s in model["supports"].values()
        ):
            raise ValueError("Expected an unloaded generated frame with fixed bases")
        self.weights = np.asarray(weights, dtype=float)
        if (
            self.weights.ndim != 2
            or self.weights.shape[1] != 5
            or not len(weights)
            or not np.isfinite(self.weights).all()
        ):
            raise ValueError("Expected at least one finite load case")
        if not np.all(self.weights[:, 4] == 1):
            raise ValueError("Full gravity is required for all design cases")
        self.points = coordinates(model)
        self.n = len(self.points)
        self.ne = len(model["elements"])
        self.modulus = model["materials"][1]["e"] * 1000.0
        self.stacks = np.array(row["stacks"])
        self.a, self.b = self.stacks.reshape(-1, 2).T - 1
        lengths = self.points[self.b] - self.points[self.a]
        self.length = np.linalg.norm(lengths, axis=1)
        self.unit = lengths / self.length[:, None]
        self.columns = np.array(
            [i - 1 for i, e in model["elements"].items() if e["sectionId"] in (1, 4)]
        )
        self.lo, self.hi = (
            np.array(
                [
                    [model["elements"][i + 1][k] for k in ("nodeI", "nodeJ")]
                    for i in self.columns
                ]
            ).T
            - 1
        )
        self.heights = self.points[self.hi, 2] - self.points[self.lo, 2]
        self.stack_lengths = self.length.reshape(len(self.stacks), -1).sum(1)
        cases = [loaded(row, w)["loads"] for w in self.weights]
        cases.extend(
            gravity_loads(self.points, stack, PROBE_AREA) for stack in self.stacks
        )
        cases.extend(
            [nodal(i + 1, -d), nodal(j + 1, d)]
            for i, j, d in zip(self.a, self.b, self.unit)
        )
        fields, self.warnings = solve_basis(model, cases)
        self.solves = len(fields)
        m = len(weights)
        self.applied = fields[:m]
        self.dead = fields[m : m + len(self.stacks)] / PROBE_AREA
        self.probes = fields[m + len(self.stacks) :]
        self.flexibility = self.extension(self.probes)
        # Maxwell-Betti reciprocity for the axial unit-load patterns.
        np.testing.assert_allclose(
            self.flexibility, self.flexibility.T, rtol=1e-7, atol=1e-13
        )
        self.applied_extension = self.extension(self.applied)
        self.dead_extension = self.extension(self.dead)

    def extension(self, fields):
        u = fields[:, : 3 * self.n].reshape(-1, self.n, 3)
        return np.einsum("ijk,jk->ij", u[:, self.b] - u[:, self.a], self.unit)

    def solve(self, edit, sizes):
        sizes = np.atleast_2d(np.asarray(sizes))
        if (
            not edit
            or len(set(edit)) != len(edit)
            or any(i not in range(len(self.stacks)) for i in edit)
        ):
            raise ValueError("Expected unique stack IDs")
        if (
            sizes.ndim != 2
            or sizes.shape[1] != len(edit)
            or sizes.dtype.kind not in "iu"
            or np.any((sizes < 0) | (sizes >= len(SIZES)))
        ):
            raise ValueError("Invalid section assignments")
        stack = np.array(edit)
        width = self.stacks.shape[1]
        bars = (stack[:, None] * width + np.arange(width)).ravel()
        areas = AREA[sizes]
        inv = self.length[bars] / (self.modulus * np.repeat(areas, width, axis=1))
        block = self.flexibility[np.ix_(bars, bars)]
        system = np.broadcast_to(block, (len(sizes), len(bars), len(bars))).copy()
        idx = np.arange(len(bars))
        system[:, idx, idx] += inv
        free = (
            self.applied_extension[:, bars][None]
            + (areas @ self.dead_extension[np.ix_(stack, bars)])[:, None]
        )
        axial = np.linalg.solve(system, free.transpose(0, 2, 1)).transpose(0, 2, 1)
        return axial, bars, areas

    def full(self, edit, sizes):
        """One revision, all loads. Columns match the direct Rust response vector."""
        axial, bars, areas = self.solve(edit, sizes)
        if len(areas) != 1:
            raise ValueError("Expected one revision")
        fields = (
            self.applied + areas @ self.dead[list(edit)] - axial[0] @ self.probes[bars]
        )
        cut = 3 * self.n + self.ne
        return np.concatenate([fields[:, :cut], axial[0], fields[:, cut:]], axis=1)

    def drift_vectors(self, fields):
        u = fields[:, : 3 * self.n].reshape(-1, self.n, 3)
        return (u[:, self.hi, :2] - u[:, self.lo, :2]) / self.heights[None, :, None]

    def verify(self, edit, sizes, *, return_fields=False):
        predicted = self.full(edit, sizes)
        measured, warnings = direct(self.row, edit, sizes, self.weights)
        d = 3 * self.n
        e = d + self.ne + len(edit) * self.stacks.shape[1]
        diff = abs(predicted - measured)
        np.testing.assert_allclose(
            predicted[:, :d], measured[:, :d], rtol=1e-7, atol=1e-11
        )
        np.testing.assert_allclose(
            predicted[:, d:], measured[:, d:], rtol=1e-7, atol=1e-6
        )
        audit = {
            "translation_m": float(diff[:, :d].max()),
            "axial_kN": float(diff[:, d:e].max()),
            "reaction_components": float(diff[:, e:].max()),
            "warnings": dict(warnings),
        }
        return (audit, measured) if return_fields else audit
