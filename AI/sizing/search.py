"""Finite catalogue search on generated frames. Research screens only."""

import itertools
import random
from dataclasses import dataclass

import numpy as np
from influence import AREA, DENSITY, INERTIA, REFERENCE, SIZES, world

TERMINAL = world.TERMINAL

STRESS_MPA = 120.0
EULER_RATIO = 0.5
DRIFT_ATOL = 1e-11
FORCE_ATOL = 1e-6
CHOICES = np.array(list(itertools.product(range(len(SIZES)), repeat=4)))


def scenario(index, tall=False):
    row = world.building(index, (3, 3), 4) if tall else world.building(index)
    rng = random.Random(f"sizing/{index}")
    angle = rng.uniform(0, 360)
    cases = [
        [
            (angle + shift) % 360,
            rng.uniform(15, 40),
            rng.uniform(-1.5, 1.5),
            rng.uniform(-1.5, 1.5),
        ]
        for shift in (0, 90, 225)
    ]
    return row, cases, [world.case_weights(*case) for case in cases]


def brace_checks(table, axial, bars, sizes):
    sections = np.repeat(sizes, table.stacks.shape[1], axis=1)
    pcr = np.pi**2 * table.modulus * INERTIA[sections] / table.length[bars] ** 2
    stress = np.max(abs(axial) * 0.001 / AREA[sections][:, None], axis=(1, 2))
    ratio = np.max(np.maximum(-axial, 0) / pcr[:, None], axis=(1, 2))
    return stress, ratio


@dataclass
class Catalogue:
    edits: np.ndarray
    sizes: np.ndarray
    mass: np.ndarray
    drift: np.ndarray
    compression: np.ndarray
    stress: np.ndarray
    ratio: np.ndarray

    def __post_init__(self):
        if not all(np.isfinite(field).all() for field in vars(self).values()):
            raise ValueError("Nonfinite candidate response")
        self.screened = (self.stress <= STRESS_MPA) & (self.ratio <= EULER_RATIO)
        self.peak = self.drift.max(axis=1)
        self.uniform = (self.sizes == self.sizes[:, :1]).all(axis=1)
        self.reference = (self.sizes == REFERENCE).all(axis=1)
        # Mass rounded to milligrams to resolve permutation ties reproducibly.
        self.order = np.lexsort((self.peak, self.mass.round(6)))

    def original(self):
        ids = np.flatnonzero(self.screened & self.reference)
        return int(ids[self.peak[ids].argmin()]) if len(ids) else None

    def limits(self, ref):
        peak = self.screened & (self.peak <= self.peak[ref] + DRIFT_ATOL)
        each = peak & (self.drift <= self.drift[ref] + DRIFT_ATOL).all(axis=1)
        strict = each & (self.compression <= self.compression[ref] + FORCE_ATOL).all(
            axis=1
        )
        return {"peak": peak, "case": each, "strict": strict}

    def best(self, valid):
        ids = self.order[valid[self.order]]
        return int(ids[0]) if len(ids) else None

    def choice(self, i):
        return tuple(self.edits[i].tolist()), self.sizes[i].tolist()

    def record(self, i):
        edit, sizes = self.choice(i)
        return {
            "edit": edit,
            "sizes": sizes,
            "kg": float(self.mass[i]),
            "drift": self.drift[i].tolist(),
            "compression_kN": self.compression[i].tolist(),
            "stress_MPa": float(self.stress[i]),
            "euler": float(self.ratio[i]),
        }


def enumerate_designs(table, choices=CHOICES, edits=TERMINAL, *, count=None):
    """Recover only the channels used for screening, one topology at a time."""
    count = len(table.weights) if count is None else count
    if not 1 <= count <= len(table.weights):
        raise ValueError("Missing design loads")

    def channels(fields):
        return np.concatenate(
            (
                table.drift_vectors(fields).reshape(len(fields), -1),
                fields[:, 3 * table.n + table.columns],
            ),
            axis=1,
        )

    applied, dead, probes = map(
        channels, (table.applied[:count], table.dead, table.probes)
    )
    batches = []
    for edit in edits:
        axial, bars, areas = table.solve(edit, choices)
        axial = axial[:, :count]
        mass = DENSITY * (areas @ table.stack_lengths[list(edit)])
        fields = (
            applied[None] + (areas @ dead[list(edit)])[:, None] - axial @ probes[bars]
        )
        split = len(table.columns) * 2
        shift = fields[:, :, :split].reshape(len(choices), count, -1, 2)
        drift = np.sqrt(np.square(shift).sum(axis=3).max(axis=2))
        compression = np.maximum(0, -fields[:, :, split:].min(axis=2))
        stress, ratio = brace_checks(table, axial, bars, choices)
        batches.append((mass, drift, compression, stress, ratio))
    return Catalogue(
        np.repeat(edits, len(choices), axis=0),
        np.tile(choices, (len(edits), 1)),
        *(np.concatenate(col) for col in zip(*batches)),
    )
