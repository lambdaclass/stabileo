"""Compare a signed force decoder with learning a correction to vertical equilibrium."""

import argparse

import numpy as np
import torch
from data import BASIS, digest, mask, solver_input
from force_data import GROUPS, OUT, pack, read, scenario
from forces import vertical
from model import SEEDS, Forecast, checkpoint, load, orient
from torch import nn
from torch.nn import functional as F

HEADS = ("decoder", "correction")
# Normalize forces in kN after removing gravity shared by all layouts.
SCALE = torch.tensor([10.0, 10.0, 3.0, 3.0, 2.0])[:, None, None]


def frozen():
    return [load("jepa", seed) for seed in SEEDS]


def physics(row, edits, basis):
    """Reconstruct the original reduced estimate for each of the five patterns."""
    nx, ny, nz = row["layout"]
    n = (nx + 1) * (ny + 1)
    increments = basis[:, :n, :, :nz].transpose(0, 2, 3, 1, 4)
    xy = np.pad(increments.cumsum(2), ((0, 0), (0, 0), (1, 0), (0, 0), (0, 0))).reshape(
        len(edits), 5, -1, 2
    )
    return torch.from_numpy(
        np.array(
            [
                [
                    pack(row, *vertical(solver_input(row, e, w), n, u))
                    for w, u in zip(BASIS, steps)
                ]
                for e, steps in zip(edits, xy)
            ]
        )
    ).float()


def features(row, edits, ensemble):
    forecast = Forecast(ensemble, row)
    basis = forecast.basis(edits)
    nodes, _, edges, signs, valid, scale, _ = forecast.g
    movement = orient(
        torch.from_numpy(basis)[None] / scale[:, None, None, :, None, None], signs
    )[0]
    # Distinguish the two ends of each incident brace in local coordinates.
    incident = edges[..., 8:9] * edges[..., 6:8]
    relation = torch.cat([edges, incident], -1)[0]
    action = torch.einsum("ae,xnef->axnf", torch.from_numpy(mask(edits)), relation)
    x = torch.cat([nodes.expand(len(edits), -1, -1, -1), action, movement], -1)
    # Scalar compression sees the sign of the load and its spatial gradient.
    sx = signs[0, ..., 4]
    parity = torch.stack([sx, signs[0, ..., 1], torch.ones_like(sx)], -1)
    active = torch.cat([valid[0], valid[0, :, :1]], -1)
    gravity = 30 * torch.cat(
        [valid[0].flip(1).cumsum(1).flip(1), valid[0].sum(1, keepdim=True)], -1
    )
    baseline = physics(row, edits, basis)
    baseline[:, 4] -= gravity
    return x, parity, active, gravity, baseline / SCALE


def fingerprints():
    return [digest(checkpoint("jepa", s)) for s in SEEDS]


def cache(group, ensemble):
    start, size = GROUPS[group]
    parts = [
        features(*scenario(group, i)[:2], ensemble) for i in range(start, start + size)
    ]
    torch.save(
        {
            "ensemble": fingerprints(),
            "features": tuple(torch.stack(p) for p in zip(*parts)),
        },
        OUT / f"{group}-features.pt",
    )
    print("Prepared", group, size, flush=True)


def dataset(group):
    truth, _ = read(group)
    saved = torch.load(
        OUT / f"{group}-features.pt", map_location="cpu", weights_only=True
    )
    if saved["ensemble"] != fingerprints():
        raise ValueError("Geometry model changed. Rebuild cached predictions.")
    tensors = saved["features"]
    target = torch.tensor(truth, dtype=torch.float32)
    target[:, :, 4] -= tensors[3][:, None]
    return tensors, target / SCALE


class Head(nn.Module):
    def __init__(self, kind):
        super().__init__()
        self.correct = kind == "correction"
        inputs = 48 + (15 if self.correct else 0)
        self.net = nn.Sequential(
            nn.Linear(inputs, 80),
            nn.SiLU(),
            nn.Linear(80, 80),
            nn.SiLU(),
            nn.Linear(80, 64),
            nn.SiLU(),
            nn.Linear(64, 15),
        )

    def forward(self, x, parity, active, gravity, base):
        # Axis order is X, Y. The same decoder serves both orientations.
        sign = parity[:, None, ..., None]
        if self.correct:
            oriented = torch.stack(
                [base[:, :, [0, 2, 4]], base[:, :, [1, 3, 4]]], 2
            ).transpose(3, 4)
            x = torch.cat([x, (oriented * sign).flatten(-2)], -1)
        y = self.net(x).unflatten(-1, (3, 5)) * sign
        a, b = y.unbind(2)
        result = torch.stack(
            [
                a[..., 0, :],
                b[..., 0, :],
                a[..., 1, :],
                b[..., 1, :],
                (a[..., 2, :] + b[..., 2, :]) * 0.5,
            ],
            2,
        )
        if self.correct:
            result = result + base
        # Enforce the known total gravity reaction for every basis vector.
        result = result * active[:, None, None]
        supports = result[..., -1]
        valid = active[:, None, None, :, -1]
        mismatch = supports.sum(-1, keepdim=True) / valid.sum(-1, keepdim=True)
        return torch.cat(
            [result[..., :-1], (supports - mismatch * valid).unsqueeze(-1)], -1
        )


def delta(values):
    return values[:, 1::2] - values[:, ::2]


def fit(kind, seed, epochs=32):
    torch.manual_seed(seed)
    features, target = dataset("train")
    dev, labels = dataset("dev")
    m = Head(kind)
    opt = torch.optim.AdamW(m.parameters(), lr=0.003)
    decay = torch.optim.lr_scheduler.CosineAnnealingLR(opt, epochs, eta_min=0.00015)
    best = float("inf")
    for epoch in range(epochs):
        for ids in torch.randperm(len(target)).split(48):
            pred = m(*(x[ids] for x in features))
            t = target[ids]
            loss = F.smooth_l1_loss(pred, t, beta=0.1) + F.smooth_l1_loss(
                delta(pred), delta(t), beta=0.1
            )
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
        decay.step()
        with torch.no_grad():
            error = (delta(m(*dev)) - delta(labels)) * SCALE
            score = error.abs().sum().item() / (
                dev[2].sum().item() * error.shape[1] * 5
            )
        if not np.isfinite(score):
            raise ValueError("Diverged")
        if score < best:
            best = score
            torch.save(
                {
                    "model": m.state_dict(),
                    "kind": kind,
                    "seed": seed,
                    "epoch": epoch + 1,
                    "ensemble": fingerprints(),
                    "dev_mae": score,
                },
                OUT / f"{kind}-{seed}.pt",
            )
        if (epoch + 1) % 8 == 0:
            print(kind, seed, epoch + 1, round(best, 5), flush=True)


def trained(kind, seed):
    state = torch.load(OUT / f"{kind}-{seed}.pt", map_location="cpu", weights_only=True)
    if (state["kind"], state["seed"], state["ensemble"]) != (
        kind,
        seed,
        fingerprints(),
    ):
        raise ValueError("Mismatched force checkpoint")
    net = Head(kind)
    net.load_state_dict(state["model"])
    return net.eval()


if __name__ == "__main__":
    torch.set_num_threads(1)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("task", choices=["cache", *HEADS])
    parser.add_argument("--seed", type=int, choices=SEEDS)
    args = parser.parse_args()
    if args.task == "cache":
        OUT.mkdir(exist_ok=True, parents=True)
        models = frozen()
        for group in ("dev", "train"):
            cache(group, models)
    else:
        for seed in SEEDS if args.seed is None else [args.seed]:
            fit(args.task, seed)
