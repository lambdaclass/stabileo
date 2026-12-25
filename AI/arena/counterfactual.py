"""Local policy improvement using every sibling outcome, including failed proposals."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from dataclasses import replace

import numpy as np

from .audit import restore, reverse
from .game import DESIGN, Game, Position, problem
from .mechanics import OUT, evaluate, save
from .network import Example, View, encode

ROOT = OUT / "siblings"


def observation(game, state, reflected=None):
    """Add the reflected force envelope without disclosing successor information."""
    b, d, s = game.b, state.d, state.s
    mirror = reverse(b, d)
    if reflected is None:
        reflected = evaluate(b, mirror)
    ids = [1, 0, *range(8, 1, -1), *range(9, len(d.points))]
    lookup = {edge[:2]: k for k, edge in enumerate(mirror.bars)}
    order = [lookup[tuple(sorted([ids[i], ids[j]]))] for i, j, _ in d.bars]
    combined = replace(
        s,
        axial=np.vstack([s.axial, reflected.axial[:, order]]),
        demand=np.vstack([s.demand, reflected.demand[:, order]]),
        peak=np.r_[s.peak, reflected.peak],
    )
    return Position(DESIGN, d, combined)


def targets(b, d, rng):
    game = Game(b, d)
    moves = game.moves(game.root)
    obs = encode(game, observation(game, game.root), moves)
    values = np.zeros(len(moves))
    responses = []
    for i, a in enumerate(moves):
        child = game.play(game.root, a)
        if child is not None:
            child = observation(game, child)
            if child.s.clear:
                values[i] = max(0.0, 1 - child.s.mass / game.root.s.mass)
        responses.append(child)
    # A margin separates failure from a small saving. Ties share probability.
    scores = np.where(values > 0, values, -0.07)
    probs = np.exp((scores - scores.max()) / 0.025)
    probs /= probs.sum()
    index = int(rng.integers(len(moves)))
    child = responses[index]
    after = None if child is None else encode(game, child, [])
    outcome = (
        (0, 2)
        if child is None
        else (5 * (1 - child.s.mass / game.root.s.mass), min(child.s.worst, 3) - 1)
    )
    sample = Example(obs, probs, index, after, outcome, float(min(1, 5 * values.max())))
    good = np.flatnonzero(values > 0)
    if not len(good):
        return sample, None, len(values), 0
    pick = int(rng.choice(good)) if rng.random() < 0.45 else int(values.argmax())
    return sample, moves[pick].proposal, len(values), len(good)


def write_examples(path, rows):
    # Padded per shard. No Python objects or pickle in the file.
    from .network import batch

    x, adj, a, em, am = batch([e.obs for e in rows])
    after = batch([e.after if e.after else e.obs for e in rows])[0]
    probs = np.zeros(am.shape, np.float32)
    for i, e in enumerate(rows):
        probs[i, : len(e.visits)] = e.visits
    np.savez_compressed(
        path,
        x=x.numpy(),
        adj=adj.numpy(),
        a=a.numpy(),
        after=after.numpy(),
        n=em.sum(1).numpy(),
        k=am.sum(1).numpy(),
        probs=probs,
        valid=[e.after is not None for e in rows],
        indices=[e.action for e in rows],
        outcomes=[e.outcome for e in rows],
        value=[e.value for e in rows],
    )


def read_examples(path):
    with np.load(path, allow_pickle=False) as archive:
        r = dict(archive)
    rows = []
    for i, (n, k) in enumerate(zip(r["n"], r["k"], strict=True)):
        adj = r["adj"][i, :n, :n]
        current = View(r["x"][i, :n], adj, r["a"][i, :k, :n])
        future = (
            View(r["after"][i, :n], adj, r["a"][i, :0, :n]) if r["valid"][i] else None
        )
        rows.append(
            Example(
                current,
                r["probs"][i, :k],
                int(r["indices"][i]),
                future,
                tuple(r["outcomes"][i]),
                float(r["value"][i]),
            )
        )
    return rows


def generate(job):
    index, start, count = job
    rows = []
    tried = passed = unavailable = 0
    for seed in range(start, start + count):
        b, d, _ = problem(seed)
        d = restore(b, d)
        if d is None:
            unavailable += 1
            continue
        rng = np.random.default_rng(seed)
        for _ in range(6):
            row, d, total, success = targets(b, d, rng)
            rows.append(row)
            tried += total
            passed += success
            if d is None:
                break
    write_examples(ROOT / f"train-{index}.npz", rows)
    return {
        "states": len(rows),
        "tried": tried,
        "improvements": passed,
        "unavailable": unavailable,
    }


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--workers", type=int, default=2)
    p.add_argument("--shards", type=int, default=64)
    p.add_argument("--per-shard", type=int, default=64)
    args = p.parse_args()
    ROOT.mkdir(parents=True, exist_ok=True)
    jobs = [
        (i, 100000 + i * args.per_shard, args.per_shard) for i in range(args.shards)
    ]
    with ProcessPoolExecutor(args.workers) as pool:
        stats = []
        for row in pool.map(generate, jobs):
            stats.append(row)
            print(len(stats), row, flush=True)
    total = {k: sum(x[k] for x in stats) for k in stats[0]}
    print(json.dumps(total))
    save(
        ROOT / "manifest.json",
        {"shards": args.shards, "per_shard": args.per_shard, "counts": total},
    )


if __name__ == "__main__":
    main()
