"""Compare a motion heuristic, supervised GNN, and the same GNN with JEPA loss."""

import copy
import json
from collections import Counter
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

torch.set_num_threads(2)
WIDTH = 24
N = 36  # up to 3 x 3 joints on four levels including foundations


def inputs(row, option):
    """Candidate in local coordinates. Only the target branch sees its solved response."""
    m = row["model"]
    xyz = np.array([[p[a] for a in "xyz"] for p in m["nodes"].values()])
    n = len(xyz)
    load = np.zeros_like(xyz)
    for item in m["loads"]:
        d = item["data"]
        load[d["nodeId"] - 1] = [d["fx"], d["fy"], d["fz"]]
    adjacency = np.zeros((N, N))
    below = np.arange(n)
    for edge in m["elements"].values():
        i, j = edge["nodeI"] - 1, edge["nodeJ"] - 1
        adjacency[i, j] = adjacency[j, i] = 1
        if edge["sectionId"] == 1:
            below[j] = i
    action = np.zeros((N, N))
    i, j = np.array(option["braces"]).T - 1
    action[i, j] = action[j, i] = 1
    # Rotate/reflect the coordinate basis into the proposed bracing plane.
    a = int(xyz[i[0], 0] == xyz[j[0], 0])
    b = 1 - a
    side = 1 if xyz[i[0], b] == 0 else -1
    h = xyz[j[0], 2]
    scale = h * row["drift"]
    origin = xyz[np.r_[i, j]].mean(0)
    pos = (xyz - origin)[:, [a, b, 2]] * [1, side, 1] / 6
    pos[:, 2] = xyz[:, 2] / 10
    shear = load[:, [a, b]] * [1, side] / 5
    props = np.tile([m["sections"][str(k)]["iy"] * 1e4 for k in (1, 2)], (n, 1))

    def state(displacement):
        u = np.array(displacement)[:, [a, b, 2]] * [1, side, 1] / scale
        delta = u - u[below]
        x = np.column_stack((pos, shear, props, u, delta, abs(delta), xyz[:, 2] == 0))
        return np.pad(x, ((0, N - n), (0, 0)))

    vec = xyz[j] - xyz[i]
    u = np.asarray(row["displacement"])
    extensions = ((u[j] - u[i]) * vec).sum(1) / np.linalg.norm(vec, axis=1)
    heuristic = np.square(extensions).sum()
    mask = (np.arange(N) < n)[:, None]
    return (state(u), adjacency, action, mask), heuristic, state


def features(row, option):
    context, heuristic, state = inputs(row, option)
    return (
        *context,
        state(option["displacement"]),
        option["drift"] / row["drift"],
        heuristic,
    )


def batch(rows):
    values = [features(r, op) for r in rows for op in r["options"]]
    return tuple(torch.tensor(np.stack(v), dtype=torch.float32) for v in zip(*values))


class Encoder(nn.Module):
    def __init__(self, dim):
        super().__init__()
        self.input = nn.Linear(dim, WIDTH)
        self.message = nn.Linear(2 * WIDTH, WIDTH)

    def forward(self, x, adj, mask):
        h = F.silu(self.input(x)) * mask
        neighbors = torch.bmm(adj, h) / adj.sum(-1, keepdim=True).clamp_min(1)
        return (h + F.silu(self.message(torch.cat([h, neighbors], -1)))) * mask


class Ranker(nn.Module):
    def __init__(self, dim):
        super().__init__()
        self.encoder = Encoder(dim)
        self.predict = nn.Sequential(
            nn.Linear(3 * WIDTH + 1, WIDTH), nn.SiLU(), nn.Linear(WIDTH, WIDTH)
        )
        self.score = nn.Sequential(
            nn.Linear(2 * WIDTH, WIDTH), nn.SiLU(), nn.Linear(WIDTH, 1)
        )

    def forward(self, x, adj, action, mask):
        h = self.encoder(x, adj, mask)
        active = (action.sum(-1, keepdim=True) > 0).float()
        avg = h.sum(1, keepdim=True) / mask.sum(1, keepdim=True)
        message = torch.bmm(action, h)
        z = (
            h + self.predict(torch.cat([h, message, avg.expand_as(h), active], -1))
        ) * mask
        pooled = torch.cat(
            [(z * active).sum(1) / active.sum(1), z.sum(1) / mask.sum(1)], -1
        )
        return self.score(pooled).view(-1, 4), z


def fit(data, seed, jepa):
    torch.manual_seed(seed)
    net = Ranker(data[0].size(-1))
    teacher = copy.deepcopy(net.encoder).requires_grad_(False)
    optimizer = torch.optim.AdamW(net.parameters(), lr=0.003)
    for epoch in range(35):
        for groups in torch.randperm(len(data[0]) // 4).split(24):
            idx = (groups[:, None] * 4 + torch.arange(4)).flatten()
            x, adj, act, mask, future, ratio, _ = [v[idx] for v in data]
            scores, z = net(x, adj, act, mask)
            target = -ratio.view(-1, 4)
            loss = F.cross_entropy(scores, (target * 15).softmax(1))
            if jepa:
                with torch.no_grad():
                    ref = teacher(future, adj + act, mask)
                error = 1 - F.cosine_similarity(z, ref, dim=-1)
                loss = loss + 0.5 * (error * mask.squeeze(-1)).sum() / mask.sum()
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
            if jepa:
                with torch.no_grad():
                    for t, p in zip(teacher.parameters(), net.encoder.parameters()):
                        t.lerp_(p, 0.02)
    return net.eval()


def metrics(scores, ratios):
    ranked = ratios.gather(1, scores.argsort(dim=1, descending=True))
    best = ratios.min(1).values
    return {
        "top1": (ranked[:, 0] == best).float().mean().item(),
        "top2": (ranked[:, :2].min(1).values == best).float().mean().item(),
        "mean_excess_drift": (ranked[:, 0] / best - 1).mean().item(),
    }


if __name__ == "__main__":
    rows = [json.loads(line) for line in Path("frames.jsonl").read_text().splitlines()]
    print(
        Counter(
            w["phase"] for r in rows for m in [r] + r["options"] for w in m["warnings"]
        )
    )
    train, test = [[r for r in rows if r["split"] == s] for s in ["train", "test"]]
    assert len(train) == 240 and len(test) == 64
    assert {tuple(r["layout"]) for r in train}.isdisjoint(
        tuple(r["layout"]) for r in test
    )
    tr, te = batch(train), batch(test)
    truth = te[5].view(-1, 4)
    results = {"motion": metrics(te[6].view(-1, 4), truth)}
    print(results, flush=True)
    for name in ("gnn", "jepa"):
        results[name] = []
        for seed in range(3):
            model = fit(tr, seed, name == "jepa")
            with torch.no_grad():
                scores, _ = model(*te[:4])
            report = metrics(scores, truth)
            results[name].append(report)
            print(name, seed, report, flush=True)
            torch.save(model.state_dict(), f"{name}-{seed}.pt")
    Path("metrics.json").write_text(json.dumps(results, indent=2) + "\n")
