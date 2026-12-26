"""Time a warm, single-worker search with the actual static solver and check offline parity."""

import json
from time import perf_counter

import numpy as np
import torch

from .hybrid_audit import audit, summarize
from .mechanics import OUT, save
from .report import paired
from .rewire import ROOT, Game
from .rewire_example import search

METHODS = ("direct", "heavy", "rank", "tree")
BUDGET = 48


def run(seed, order):
    start = perf_counter()
    game = Game(seed, "test", bool(seed % 2), 3)
    result = {"seed": seed, "setup": perf_counter() - start}
    for method in order:
        start = perf_counter()
        outcome = search(game, 1 if method == "direct" else BUDGET, method)
        duration = perf_counter() - start
        winner = outcome["alternatives" if method == "direct" else "route"][-1]
        result[method] = {
            "kg": game.start.kg - winner["kg"],
            "purchase": game.purchase - winner["purchased_kg"],
            "seconds": duration,
            "queries": len(outcome["queries"]),
            "index": winner["index"],
        }
    expected = json.loads((ROOT / "matched" / f"{seed}.json").read_text())["3"]
    for method in METHODS[1:]:
        assert result[method]["index"] == expected[method]["ids"][-1]
        np.testing.assert_allclose(
            result[method]["kg"], expected[method]["kg"][-1], atol=1e-7
        )
    save(ROOT / "live" / f"{seed}.json", result)
    return result


def verify(rows):
    """Reuse the matched audit and replay any new direct-only winners."""
    checked = json.loads((ROOT / "matched-replay.json").read_text())
    known = {(r["seed"], r["index"]) for r in checked}
    extra = []
    for row in rows:
        seed = row["seed"]
        for method in METHODS:
            winner = row[method]
            i = winner["index"]
            if (seed, i) in known:
                continue
            if method != "direct":
                raise ValueError("Missing matched replay")
            game = Game(seed, "test", bool(seed % 2), 3)
            pair, (sizes, state) = game.resize(i)
            np.testing.assert_allclose(
                game.start.kg - state.kg, winner["kg"], atol=1e-7
            )
            receipt = audit(pair, sizes, game.purchase - winner["purchase"])
            extra.append({"seed": seed, "index": i, **receipt})
    save(ROOT / "live-extra-replay.json", extra)
    return {
        "additional_designs": len(extra),
        "matched_and_live": summarize(checked + extra),
    }


def report(rows):
    out = {
        "count": len(rows),
        "budget": BUDGET,
        "extra": 3,
        "median_setup_s": float(np.median([r["setup"] for r in rows])),
    }
    times = {}
    for name in METHODS:
        data = [r[name] for r in rows]
        kg = np.array([d["kg"] for d in data])
        stock = np.array([d["purchase"] for d in data])
        times[name] = np.array([d["seconds"] for d in data])
        out[name] = {
            "median_s": float(np.median(times[name])),
            "mean_queries": float(np.mean([d["queries"] for d in data])),
            "mean_installed_saving_kg": float(kg.mean()),
            "mean_purchase_saving_kg": float(stock.mean()),
            "lighter": int(np.sum(kg > 1e-6)),
            "buy_less": int(np.sum(stock > 1e-6)),
            "buy_more": int(np.sum(stock < -1e-6)),
        }
    for name in ("rank", "tree"):
        out[f"{name}_minus_heavy_s"] = paired(times[name] - times["heavy"])
    return out


if __name__ == "__main__":
    torch.set_num_threads(1)
    study = json.loads((OUT / "rewire-matched.json").read_text())
    assert study["budgets"][-1] == BUDGET
    # Load weights and both graph orientations before taking measurements.
    for seed in (3900052, 3900053):
        search(Game(seed, "test", bool(seed % 2), 3), 1, "rank")
    rng = np.random.default_rng(7329)
    rows = []
    for i in range(study["count"]):
        rows.append(run(study["start"] + i, rng.permutation(METHODS).tolist()))
        if len(rows) % 8 == 0:
            print(len(rows), flush=True)
    result = report(rows)
    result["audit"] = verify(rows)
    save(OUT / "rewire-live.json", result)
    print(result)
