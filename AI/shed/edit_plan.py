"""Budgeted multi-edit planning from any forecaster anchored at a solved state."""

import numpy as np
from design_tree import search
from edit_state import GROUPS, HIGH, LOW, Roof, solve_state
from strategy_portfolio import prepare

BUDGET = 12
# Leave at least two checks for edits after the catalogue.
LONGEST = 10
MODES = 4
TOL = 1e-9
CODE = 6 ** np.arange(GROUPS)
MOVES = np.vstack([np.eye(GROUPS, dtype=int), -np.eye(GROUPS, dtype=int)])


def propose(roof, start, forecast, seen, limit, *, depth=8, width=32):
    """Beam search over edit sequences. Returns the state worth checking next."""
    frontier = np.array([start])
    known = frontier @ CODE
    states, peaks = [], []
    for _ in range(depth):
        fresh = (frontier[:, None] + MOVES[None]).reshape(-1, GROUPS)
        fresh = fresh[((fresh >= LOW) & (fresh <= HIGH)).all(1)]
        code, first = np.unique(fresh @ CODE, return_index=True)
        fresh = fresh[first[~np.isin(code, known)]]
        if not len(fresh):
            break
        known = np.concatenate([known, fresh @ CODE])
        peak = forecast(fresh).max((1, 2))
        states.append(fresh)
        peaks.append(peak)
        score = np.log(roof.mass(fresh)) + 2 * np.log(np.maximum(peak, 1))
        frontier = fresh[np.argsort(score, kind="stable")[:width]]
    states = np.concatenate(states)
    peaks = np.concatenate(peaks)
    kg = roof.mass(states)
    new = ~np.isin(states @ CODE, [np.array(s) @ CODE for s in seen])
    ok = new & (kg < limit * (1 - TOL))
    if not ok.any():
        return None
    # Lightest forecast pass, then the least overloaded lighter state.
    order = np.lexsort((kg, np.maximum(peaks, 1)))
    k = next(i for i in order if ok[i])
    return tuple(states[k].tolist()), float(peaks[k])


def outlook(roof, solved, forecaster, limit=np.inf):
    """Mass the planner expects after one edit sequence, penalizing overload."""
    step = propose(roof, solved.sizes, forecaster(roof, solved), {solved.sizes}, limit)
    if step is None:
        return solved.kg
    return float(roof.mass(np.array(step[0])) * max(1.0, step[1]) ** 2)


def refine(roof, solved, checks, forecaster):
    """Spend checks on edits, moving the anchor to the latest solved state."""
    seen = {solved.sizes}
    best = solved if solved.passed else None
    anchor = solved
    trace = []
    while len(trace) < checks:
        step = propose(
            roof,
            anchor.sizes,
            forecaster(roof, anchor),
            seen,
            best.kg if best else np.inf,
        )
        if step is None:
            break
        anchor = solve_state(roof, step[0], MODES)
        seen.add(anchor.sizes)
        trace.append((anchor, step[1]))
        if anchor.passed and (best is None or anchor.kg < best.kg):
            best = anchor
    return trace


def catalogue(b, checks=BUDGET):
    """Pruned physics path through the 135 catalogue roofs, with every response."""
    _, mass, beam, _, designs, _ = prepare(b)
    webs = list(dict.fromkeys(g.web for g in designs))
    # Lightest size of each web that the free beam estimate accepts.
    estimate = [
        min(
            (
                m * max(1.0, r) ** 2
                for g, m, r in zip(designs, mass, beam, strict=True)
                if g.web == w
            )
        )
        for w in webs
    ]
    path = []

    def query(i):
        roof = Roof(b, designs[i])
        s = solve_state(roof, roof.base, MODES)
        if not np.isclose(s.kg, mass[i], rtol=1e-9):
            raise ValueError("Inconsistent mass")
        path.append((webs.index(designs[i].web), designs[i], roof, s))
        peak = s.peak.max()
        return peak if s.passed else max(1 + 1e-12, peak)

    search(mass, beam, query, checks, "feedback", prune=True)
    return path, np.array(estimate)
