"""Zoned roof states, exact responses and forecasts frozen at a solved anchor."""

from dataclasses import dataclass

import numpy as np
from catalogue import STRESS, TRAVEL
from open_truss import assemble
from scipy.linalg import cho_factor, cho_solve, eigh
from tubes import AREA, resistance
from zoned import zones

# Eight truss zones, then struts, chord-plane braces and end frames.
GROUPS = 11
LOW = np.array([2] * 8 + [0] * 3)
HIGH = np.array([5] * 8 + [3] * 3)
METRICS = ("axial", "travel", "buckling")


class Roof:
    """Fixed geometry and applied loads for one web. Only group sizes vary."""

    def __init__(self, b, genome):
        self.xyz, bars, fixed, loads, _ = assemble(b, genome)
        self.ends = bars[:, :2]
        a, z = self.ends.T
        delta = self.xyz[z] - self.xyz[a]
        self.length = np.linalg.norm(delta, axis=1)
        half = len(self.xyz) // 2
        group = zones(b, (self.xyz, bars, fixed, loads, 0.0))
        cross = group < 0
        strut = z - a == half
        frame = cross & ~strut & np.isclose(self.xyz[a, 0], self.xyz[z, 0])
        self.group = np.where(~cross, group, np.where(strut, 8, np.where(frame, 10, 9)))
        self.base = np.array([bars[self.group == g, 2][0] for g in range(GROUPS)])
        self.grip = np.where(cross, b.get("grip", 1.0), 1.0)
        self.stiff = 200 / self.length * self.grip
        self.fixed = fixed
        self.free = np.delete(np.arange(self.xyz.size), fixed)
        incidence = np.eye(len(self.xyz))[z] - np.eye(len(self.xyz))[a]
        self.incidence = incidence
        self.B = (
            incidence[:, :, None] * (delta / self.length[:, None])[:, None, :]
        ).reshape(len(a), -1)[:, self.free]
        self.metres = np.bincount(self.group, self.length, GROUPS)
        # Half of each bar's length goes to each end, resolved by size group.
        self.dead = np.zeros((GROUPS, len(self.xyz)))
        for end in (a, z):
            np.add.at(self.dead, (self.group, end), self.length / 2)
        self.applied = loads.copy()
        self.applied[:, :, 2] += self.weight(self.base)
        self.slab = resistance(self.length[:, None], np.arange(6)[None, :])

    def mass(self, sizes):
        return AREA[np.asarray(sizes)] @ self.metres * 7850e-6

    def weight(self, sizes):
        return AREA[np.asarray(sizes)] @ self.dead * 7850e-6 * 0.00981

    def loads(self, sizes):
        f = self.applied.copy()
        f[:, :, 2] -= self.weight(sizes)
        return f.reshape(len(f), -1)[:, self.free].T

    def model(self, sizes):
        """The equivalent open truss model for an independent solver."""
        bars = np.column_stack([self.ends, np.asarray(sizes)[self.group]])
        loads = self.applied.copy()
        loads[:, :, 2] -= self.weight(sizes)
        return self.xyz, bars, self.fixed, loads, float(self.mass(sizes))

    def geometric(self, axial):
        """Negative transverse geometric stiffness for one load case."""
        q = axial / self.length
        lap = self.incidence.T @ (q[:, None] * self.incidence)
        full = np.kron(lap, np.eye(3))[np.ix_(self.free, self.free)]
        return self.B.T @ (q[:, None] * self.B) - full


@dataclass
class Solved:
    sizes: tuple
    kg: float
    axial: np.ndarray
    u: np.ndarray
    factor: tuple
    modes: np.ndarray
    demand: np.ndarray
    peak: np.ndarray

    @property
    def passed(self):
        return bool(self.peak.max() <= 1 and self.peak[2] < 1)


def member_demand(roof, axial, section):
    return np.maximum(
        -axial / roof.slab[np.arange(len(section)), section][:, None],
        abs(axial) * 1000 / (AREA[section][:, None] * STRESS),
    )


def solve_state(roof, sizes, modes=1):
    """Full screen. One call is one charged verification."""
    section = np.asarray(sizes)[roof.group]
    k = roof.stiff * AREA[section]
    K = roof.B.T @ (k[:, None] * roof.B)
    f = roof.loads(sizes)
    factor = cho_factor(K)
    u = cho_solve(factor, f)
    axial = k[:, None] * (roof.B @ u)
    if np.max(abs(roof.B.T @ axial - f)) > 1e-6:
        raise ValueError("Equilibrium residual")
    demand = member_demand(roof, axial, section).max(0)
    travel = abs(u).max(0) * 1000 / TRAVEL
    inverse = np.zeros(len(demand))
    shapes = np.zeros((len(demand), len(K), modes))
    for j, force in enumerate(axial.T):
        w, v = eigh(
            roof.geometric(force), K, subset_by_index=[len(K) - modes, len(K) - 1]
        )
        inverse[j] = w[-1]
        shapes[j] = v
    per_case = np.stack([demand, travel, inverse])
    return Solved(
        tuple(int(s) for s in sizes),
        float(roof.mass(sizes)),
        axial,
        u,
        factor,
        shapes,
        per_case,
        per_case.max(1),
    )


class Frozen:
    """Vectorized forecasts holding the anchor's member forces and buckling modes."""

    def __init__(self, roof, solved):
        self.roof, self.solved = roof, solved
        section = np.asarray(solved.sizes)[roof.group]
        k = roof.stiff * AREA[section]
        ids = np.arange(len(section))
        # Worst member demand per case, group and available section.
        table = np.stack(
            [member_demand(roof, solved.axial, np.full(len(ids), s)) for s in range(6)]
        )
        self.member = np.stack(
            [table[:, roof.group == g].max(1) for g in range(GROUPS)]
        )
        # Displacement contribution of each group at its anchor size.
        influence = cho_solve(solved.factor, roof.B.T * k)
        stretch = solved.axial / k[:, None]
        self.parts = np.stack(
            [
                influence[:, roof.group == g] @ stretch[roof.group == g]
                for g in range(GROUPS)
            ]
        )
        self.area = AREA[np.asarray(solved.sizes)]
        # Mode-shape strain energy per group. Its sum is one after normalization.
        strain = np.einsum("md,cdk->cmk", roof.B, solved.modes)
        self.energy = np.stack(
            [
                np.einsum(
                    "m,cmi,cmj->cij",
                    k[roof.group == g],
                    strain[:, roof.group == g],
                    strain[:, roof.group == g],
                )
                for g in range(GROUPS)
            ]
        )
        self.work = np.stack(
            [
                m.T @ roof.geometric(n) @ m
                for n, m in zip(solved.axial.T, solved.modes, strict=True)
            ]
        )

    def __call__(self, sizes):
        """Return candidate by metric by load-case forecasts."""
        sizes = np.atleast_2d(sizes)
        axial = self.member[np.arange(GROUPS), sizes].max(1)
        ratio = self.area / AREA[sizes]
        u = np.einsum("ng,gdc->ndc", ratio, self.parts, optimize=True)
        travel = abs(u).max(1) * 1000 / TRAVEL
        if self.energy.shape[-1] == 1:
            elastic = np.einsum("ng,gc->nc", 1 / ratio, self.energy[..., 0, 0])
            inverse = self.work[:, 0, 0] / elastic
        else:
            elastic = np.einsum("ng,gcij->ncij", 1 / ratio, self.energy, optimize=True)
            chol = np.linalg.cholesky(elastic)
            half = np.linalg.solve(chol, np.broadcast_to(self.work, elastic.shape))
            inner = np.linalg.solve(chol, half.swapaxes(-1, -2))
            inverse = np.linalg.eigvalsh(inner)[..., -1]
        return np.stack([axial, travel, inverse], 1)


class Reduced:
    """Galerkin reanalysis in the anchor response and its group sensitivities."""

    def __init__(self, roof, solved):
        self.roof = roof
        section = np.asarray(solved.sizes)[roof.group]
        k = roof.stiff * AREA[section]
        self.area = AREA[np.asarray(solved.sizes)]
        influence = cho_solve(solved.factor, roof.B.T * k)
        strain = roof.B @ solved.u
        self.cases = []
        members = [roof.group == g for g in range(GROUPS)]
        for c in range(strain.shape[1]):
            basis = np.stack(
                [solved.u[:, c]] + [influence[:, m] @ strain[m, c] for m in members], 1
            )
            basis = np.linalg.qr(basis)[0]
            e = roof.B @ basis
            stiff = np.stack([e[m].T @ (k[m, None] * e[m]) for m in members])
            gravity = np.zeros((GROUPS, len(roof.xyz), 3))
            gravity[:, :, 2] = -roof.dead * 7850e-6 * 0.00981
            dead = gravity.reshape(GROUPS, -1)[:, roof.free] @ basis
            base = roof.applied[c].ravel()[roof.free] @ basis
            phi = solved.modes[c]
            lead = roof.B @ phi[:, -1]
            drift = np.stack([influence[:, m] @ lead[m] for m in members], 1)
            phi = np.linalg.qr(np.column_stack([phi, drift]))[0]
            shape = roof.B @ phi
            elastic = np.stack([shape[m].T @ (k[m, None] * shape[m]) for m in members])
            nodes = np.zeros((roof.xyz.size, phi.shape[1]))
            nodes[roof.free] = phi
            sway = np.einsum(
                "mn,ndp->mdp",
                roof.incidence,
                nodes.reshape(-1, 3, phi.shape[1]),
            )
            across = np.einsum("mdp,mdq->mpq", sway, sway) - np.einsum(
                "mp,mq->mpq", shape, shape
            )
            geometric = -across / roof.length[:, None, None]
            self.cases.append(
                (basis, e * k[:, None], stiff, dead, base, elastic, geometric)
            )

    def __call__(self, sizes):
        sizes = np.atleast_2d(sizes)
        roof = self.roof
        ratio = AREA[sizes] / self.area
        section = sizes[:, roof.group]
        squash = AREA[section] * STRESS / 1000
        crush = roof.slab[np.arange(section.shape[1]), section]
        out = np.empty((len(sizes), 3, len(self.cases)))
        for c, case in enumerate(self.cases):
            basis, force, stiff, dead, base, elastic, geometric = case
            K = np.tensordot(ratio, stiff, 1)
            f = base + AREA[sizes] @ dead
            a = np.linalg.solve(K, f[..., None])[..., 0]
            axial = (a @ force.T) * ratio[:, roof.group]
            out[:, 0, c] = np.maximum(-axial / crush, abs(axial) / squash).max(1)
            out[:, 1, c] = abs(a @ basis.T).max(1) * 1000 / TRAVEL
            E = np.tensordot(ratio, elastic, 1)
            G = np.tensordot(axial, geometric, 1)
            chol = np.linalg.cholesky(E)
            half = np.linalg.solve(chol, G)
            inner = np.linalg.solve(chol, half.swapaxes(-1, -2))
            out[:, 2, c] = np.linalg.eigvalsh(inner)[..., -1]
        return out
