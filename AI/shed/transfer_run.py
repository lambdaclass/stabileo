"""Generate the matched study, train six rankers and freeze blind forecasts."""

import argparse
import json
import multiprocessing
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import torch
from catalogue import OUTPUT, STRESS, TRAVEL
from learning_benchmark import EPOCHS, SEEDS, Ranker, batch, targets, train
from learning_data import encode
from learning_score import records
from transfer_data import CELLS, generate


def setup():
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)


def fit(method, seed, tensors, path):
    setup()
    net = train(*tensors, method, seed)
    torch.save(net.state_dict(), path)
    print(path.name, flush=True)


def fit_all(root, out, workers):
    keys, x, adj, _, _ = batch(records(root, "train", "inputs"))
    tensors = (x, adj, *targets(root, keys, x.size(1)))
    paths = {}
    with ProcessPoolExecutor(
        max_workers=workers, mp_context=multiprocessing.get_context("spawn")
    ) as pool:
        jobs = []
        for method in ("direct", "jepa"):
            for seed in SEEDS:
                key = f"{method}-{seed}"
                paths[key] = out / f"{key}.pt"
                jobs.append(pool.submit(fit, method, seed, tensors, paths[key]))
        for job in jobs:
            job.result()
    nets = {}
    for key, path in paths.items():
        net = Ranker(x.size(-1))
        net.load_state_dict(torch.load(path, weights_only=True))
        nets[key] = net.eval()
    return nets


@torch.no_grad()
def predict(inputs, nets):
    keys, x, adj, masses, beam = batch(inputs)
    risks = {"beam": beam}
    for name, net in nets.items():
        pred = torch.cat(
            [net(a, b)[0] for a, b in zip(x.split(128), adj.split(128), strict=True)]
        )
        risks[name] = pred.exp().amax(1).tolist()
    forecasts = {}
    for i, (brief, key) in enumerate(keys):
        forecasts.setdefault(brief, {})[key] = {
            "kg": masses[i],
            **{m: r[i] for m, r in risks.items()},
        }
    return forecasts


def oracle(rows):
    truth = {}
    for row in rows:
        labels = {}
        for key, item in row["candidates"].items():
            risk = max(
                max(
                    load["max_mpa"] / STRESS,
                    load["peak_vertical_mm"] / TRAVEL,
                    max(m["ratio"] for m in load["members"]),
                )
                for load in item["loads"].values()
            )
            if (risk <= 1) != item["passed"] or item["eligible_for_design"]:
                raise ValueError("Invalid screen")
            labels[key] = {"kg": item["mass_kg"], "risk": risk}
        truth[row["id"]] = labels
    return truth


def run(out, workers):
    setup()
    root = out / "dataset"
    generate(root)
    print("Dataset complete", flush=True)
    nets = fit_all(root, out, workers)
    metadata = {
        "epochs": EPOCHS,
        "seeds": SEEDS,
        "torch": str(torch.__version__),
        "numpy": np.__version__,
    }
    (out / "versions.json").write_text(json.dumps(metadata, indent=2) + "\n")
    with (out / "predictions.jsonl").open("wb") as stream:
        for cell in CELLS:
            stream.write(encode(predict(records(root, cell, "inputs"), nets)))
    print("Closed predictions before reading held-out targets", flush=True)
    with (out / "oracle.jsonl").open("wb") as stream:
        for cell in CELLS:
            stream.write(encode(oracle(records(root, cell, "targets"))))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=OUTPUT / "transfer")
    parser.add_argument("--workers", type=int, default=1)
    args = parser.parse_args()
    run(args.out, args.workers)
