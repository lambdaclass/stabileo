"""A short zero-sum game played on a variable graph of steel members.

The designer proposes a bundle of changes. The opponent exposes a missing
member and load direction. The repairer can reinforce the *design* before that
incident. Reward depends on the nominated incident plus intact and handling
checks. A separate verifier always examines every incident before acceptance.
"""

from dataclasses import dataclass

import numpy as np

from .edits import move
from .generate import conventional, generate, repair_sizes, resize
from .mechanics import AREA, RHO, Brief, Design, State, capacity, evaluate

DESIGN, ATTACK, REPAIR, END = range(4)


@dataclass
class Action:
    name: str
    proposal: Design
    case: int | None = None


@dataclass
class Position:
    role: int
    d: Design
    s: State
    case: int | None = None

    def visible(self):
        if self.role == DESIGN:
            return self.s.demand
        if self.case is None:
            return self.s.demand[:5]
        return self.s.demand[[0, 1, 2, 3, 4, self.case]]

    def peak(self):
        if self.role == DESIGN:
            return self.s.worst
        return float(
            max(
                self.s.peak[:5].max(),
                self.s.peak[self.case] if self.case is not None else 0,
            )
        )


def problem(seed, split="train"):
    # Split on whole briefs, including all rival play and sibling edits.
    rng = np.random.default_rng(seed)
    if split == "train":
        span = rng.uniform(24, 29)
    elif split == "validation":
        span = rng.uniform(29, 30)
    elif split == "test":
        span = rng.uniform(30, 33)
    else:
        raise ValueError(split)
    b = Brief(
        span=span,
        depth=rng.uniform(4.1, 5.1),
        gravity=rng.uniform(7, 10),
        uplift=rng.uniform(9, 13),
        travel_mm=rng.uniform(40, 55),
    )
    free = seed % 2 == 0
    draws = generate(b, seed, 1) if free else []
    if draws:
        d = draws[0][0]
        source = "free"
    else:
        d = conventional(b, 4)
        source = "fallback" if free else "regular"
    # Random, deliberately imperfect procurement. No expert move labels.
    sizes = np.array(d.bars)[:, 2]
    sizes = np.minimum(7, sizes + rng.choice([0, 0, 0, 1, 1, 2], len(sizes)))
    d, s = repair_sizes(b, resize(d, sizes))
    if not s.clear:
        d, s = repair_sizes(b, conventional(b, 5))
        source = "fallback"
    if not s.clear:
        raise ValueError("No screened starting design")
    return b, d, source


def proposed(b, d, s):
    """Finite action generator shared by learned policies and controls."""
    sizes = np.array(d.bars)[:, 2]
    smaller = np.maximum(sizes - 1, 0)
    saving = RHO * s.lengths * (AREA[sizes] - AREA[smaller])
    comp = capacity(s.lengths, smaller)
    limit = np.minimum(comp, AREA[smaller] * b.stress_mpa * 1000)
    projected = np.maximum(
        -s.axial.min(0) / limit, s.axial.max(0) / (AREA[smaller] * b.stress_mpa * 1000)
    )
    rank = np.argsort(
        -(saving / (1 + 8 * np.maximum(0, projected - 0.8))), kind="stable"
    )
    rank = rank[sizes[rank] > 0]
    for width in (1, 3, 6, 10, 15):
        trial = sizes.copy()
        trial[rank[:width]] -= 1
        yield Action(f"trim-{width}", resize(d, trial))
    heavy = np.argsort(-saving, kind="stable")
    for width in (3, 8):
        trial = sizes.copy()
        trial[heavy[:width]] = smaller[heavy[:width]]
        yield Action(f"heavy-{width}", resize(d, trial))
    trial = sizes.copy()
    trial[rank[:5]] = np.maximum(0, trial[rank[:5]] - 2)
    yield Action("double", resize(d, trial))
    for support in (0, 1):
        delta = 0.65 if support == 0 else -0.65
        m = move(b, d, support, [delta, 0])
        trial = sizes.copy()
        trial[rank[:6]] -= 1
        yield Action(f"seat-{support}", resize(m, trial))
    if len(d.points) > 9:
        i = max(range(9, len(d.points)), key=lambda k: d.points[k][1])
        m = move(b, d, i, [0.3, -0.4])
        trial = sizes.copy()
        trial[rank[:6]] -= 1
        yield Action("lower", resize(m, trial))


def attacks(p):
    # Only intact loads, geometry and redundancy are available to this player.
    m = len(p.d.bars)
    for direction in range(2):
        force = abs(p.s.axial[direction])
        score = force / np.sqrt(np.maximum(1e-7, p.s.reserve))
        order = np.argsort(-score, kind="stable")
        for i in (0, 1, 2, 3, m // 3, m // 2):
            k = int(order[i])
            yield Action(f"loss-{direction}-{k}", p.d, 5 + direction * m + k)


def repairs(p):
    d, s = p.d, p.s
    sizes = np.array(d.bars)[:, 2]
    yield Action("accept", d, p.case)
    demand = p.visible().max(0)
    order = np.argsort(-demand, kind="stable")
    active = np.array([0, 1, 2, 3, 4, p.case])
    worst = active[np.argmax(s.peak[active])]
    energy = s.lengths * s.axial[worst] ** 2 / AREA[sizes]
    for kind, by in [("stress", order), ("energy", np.argsort(-energy, kind="stable"))]:
        for count in (1, 2, 4):
            trial = sizes.copy()
            trial[by[:count]] += 1
            yield Action(f"{kind}-{count}", resize(d, np.minimum(7, trial)), p.case)
    trial = sizes.copy()
    trial[demand > 1] += 1
    yield Action("violations", resize(d, np.minimum(7, trial)), p.case)
    trial = sizes.copy()
    trial[order[:2]] += 2
    yield Action("double-2", resize(d, np.minimum(7, trial)), p.case)


def mass(d):
    edges = np.array(d.bars)
    xy = np.array(d.points)
    lengths = np.linalg.norm(xy[edges[:, 0]] - xy[edges[:, 1]], axis=1)
    return float(RHO * (AREA[edges[:, 2]] @ lengths))


def score(start, kg, peak):
    # One bounded payoff in the designer's coordinates. Any violation is
    # worse than holding a feasible incumbent.
    if peak > 1:
        return -min(1.0, 0.35 + 2 * (peak - 1))
    return float(np.clip(5 * (1 - kg / start), -0.34, 1))


class Game:
    def __init__(self, b, d):
        self.b = b
        self.cache = {d: evaluate(b, d)}
        self.root = Position(DESIGN, d, self.cache[d])
        if not self.root.s.clear:
            raise ValueError("Unscreened root")
        self.calls = 0

    def moves(self, p):
        if p.role == END:
            return []
        items = (proposed(self.b, p.d, p.s), attacks(p), repairs(p))[p.role]
        seen = set()
        result = []
        for a in items:
            key = (a.proposal, a.case)
            if key not in seen and (p.role != DESIGN or a.proposal != p.d):
                seen.add(key)
                result.append(a)
        return result

    def play(self, p, a):
        d = a.proposal
        if d not in self.cache:
            self.calls += 1
            try:
                self.cache[d] = evaluate(self.b, d)
            except ValueError:
                self.cache[d] = None
        if self.cache[d] is None:
            return None
        return Position(p.role + 1, d, self.cache[d], a.case)

    def value(self, p):
        if p is None:
            return -1.0
        return score(self.root.s.mass, p.s.mass, p.peak())

    def verified(self, p):
        return (
            p is not None
            and p.role == END
            and p.s.clear
            and p.s.mass < self.root.s.mass
        )
