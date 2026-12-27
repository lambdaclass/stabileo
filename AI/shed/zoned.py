"""Screen one spatial roof using one- or two-zone tube substitutions."""

import argparse
import json
from dataclasses import asdict
from itertools import combinations
from pathlib import Path

import numpy as np
from alpha_structure import BUDGET, TOL, genome, prepare, selected
from catalogue import STRESS
from design_tree import search
from open_truss import assemble, solve
from portfolio_live import check_brief
from tubes import AREA, OPEN_CHECKS, resistance


def zones(b, model):
    """Number outer/inner zones 0/1 for top, 2/3 bottom, 4/5 posts, 6/7 diagonals."""
    xyz, bars, *_ = model
    n = b["panels"]
    c = n + 1
    if xyz.shape != (4 * c, 3):
        raise ValueError("Expected two planes without hubs")
    i, j, _ = bars.T
    same = i // (2 * c) == j // (2 * c)
    top = i // c % 2 + j // c % 2
    mid = i % c + j % c
    family = np.where(
        top == 2, 0, np.where(top == 0, 1, np.where(i % c == j % c, 2, 3))
    )
    return np.where(same, 2 * family + ((mid >= n // 2) & (mid <= 3 * n // 2)), -1)


def resize(model, ids, action):
    """Rebuild the dead-load contribution for every case after substitution."""
    xyz, bars, fixed, loads, kg = model
    if (
        len(action) not in (1, 2)
        or len(set(action)) != len(action)
        or not set(action) <= set(range(8))
    ):
        raise ValueError("Invalid zone change")
    changed = bars.copy()
    changed[np.isin(ids, action), 2] -= 1
    a, z, s = changed.T
    if s.min() < 2:
        raise ValueError("Tube below study minimum")
    length = np.linalg.norm(xyz[a] - xyz[z], axis=1)
    removed = length * (AREA[bars[:, 2]] - AREA[s]) * 7850e-6
    updated = loads.copy()
    updated[:, :, 2] += np.bincount(
        np.r_[a, z], weights=np.tile(removed, 2) * 0.00981 / 2, minlength=len(xyz)
    )
    return xyz, changed, fixed, updated, float(kg - removed.sum())


def proposals(b, model, forces, order):
    ids = zones(b, model)
    xyz, bars, *_ = model
    a, z, _ = bars.T
    length = np.linalg.norm(xyz[a] - xyz[z], axis=1)
    options = []
    for count in (1, 2):
        for action in combinations(range(8), count):
            candidate = resize(model, ids, action)
            s = candidate[1][:, 2]
            risk = float(
                np.maximum(
                    -forces / resistance(length, s)[:, None],
                    abs(forces) * 1000 / (AREA[s, None] * STRESS),
                ).max()
            )
            key = (
                risk if order == "force" and risk > 1 else 0.0,
                candidate[-1],
                action,
            )
            options.append((key, risk, candidate))
    return sorted(options, key=lambda item: item[0])


def plan(b, order="force", early=True):
    outside = check_brief(b)
    if not b["width"] or order not in ("force", "mass"):
        raise ValueError("Expected a spatial brief and force or mass order")
    _, mass, beam, _, designs, _ = prepare(b)
    trace = []
    anchor = None

    class Switch(Exception):
        pass

    def query(k):
        nonlocal anchor
        if early and len(trace) >= 6 and anchor is not None:
            raise Switch
        g = designs[k]
        model = assemble(b, g)
        row, _, forces = solve(model, detail=True)
        row.update(design=asdict(g))
        trace.append(row)
        if row["passed"] and (anchor is None or row["kg"] < trace[anchor[0]]["kg"]):
            anchor = (len(trace) - 1, model, forces)
        return row["risk"] if row["passed"] else max(1 + 1e-12, row["risk"])

    try:
        search(mass, beam, query, BUDGET, "feedback", prune=True)
    except Switch:
        pass
    prefix = len(trace)
    pick = None if anchor is None else anchor[0]
    if anchor is not None and prefix < BUDGET:
        for (_, kg, action), estimate, model in proposals(
            b, anchor[1], anchor[2], order
        ):
            if len(trace) >= BUDGET:
                break
            if kg >= trace[pick]["kg"] * (1 - TOL):
                continue
            row = solve(model)
            row.update(zones=action, predicted_axial=estimate)
            trace.append(row)
            if row["passed"]:
                pick = len(trace) - 1
    return {
        "brief": b,
        "order": order,
        "early": early,
        "prefix": prefix,
        "anchor": None if anchor is None else anchor[0],
        "trace": trace,
        "pick": pick,
        "extrapolated_fields": outside,
        "eligible_for_design": False,
        "unevaluated": OPEN_CHECKS
        + ["nonlinear_stability", "joint_detailing", "section_transitions"],
    }


def finalist(run):
    row = selected(run)
    if row is None:
        raise ValueError("No passing design")
    b = run["brief"]
    model = assemble(b, genome(run["trace"][run["anchor"]]))
    return resize(model, zones(b, model), row["zones"]) if "zones" in row else model


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("brief", type=Path)
    args = parser.parse_args()
    print(
        json.dumps(plan(json.loads(args.brief.read_text())), allow_nan=False, indent=2)
    )
