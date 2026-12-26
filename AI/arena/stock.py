"""Illustrative one-dimensional stock purchase from the spatial member schedule."""

import json
import math
import warnings
from collections import defaultdict

import numpy as np

from .cuts import subset
from .gallery import variants
from .mechanics import AREA, OUT, REFERENCE, RHO, Brief, Design, save
from .resilience import Pair


def pack(pieces, stock_mm, gap_mm):
    """Minimum uniform sticks of one section. Enumerate all feasible cutting patterns."""
    from scipy.optimize import Bounds, LinearConstraint, milp

    if not pieces or min(pieces) <= 0 or max(pieces) > stock_mm or gap_mm < 0:
        raise ValueError("Piece outside stock envelope")
    groups = defaultdict(list)
    for idx, length in enumerate(pieces):
        groups[length].append(idx)
    lengths = sorted(groups, reverse=True)
    counts = np.array([len(groups[x]) for x in lengths])
    patterns = []

    def visit(i, remaining, pattern):
        if i == len(lengths):
            if any(pattern):
                patterns.append(pattern)
            return
        width = lengths[i] + gap_mm
        for k in range(min(remaining // width, counts[i]) + 1):
            visit(i + 1, remaining - k * width, [*pattern, k])

    visit(0, stock_mm + gap_mm, [])
    with warnings.catch_warnings():
        warnings.filterwarnings(
            "ignore",
            message="Unrecognized options detected.*threads",
            category=RuntimeWarning,
        )
        result = milp(
            np.ones(len(patterns)),
            integrality=np.ones(len(patterns)),
            bounds=Bounds(0, len(pieces)),
            constraints=LinearConstraint(np.array(patterns).T, counts, counts),
            options={"threads": 1, "mip_rel_gap": 0},
        )
    if not result.success or result.mip_gap > 1e-8:
        raise ValueError("Unresolved cutting plan")
    sticks = []
    for pattern, times in zip(patterns, result.x, strict=True):
        for _ in range(round(times)):
            sticks.append(
                [
                    groups[length].pop()
                    for length, k in zip(lengths, pattern, strict=True)
                    for _ in range(k)
                ]
            )
    if len(sticks) != round(result.fun) or sorted(
        i for stick in sticks for i in stick
    ) != list(range(len(pieces))):
        raise ValueError("Incomplete cutting plan")
    if any(
        sum(pieces[i] for i in stick) + gap_mm * (len(stick) - 1) > stock_mm
        for stick in sticks
    ):
        raise ValueError("Stock length exceeded")
    return sticks


def schedule(pair, sizes, stock_mm, gap_mm):
    sizes = np.asarray(sizes)
    if len(sizes) != pair.m:
        raise ValueError("Wrong number of tube sizes")
    mm = [math.ceil(x * 1000 - 1e-8) for x in pair.lengths]
    sticks = []
    kg = 0.0
    for s in np.unique(sizes):
        ids = np.flatnonzero(sizes == s).tolist()
        cuts = pack([mm[i] for i in ids], stock_mm, gap_mm)
        kg += len(cuts) * stock_mm / 1000 * AREA[s] * RHO
        for stick in cuts:
            members = [ids[i] for i in stick]
            leftover = (
                stock_mm - sum(mm[i] for i in members) - gap_mm * (len(members) - 1)
            )
            sticks.append(
                {"size": int(s), "members": members, "remaining_mm": leftover}
            )
    installed = float(pair.lengths @ AREA[sizes] * RHO)
    return {
        "stock_mm": stock_mm,
        "gap_mm": gap_mm,
        "installed_kg": installed,
        "purchased_kg": float(kg),
        "unused_kg": float(kg - installed),
        "sticks": sticks,
    }


def study():
    data = json.loads((REFERENCE / "shortlist.json").read_text())
    result = {}
    for row, r in variants(data, "sparse"):
        pair = subset(
            Pair(Brief(**row["brief"]), Design.make(**row["design"])), r["keep"]
        )
        cases = []
        for stock, gap in [(12000, 4), (12000, 0), (12100, 4), (13500, 4), (15000, 4)]:
            plan = schedule(pair, r["sizes"], stock, gap)
            np.testing.assert_allclose(
                plan["installed_kg"], r["final"]["kg"], rtol=1e-9
            )
            plan["count"] = len(plan.pop("sticks"))
            cases.append(plan)
        result[r["label"]] = cases
    return result


if __name__ == "__main__":
    rows = study()
    save(OUT / "stock.json", rows)
    for label, cases in rows.items():
        print(
            label,
            round(cases[0]["installed_kg"]),
            [round(x["purchased_kg"]) for x in cases],
        )
