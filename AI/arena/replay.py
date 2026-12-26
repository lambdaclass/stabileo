"""Recompute the frozen alternatives and reject any changed physical conclusions."""

import json

import numpy as np

from .audit import reverse
from .cuts import minimal, subset
from .gallery import summary, variants
from .mechanics import REFERENCE, TUBES, Brief, Design, evaluate
from .resilience import Pair
from .robust import design, rust_case
from .shortlist import inventory, replay
from .sparse import bridges


def check(record):
    checks, pair = replay(record)
    b = Brief(**record["brief"])
    d = Design.make(**record["design"])
    for expected, actual in zip(record["checks"], checks, strict=True):
        if (
            expected["study"] != actual["study"]
            or expected["rust_cases"] != actual["rust_cases"]
        ):
            raise ValueError("Planar outcome changed")
    bars = list(d.bars)
    for k, old, new in record["changes"]:
        i, j, s = bars[k]
        if s != new or old >= new:
            raise ValueError("Inconsistent repair")
        bars[k] = (i, j, old)
    before = Design.make(d.points, bars)
    if (
        not evaluate(b, before).clear
        or evaluate(b, reverse(b, before)).summary() != record["initial_reverse"]
    ):
        raise ValueError("Reversed challenge changed")
    old_pair = record["pair"]
    for k in ("pattern", "size", "rejections"):
        if pair[k] != old_pair[k]:
            raise ValueError("Spatial ranking changed")
    for c, expected in zip(pair["cases"], old_pair["cases"], strict=True):
        if c["case"] != expected["case"] or not c["clear"]:
            raise ValueError("Spatial outcome changed")
        for key in (
            "kg",
            "peak_axial",
            "critical_factor",
            "max_vertical_mm",
            "max_transverse_mm",
        ):
            np.testing.assert_allclose(c[key], expected[key], rtol=1e-6, atol=1e-7)
    inv = inventory(
        {
            "repaired": record["design"],
            "pair": pair,
            "planar": {"kg": evaluate(b, d).mass},
            "repair_kg": 0,
        }
    )
    for key, value in inv.items():
        np.testing.assert_allclose(value, record["inventory"][key], atol=2e-6, rtol=0)
    return sum(x["rust_cases"] for x in checks)


def damage(row, result):
    b, d = Brief(**row["brief"]), Design.make(**row["design"])
    initial = Pair(b, d, row["pair"]["pattern"], row["pair"]["size"])
    if bridges(initial) != result.get("mechanisms", result.get("initial_bridges")):
        raise ValueError("Changed single-loss mechanisms")
    cross = Pair(b, d)
    if cross.mechanisms() or cross.evaluate(cross.sizes).clear:
        raise ValueError("Unexpected cross-brace control")
    if "keep" in result:
        _, certificate = minimal(cross, cross.lengths[2 * cross.chord_count :])
        cross = subset(cross, result["keep"])
        if bridges(cross):
            raise ValueError("Insufficient transverse restraint")
        np.testing.assert_allclose(
            cross.lengths[2 * cross.chord_count :].sum(),
            certificate["objective"],
            rtol=1e-8,
        )
    sizes = np.array(result["sizes"])
    final = cross.evaluate(sizes)
    for trial in (design(cross, sizes), reverse(b, design(cross, sizes))):
        if not evaluate(b, trial).clear:
            raise ValueError("A 3D edit broke the planar screen")
    if not final.clear or len(final.peaks) != result["checks"]["rust_cases"]:
        raise ValueError("Missing 3D case")
    np.testing.assert_allclose(
        [final.kg, final.worst],
        [result["final"]["kg"], result["final"]["worst"]],
        rtol=1e-8,
    )
    rust_case(cross, sizes, final, int(final.peaks.argmax()))
    lowest = rust_case(cross, sizes, final, result["checks"]["min_factor_case"])
    np.testing.assert_allclose(
        lowest["factor"], result["checks"]["min_factor"], rtol=1e-6
    )
    return len(final.peaks)


def main():
    data = json.loads((REFERENCE / "shortlist.json").read_text())
    np.testing.assert_array_equal(TUBES, data["tubes_mm"])
    rows = [data["reference"], data["fixed_winner"], *data["alternatives"]]
    if len({len(r["design"]["points"]) for r in data["alternatives"]}) != 5:
        raise ValueError("Expected five different joint counts")
    total = sum(check(r) for r in rows)
    cases = sum(damage(r, record) for r, record in variants(data))
    cases += sum(damage(r, record) for r, record in variants(data, "sparse"))
    if summary(data, "sparse") != (REFERENCE / "sparse.svg").read_text():
        raise ValueError("Rebuild sparse figure")
    print(
        f"Recomputed {cases} 3D cases and checked each pair’s governing ratio and lowest factor in Rust."
    )
    if summary(data) != (REFERENCE / "shortlist.svg").read_text():
        raise ValueError("Rebuild figure from the same records")
    print(f"Checked {total} planar cases and {4 * len(rows)} selected 3D cases.")


if __name__ == "__main__":
    main()
