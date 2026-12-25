"""Reuse a failing incident across alternatives via exact low-rank section updates."""

from dataclasses import dataclass

import numpy as np

from .audit import reverse
from .mechanics import (
    AREA,
    FIXED,
    LIFT,
    RHO,
    Design,
    E,
    G,
    capacity,
    external,
    free_dofs,
    geometry,
)


@dataclass
class Incident:
    lengths: np.ndarray
    ends: np.ndarray
    H: np.ndarray
    free: np.ndarray
    loads: np.ndarray
    loss: int | None
    columns: np.ndarray

    def check(self, b, original, targets):
        """One incident and up to four edited bars per candidate, including weight."""
        source = original[self.columns]
        sizes = targets[:, self.columns]
        changed = source != sizes
        n = len(sizes)
        width = int(changed.sum(1).max(initial=0))
        if width > 4:
            raise ValueError("At most four changed bars")
        # Padding columns have zero stiffness change, including a changed lost bar.
        rows, bars = np.nonzero(changed)
        ids = np.zeros((n, width), int)
        column = np.arange(len(rows)) - np.repeat(
            changed.sum(1).cumsum() - changed.sum(1), changed.sum(1)
        )
        ids[rows, column] = bars
        areas = AREA[sizes]
        k = E * areas / self.lengths
        initial = E * AREA[source] / self.lengths
        if self.loss is not None:
            k[:, self.loss] = 0
            areas[:, self.loss] = 0
            initial[self.loss] = 0
        K = self.H.T @ (initial[:, None] * self.H)
        inverse = np.linalg.inv(K)
        if np.linalg.norm(K @ inverse - np.eye(len(K)), ord=np.inf) > 1e-7:
            raise ValueError("Ill-conditioned incident")
        forces = np.broadcast_to(self.loads, (n, *self.loads.shape)).copy()
        forces[:, :, -1] -= (0.5 * G * RHO * self.lengths * areas) @ self.ends
        rhs = forces.reshape(n, -1)[:, self.free]
        u = rhs @ inverse
        if width:
            delta = np.zeros_like(ids, dtype=float)
            delta[rows, column] = k[rows, bars] - initial[bars]
            # Solve for elongations on the edited rows. No inverse of delta
            # is needed, even when an edited member is absent in this incident.
            influence = self.H @ inverse
            overlap = influence @ self.H.T
            matrix = (
                np.eye(width)
                + overlap[ids[:, :, None], ids[:, None, :]] * delta[:, None, :]
            )
            before = np.einsum("nji,ni->nj", self.H[ids], u)
            strains = np.linalg.solve(matrix, before[:, :, None])[:, :, 0]
            u -= np.einsum("nj,nji->ni", delta * strains, influence[ids])
        axial = (u @ self.H.T) * k
        residual = abs(axial @ self.H - rhs).max(1)
        motion = (
            abs(u[:, self.free % self.loads.shape[1] != 0]).max(1) * 1000 / b.travel_mm
        )
        stress = abs(axial) / (b.stress_mpa * 1000 * AREA[sizes])
        ratio = np.maximum(
            motion, np.maximum(stress, -axial / capacity(self.lengths, sizes)).max(1)
        )
        # An uncertain solve cannot eliminate a candidate.
        return np.where((residual <= 1e-7) & np.isfinite(ratio), ratio, 0.0)


def assemble(p, side, index):
    """The same incident numbering as the full planar and spatial envelopes."""
    if side == "spatial":
        if not 0 <= index < 4 + 4 * p.m:
            raise ValueError("Unknown spatial case")
        j, loss = (index, None) if index < 4 else divmod(index - 4, p.m)
        loads = p.external[j] * (1 if loss is None else 0.5)
        return Incident(p.lengths, p.ends, p.H, p.free, loads, loss, np.arange(p.m))
    m = p.chord_count
    if side not in ("forward", "reverse") or not 0 <= index < 5 + 2 * m:
        raise ValueError("Unknown planar case")
    # Use the tube column to carry the original member index through reflection.
    d = Design.make(p.d.points, [(i, j, k) for k, (i, j, _) in enumerate(p.d.bars)])
    if side == "reverse":
        d = reverse(p.b, d)
    edges = np.array(d.bars)
    lengths, ends, B = geometry(d.points, edges[:, :2])
    free = free_dofs(len(d.points), LIFT if index == 4 else FIXED)
    loads = np.zeros((len(d.points), 2))
    j, loss = (index, None) if index < 5 else divmod(index - 5, m)
    loads[:, 1] = external(p.b, len(d.points))[j if loss is None else 5 + j]
    return Incident(lengths, ends, B[:, free], free, loads, loss, edges[:, 2])


def envelope(p, x):
    from .mechanics import evaluate
    from .robust import design

    d = design(p, x)
    values = {
        "spatial": p.evaluate(x).peaks,
        "forward": evaluate(p.b, d).peak,
        "reverse": evaluate(p.b, reverse(p.b, d)).peak,
    }
    return values


def eliminate(p, base, targets):
    """Return the earliest static pass in caller order and a rejection ledger."""
    alive = np.arange(len(targets))
    failures = []
    while len(alive):
        i = int(alive[0])
        responses = envelope(p, targets[i])
        side = max(responses, key=lambda k: responses[k].max())
        case = int(responses[side].argmax())
        peak = float(responses[side][case])
        if peak <= 1:
            return i, failures
        bad = assemble(p, side, case).check(p.b, base, targets[alive]) > 1 + 1e-7
        bad[0] = True  # The complete envelope independently rejected this proposal.
        failures.append(
            {
                "side": side,
                "case": case,
                "trigger": i,
                "peak": peak,
                "checked": len(alive),
                "rejected": alive[bad].tolist(),
            }
        )
        alive = alive[~bad]
    return None, failures
