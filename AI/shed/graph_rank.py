"""Predict interaction intervals on variable-size structural graphs."""

import argparse
import copy

import numpy as np
import torch
from challenge import SUPPORTS
from graph_cases import OUT, model, read, removed, support
from interaction_data import SINGLES, TRIPLES
from interaction_search import pairs, parts
from torch import nn
from torch.nn import functional as F

SEEDS = (11, 23, 47, 71, 97)
METHODS = ("nodes", "graph", "jepa", "shuffled")
EPOCHS = 60


def mirror(action):
    """Geometric reflection across the width. The loaded roof line stays put."""
    loss, bearing, sign = action
    return ((loss - 1) ^ 1) + 1, SUPPORTS[SUPPORTS.index(bearing) ^ 2], -sign


def shortlist(scores, distinct):
    order = np.argsort(-scores, kind="stable")
    first = TRIPLES[order[0]]
    second = next(
        TRIPLES[i] for i in order[1:] if not distinct or TRIPLES[i] != mirror(first)
    )
    return [first, second]


def interval(rows, action):
    """Conservative intersection over both meshes. Return raw bounds, including empty intervals."""
    lo = max(rows[action][k] for k in ("factor", "refined"))
    hi = min(
        rows[p][k] for p in [*SINGLES, *pairs(action)] for k in ("factor", "refined")
    )
    return lo, hi


def width(rows, action):
    lo, hi = interval(rows, action)
    return max(0.0, hi / lo - 1)


def inputs(spec, singles, cutoff):
    """One graph per proposed edit, never using combined responses."""
    n = spec["panels"]
    c = n + 1
    total = 4 * c
    base = model(spec, (0, 0, 0), 1)
    # One edge per physical member. Reflect coordinates toward the loaded sides.
    adj = np.zeros((total, total))
    for e in base["elements"].values():
        i, j = e["nodeI"] - 1, e["nodeJ"] - 1
        adj[i, j] = adj[j, i] = 1
    x = np.tile(np.arange(c) / n, 4)
    if spec["right"]:
        x = 1 - x
    y = np.repeat([0, 1], 2 * c)
    if spec["far"]:
        y = 1 - y
    z = np.array([p["z"] / 5 for p in base["nodes"].values()])
    coords = np.c_[x, y, z, (z == 0) & ((x == 0) | (x == 1)), adj.sum(1) / 8]
    nodes, edges, context, roles = [], [], [], []
    for action in TRIPLES:
        loss, bearing, sign = action
        i, j = sorted((k - 1 for k in removed(spec, loss)), key=lambda k: y[k])
        b = support(spec, bearing) - 1
        roles.append([i, j, b])
        a = adj.copy()
        a[i, j] = a[j, i] = 0
        edges.append(a / a.sum(1, keepdims=True))
        flags = np.zeros((total, 3))
        flags[[i, j, b], range(3)] = 1
        before = [singles[k] for k in [(0, 0, 0), *parts(action)]]
        modes = np.array([s["shape"] for s in before]).T
        nodes.append(np.c_[coords, flags, modes])
        direction = -sign if spec["far"] else sign
        margins = [np.log(s["factor"] / cutoff) for s in before]
        context.append(
            [
                *margins,
                x[i],
                x[j],
                x[b],
                y[b],
                direction,
                direction * spec["force"] / 100,
                spec["span"] / 35,
                spec["width"] / 6,
                spec["depth"] / 4,
                np.log10(spec["stiffness"]) - 3,
                abs(x[i] - x[j]),
                float(x[i] > x[j]),
            ]
        )
    return tuple(
        torch.tensor(np.array(t), dtype=torch.float32) for t in (nodes, edges, context)
    ) + (torch.tensor(roles),)


def batch(groups, training):
    samples = []
    for spec, rows, cutoff in groups:
        sample = inputs(spec, {a: rows[a] for a in SINGLES}, cutoff)
        if training:
            # Targets use the training cohort only.
            w = torch.tensor([width(rows, a) for a in TRIPLES], dtype=torch.float32)
            hit = torch.tensor(
                [
                    float(lo <= cutoff < hi)
                    for lo, hi in (interval(rows, a) for a in TRIPLES)
                ]
            )
            future = torch.tensor(
                [rows[a]["shape"] for a in TRIPLES], dtype=torch.float32
            )
            sample += w, hit, future
        samples.append(sample)
    return tuple(torch.cat(v) for v in zip(*samples, strict=True))


class Encoder(nn.Module):
    def __init__(self, connected):
        super().__init__()
        self.connected = connected
        self.lift = nn.Linear(12, 16)
        self.steps = nn.ModuleList([nn.Linear(32, 16) for _ in range(2)])
        self.embed = nn.Linear(16 * 4, 24)

    def forward(self, x, edges, roles):
        h = F.silu(self.lift(x))
        for layer in self.steps:
            neighbors = edges @ h if self.connected else h
            h = h + F.silu(layer(torch.cat((h, neighbors), dim=-1)))
        ends = h.gather(1, roles[:, :, None].expand(-1, -1, h.size(-1))).flatten(1)
        return self.embed(torch.cat((ends, h.mean(1)), dim=1))


class Network(nn.Module):
    def __init__(self, connected):
        super().__init__()
        self.encoder = Encoder(connected)
        self.predictor = nn.Sequential(
            nn.Linear(24 + 16, 64),
            nn.SiLU(),
            nn.Linear(64, 48),
            nn.SiLU(),
            nn.Linear(48, 24),
        )
        self.readout = nn.Linear(24, 2)

    def forward(self, x, edges, context, roles):
        before = self.encoder(x, edges, roles)
        z = self.predictor(torch.cat((before, context), dim=1))
        return self.readout(z), z


def mismatch(size, generator):
    n = len(TRIPLES)
    offsets = torch.randint(1, n, (size // n,), generator=generator).repeat_interleave(
        n
    )
    idx = torch.arange(size)
    return (idx // n) * n + (idx + offsets) % n


def fit(method, seed, train):
    torch.manual_seed(seed)
    net = Network(method != "nodes")
    teacher = copy.deepcopy(net.encoder).requires_grad_(False)
    optimizer = torch.optim.AdamW(net.parameters(), lr=0.003)
    generator = torch.Generator().manual_seed(seed + 1000)
    for _ in range(EPOCHS):
        # Keep panel counts separate so padding cannot create artificial neighbors.
        for data in train:
            if method == "shuffled":
                # A nonzero cyclic offset within each truss. The independent RNG
                # keeps the initial weights and minibatch order identical to JEPA.
                wrong = mismatch(len(data[0]), generator)
            for idx in torch.randperm(len(data[0])).split(320):
                x, edges, ctx, roles, w, hit, future = (v[idx] for v in data)
                out, z = net(x, edges, ctx, roles)
                loss = F.smooth_l1_loss(
                    out[:, 0], w * 100
                ) + 0.2 * F.binary_cross_entropy_with_logits(out[:, 1], hit)
                if method in ("jepa", "shuffled"):
                    if method == "shuffled":
                        future = data[-1][wrong[idx]]
                    target = torch.cat(
                        (x[:, :, :-4], future[:, :, None].expand(-1, -1, 4)), dim=-1
                    )
                    target_z = teacher(target, edges, roles)
                    loss += 1 - F.cosine_similarity(z, target_z).mean()
                optimizer.zero_grad()
                loss.backward()
                optimizer.step()
                if method in ("jepa", "shuffled"):
                    with torch.no_grad():
                        for p, q in zip(
                            teacher.parameters(), net.encoder.parameters(), strict=True
                        ):
                            p.lerp_(q, 0.02)
    torch.save(net.state_dict(), OUT / f"{method}-{seed}.pt")


@torch.no_grad()
def predict(method, seed, data):
    net = Network(method != "nodes")
    net.load_state_dict(
        torch.load(OUT / f"{method}-{seed}.pt", weights_only=True, map_location="cpu")
    )
    score = net.eval()(*data)[0]
    return score.numpy().reshape(-1, len(TRIPLES), 2)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("method", choices=METHODS)
    args = parser.parse_args()
    torch.set_num_threads(1)
    groups = read("train")
    train = [batch([g for g in groups if g[0]["panels"] == n], True) for n in (8, 10)]
    for seed in SEEDS:
        fit(args.method, seed, train)
        print(args.method, seed, flush=True)
