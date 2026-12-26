"""Run a budgeted roof search using live static checks. No exhaustive table needed."""

import argparse

from .mechanics import OUT, save
from .packing_game import Board
from .rewire import SCREENS, Game
from .rewire_search import View, best_first, heavy_priority, puct


def search(game, budget, method="heavy"):
    if budget < 1:
        raise ValueError("Expected a positive query budget")
    space = game.space
    if method != "direct":
        x, nominal = game.features()
        view = View(x, space.children, space.depth, nominal)
    passed = {0: (game.p, game.x, game.start)}

    def ask(i):
        pair, winner = game.resize(i)
        if winner is None:
            return -float("inf")
        sizes, state = winner
        passed[i] = pair, sizes, state
        return game.start.kg - state.kg

    if method == "direct":
        (mirror,) = (i for i, d in enumerate(space.depth) if d == 16)
        ask(mirror)
        queries = [mirror]
    elif method == "heavy":
        trace = best_first(view, ask, heavy_priority(game, space, view), budget)
    elif method in ("rank", "tree"):
        from .rewire_eval import forecasts

        logits, value = forecasts("guided", view)
        trace = (
            puct(view, ask, logits, value, budget)
            if method == "tree"
            else best_first(view, ask, logits, budget)
        )
    else:
        raise ValueError("Unknown policy")
    best = min(passed, key=lambda i: passed[i][2].kg)
    if method == "direct":
        chosen = [0, best] if best else [0]
    else:
        chosen = trace.path(best)
        queries = trace.ids
    route = []
    for i in chosen:
        p, sizes, state = passed[i]
        route.append(
            {
                "index": i,
                "kg": state.kg,
                "purchased_kg": Board(p).purchase(sizes),
                "peak": state.worst,
                "layout": space.layouts[i],
                "sizes": sizes.tolist(),
            }
        )
    return {
        "seed": game.seed,
        "method": method,
        "budget": budget,
        "queries": queries,
        "screens": SCREENS * len(queries),
        "rejected": [i for i in queries if i not in passed],
        "alternatives" if method == "direct" else "route": route,
        "eligible_for_design": False,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=3900052)
    parser.add_argument("--extra", type=int, choices=(2, 3), default=2)
    parser.add_argument("--budget", type=int, default=32)
    parser.add_argument(
        "--method", choices=("heavy", "rank", "tree", "direct"), default="heavy"
    )
    args = parser.parse_args()
    game = Game(args.seed, "test", bool(args.seed % 2), args.extra)
    result = search(game, args.budget, args.method)
    result["extra"] = args.extra
    path = (
        OUT / f"rewire-live-{args.seed}-{args.extra}-{args.method}-{args.budget}.json"
    )
    save(path, result)
    print(
        "Synthetic static screens only. Construction safety is outside this experiment."
    )
    print(
        f"Queries {len(result['queries'])}   Rejected {len(result['rejected'])}   Static screens after setup {result['screens']}"
    )
    direct = args.method == "direct"
    if direct:
        print("Endpoint comparison only. No intermediate layouts were checked.")
    label = "Case" if direct else "Step"
    print(f"{label}    Installed kg   Purchased kg   Peak ratio")
    for step, r in enumerate(result["alternatives" if direct else "route"]):
        print(f"{step:4} {r['kg']:15.1f} {r['purchased_kg']:14.1f} {r['peak']:12.4f}")
    print(path)
