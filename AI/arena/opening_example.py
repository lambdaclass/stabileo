"""Compare two support conditions for one opening. The default needs no weights."""

import argparse

import numpy as np
import torch

from .mechanics import OUT, save
from .opening_search import DIRECT, ROUTES, evaluate
from .openings import KINDS, fixture
from .packing_game import Board
from .rewire import ROOF, SCREENS
from .stock import schedule


def search(game, method, budget):
    if budget <= 0:
        raise ValueError("Expected a positive query budget")
    states = {0: (game.p, game.x, game.start)}

    def ask(i):
        pair, result = game.resize(i)
        if result is None:
            return -np.inf
        sizes, state = result
        states[i] = (pair, sizes, state)
        return game.start.kg - state.kg

    seen, valid = evaluate(game, method, ask, budget)
    record = {
        "released_node": game.released,
        "queries": list(seen),
        "rejected": [i for i in seen if i not in states],
        "screens": len(seen) * SCREENS,
        "start_kg": game.start.kg,
        "start_stock_kg": game.purchase,
        "route_required": method not in DIRECT,
        "found": bool(valid),
    }
    if not valid:
        return record

    def purchase(i):
        p, x, _ = states[i]
        return Board(p).purchase(x)

    best = min(valid, key=lambda i: (states[i][2].kg, purchase(i)))
    stock = min(valid, key=lambda i: (purchase(i), states[i][2].kg))
    t, route = valid[best]
    p, x, state = states[best]
    bill = schedule(p, x, 12000, 4)
    np.testing.assert_allclose(bill["purchased_kg"], purchase(best))
    record.update(
        index=best,
        checked_by=t,
        kg=state.kg,
        stock_kg=bill["purchased_kg"],
        unused_kg=bill["unused_kg"],
        sticks=np.bincount([s["size"] for s in bill["sticks"]], minlength=8).tolist(),
        lowest_order={
            "index": stock,
            "kg": states[stock][2].kg,
            "stock_kg": purchase(stock),
            "path": valid[stock][1],
        },
        path=[
            {
                "index": i,
                "peak": states[i][2].worst,
                "kg": states[i][2].kg,
                "roof": {
                    str(k): int(states[i][1][game.offset + j])
                    for j, k in enumerate(game.space.layouts[i])
                    if k in ROOF
                },
            }
            for i in route
        ],
    )
    return record


def compare(seed, kind, method, budget):
    result = {
        "seed": seed,
        "kind": kind,
        "method": method,
        "budget": budget,
        "eligible_for_design": False,
    }
    for split in ("released", "restored"):
        game = fixture(split, seed, kind)
        result[split] = search(game, method, budget)
    result.update(
        span=game.p.b.span,
        ports=[x for x, _ in game.p.b.ports()],
        rectangles=game.rectangles,
        blocked=game.blocked,
    )
    return result


if __name__ == "__main__":
    torch.set_num_threads(1)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=4500086)
    parser.add_argument("--kind", choices=KINDS, default="skylight")
    parser.add_argument("--method", choices=ROUTES + DIRECT, default="nominal_back")
    parser.add_argument("--budget", type=int, default=48)
    args = parser.parse_args()
    result = compare(args.seed, args.kind, args.method, args.budget)
    path = OUT / f"opening-{args.seed}-{args.kind}-{args.method}-{args.budget}.json"
    save(path, result)
    print(
        "Synthetic design alternatives. Static checks only. Construction safety remains unresolved."
    )
    for name in ("released", "restored"):
        r = result[name]
        print(
            name,
            len(r["queries"]),
            "queries,",
            len(r["rejected"]),
            "rejected layouts",
        )
        if r["found"]:
            print(
                f"  {r['kg']:,.1f} kg installed, {r['stock_kg']:,.1f} kg ordered, {r['unused_kg']:,.1f} kg unused"
            )
        else:
            print("  No passing solution found within budget")
    print(path)
