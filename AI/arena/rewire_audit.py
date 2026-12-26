"""Independent checks of all starting designs, selected incumbents and an example route."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from itertools import pairwise

import numpy as np

from .cuts import graph
from .hybrid_audit import audit, summarize
from .mechanics import OUT, save
from .packing_game import Board
from .rewire import ROOF, ROOT, Game, moves

EXAMPLE = 3900052


def replay(job):
    split, row = job
    seed = row["seed"]
    game = Game(seed, "test", bool(seed % 2), 3 if split == "wide" else 2)
    with np.load(ROOT / split / f"{seed}.npz", allow_pickle=False) as table:
        np.testing.assert_array_equal(game.space.layouts[0], table["keep"])
        np.testing.assert_array_equal(game.x, table["sizes"])
        gain = table["gain"]
        purchase = table["purchase"]
    picks = {0, row["direct"], row["best"], int(gain.argmax())}
    for r in row["methods"].values():
        picks.update(r["winners"])
    path = row["methods"]["guided_tree"]["path"] if seed == EXAMPLE else []
    records = {}
    for i in sorted(picks.union(path)):
        if i:
            pair, (sizes, state) = game.resize(i)
        else:
            pair, sizes, state = game.p, game.x, game.start
        np.testing.assert_allclose(state.kg, game.start.kg - gain[i], rtol=1e-9)
        receipt = audit(pair, sizes, game.purchase - purchase[i])
        records[i] = {"seed": seed, "index": i, **receipt}
        if i in path:
            keep = game.space.layouts[i]
            records[i].update(
                roof={
                    str(j): int(sizes[game.offset + k])
                    for k, j in enumerate(keep)
                    if j in ROOF
                },
                kg=state.kg,
                purchased_kg=game.purchase - purchase[i],
                peak=state.worst,
            )
    if path:
        for a, b in pairwise(path):
            if b not in game.space.children[a]:
                raise ValueError("Illegal topology change")
        roof = {str(i): game.ground.ids[i + game.offset].tolist() for i in ROOF}
        save(
            OUT / "rewire-example.json",
            {
                "seed": seed,
                "span": game.p.b.span,
                "nodes_per_side": game.p.n // 2,
                "endpoints": roof,
                "steps": [records[j] for j in path],
                "eligible_for_design": False,
            },
        )
    return list(records.values())


def matched(seed):
    row = json.loads((ROOT / "matched" / f"{seed}.json").read_text())
    game = Game(seed, "test", bool(seed % 2), 3)
    idx = {a: i for i, a in enumerate(game.space.layouts)}
    gains = {0: 0.0}
    for extra in (2, 3):
        space = moves(tuple(graph(game.ground)), game.space.layouts[0], extra)
        r = row[str(extra)]
        picks = [(r["winner"], r["ceiling"])]
        for method in ("graph", "heavy", "rank", "tree"):
            picks.extend(zip(r[method]["ids"], r[method]["kg"], strict=True))
        for j, kg in picks:
            i = idx[space.layouts[j]]
            np.testing.assert_allclose(gains.setdefault(i, kg), kg, atol=1e-7)
    results = []
    for i, kg in sorted(gains.items()):
        if i:
            pair, (sizes, state) = game.resize(i)
        else:
            pair, sizes, state = game.p, game.x, game.start
        np.testing.assert_allclose(game.start.kg - state.kg, kg, atol=1e-7)
        receipt = audit(pair, sizes, Board(pair).purchase(sizes))
        results.append({"seed": seed, "index": i, **receipt})
    return results


def matched_audit(workers):
    study = json.loads((OUT / "rewire-matched.json").read_text())
    start = study["start"]
    results = []
    with ProcessPoolExecutor(workers) as pool:
        for n, rows in enumerate(
            pool.map(matched, range(start, start + study["count"])), 1
        ):
            results.extend(rows)
            if n % 16 == 0:
                print(n, len(results), flush=True)
    save(ROOT / "matched-replay.json", results)
    out = summarize(results)
    save(OUT / "rewire-matched-audit.json", out)
    print(out)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--matched", action="store_true")
    args = parser.parse_args()
    if args.matched:
        matched_audit(args.workers)
        raise SystemExit
    out = {}
    with ProcessPoolExecutor(args.workers) as pool:
        for split in ("test", "wide"):
            rows = json.loads((ROOT / f"{split}-results.json").read_text())
            results = []
            for i, items in enumerate(
                pool.map(replay, [(split, row) for row in rows]), 1
            ):
                results.extend(items)
                if i % 16 == 0:
                    print(split, i, len(results), flush=True)
            out[split] = summarize(results)
            save(ROOT / f"{split}-replay.json", results)
    save(OUT / "rewire-audit.json", out)
    print(out)
