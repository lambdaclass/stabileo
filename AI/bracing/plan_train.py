"""Learn the best achievable three-bay drift after each next action."""

import copy

import numpy as np
import torch
from pairs_train import stack_context
from plan_data import FINAL, PARTIAL, STATES, TRAIN, read_rows
from torch import nn
from torch.nn import functional as F
from train import WIDTH, Encoder

NEXT = torch.tensor(
    [
        [STATES.index(tuple(sorted((*s, a)))) if a not in s else 0 for a in range(6)]
        for s in PARTIAL
    ]
)
# Each row masks the terminal designs that cannot be reached from this state.
REACHABLE = np.array([[set(s) <= set(t) for t in FINAL] for s in STATES])


def features(row, placed, response):
    current = {**row, "base": response}
    x, adj, mask, pool, edges, desc, axis, center, _ = stack_context(current)
    used = np.zeros(6, dtype=bool)
    for j in placed:
        adj += edges[j]
        used[j] = True
    along = axis[:, None] == axis[None, :]
    distances = np.linalg.norm(center[:, None] - center[None, :], axis=2)
    drift = response["drift"] / row["base"]["drift"]
    info = np.column_stack(
        (
            desc,
            along @ used.astype(float),
            distances @ used / 10,
            np.full(6, len(placed)),
            np.full(6, drift),
        )
    )
    return x, adj, mask, pool, info, used


def as_tensors(items):
    return tuple(torch.from_numpy(np.stack(v)).float() for v in zip(*items))


def example(row):
    solutions = row.pop("responses")
    inputs = as_tensors(
        features(row, s, r) for s, r in zip(STATES, solutions, strict=True)
    )
    final = (
        np.array([r["drift"] for r in solutions[-len(FINAL) :]]) / row["base"]["drift"]
    )
    values = np.where(REACHABLE, final, np.inf).min(axis=1)
    target = torch.tensor(values, dtype=torch.float32)[NEXT].masked_fill(
        NEXT == 0, torch.inf
    )
    return (*inputs, (-30 * target).softmax(-1))


class Policy(nn.Module):
    def __init__(self):
        super().__init__()
        self.encoder = Encoder(11)
        self.predict = nn.Sequential(
            nn.Linear(WIDTH * 2 + 9, 48), nn.SiLU(), nn.Linear(48, WIDTH)
        )
        self.score = nn.Sequential(nn.SiLU(), nn.Linear(WIDTH, 1))

    def forward(self, x, adj, mask, pool, info, used):
        h = self.encoder(x, adj, mask)
        avg = h.sum(1, keepdim=True) / mask.sum(1, keepdim=True)
        z = self.predict(torch.cat((pool @ h, avg.expand(-1, 6, -1), info), dim=-1))
        return self.score(z).squeeze(-1).masked_fill(used.bool(), -1e8), z


def fit(data, seed, jepa):
    torch.manual_seed(seed)
    model = Policy()
    teacher = copy.deepcopy(model.encoder).requires_grad_(False)
    opt = torch.optim.AdamW(model.parameters(), lr=0.004)
    n = len(PARTIAL)
    for _ in range(20):
        for idx in torch.randperm(len(data[0])).split(16):
            x, adj, mask, pool, info, used, targets = (v[idx] for v in data)
            current = [v[:, :n].flatten(0, 1) for v in (x, adj, mask, pool, info, used)]
            scores, z = model(*current)
            loss = F.cross_entropy(scores, targets.flatten(0, 1))
            if jepa:
                with torch.no_grad():
                    h = teacher(x.flatten(0, 1), adj.flatten(0, 1), mask.flatten(0, 1))
                    embeddings = (pool.flatten(0, 1) @ h).view(
                        len(idx), len(STATES), 6, WIDTH
                    )
                    future = embeddings[:, NEXT, torch.arange(6)].flatten(0, 1)
                error = 1 - F.cosine_similarity(z, future, dim=-1)
                loss = loss + 0.5 * error[current[-1] == 0].mean()
            opt.zero_grad()
            loss.backward()
            opt.step()
            if jepa:
                with torch.no_grad():
                    for t, p in zip(teacher.parameters(), model.encoder.parameters()):
                        t.lerp_(p, 0.02)
    return model


if __name__ == "__main__":
    examples = []
    for row in read_rows():
        if row["id"] in TRAIN:
            assert row["split"] == "train"
            examples.append(example(row))
    assert len(examples) == len(TRAIN)
    data = tuple(torch.stack(v) for v in zip(*examples))
    del examples
    for mode in ("gnn", "jepa"):
        for seed in range(3):
            model = fit(data, seed, mode == "jepa")
            torch.save(model.state_dict(), f"{mode}{seed}.pt")
            print(mode, seed, flush=True)
