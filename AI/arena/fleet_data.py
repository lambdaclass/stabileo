"""Generate alternative roof designs and measure single-building orders."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import torch

from .mechanics import OUT, save
from .opening_model import forecast, inputs
from .openings import KINDS, fixture
from .packing_game import Board
from .robust import improve

ROOT = OUT / "fleet"
START = 4500000
N = 1000
BUDGETS = (1, 4, 8, 16, 32)
SUPPORTS = ("released", "restored")


def expand(game, split):
    view, x = inputs(game)
    prob, gain = forecast(x)
    targets = np.flatnonzero(game.goal).tolist()
    ranks = {
        "nominal": view.nominal,
        "network": gain + 80 * np.log(np.clip(prob, 1e-6, 1)),
    }
    order = {
        k: sorted(targets, key=v.__getitem__, reverse=True) for k, v in ranks.items()
    }
    candidates = {}
    for i in targets:
        p, r = game.resize(i)
        if r:
            sizes, state = r
            candidates[i] = (state.kg, float(Board(p).purchase(sizes)), sizes)
    meta = {"layouts": len(targets), "passed": len(candidates)}
    for name, ids in order.items():
        meta[name] = [
            min((candidates[i][1] for i in ids[:b] if i in candidates), default=None)
            for b in BUDGETS
        ]
    # A new design can resize both planar sides if the original sections
    # admit no passing solution. Keep this recovery out of ranking results.
    meta["repair_attempts"] = 0
    if not candidates:
        for i in order["nominal"][:4]:
            p = game.layout(i)
            meta["repair_attempts"] += 1
            try:
                sizes = improve(p)
            except ValueError as err:
                if str(err) != "No common repair found":
                    raise
                continue
            state = p.evaluate(sizes)
            if not state.clear:
                raise ValueError("Invalid repair")
            candidates[i] = (state.kg, float(Board(p).purchase(sizes)), sizes)
            break
    if not candidates:
        return meta, []
    ids = sorted(candidates, key=lambda i: candidates[i][:2])
    cost = sorted(ids, key=lambda i: candidates[i][1])
    meta["best_stock"] = candidates[cost[0]][1]
    meta["lightest"] = ids[0]
    result = []
    meta["section_checks"] = 0
    for i in dict.fromkeys([*ids[:2], *cost[:2]]):
        pair = game.layout(i)
        board = Board(pair)
        original = candidates[i][2]

        def add(sizes, source, board=board, pair=pair, i=i):
            result.append(
                {
                    "seed": game.seed,
                    "support": split,
                    "index": i,
                    "source": source,
                    "mm": board.mm,
                    "sizes": sizes.tolist(),
                    "kg": pair.evaluate(sizes).kg,
                    "stock": float(board.purchase(sizes)),
                }
            )

        add(original, "layout")
        if i in (ids[0], cost[0]):
            selected = board.settle(original)
            meta["section_checks"] += board.solved
            if not np.array_equal(original, selected.x):
                add(selected.x, "resized")
    return meta, result


def build(seed):
    torch.set_num_threads(1)
    kind = KINDS[(seed - START) % len(KINDS)]
    row = {"seed": seed, "kind": kind, "plans": []}
    for split in SUPPORTS:
        try:
            game = fixture(split, seed, kind)
        except ValueError as e:
            if str(e) not in (
                "No common repair found",
                "No planar start",
                "No route through connectivity graph",
            ):
                raise
            row[split] = {"unresolved": str(e)}
            continue
        row[split], choices = expand(game, split)
        row["plans"].extend(choices)
    save(ROOT / "cases" / f"{seed}.json", row)
    return len(row["plans"])


def cases(count=N):
    return [
        json.loads((ROOT / "cases" / f"{i}.json").read_text())
        for i in range(START, START + count)
    ]


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--count", type=int, default=N)
    parser.add_argument("--start", type=int, default=START)
    args = parser.parse_args()
    with ProcessPoolExecutor(args.workers) as pool:
        counts = []
        for n in pool.map(
            build, range(args.start, args.start + args.count), chunksize=1
        ):
            counts.append(n)
            if len(counts) % 25 == 0 or len(counts) == args.count:
                print(len(counts), sum(counts), counts.count(0), flush=True)
