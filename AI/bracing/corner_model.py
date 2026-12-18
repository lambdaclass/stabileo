"""Predict the effect of three brace stacks on motion at the four corners."""

import copy
import json
from pathlib import Path

import numpy as np
import torch
from layout_train import TRIPLES, tensors
from plan_data import FINAL, TRAIN
from torch import nn
from torch.nn import functional as F

# Local coordinates point into the building from each corner. Sharing the
# network over both axis orders makes the ranking invariant to plan rotations.
SIGNS = np.array([[x, y] for x in (1, -1) for y in (1, -1)])
MEMBERSHIP = np.eye(6)[TRIPLES].sum(1)
WIDTH = 32
WEIGHTS = {"supervised": 0, "light": 0.05, "jepa": 0.5}


def inputs(row):
    model = row["model"]
    xyz = np.array(
        [
            [p[k] for k in "xyz"]
            for p in sorted(model["nodes"].values(), key=lambda p: p["id"])
        ]
    )
    extent = xyz[:, :2].max(0)
    floors = np.unique(xyz[:, 2])
    h = floors[1]
    bay = np.unique(xyz[:, 0])[1]
    positions = (1 - SIGNS) * extent / 2
    corner_ids = np.array([np.flatnonzero((xyz[:, :2] == p).all(1)) for p in positions])
    corner_ids = np.take_along_axis(corner_ids, xyz[corner_ids, 2].argsort(1), axis=1)
    scale = h * row["base"]["drift"]

    def motion(displacements):
        u = np.asarray(displacements)[..., corner_ids, :2]
        d = np.diff(u, axis=-2) * SIGNS[:, None, :] / scale
        # Each corner sees the two signed horizontal components on each story.
        return np.pad(
            d.swapaxes(-1, -2), [(0, 0)] * (d.ndim - 1) + [(0, 4 - len(floors))]
        )

    sections = {v["id"]: v for v in model["sections"].values()}
    # Compare horizontal stiffness of two diagonals to fixed-end columns.
    stiffness = 2 * sections[3]["a"] * bay**2 / (bay**2 + h**2) ** 1.5
    columns = len(model["supports"])
    relative = stiffness * h**3 / (12 * sections[1]["iy"] * columns)
    geometry = [
        relative,
        sections[2]["iy"] / sections[1]["iy"] * h / bay,
        h / bay,
        len(floors) - 3,
    ]
    a, b = xyz[np.array(row["stacks"])[:, 0] - 1, :2].transpose(1, 0, 2)
    parallel = abs(a - b) > 0
    center = (a + b) / 2
    coord = (center[None, :, :] - positions[:, None, :]) * SIGNS[:, None, :] / extent
    near = parallel[None, :, :] & (coord[:, :, ::-1] < 0.5)
    far = parallel[None, :, :] & ~near
    # Aggregate candidate edges on the two incident and two opposite facades.
    edge = np.stack(
        [near, far, near * coord, far * coord, near * coord * (1 - coord)], -1
    )
    action = np.einsum("lb,cbaf->lcaf", MEMBERSHIP, edge)
    aspect = extent / extent[::-1]
    static = np.broadcast_to(geometry, (4, 2, len(geometry)))
    context = np.concatenate(
        (static, np.broadcast_to(aspect[None, :, None], (4, 2, 1))), -1
    )
    before = motion(row["base"]["u"])
    translation = (before * SIGNS[:, :, None]).mean(0) * SIGNS[:, :, None]
    # Separate average sway from the difference across opposite corners.
    twist = before - translation
    context = np.concatenate((context, translation, twist * 4, translation**2), -1)
    return (before, context, action), motion


def training_case(row):
    context, motion = inputs(row)
    future = row["responses"][-len(FINAL) :]
    after = motion([s["u"] for s in future])
    ratio = np.array([s["drift"] / row["base"]["drift"] for s in future])
    return *context, after, ratio


def local(x):
    return torch.cat([x, x.flip(-2)], dim=-1)


class CornerRanker(nn.Module):
    def __init__(self):
        super().__init__()
        self.encoder = nn.Sequential(
            nn.Linear(6, WIDTH), nn.SiLU(), nn.Linear(WIDTH, WIDTH)
        )
        self.predict = nn.Sequential(
            nn.Linear(WIDTH + 38, 64), nn.SiLU(), nn.Linear(64, WIDTH)
        )
        self.projection = nn.Sequential(nn.SiLU(), nn.Linear(WIDTH, WIDTH))
        self.rank = nn.Sequential(nn.SiLU(), nn.Linear(WIDTH, 1))

    def forward(self, before, geometry, action):
        initial = torch.cat([self.encoder(local(before)), local(geometry)], dim=-1)
        message = torch.cat(
            [initial[:, None].expand(-1, action.size(1), -1, -1, -1), local(action)],
            dim=-1,
        )
        z = self.predict(message)
        scores = self.rank(z).squeeze(-1).mean(-1)
        # Smooth worst-corner pooling, with higher logits for lower movement.
        return -torch.logsumexp(-scores, dim=-1), z


def changes(z):
    centered = z - z.mean(dim=1, keepdim=True)
    return centered / (centered.square().mean(dim=(1, -1), keepdim=True) + 1e-6).sqrt()


def fit(data, seed, weight):
    torch.manual_seed(seed)
    net = CornerRanker()
    target = copy.deepcopy(net.encoder).requires_grad_(False)
    optimizer = torch.optim.AdamW(net.parameters(), lr=0.005)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(
        optimizer, 80, eta_min=0.0004
    )
    for _ in range(80):
        for batch in torch.randperm(len(data[0])).split(32):
            before, context, action, after, ratio = (x[batch] for x in data)
            scores, pred = net(before, context, action)
            loss = F.cross_entropy(scores, (-40 * ratio.log()).softmax(1))
            if weight:
                with torch.no_grad():
                    future = target(local(after))
                loss = loss + weight * F.mse_loss(
                    changes(net.projection(pred)), changes(future)
                )
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
            if weight:
                with torch.no_grad():
                    for t, p in zip(
                        target.parameters(), net.encoder.parameters(), strict=True
                    ):
                        t.lerp_(p, 0.02)
        scheduler.step()
    return net.eval()


def data():
    examples = {}
    with Path("../planner/plans.jsonl").open() as f:
        for line in f:
            r = json.loads(line)
            if r["id"] in TRAIN:
                assert r["split"] == "train" and r["id"] not in examples
                examples[r["id"]] = training_case(r)
    assert set(examples) == set(TRAIN)
    return tensors(examples[i] for i in TRAIN)


if __name__ == "__main__":
    train = data()
    for name, weight in WEIGHTS.items():
        for seed in range(3):
            net = fit(train, seed, weight)
            torch.save(net.state_dict(), f"{name}{seed}.pt")
            print(name, seed, flush=True)
