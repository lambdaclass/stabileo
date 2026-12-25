"""Live search without precomputed labels. Recheck all discarded options from scratch."""

from time import perf_counter

import numpy as np

from .certificate import Screen
from .loss_batch import eliminate
from .mechanics import OUT, save
from .packing_game import Board, fixture


def ranked(board, base):
    pairs = board.pairs(base, shared_only=False)
    pairs.sort(key=lambda r: -round(r[0], 6))
    gains = np.array([gain for gain, _, _, _ in pairs])
    x = np.array([board.apply(base.x, a, b) for _, _, a, b in pairs])
    return gains, x


def play(seed):
    start = perf_counter()
    pair, initial, _ = fixture(seed, "replication")
    board = Board(pair)
    base = board.settle(initial)
    prep = perf_counter() - start
    single_calls = board.solved
    rng = np.random.default_rng(seed)
    # Each method pays for its own enumeration, including purchase calculations.
    # Both receive the same starting design. Use a clean response cache for each.
    run = {}
    for method in rng.permutation(["exhaustive", "batch", "early"]):
        start = perf_counter()
        b = Board(pair)
        gains, targets = ranked(b, base)
        if method == "exhaustive":
            valid = np.array([b.solve(x).clear for x in targets], bool)
            known = targets
        elif method == "early":
            # Cache repeated planar assignments. Skip spatial analysis after
            # planar rejection and stop at the first passing pair in price order.
            screen = Screen(pair)
            early = next(
                (
                    i
                    for i, x in enumerate(targets)
                    if screen.plane(x) <= 1 and screen.spatial(x).clear
                ),
                None,
            )
            early_targets = targets
        else:
            winner, log = eliminate(pair, base.x, targets)
            selected = targets
        run[str(method)] = perf_counter() - start
    np.testing.assert_array_equal(known, selected)
    np.testing.assert_array_equal(known, early_targets)
    if winner != early:
        raise ValueError("Early stopping mismatch")
    for row in log:
        if valid[row["rejected"]].any():
            raise ValueError("Discarded a feasible pair")
    if winner != (int(valid.argmax()) if valid.any() else None):
        raise ValueError("Search mismatch")
    best = 0 if winner is None else float(gains[winner])
    shared = max(
        (
            gain
            for gain, _, a, b in board.pairs(base)
            if board.solve(board.apply(base.x, a, b)).clear
        ),
        default=0,
    )
    return {
        "seed": seed,
        "setup": prep,
        **run,
        "single_calls": single_calls,
        "early_spatial": screen.full,
        "base_kg": base.kg,
        "kg": best,
        "shared_kg": shared,
        "pairs": len(gains),
        "complete": len(log) + int(winner is not None),
        "rejected": sum(len(r["rejected"]) for r in log),
        "trials": sum(r["checked"] for r in log),
        "winner": winner,
        "sizes": None if winner is None else targets[winner].tolist(),
    }


def report(rows):
    setup, slow, fast, early = [
        np.array([r[k] for r in rows])
        for k in ("setup", "exhaustive", "batch", "early")
    ]
    return {
        "start": rows[0]["seed"],
        "count": len(rows),
        **{
            k: sum(r[k] for r in rows)
            for k in (
                "single_calls",
                "early_spatial",
                "pairs",
                "complete",
                "rejected",
                "trials",
            )
        },
        "improved": sum(r["kg"] > 0 for r in rows),
        "better_without_filter": sum(r["kg"] > r["shared_kg"] + 1e-6 for r in rows),
        "mean_saving_kg": float(np.mean([r["kg"] for r in rows])),
        "mean_shared_kg": float(np.mean([r["shared_kg"] for r in rows])),
        "median_ms": {
            k: round(float(np.median(v)) * 1000, 3)
            for k, v in (
                ("setup", setup),
                ("exhaustive", slow),
                ("batch", fast),
                ("early", early),
                ("full_early", setup + early),
                ("full_exhaustive", setup + slow),
                ("full_batch", setup + fast),
            )
        },
        "median_paired_speedup": float(np.median((slow + setup) / (fast + setup))),
        "faster": int(np.sum(fast < slow)),
        "paired_speedup_over_early": float(np.median((early + setup) / (fast + setup))),
        "faster_than_early": int(np.sum(fast < early)),
    }


if __name__ == "__main__":
    play(2399999)
    rows = []
    for seed in range(2400000, 2400064):
        row = play(seed)
        rows.append(row)
        print(
            seed,
            row["pairs"],
            row["complete"],
            row["kg"],
            row["shared_kg"],
            round(row["exhaustive"], 3),
            round(row["batch"], 3),
            flush=True,
        )
        save(OUT / "batch-rows.json", rows)
    result = report(rows)
    print(result)
    save(OUT / "batch.json", result)
