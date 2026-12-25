"""Planar pin-jointed research environment. Lengths in m, forces in kN, mass in kg."""

import json
import math
from dataclasses import asdict, dataclass
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "runs/arena"
REFERENCE = ROOT / "reference/arena"
TUBES = np.array(
    [
        (60.3, 3.2),
        (76.1, 4.0),
        (88.9, 4.0),
        (114.3, 4.0),
        (139.7, 5.0),
        (168.3, 6.3),
        (193.7, 8.0),
        (219.1, 10.0),
    ]
)
D, T = TUBES.T
AREA = np.pi * (D - T) * T * 1e-6
R2 = (D**2 + (D - 2 * T) ** 2) / 16
E = 200e6
RHO = 7850.0
G = 0.00981
FIXED = (0, 1)
LIFT = (3, 7)
PORTS = slice(2, 9)
NAMES = ("gravity", "left_uplift", "right_uplift", "half_roof", "lift")
LOSS = ("missing_gravity", "missing_uplift")


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2, allow_nan=False) + "\n")
    tmp.replace(path)


@dataclass(frozen=True)
class Brief:
    span: float = 30.0
    depth: float = 4.5
    gravity: float = 9.0
    uplift: float = 12.0
    travel_mm: float = 45.0
    stress_mpa: float = 160.0
    seat_zone: float = 1.25
    max_length: float = 9.5

    def __post_init__(self):
        if (
            not all(math.isfinite(x) for x in asdict(self).values())
            or not 22 <= self.span <= 38
            or not 3.2 <= self.depth <= 6
            or not 0 <= self.seat_zone <= 1.5
            or not 6.5 <= self.max_length <= 12
            or not 0 < self.stress_mpa <= 235
            or min(self.gravity, self.uplift, self.travel_mm) <= 0
        ):
            raise ValueError("Outside the synthetic benchmark envelope")

    def ports(self):
        return [(self.span * i / 6, self.depth) for i in range(7)]


@dataclass(frozen=True)
class Design:
    points: tuple
    # Sorted triples (smaller endpoint, larger endpoint, discrete section index).
    bars: tuple

    @classmethod
    def make(cls, points, bars):
        return cls(
            tuple((float(x), float(z)) for x, z in points),
            tuple(
                sorted(
                    (min(int(i), int(j)), max(int(i), int(j)), int(s))
                    for i, j, s in bars
                )
            ),
        )

    def validate(self, b):
        xy = np.asarray(self.points)
        if (
            not 9 <= len(xy) <= 32
            or not np.isfinite(xy).all()
            or not np.allclose(xy[PORTS], b.ports(), rtol=0, atol=1e-9)
        ):
            raise ValueError("Roof load points changed")
        if not (
            0 <= xy[0, 0] <= b.seat_zone
            and b.span - b.seat_zone <= xy[1, 0] <= b.span
            and xy[0, 1] == xy[1, 1] == 0
        ):
            raise ValueError("Bearing outside its seat")
        if (
            (xy < 0).any()
            or (xy[:, 0] > b.span + 1e-9).any()
            or (xy[:, 1] > b.depth).any()
        ):
            raise ValueError("Joint outside the envelope")
        if (
            np.linalg.norm(xy[:, None] - xy[None, :], axis=2) + np.eye(len(xy))
        ).min() < 0.45:
            raise ValueError("Coincident or crowded joints")
        if (
            not self.bars
            or len({(i, j) for i, j, _ in self.bars}) != len(self.bars)
            or any(
                not 0 <= i < j < len(xy) or not 0 <= s < len(AREA)
                for i, j, s in self.bars
            )
        ):
            raise ValueError("Invalid or duplicate member")
        if not np.all(allowed(b, xy, np.array(self.bars)[:, :2])):
            raise ValueError("Member outside length or joint clearance screen")


def allowed(b, xy, ends):
    # Crossing lines do not connect. Passing through an unrelated joint is excluded.
    i, j = ends.T
    delta = xy[j] - xy[i]
    l2 = np.sum(delta**2, axis=1)
    rel = xy[None, :, :] - xy[i, None, :]
    t = np.einsum("mnd,md->mn", rel, delta) / np.maximum(l2[:, None], 1e-12)
    d2 = np.sum((rel - delta[:, None, :] * t[:, :, None]) ** 2, axis=2)
    near = ((t > 1e-6) & (t < 1 - 1e-6) & (d2 < 0.08**2)).any(axis=1)
    return (l2 >= 0.45**2) & (l2 <= b.max_length**2) & ~near


def ground(b, points):
    xy = np.array(points)
    ends = np.array(np.triu_indices(len(xy), 1)).T
    return ends[allowed(b, xy, ends)]


def external(b, n):
    q = b.span / 6
    g = -b.gravity * q * np.array([0.5, 1, 1, 1, 1, 1, 0.5])
    u = b.uplift * q * np.array([0.5, 1, 1, 0.7, 0.4, 0.4, 0.2])
    f = np.zeros((7, n))
    f[:, PORTS] = [
        g,
        u,
        u[::-1],
        g * [1, 1, 1, 0.5, 0, 0, 0],
        np.zeros(7),
        g * 0.5,
        u * 0.5,
    ]
    return f


def free_dofs(n, seats):
    return np.delete(
        np.arange(2 * n), [2 * seats[0], 2 * seats[0] + 1, 2 * seats[1] + 1]
    )


def geometry(points, ends):
    xy = np.asarray(points)
    i, j = ends.T
    direction = xy[j] - xy[i]
    lengths = np.linalg.norm(direction, axis=1)
    incidence = np.eye(len(xy))[j] - np.eye(len(xy))[i]
    B = (incidence[:, :, None] * (direction / lengths[:, None])[:, None, :]).reshape(
        len(i), -1
    )
    return lengths, abs(incidence), B


def capacity(lengths, sizes):
    # Same axial curve, material and effective lengths as AI/shed/src/chs.rs.
    slender = lengths * 1000 / np.pi * np.sqrt(235 / (200000 * R2[sizes]))
    phi = 0.5 * (1 + 0.49 * (slender - 0.2) + slender**2)
    chi = np.where(
        slender <= 0.2, 1.0, 1 / (phi + np.sqrt(np.maximum(0.0, phi**2 - slender**2)))
    )
    return AREA[sizes] * 235000 * chi


@dataclass
class State:
    mass: float
    lengths: np.ndarray
    axial: np.ndarray
    disp: np.ndarray
    ratios: np.ndarray
    demand: np.ndarray
    peak: np.ndarray
    reserve: np.ndarray

    @property
    def worst(self):
        return float(self.peak.max())

    @property
    def clear(self):
        return self.worst <= 1.0

    def summary(self):
        m = len(self.lengths)
        i = int(self.peak.argmax())
        return {
            "kg": round(self.mass, 6),
            "members": m,
            "cases": len(self.peak),
            "worst_ratio": round(self.worst, 8),
            "clear": self.clear,
            "controlling": NAMES[i] if i < 5 else LOSS[(i - 5) // m],
            "removed": None if i < 5 else (i - 5) % m,
            "intact": round(float(self.peak[:3].max()), 8),
            "construction": round(float(self.peak[3:5].max()), 8),
            "damage": round(float(self.peak[5:].max()), 8),
        }


class Mechanism(ValueError):
    pass


def evaluate(b, d):
    d.validate(b)
    n, m = len(d.points), len(d.bars)
    edges = np.array(d.bars)
    sizes = edges[:, 2]
    lengths, ends, B = geometry(d.points, edges[:, :2])
    a = AREA[sizes]
    k = E * a / lengths
    masses = RHO * a * lengths
    f = external(b, n) - 0.5 * G * (masses @ ends)
    loads = np.zeros((7, 2 * n))
    loads[:, 1::2] = f
    K = B.T @ (k[:, None] * B)
    free = free_dofs(n, FIXED)
    A = K[np.ix_(free, free)]
    H = B[:, free]
    try:
        np.linalg.cholesky(A)
        inv = np.linalg.inv(A)
        lift = free_dofs(n, LIFT)
        lift_k = K[np.ix_(lift, lift)]
        np.linalg.cholesky(lift_k)
        uv = np.linalg.solve(lift_k, loads[4, lift])
    except np.linalg.LinAlgError as e:
        raise Mechanism("Unstable intact or lifting configuration") from e
    if np.linalg.norm(A @ inv - np.eye(len(free)), ord=np.inf) > 1e-7:
        raise Mechanism("Ill-conditioned stiffness")
    u = np.zeros((5 + 2 * m, 2 * n))
    u[:4, free] = loads[:4, free] @ inv
    u[4, lift] = uv
    # Sherman-Morrison downdate for every possible single member loss.
    v = H @ inv
    reserve = 1 - k * np.einsum("ij,ij->i", H, v)
    if not (reserve > 1e-7).all():
        raise Mechanism("Single-member loss creates a mechanism")
    returned = np.zeros((m, 2 * n))
    returned[:, 1::2] = 0.5 * G * masses[:, None] * ends
    for j in range(2):
        pre = (loads[5 + j] + returned)[:, free] @ inv
        change = k * np.einsum("ij,ij->i", pre, H) / reserve
        u[5 + j * m : 5 + (j + 1) * m, free] = pre + change[:, None] * v
    axial = (u @ B.T) * k
    for j in range(2):
        axial[5 + j * m + np.arange(m), np.arange(m)] = 0.0
    ratios = np.maximum(-axial / capacity(lengths, sizes), axial / (235000 * a))
    demand = np.maximum(ratios, abs(axial) / (b.stress_mpa * 1000 * a))
    peak = np.maximum(
        demand.max(axis=1), abs(u[:, 1::2]).max(axis=1) * 1000 / b.travel_mm
    )
    if not np.isfinite(peak).all():
        raise Mechanism("Nonfinite response")
    return State(float(masses.sum()), lengths, axial, u, ratios, demand, peak, reserve)
