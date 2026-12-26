"""Reassemble every first choice, including failures, and every missed optimum."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor

import numpy as np

from .audit import reverse
from .forecast_compare import forecast, order
from .mechanics import OUT, save
from .packing_game import Board, Edit, fixture
from .packing_search import ROOT, Position
from .robust import design
from .stock import schedule
from .transfer import batch
from .verify import verify


def replay(row):
    seed = row["seed"]
    position = Position.load("replication", row)
    prediction = forecast(position)
    sequence = order(position, prediction)
    first = int(sequence[0])
    pair, initial, keep = fixture(seed, "replication")
    board = Board(pair)
    with np.load(ROOT / "replication" / f"{seed}.npz", allow_pickle=False) as table:
        np.testing.assert_array_equal(keep, table["keep"])
        np.testing.assert_array_equal(initial, table["original"])
        base = table["x"]
        edits = [Edit(int(i), int(j)) for i, j in table["actions"]]

    def check(k):
        a, b = position.ends[k]
        x = board.apply(base, edits[a], edits[b])
        d = design(pair, x)
        planes = [verify(pair.b, side) for side in (d, reverse(pair.b, d))]
        state = pair.evaluate(x)
        receipt = batch(pair, x, state)
        peak = max(state.worst, *(r["study"]["worst_ratio"] for r in planes))
        np.testing.assert_allclose(peak, position.peak[k], rtol=1e-8)
        if (peak <= 1) != (position.peak[k] <= 1):
            raise ValueError("Changed static outcome")
        if peak <= 1:
            if receipt["min_factor"] <= 1:
                raise ValueError("Unstable finalist")
            bill = schedule(pair, x, 12000, 4)["purchased_kg"]
            np.testing.assert_allclose(
                board.purchase(base) - bill, position.gain[k], atol=1e-6
            )
        return {
            **receipt,
            "planar": sum(r["rust_cases"] for r in planes),
            "index": k,
            "estimate": float(prediction[k]),
            "peak": peak,
            "kg": position.answer(k),
        }

    item = {"seed": seed, "first": check(first)}
    oracle = float(np.max(position.gain * (position.peak <= 1)))
    if oracle - position.answer(first) > 1e-6:
        rank = next(
            i for i, k in enumerate(sequence) if abs(position.answer(k) - oracle) < 1e-6
        )
        item.update(rank=rank + 1, best=check(int(sequence[rank])))
    return item


def report(rows):
    selected = [r["first"] for r in rows]
    checked = selected + [r["best"] for r in rows if "best" in r]
    return {
        "boards": len(rows),
        "first_passes": sum(r["kg"] > 0 for r in selected),
        "first_predicted_pass": sum(r["estimate"] <= 1 for r in selected),
        "first_false_pass": sum(r["estimate"] <= 1 < r["peak"] for r in selected),
        "first_false_failure": sum(r["peak"] <= 1 < r["estimate"] for r in selected),
        "rust_replays": len(checked),
        "rust_spatial": sum(r["cases"] for r in checked),
        "rust_planar": sum(r["planar"] for r in checked),
        "min_factor_on_passes": min(r["min_factor"] for r in checked if r["kg"] > 0),
        "warnings": sorted({w for r in checked for w in r["warnings"]}),
        "max_force_error": max(r["force_error"] for r in checked),
        "max_motion_error": max(r["motion_error"] for r in checked),
        "misses": [
            {
                "seed": r["seed"],
                "rank": r["rank"],
                **{
                    label: {k: r[label][k] for k in ("index", "estimate", "peak", "kg")}
                    for label in ("first", "best")
                },
            }
            for r in rows
            if "best" in r
        ],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()
    manifest = json.loads((ROOT / "replication.json").read_text())
    rows = []
    with ProcessPoolExecutor(args.workers) as pool:
        for r in pool.map(replay, [r for r in manifest if "unresolved" not in r]):
            rows.append(r)
            if len(rows) % 32 == 0:
                print(len(rows), flush=True)
    save(ROOT / "forecast-replays.json", rows)
    result = report(rows)
    save(OUT / "forecast-audit.json", result)
    print(result)
