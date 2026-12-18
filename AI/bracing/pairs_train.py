"""Rank 15 paired modifications per building. Only train batches include solved candidates."""

import copy
import itertools
import json
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from train import WIDTH, Encoder

ROOT = Path.cwd()
PAIRS = np.array(list(itertools.combinations(range(6), 2)))
N = 48


def stack_context(r):
    m = r["model"]
    xyz = np.array([[p[k] for k in "xyz"] for p in m["nodes"].values()])
    n = len(xyz)
    u = np.array(r["base"]["u"])
    h = xyz[:, 2][xyz[:, 2] > 0].min()
    scale = h * r["base"]["drift"]
    adj = np.zeros((N, N))
    lower = np.arange(n)
    stiff = np.zeros(n)
    # In memory the map keys are integers. JSON converts them to strings.
    inertia = {s["id"]: s["iy"] for s in m["sections"].values()}
    for e in m["elements"].values():
        i, j = e["nodeI"] - 1, e["nodeJ"] - 1
        adj[i, j] = adj[j, i] = 1
        if e["sectionId"] in (1, 4):
            lower[j] = i
            stiff[j] = inertia[e["sectionId"]] * 1e4
    mask = (np.arange(N) < n)[:, None]

    def state(v):
        d = (v - v[lower]) / scale
        data = np.column_stack(
            (xyz / 10, stiff, abs(v) / scale, abs(d), np.linalg.norm(d[:, :2], axis=1))
        )
        return np.pad(data, ((0, N - n), (0, 0)))

    i, j = (np.array(r["stacks"]) - 1).transpose(2, 0, 1)
    vec = xyz[j] - xyz[i]
    length = np.linalg.norm(vec, axis=-1)
    assert np.allclose(length, length[0, 0])
    extension = (((u[j] - u[i]) * vec).sum(-1) / length) / scale
    energy = (extension**2).mean(1)
    axis = (abs(vec[:, 0, 1]) > 0).astype(int)
    nodes = np.concatenate((i, j), axis=1)
    center = xyz[nodes].mean(1)
    incidence = np.zeros((6, N))
    incidence[np.arange(6)[:, None], nodes] = 1
    incidence /= incidence.sum(1, keepdims=True)
    action = np.zeros((6, N, N))
    action[np.arange(6)[:, None], i, j] = 1
    action += action.transpose(0, 2, 1).copy()
    delta = abs((u - u[lower]) / scale)
    oriented = delta[nodes][:, :, 0:2]
    peak = oriented.max(1)[np.arange(6), axis]
    other = oriented.max(1)[np.arange(6), 1 - axis]
    desc = np.column_stack(
        (energy, abs(extension).max(1), peak, other, stiff[nodes].mean(1))
    )
    return state(u), adj, mask, incidence, action, desc, axis, center, state


def context(r):
    x, adj, mask, incidence, action, desc, axis, center, state = stack_context(r)
    p, q = PAIRS.T
    parallel = axis[p] == axis[q]
    spacing = np.linalg.norm(center[p] - center[q], axis=1) / 10
    shared = ((incidence[p] * incidence[q]) > 0).any(1)
    pair = np.column_stack(
        (desc[p] + desc[q], abs(desc[p] - desc[q]), parallel, spacing, shared)
    )
    return (x, adj, mask, incidence, pair, action), state


def tensors(rows, training=False):
    cases = []
    for r in rows:
        ctx, state = context(r)
        if training:
            future = np.stack([state(np.array(o["u"])) for o in r["results"]])
            ratios = [o["drift"] / r["base"]["drift"] for o in r["results"]]
            ctx = (*ctx, future, ratios)
        cases.append(ctx)
    return tuple(torch.tensor(np.stack(v), dtype=torch.float32) for v in zip(*cases))


class Model(nn.Module):
    def __init__(self, mode):
        super().__init__()
        self.mode = mode
        self.encoder = Encoder(11)
        self.register_buffer("pairs", torch.tensor(PAIRS.T))
        self.predict = nn.Sequential(
            nn.Linear(13 + (0 if mode == "mlp" else 3 * WIDTH), 48),
            nn.SiLU(),
            nn.Linear(48, WIDTH),
        )
        self.rank = nn.Sequential(nn.SiLU(), nn.Linear(WIDTH, 1))

    def forward(self, x, adj, mask, inc, pair):
        if self.mode != "mlp":
            h = self.encoder(x, adj, mask)
            s = inc @ h
            p, q = self.pairs
            mean = h.sum(1, keepdim=True) / mask.sum(1, keepdim=True)
            pair = torch.cat(
                (
                    pair,
                    s[:, p] + s[:, q],
                    abs(s[:, p] - s[:, q]),
                    mean.expand(-1, 15, -1),
                ),
                -1,
            )
        z = self.predict(pair)
        return self.rank(z).squeeze(-1), z


def fit(data, mode, seed):
    torch.manual_seed(seed)
    model = Model(mode)
    teacher = copy.deepcopy(model.encoder).requires_grad_(False)
    opt = torch.optim.AdamW(model.parameters(), lr=0.004)
    p, q = model.pairs
    for _ in range(40):
        for idx in torch.randperm(len(data[0])).split(32):
            x, adj, mask, inc, pair = [v[idx] for v in data[:5]]
            scores, z = model(x, adj, mask, inc, pair)
            loss = F.cross_entropy(scores, (-12 * data[-1][idx]).softmax(-1))
            if mode == "jepa":
                with torch.no_grad():
                    act = data[5][idx]
                    a = adj[:, None] + act[:, p] + act[:, q]
                    after = data[6][idx]
                    h = teacher(
                        after.flatten(0, 1),
                        a.flatten(0, 1),
                        mask.repeat_interleave(15, 0),
                    )
                    pooled = (inc[:, p] + inc[:, q]) * 0.5
                    ref = (pooled[:, :, :, None] * h.view(len(idx), 15, N, WIDTH)).sum(
                        2
                    )
                loss = loss + 0.5 * (1 - F.cosine_similarity(z, ref, dim=-1)).mean()
            opt.zero_grad()
            loss.backward()
            opt.step()
            if mode == "jepa":
                with torch.no_grad():
                    for t, v in zip(teacher.parameters(), model.encoder.parameters()):
                        t.lerp_(v, 0.02)
    return model.eval()


if __name__ == "__main__":
    train = []
    for line in (ROOT / "frames.jsonl").open():
        r = json.loads(line)
        if r["split"] == "train":
            train.append(r)
    assert len(train) == 320
    data = tensors(train, True)
    for mode in ["mlp", "gnn", "jepa"]:
        for seed in range(3):
            net = fit(data, mode, seed)
            torch.save(net.state_dict(), ROOT / f"{mode}{seed}.pt")
            print(mode, seed, flush=True)
