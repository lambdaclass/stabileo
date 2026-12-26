"""Build exhaustive two-edit tables after the last improving single edit."""

import argparse
from concurrent.futures import ProcessPoolExecutor
from dataclasses import asdict

import numpy as np

from .mechanics import OUT, save
from .packing_game import COST, Board, fixture

ROOT = OUT / "packing"
SPLITS = {
    "train": (2000000, 2048),
    "validation": (2100000, 128),
    "test": (2200000, 384),
}


def single(board, base, edit):
    i = edit.group
    j = board.g[i]
    k = base.x[j]
    p = board.p
    x = board.apply(base.x, edit)
    child = board.solve(x)
    if child.kg < base.kg - 1e-6 and child.clear:
        raise ValueError("Root was not a local minimum")
    obs = [
        i < p.chord_count,
        k / 7,
        edit.grade - k,
        p.lengths[j] / 10,
        base.reserve[i],
        base.strength[i],
        base.pressure[i],
        (base.kg - child.kg) / 250,
        (base.installed - child.installed) / 250,
        child.strength[i],
        child.reserve[i],
        min(child.peak, 5),
        child.clear,
        np.count_nonzero(base.x == k) / 20,
        np.count_nonzero(base.x == edit.grade) / 20,
        COST[k] / 500,
        base.peak,
    ]
    return obs, child


def rows(board, base):
    edits = list(board.edits(base))
    index = {e: j for j, e in enumerate(edits)}
    observations, children = zip(*(single(board, base, e) for e in edits), strict=True)
    initial_calls = board.solved
    pairs = []
    peak = []
    for gain, risk, a, b in board.pairs(base):
        i, j = index[a], index[b]
        u, v = children[i], children[j]
        ends_a = set(board.p.ids[list(board.groups[a.group])].ravel())
        ends_b = set(board.p.ids[list(board.groups[b.group])].ravel())
        pairs.append(
            (
                i,
                j,
                gain,
                risk,
                u.strength[b.group],
                v.strength[a.group],
                len(ends_a & ends_b),
                np.max(np.abs(u.strength - v.strength)),
            )
        )
        peak.append(board.solve(board.apply(base.x, a, b)).peak)
    if not pairs:
        raise ValueError("No economical combinations")
    # Classify on the unrounded peak. No pair-response feature enters the policy.
    return {
        "singles": np.array(observations, np.float32),
        "pairs": np.array(pairs, float),
        "peak": np.array(peak, float),
        "initial_calls": initial_calls,
        "actions": np.array([[e.group, e.grade] for e in edits], int),
    }


def task(job):
    split, seed = job
    try:
        pair, sizes, keep = fixture(seed, split)
    except ValueError as exc:
        return {"seed": seed, "split": split, "unresolved": str(exc)}
    board = Board(pair)
    base = board.settle(sizes)
    data = rows(board, base)
    pairs = data["pairs"]
    clear = data["peak"] <= 1
    gains = pairs[:, 2] * clear
    np.savez_compressed(
        ROOT / split / f"{seed}.npz", **data, original=sizes, x=base.x, keep=keep
    )
    child = data["singles"][:, 12].astype(bool)
    both = ~child[pairs[:, 0].astype(int)] & ~child[pairs[:, 1].astype(int)]
    return {
        "seed": seed,
        "split": split,
        "brief": asdict(pair.b),
        "initial": board.purchase(sizes),
        "base": base.kg,
        "preparation": data["initial_calls"],
        "pairs": len(pairs),
        "eligible": int(clear.sum()),
        "joint_only": int((both & clear).sum()),
        "best": float(gains.max()),
    }


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--workers", type=int, default=2)
    p.add_argument("--replicate", action="store_true")
    args = p.parse_args()
    splits = {"replication": (2300000, 1024)} if args.replicate else SPLITS
    with ProcessPoolExecutor(args.workers) as pool:
        for split, (start, n) in splits.items():
            (ROOT / split).mkdir(parents=True, exist_ok=True)
            jobs = [(split, i) for i in range(start, start + n)]
            records = []
            for r in pool.map(task, jobs):
                records.append(r)
                if len(records) % 32 == 0:
                    print(
                        split,
                        len(records),
                        sum(x.get("eligible", 0) > 0 for x in records),
                        flush=True,
                    )
            save(ROOT / f"{split}.json", records)


if __name__ == "__main__":
    main()
