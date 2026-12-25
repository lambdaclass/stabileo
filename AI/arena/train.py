"""CPU self-play. Generate a new cohort from the current weights each round."""

import argparse
import random
from collections import deque
from time import monotonic

import numpy as np
import torch

from .game import problem
from .mechanics import OUT, save
from .network import Net, Trainer
from .search import episode, summary


def average(rows):
    return {
        key: float(np.mean([row[key] for row in rows]))
        for key in ("saved", "passed", "miss", "calls", "utility")
    }


def load(path):
    net = Net()
    net.load_state_dict(torch.load(path, map_location="cpu", weights_only=True))
    return net.eval()


def validation(net, simulations, n=24):
    results = []
    for i in range(n):
        b, d, _ = problem(800000 + i, "validation")
        game, p, path, _ = episode(b, d, net, simulations)
        results.append(summary(game, p, path))
    return average(results)


def train(args):
    torch.set_num_threads(1)
    torch.manual_seed(args.seed)
    chooser = random.Random(args.seed)
    trainer = Trainer(args.mode)
    history = []
    replay = deque(maxlen=4096)
    folder = OUT / args.name / f"{args.mode}-{args.seed}"
    folder.mkdir(parents=True, exist_ok=True)
    start = monotonic()
    for iteration in range(args.rounds):
        results = []
        trainer.model.eval()
        for i in range(args.games):
            seed = iteration * args.games + i + 10000 * args.seed
            b, d, _ = problem(seed)
            game, p, path, examples = episode(
                b, d, trainer.model, args.simulations, np.random.default_rng(seed)
            )
            replay.extend(examples)
            results.append(summary(game, p, path))
        trainer.model.train()
        losses = [
            trainer.update(chooser.sample(replay, min(len(replay), args.batch)))
            for _ in range(args.updates)
        ]
        row = {
            "round": iteration + 1,
            "play": average(results),
            "losses": np.mean(losses, axis=0).tolist(),
        }
        if iteration == 0 or (iteration + 1) % 4 == 0 or iteration + 1 == args.rounds:
            row["validation"] = validation(trainer.model.eval(), args.simulations)
        row["seconds"] = monotonic() - start
        history.append(row)
        save(folder / "training.json", {"config": vars(args), "history": history})
        torch.save(trainer.model.state_dict(), folder / "latest.tmp")
        (folder / "latest.tmp").replace(folder / "model.pt")
        print(
            args.mode,
            args.seed,
            iteration + 1,
            round(row["seconds"], 1),
            row["play"],
            row.get("validation", ""),
            flush=True,
        )


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument(
        "--mode", choices=["policy", "direct", "jepa", "shuffled"], default="jepa"
    )
    p.add_argument("--seed", type=int, default=1)
    p.add_argument("--name", default="play")
    p.add_argument("--rounds", type=int, default=4)
    p.add_argument("--games", type=int, default=48)
    p.add_argument("--simulations", type=int, default=32)
    p.add_argument("--updates", type=int, default=32)
    p.add_argument("--batch", type=int, default=64)
    train(p.parse_args())
