"""Trace a single 24-edit problem live, without precomputed candidate tables."""

import argparse

import torch

from .hybrid_data import select
from .hybrid_live import METHODS, World, explore
from .hybrid_model import ROOT, SEEDS
from .mechanics import OUT, TUBES, save
from .packing_game import Board, fixture


def trace(seed, mode):
    torch.set_num_threads(1)
    pair, x, _ = fixture(seed, "test")
    board = Board(pair)
    start = board.solve(x)
    if not start.clear:
        raise ValueError("Initial design failed")
    edits = select(board, start, 24)
    world = World(board, start, edits)
    result = {
        "seed": seed,
        "span": pair.b.span,
        "method": mode,
        "initial_kg": start.kg,
        "preparation": board.solved,
        "eligible_for_design": False,
        "routes": {},
    }
    for label, use_tree in (("best", False), ("tree", True)):
        history = explore(world, mode, use_tree, 32)
        rows = []
        champion = 0
        for k, (i, inc, gain, count) in enumerate(history, 1):
            if champion != inc or k == 32:
                _, prediction = world.predict([inc], mode)
                current = board.solve(world.sizes(inc))
                rows.append(
                    {
                        "checks": k,
                        "forecasts": count,
                        "saving_kg": gain,
                        "predicted_peak": float(prediction[0]),
                        "actual_peak": current.peak,
                        "edits": [j for j in range(world.n) if inc & (1 << j)],
                    }
                )
                champion = inc
        changes = []
        for j in rows[-1]["edits"]:
            e = edits[j]
            members = board.groups[e.group]
            changes.append(
                {
                    "edit": j,
                    "members": list(members),
                    "from_mm": TUBES[x[members[0]]].tolist(),
                    "to_mm": TUBES[e.grade].tolist(),
                }
            )
        result["routes"][label] = {"improvements": rows, "final_changes": changes}
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--seed", type=int, default=3400001)
    parser.add_argument("--mode", choices=METHODS, default="physics")
    args = parser.parse_args()
    if args.mode != "physics" and not all(
        (ROOT / f"{args.mode}-{s}" / "model.pt").is_file() for s in SEEDS
    ):
        parser.error(
            "Run python pipeline.py arena-hybrid to generate the local checkpoints."
        )
    data = trace(args.seed, args.mode)
    path = OUT / f"hybrid-{args.mode}-{args.seed}.json"
    save(path, data)
    print(f"{data['span']:.2f} m, {data['initial_kg']:,.2f} kg purchased before edits")
    for label, r in data["routes"].items():
        print(label)
        for row in r["improvements"]:
            print(
                f"  {row['checks']:2d} checks  {len(row['edits']):2d} edits  {row['saving_kg']:7.2f} kg saved  peak {row['actual_peak']:.5f}"
            )
    print("Static research screen only. No approval for design or construction.")
    print(path)
