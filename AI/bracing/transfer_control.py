"""Repeat the original pair benchmark on the same labelled budgets and seeds."""

import json
import time

import torch
from pairs_train import Model, fit, tensors
from transfer_data import path, rows
from transfer_train import BUDGETS, SEEDS, filename

SMALL = ("gnn", "auxiliary")
KIND = {"gnn": "gnn", "auxiliary": "jepa"}


def train():
    torch.set_num_threads(1)
    data = tensors(list(rows("train")), training=True)
    source = json.loads(path("train").with_suffix(".json").read_text())["data_sha256"]
    for method in SMALL:
        for n in BUDGETS:
            batch = [v[:n] for v in data]
            for seed in SEEDS:
                start = time.monotonic()
                net = fit(batch, KIND[method], seed)
                record = {
                    "method": method,
                    "count": n,
                    "seed": seed,
                    "sources": {"train": source},
                    "steps": 40 * n // 32,
                    "seconds": time.monotonic() - start,
                    "parameters": sum(p.numel() for p in net.parameters()),
                }
                dest = filename(method, seed, n)
                torch.save({**record, "weights": net.state_dict()}, dest)
                dest.with_suffix(".json").write_text(
                    json.dumps(record, indent=2) + "\n"
                )
                print(method, n, seed, round(record["seconds"], 2), flush=True)


@torch.no_grad()
def small_scores(method, n, inputs):
    scores = []
    source = json.loads(path("train").with_suffix(".json").read_text())["data_sha256"]
    for seed in SEEDS:
        net = Model(KIND[method])
        saved = torch.load(
            filename(method, seed, n), map_location="cpu", weights_only=True
        )
        if (
            saved["method"],
            saved["seed"],
            saved["count"],
            saved["sources"]["train"],
        ) != (method, seed, n, source):
            raise ValueError("Wrong small-model checkpoint")
        net.load_state_dict(saved["weights"])
        scores.append(net.eval()(*inputs)[0])
    return torch.stack(scores).numpy()


def initial(group):
    public = [{k: r[k] for k in ("base", "model", "stacks")} for r in rows(group)]
    return tensors(public)[:5]


if __name__ == "__main__":
    train()
