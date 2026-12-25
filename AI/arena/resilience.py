"""All single losses on paired pin-jointed 3D structures, with gravity redistribution."""

from dataclasses import dataclass

import numpy as np

from .mechanics import AREA, RHO, E, G, Mechanism, capacity
from .pair import LOADS, assemble


@dataclass
class Result:
    kg: float
    reserve: np.ndarray
    axial: np.ndarray
    u: np.ndarray
    ratios: np.ndarray
    peaks: np.ndarray

    @property
    def worst(self):
        return float(self.peaks.max())

    @property
    def clear(self):
        return self.worst <= 1

    def summary(self):
        case = int(self.peaks.argmax())
        m = len(self.reserve)
        return {
            "kg": self.kg,
            "worst": self.worst,
            "intact": float(self.peaks[:4].max()),
            "controlling": LOADS[case if case < 4 else (case - 4) // m],
            "loss": None if case < 4 else (case - 4) % m,
            "governing_member": int(self.ratios[case].argmax())
            if self.ratios[case].max() == self.worst
            else None,
            "cases": len(self.peaks),
            "clear": self.clear,
        }


class Pair:
    def __init__(self, b, d, pattern="cross", brace=2):
        self.b = b
        self.d = d
        self.pattern = pattern
        self.chord_count = len(d.bars)
        self.template, _ = assemble(b, d, 0, brace, pattern)
        m = self.template
        coords = np.array([[p[k] for k in "xyz"] for p in m["nodes"].values()])
        self.n = len(coords)
        self.ids = np.array(
            [[e["nodeI"] - 1, e["nodeJ"] - 1] for e in m["elements"].values()]
        )
        self.sizes = np.array([e["sectionId"] - 1 for e in m["elements"].values()])
        self.m = len(self.sizes)
        i, j = self.ids.T
        delta = coords[j] - coords[i]
        self.lengths = np.linalg.norm(delta, axis=1)
        incidence = np.eye(self.n)[j] - np.eye(self.n)[i]
        compatibility = (
            incidence[:, :, None] * (delta / self.lengths[:, None])[:, None, :]
        )
        self.ends = abs(incidence)
        self.free = np.flatnonzero(
            [not p[a] for p in m["supports"].values() for a in ("rx", "ry", "rz")]
        )
        self.H = compatibility.reshape(self.m, -1)[:, self.free]
        # Recover the external loads once. Every section edit recomputes gravity.
        self.external = []
        gravity = self.gravity(self.sizes)
        for case in range(len(LOADS)):
            model, _ = assemble(b, d, case, brace, pattern)
            f = np.array(
                [[p["data"][k] for k in ("fx", "fy", "fz")] for p in model["loads"]]
            )
            f[:, 2] += gravity.sum(0)
            self.external.append(f)
        self.external = np.array(self.external)

    def gravity(self, sizes):
        masses = RHO * AREA[sizes] * self.lengths
        return self.ends * (G * 0.5 * masses[:, None])

    def stiffness(self, sizes):
        k = E * AREA[sizes] / self.lengths
        K = self.H.T @ (k[:, None] * self.H)
        try:
            np.linalg.cholesky(K)
            inv = np.linalg.inv(K)
        except np.linalg.LinAlgError as err:
            raise Mechanism("3D mechanism") from err
        if np.linalg.norm(K @ inv - np.eye(len(K)), ord=np.inf) > 1e-7:
            raise Mechanism("3D ill-conditioned")
        v = self.H @ inv
        reserve = 1 - k * np.einsum("ij,ij->i", self.H, v)
        return k, inv, v, reserve

    def mechanisms(self):
        return np.flatnonzero(self.stiffness(self.sizes)[-1] < 1e-7).tolist()

    def evaluate(self, sizes):
        if sizes.shape != self.sizes.shape or np.any(
            (sizes < 0) | (sizes >= len(AREA))
        ):
            raise ValueError("Unknown 3D section")
        k, inv, v, reserve = self.stiffness(sizes)
        if reserve.min() < 1e-7:
            raise Mechanism("3D single loss")
        n, m = self.n, self.m
        loads = np.empty((4 + 4 * m, n, 3))
        loads[:4] = self.external
        loads[4:] = np.repeat(self.external * 0.5, m, axis=0)
        weight = self.gravity(sizes)
        loads[:, :, 2] -= weight.sum(0)
        loads[4:, :, 2] += np.tile(weight, (4, 1))
        u = np.zeros_like(loads).reshape(len(loads), -1)
        motion = loads.reshape(len(loads), -1)[:, self.free] @ inv
        lost = motion[4:].reshape(4, m, -1)
        change = k * np.einsum("qmi,mi->qm", lost, self.H) / reserve
        motion[4:] += (change[:, :, None] * v).reshape(4 * m, -1)
        u[:, self.free] = motion
        u = u.reshape(-1, n, 3)
        axial = (motion @ self.H.T) * k
        axial[4 + np.arange(4 * m), np.tile(np.arange(m), 4)] = 0
        ratio = np.maximum(
            -axial / capacity(self.lengths, sizes),
            abs(axial) / (self.b.stress_mpa * 1000 * AREA[sizes]),
        )
        peaks = np.maximum(
            ratio.max(1), abs(u[:, :, 1:]).max((1, 2)) * 1000 / self.b.travel_mm
        )
        if not np.isfinite(peaks).all():
            raise Mechanism("Nonfinite response")
        return Result(
            float(RHO * self.lengths @ AREA[sizes]), reserve, axial, u, ratio, peaks
        )

    def model(self, sizes, index):
        if not 0 <= index < 4 + 4 * self.m:
            raise ValueError("Unknown incident")
        case, damaged = divmod(index - 4, self.m) if index >= 4 else (index, None)
        keep = np.arange(self.m) != damaged
        # Construct loads directly from retained mass. Retain the original ids.
        f = self.external[case].copy() * (1 if damaged is None else 0.5)
        f[:, 2] -= self.gravity(sizes)[keep].sum(0)
        elements = {
            i: {**e, "sectionId": int(sizes[i - 1]) + 1}
            for i, e in self.template["elements"].items()
            if keep[i - 1]
        }
        loads = [
            {
                "type": "nodal",
                "data": {
                    "nodeId": idx,
                    "fx": x,
                    "fy": y,
                    "fz": z,
                    "mx": 0.0,
                    "my": 0.0,
                    "mz": 0.0,
                },
            }
            for idx, (x, y, z) in enumerate(f, 1)
        ]
        return {**self.template, "loads": loads, "elements": elements}


def reinforce(pair, sizes, steps=16):
    sizes = sizes.copy()
    base = pair.chord_count
    for _ in range(steps):
        s = pair.evaluate(sizes)
        if s.clear:
            return sizes, s
        demand = s.ratios.max(0)
        targets = np.flatnonzero((demand > 1) & (sizes < 7))
        if not len(targets):
            energy = pair.lengths * s.axial[s.peaks.argmax()] ** 2 / AREA[sizes]
            active = np.flatnonzero(sizes < 7)
            if not len(active):
                break
            targets = active[np.argsort(-energy[active])[:4]]
        sizes[targets] += 1
        same = np.maximum(sizes[:base], sizes[base : 2 * base])
        sizes[:base] = same
        sizes[base : 2 * base] = same
    return sizes, pair.evaluate(sizes)
