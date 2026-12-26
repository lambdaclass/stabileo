"""Test whether the clearance comparison survives a finer grid of synthetic areas."""

import argparse
import json
from itertools import islice, pairwise, product
from pathlib import Path

import numpy as np
from catalogue import (
    HERE,
    OUTPUT,
    ROOF_LEVELS,
    SIZES,
    STRESS,
    TRAVEL,
    cohort,
    roof_cases,
)
from relaxation import replay
from statics import bars, direct, grid, loads, matrix, permitted, winner


def refine(sizes):
    midpoints = [(a + b) // 2 for a, b in pairwise(sizes)]
    return tuple(sorted((*sizes, *midpoints)))


def verify(exe, briefs, layout, triple, rows):
    nodes = grid(briefs[0])
    edges = bars(layout)
    lengths, ends, _, _ = matrix(nodes, edges)
    areas = np.array(triple * 10 + (triple[2],) * 11)
    mass = lengths * areas * 0.00785
    np.testing.assert_allclose(mass.sum(), rows[:, 0], rtol=0, atol=1e-7)
    forces = np.zeros((2 * len(briefs), 44))
    forces[:, 1::2] = np.vstack([loads(b) for b in briefs]) - mass @ ends * 0.00981 / 2
    checked, diagnostics = replay(exe, nodes, edges, areas, forces)
    peaks = np.array(checked)
    np.testing.assert_allclose(peaks, rows[:, 1:].reshape(-1, 2), atol=1e-5, rtol=0)
    if np.any(peaks >= [STRESS, TRAVEL]):
        raise ValueError("Selected response at or above a filter after rounding")
    return diagnostics


def compare(exe):
    study = json.loads((HERE.parent / "reference" / "shed.json").read_text())
    reports = []
    sizes = SIZES
    for _ in range(3):
        triples = list(product(sizes, repeat=3))
        results = []
        for (name, base), ref in zip(
            islice(cohort(), 3), study["results"], strict=True
        ):
            cases = [b for _, b in roof_cases(name, base)]
            tables = []
            cumulative = None
            for idx, b in enumerate(cases):
                rows = direct(b, sizes=sizes)
                if not np.isfinite(rows).all():
                    raise ValueError("Nonfinite response")
                tables.append(rows)
                cumulative = rows if idx == 0 else np.maximum(cumulative, rows)
                key = winner(cumulative)
                if key is None:
                    raise ValueError("No matching design")
                mask, position = divmod(key, len(triples))
                count = int(permitted(cumulative).sum())
                if sizes == SIZES:
                    level = ref["levels"][idx]
                    if (key, count) != (level["indices"][1], level["count"]):
                        raise ValueError("Original grid disagrees with Rust")
                elif rows[key, 0] > reports[-1]["results"][len(results)]["kg"] + 1e-6:
                    raise ValueError("Nested grid lost the previous optimum")
                diagnostics = verify(
                    exe,
                    cases[: idx + 1],
                    mask,
                    triples[position],
                    np.array([t[key] for t in tables]),
                )
                results.append(
                    {
                        "lift": b["lift"],
                        "percent": ROOF_LEVELS[idx],
                        "passing": count,
                        "layout": mask,
                        "areas_mm2": triples[position],
                        "kg": round(float(rows[key, 0]), 8),
                        "linear_warnings": diagnostics,
                    }
                )
        reports.append(
            {"sizes_mm2": sizes, "designs": 32 * len(triples), "results": results}
        )
        sizes = refine(sizes)
    return reports


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--solver", type=Path, required=True)
    args = parser.parse_args()
    data = compare(args.solver)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    (OUTPUT / "refinement.json").write_text(
        json.dumps(data, allow_nan=False, indent=2) + "\n"
    )
    for run in data:
        print(len(run["sizes_mm2"]), "sizes,", run["designs"], "designs")
        for row in run["results"]:
            print(
                row["lift"],
                row["percent"],
                round(row["kg"], 2),
                row["layout"],
                row["areas_mm2"],
            )
