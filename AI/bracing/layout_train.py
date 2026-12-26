"""Score complete triples from the unbraced state, with optional JEPA supervision."""

import copy
import json
from pathlib import Path

import numpy as np
import torch
from pairs_train import stack_context
from plan_data import FINAL, TRAIN
from torch import nn
from torch.nn import functional as F
from train import WIDTH, Encoder

TRIPLES = np.array(FINAL)
PAIRS = np.array([[0, 1], [0, 2], [1, 2]])


def describe(row):
    """Use only input geometry and the unbraced response, even during training."""
    x, adj, mask, pool, edges, desc, axis, center, state = stack_context(row)
    # Summarize parallel and perpendicular interactions in each triple. Order
    # the two directions by the strongest projected unbraced extension.
    energy = desc[:, 0]
    primary = axis[energy.argmax()]
    select = np.eye(6)[TRIPLES].sum(1)
    parts = []
    for direction in (primary, 1 - primary):
        keep = select * (axis == direction)
        values = keep[:, :, None] * desc[None, :, :]
        excluded = (1 - select) * (axis == direction)
        parts.extend(
            [keep.sum(1), values.sum(1), values.max(1), (excluded * energy).max(1)]
        )
    a, b = TRIPLES[:, PAIRS].transpose(2, 0, 1)
    distance = np.linalg.norm(center[a] - center[b], axis=-1) / 10
    parallel = axis[a] == axis[b]
    for same in (parallel, ~parallel):
        spacing = same * distance
        parts.extend([spacing.sum(1), spacing.max(1)])
    pair_features = np.column_stack(parts)
    incidence = select @ pool / 3
    return (x, adj, mask, incidence, pair_features), state, edges


def training_case(row):
    context, state, edges = describe(row)
    future = row["responses"][-len(FINAL) :]
    after = np.stack([state(np.asarray(s["u"])) for s in future])
    act = edges[TRIPLES].sum(1)
    ratio = np.array([s["drift"] / row["base"]["drift"] for s in future])
    return (*context, after, act, ratio)


def tensors(items):
    return tuple(torch.from_numpy(np.stack(v)).float() for v in zip(*items))


class Ranker(nn.Module):
    def __init__(self):
        super().__init__()
        self.encoder = Encoder(11)
        self.predict = nn.Sequential(
            nn.Linear(WIDTH * 2 + 28, 64), nn.SiLU(), nn.Linear(64, WIDTH)
        )
        self.rank = nn.Sequential(nn.SiLU(), nn.Linear(WIDTH, 1))

    def forward(self, x, adj, mask, pool, desc):
        h = self.encoder(x, adj, mask)
        avg = h.sum(1, keepdim=True) / mask.sum(1, keepdim=True)
        z = self.predict(
            torch.cat((pool @ h, avg.expand(-1, len(FINAL), -1), desc), -1)
        )
        return self.rank(z).squeeze(-1), z


def fit(data, seed, jepa):
    torch.manual_seed(seed)
    model = Ranker()
    teacher = copy.deepcopy(model.encoder).requires_grad_(False)
    opt = torch.optim.AdamW(model.parameters(), lr=0.004)
    for _ in range(45):
        for ids in torch.randperm(len(data[0])).split(32):
            x, adj, mask, pool, desc, after, act, ratio = (v[ids] for v in data)
            scores, z = model(x, adj, mask, pool, desc)
            loss = F.cross_entropy(scores, (-25 * ratio).softmax(-1))
            if jepa:
                with torch.no_grad():
                    future = teacher(
                        after.flatten(0, 1),
                        (adj[:, None] + act).flatten(0, 1),
                        mask.repeat_interleave(len(FINAL), dim=0),
                    )
                    ref = (pool[..., None] * future.view(*pool.shape, WIDTH)).sum(2)
                loss = loss + 0.5 * (1 - F.cosine_similarity(z, ref, dim=-1)).mean()
            opt.zero_grad()
            loss.backward()
            opt.step()
            if jepa:
                with torch.no_grad():
                    for t, p in zip(
                        teacher.parameters(), model.encoder.parameters(), strict=True
                    ):
                        t.lerp_(p, 0.02)
    return model.eval()


if __name__ == "__main__":
    # Reuse the original training cohort. Test and validation cases are excluded.
    examples = {}
    with Path("../planner/plans.jsonl").open() as f:
        for line in f:
            row = json.loads(line)
            if row["id"] in TRAIN:
                assert row["split"] == "train" and row["id"] not in examples
                examples[row["id"]] = training_case(row)
    assert set(examples) == set(TRAIN)
    data = tensors(examples[i] for i in TRAIN)
    del examples
    for name in ("gnn", "jepa"):
        for seed in range(3):
            model = fit(data, seed, name == "jepa")
            torch.save(model.state_dict(), f"{name}{seed}.pt")
            print(name, seed, flush=True)
