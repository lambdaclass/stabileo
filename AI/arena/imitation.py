"""Compare identical physics-generated policy-improvement targets across losses."""

import argparse
import json
import random
from concurrent.futures import ProcessPoolExecutor
from time import monotonic

import numpy as np
import torch

from .benchmark import MODES
from .counterfactual import ROOT, read_examples
from .mechanics import save
from .network import Trainer


def train(job):
    mode, seed, epochs = job
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    rand = random.Random(seed)
    learner = Trainer(mode)
    manifest = json.loads((ROOT / "manifest.json").read_text())
    rows = []
    for i in range(manifest["shards"]):
        rows.extend(read_examples(ROOT / f"train-{i}.npz"))
    if len(rows) != manifest["counts"]["states"]:
        raise ValueError("Incomplete sibling labels")
    target = ROOT / f"{mode}-{seed}"
    target.mkdir(exist_ok=True)
    start = monotonic()
    logs = []
    for epoch in range(epochs):
        rand.shuffle(rows)
        losses = []
        for i in range(0, len(rows), 64):
            losses.append(learner.update(rows[i : i + 64]))
        stats = {
            "epoch": epoch + 1,
            "losses": np.mean(losses, axis=0).tolist(),
            "seconds": monotonic() - start,
        }
        logs.append(stats)
        print(mode, seed, stats, flush=True)
        save(target / "history.json", logs)
        torch.save(learner.model.state_dict(), target / "model.pt")
    return stats


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--workers", type=int, default=2)
    p.add_argument("--epochs", type=int, default=8)
    args = p.parse_args()
    with ProcessPoolExecutor(args.workers) as pool:
        list(
            pool.map(
                train,
                [(mode, seed, args.epochs) for seed in range(1, 4) for mode in MODES],
            )
        )
