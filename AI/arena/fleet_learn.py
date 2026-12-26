"""Choose which of two designs gets a local sizing search, using only pre-search bills."""

import copy

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from .fleet_data import ROOT, SUPPORTS, N, cases
from .mechanics import OUT, save
from .packing_game import COST, count
from .report import paired


def features(plan):
    x = np.array(plan["sizes"])
    mm = np.array(plan["mm"])
    parts = []
    for k in range(len(COST)):
        pieces = mm[x == k]
        parts.extend(
            [
                len(pieces),
                count(pieces.tolist()),
                pieces.sum() / 12000,
                *(
                    np.histogram(
                        pieces, bins=[4000, 5000, 5999, 6500, 7000, 7500, 12001]
                    )[0]
                ),
            ]
        )
    return np.r_[plan["stock"] / 10000, plan["kg"] / 10000, np.array(parts) / 20]


def pair(row):
    before = []
    after = []
    for support in SUPPORTS:
        options = [r for r in row["plans"] if r["support"] == support]
        base = min(
            (r for r in options if r["source"] == "layout"), key=lambda p: p["kg"]
        )
        final = min(
            (r for r in options if r["index"] == base["index"]),
            key=lambda p: p["stock"],
        )
        before.append(features(base))
        after.append(features(final))
    return before, after


class Dispatch(nn.Module):
    def __init__(self, width):
        super().__init__()
        self.encode = nn.Sequential(
            nn.Linear(width, 64), nn.SiLU(), nn.Linear(64, 32), nn.LayerNorm(32)
        )
        self.predict = nn.Sequential(nn.Linear(32, 64), nn.SiLU(), nn.Linear(64, 32))
        self.value = nn.Sequential(nn.Linear(32, 32), nn.SiLU(), nn.Linear(32, 1))

    def forward(self, x):
        z = self.predict(self.encode(x))
        return self.value(z).squeeze(-1), z


def train(x, future, targets, mode, seed):
    torch.manual_seed(seed)
    rng = torch.Generator().manual_seed(seed + 100)
    net = Dispatch(x.size(-1))
    teacher = copy.deepcopy(net.encode).requires_grad_(False)
    opt = torch.optim.AdamW(net.parameters(), lr=0.002)
    best = float("inf")
    for epoch in range(70):
        for idx in torch.randperm(600, generator=rng).split(64):
            value, z = net(x[idx])
            error = F.smooth_l1_loss(value, targets[idx])
            if mode != "direct":
                # Shuffle entire future briefs so that support labels remain aligned.
                ids = idx if mode == "paired" else idx[torch.randperm(len(idx))]
                with torch.no_grad():
                    target = teacher(future[ids])
                error = (
                    error + 0.25 * (1 - F.cosine_similarity(z, target, dim=-1)).mean()
                )
            opt.zero_grad(set_to_none=True)
            error.backward()
            opt.step()
            with torch.no_grad():
                for a, b in zip(
                    teacher.parameters(), net.encode.parameters(), strict=True
                ):
                    a.lerp_(b, 0.02)
        with torch.no_grad():
            score = (net(x[600:700])[0] - targets[600:700]).abs().mean().item()
        if score < best:
            best = score
            winner = copy.deepcopy(net.state_dict())
    net.load_state_dict(winner)
    torch.save(winner, ROOT / f"dispatch-{mode}-{seed}.pt")
    with torch.no_grad():
        return net(x[700:])[0].numpy() * 250


def run(rows):
    if len(rows) != N:
        raise ValueError("Expected full benchmark")
    before, after = np.array([pair(r) for r in rows]).transpose(1, 0, 2, 3)
    # Positive when the extra restraint saves purchased steel, before any fee.
    target = (after[:, 0, 0] - after[:, 1, 0]) * 10000
    mu = before[:600].mean((0, 1))
    scale = before[:600].std((0, 1)).clip(0.01)
    save(ROOT / "dispatch-scale.json", {"mean": mu.tolist(), "scale": scale.tolist()})
    inputs = [
        torch.tensor(((m - mu) / scale).reshape(len(rows), -1), dtype=torch.float32)
        for m in (before, after)
    ]
    y = torch.tensor(target / 250, dtype=torch.float32)
    preds = {
        "released": np.full(300, -np.inf),
        "restored": np.full(300, np.inf),
        "stock": (before[700:, 0, 0] - before[700:, 1, 0]) * 10000,
        "installed": (before[700:, 0, 1] - before[700:, 1, 1]) * 10000,
    }
    for mode in ("direct", "paired", "shuffled"):
        preds[mode] = np.mean([train(*inputs, y, mode, k) for k in (1, 2, 3)], axis=0)
        print(mode, flush=True)
    result = {"fit": 600, "validation": 100, "test": 300, "fees": {}}
    for fee in (0, 100, 500):
        gap = target[700:] - fee
        regrets = {
            method: np.maximum(0, np.where(v > fee, -gap, gap))
            for method, v in preds.items()
        }
        result["fees"][fee] = {
            "methods": {
                name: {"mean_regret": float(a.mean()), "best": int(np.sum(a < 1e-6))}
                for name, a in regrets.items()
            },
            "paired_minus_direct": paired(regrets["paired"] - regrets["direct"]),
            "paired_minus_shuffled": paired(regrets["paired"] - regrets["shuffled"]),
        }
    return result


if __name__ == "__main__":
    torch.set_num_threads(1)
    out = run(cases())
    save(OUT / "fleet-learning.json", out)
    print(out)
