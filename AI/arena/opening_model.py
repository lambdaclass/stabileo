"""Predict the static screen and installed kg of a proposed brace layout."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from .mechanics import OUT, save
from .openings import ROOT, fixture, table
from .rewire import ROOF
from .rewire_search import View

SEEDS = (1, 2, 3)


def layout_mask(game):
    return np.array([[i in k for i in range(40)] for k in game.space.layouts], bool)


def load(job):
    split, row = job
    if "unresolved" in row:
        raise ValueError(row)
    game = fixture(split, row["seed"], row["kind"])
    with np.load(table(split, game.seed), allow_pickle=False) as data:
        np.testing.assert_array_equal(data["sizes"], game.x)
        np.testing.assert_array_equal(data["layouts"], layout_mask(game))
        return game, data["gain"], data["buy"]


def jobs(split):
    return [(split, r) for r in json.loads((ROOT / f"{split}.json").read_text())]


def inputs(game):
    x, nominal = game.features()
    view = View(x, game.space.children, game.space.depth, nominal)
    p = game.ground
    b = p.b
    # Only the starting analysis and known geometry are available for inference.
    info = np.r_[
        np.array([v[0] for v in p.d.points[:2]]) - [0, b.span],
        b.shift1,
        b.shift2,
        p.lengths[game.offset + np.array(ROOF)] / 8,
    ]
    layout = layout_mask(game)[:, list(ROOF)].astype(float)
    removed = np.maximum(layout[0] - layout, 0)
    k = np.array(game.space.layouts[0])
    utilization = np.zeros(40)
    utilization[k] = game.start.ratios[:, game.offset :].max(0)
    intensity = removed * utilization[list(ROOF)]
    data = np.column_stack(
        (
            x,
            np.tile(info, (len(x), 1)),
            intensity,
            intensity.max(1),
            intensity.sum(1),
            removed.sum(1) / 8,
        )
    )
    return view, data.astype("f")


def training_data(job):
    game, gain, _ = load(job)
    _, x = inputs(game)
    return x[1:], gain[1:]


class Predictor(nn.Module):
    def __init__(self, width):
        super().__init__()
        self.layers = nn.Sequential(
            nn.Linear(width, 96),
            nn.SiLU(),
            nn.Linear(96, 64),
            nn.SiLU(),
            nn.Linear(64, 2),
        )

    def forward(self, x):
        return self.layers(x)


def loss(y, gain):
    valid = torch.isfinite(gain)
    classification = F.binary_cross_entropy_with_logits(y[:, 0], valid.float())
    if not valid.any():
        return classification
    return classification + F.smooth_l1_loss(y[valid, 1], gain[valid] / 200)


def train(seed, train_data, val_data):
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    x, y = train_data
    vx, vy = val_data
    net = Predictor(x.shape[1])
    opt = torch.optim.AdamW(net.parameters(), lr=0.003)
    best = float("inf")
    history = []
    for epoch in range(20):
        for idx in torch.randperm(len(x)).split(512):
            err = loss(net(x[idx]), y[idx])
            opt.zero_grad(set_to_none=True)
            err.backward()
            nn.utils.clip_grad_norm_(net.parameters(), 2, error_if_nonfinite=True)
            opt.step()
        with torch.no_grad():
            value = loss(net(vx), vy).item()
        history.append(value)
        if value < best:
            best = value
            torch.save(net.state_dict(), ROOT / f"predictor-{seed}.pt")
    print(seed, len(y), best, flush=True)
    return history


@lru_cache(maxsize=1)
def models(width):
    nets = []
    for seed in SEEDS:
        net = Predictor(width)
        net.load_state_dict(
            torch.load(
                ROOT / f"predictor-{seed}.pt", map_location="cpu", weights_only=True
            )
        )
        nets.append(net.eval())
    return nets


@torch.inference_mode()
def forecast(x):
    y = torch.stack([net(torch.from_numpy(x)) for net in models(x.shape[1])])
    return y[:, :, 0].sigmoid().mean(0).numpy(), y[:, :, 1].mean(0).numpy() * 200


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()
    torch.set_num_threads(1)
    data = []
    with ProcessPoolExecutor(args.workers) as pool:
        for split in ("train", "validation"):
            pairs = list(pool.map(training_data, jobs(split)))
            data.append(
                tuple(
                    torch.from_numpy(np.concatenate(a)).float()
                    for a in zip(*pairs, strict=True)
                )
            )
    save(OUT / "opening-training.json", [train(seed, *data) for seed in SEEDS])
