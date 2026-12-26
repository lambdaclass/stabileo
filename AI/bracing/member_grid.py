"""Candidate frame members on a complete, axis-aligned lattice."""

from dataclasses import dataclass
from functools import cached_property
from itertools import product

import numpy as np


@dataclass(frozen=True, order=True)
class Slot:
    """Axis, upper story (one based), and lower plan coordinates (zero based)."""

    axis: int
    story: int
    x: int
    y: int

    @property
    def kind(self):
        return "column" if self.axis == 2 else "beam"

    @property
    def ends(self):
        a, z, x, y = self.axis, self.story, self.x, self.y
        return (x, y, z - int(a == 2)), (x + int(a == 0), y + int(a == 1), z)

    def at(self, story):
        return Slot(self.axis, story, self.x, self.y)


class Grid:
    """Map member endpoints to geometric slots without exposing element IDs."""

    def __init__(self, model):
        nodes = list(model["nodes"].values())
        xyz = [tuple(float(p[k]) for k in "xyz") for p in nodes]
        self.axes = [sorted(set(dim)) for dim in zip(*xyz, strict=True)]
        if len(self.axes) != 3 or not np.isfinite(xyz).all():
            raise ValueError("Expected finite XYZ coordinates")
        nx, ny, nz = self.shape = [len(v) - 1 for v in self.axes]
        if not (2 <= nx <= 6 and 2 <= ny <= 6 and 3 <= nz <= 8):
            raise ValueError("Expected 2–6 bays on each axis and 3–8 stories")
        self.node_ids = [p["id"] for p in nodes]
        if (
            len(set(self.node_ids)) != len(nodes)
            or len(set(xyz)) != len(nodes)
            or len(nodes) != (nx + 1) * (ny + 1) * (nz + 1)
        ):
            raise ValueError("Expected a complete grid of unique joints")
        indices = [{v: i for i, v in enumerate(dim)} for dim in self.axes]
        self.ids = {
            tuple(idx[v] for idx, v in zip(indices, p, strict=True)): key
            for p, key in zip(xyz, self.node_ids, strict=True)
        }
        self.coords = {v: k for k, v in self.ids.items()}
        self.present = {}
        self.braces = []
        for e in model["elements"].values():
            if e["nodeI"] not in self.coords or e["nodeJ"] not in self.coords:
                raise ValueError("Unknown member endpoint")
            a, b = self.coords[e["nodeI"]], self.coords[e["nodeJ"]]
            delta = [abs(i - j) for i, j in zip(a, b, strict=True)]
            if e["type"] == "truss" and delta[2] == 1 and sum(delta) == 2:
                self.braces.append((a, b))
                continue
            if e["type"] != "frame" or sum(delta) != 1 or max(a[2], b[2]) == 0:
                raise ValueError(
                    "Only adjacent beams, columns and one-panel trusses are supported"
                )
            slot = Slot(
                delta.index(1), max(a[2], b[2]), min(a[0], b[0]), min(a[1], b[1])
            )
            if slot in self.present:
                raise ValueError("Duplicate frame member")
            self.present[slot] = e

    @cached_property
    def slots(self):
        nx, ny, nz = self.shape
        return tuple(
            Slot(a, s, x, y)
            for a in range(3)
            for s, x, y in product(
                range(1, nz + 1), range(nx + 1 - (a == 0)), range(ny + 1 - (a == 1))
            )
        )

    @property
    def missing(self):
        return [s for s in self.slots if s not in self.present]

    def endpoints(self, slot):
        return tuple(self.ids[p] for p in slot.ends)
