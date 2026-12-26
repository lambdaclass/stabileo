"""Three blind checks per planar brief. Fit only on Dataset v1 train."""

import argparse
import copy
import hashlib
import json
import math
from pathlib import Path

import numpy as np
import torch
from catalogue import OUTPUT, STRESS, TRAVEL
from learning_score import mass, records, score
from torch import nn
from torch.nn import functional as F
from tubes import AREA, resistance

SEEDS = (11, 23, 47)
EPOCHS = 40
BUDGET = 3
SPLITS = ("validation", "test", "long")
CASES = ("gravity", "uplift")
WIDTH = 32


def features(candidate):
    """Line graph, with a simply supported beam approximation at each panel."""
    graph = candidate["graph"]
    xy = np.array([[n["x"], n["z"]] for n in graph["nodes"]])
    edges = np.array([[e["nodeI"], e["nodeJ"]] for e in graph["elements"]]) - 1
    a, b = xy[edges].transpose(1, 0, 2)
    length = np.linalg.norm(b - a, axis=1)
    x = (a[:, 0] + b[:, 0]) / 2
    span = xy[:, 0].max()
    sections = np.array([s["a"] for s in graph["sections"]]) * 1e6
    tube = np.abs(sections[:, None] - AREA).argmin(1)
    np.testing.assert_allclose(AREA[tube], sections)
    compression = resistance(length, tube)
    # Two equal rows of joints with the lower chord first.
    c = len(xy) // 2
    roller = next(s["nodeId"] - 1 for s in graph["supports"] if s["type"] == "rollerX")
    support = xy[roller, 0]
    top = (edges >= c).all(1)
    bottom = (edges < c).all(1)
    diag = ~(top | bottom) & (a[:, 0] != b[:, 0])
    depth = np.interp(x, xy[:c, 0], xy[c:, 1] - xy[:c, 1])
    panel = np.floor(x * (c - 1) / span).astype(int)
    count = np.bincount(panel[diag], minlength=c)[panel].clip(min=1)
    slope = (b[:, 1] - a[:, 1]) * np.sign(b[:, 0] - a[:, 0]) / length
    columns = [
        x / span,
        depth / 4,
        length / 5,
        slope,
        top,
        bottom,
        diag,
        sections / 2000,
        compression / 200,
        count / 2,
    ]
    risk = 0.0
    for name in CASES:
        p = np.array([l["data"]["fz"] for l in candidate["loads"][name]])
        left = -p @ (1 - xy[:, 0] / support)
        right = -p.sum() - left
        arm = x[:, None] - xy[:, 0]
        moment = left * x + arm.clip(min=0) @ p + right * np.maximum(x - support, 0)
        shear = left + (arm > 0) @ p + right * (x > support)
        force = moment / depth * (bottom.astype(float) - top)
        force[diag] = -shear[diag] / (slope[diag] * count[diag])
        ratio = np.maximum(
            abs(force) * 1000 / (STRESS * sections), -force / compression
        )
        risk = max(risk, float(ratio.max()))
        columns.extend([moment / 1000, shear / 200, ratio, p[edges].sum(1) / 50])
    incidence = np.eye(len(xy))[edges].sum(1)
    adjacency = incidence @ incidence.T
    np.fill_diagonal(adjacency, 0)
    adjacency /= adjacency.sum(1, keepdims=True)
    return np.column_stack(columns), adjacency, risk


def batch(inputs):
    keys, graphs, masses, risks = [], [], [], []
    for brief in inputs:
        if brief["source"] != "planar":
            raise ValueError("Planar cohorts only")
        for key, candidate in brief["candidates"].items():
            x, adj, risk = features(candidate)
            keys.append((brief["id"], key))
            graphs.append((x, adj))
            masses.append(mass(candidate))
            risks.append(risk)
    n = max(len(x) for x, _ in graphs)
    x = torch.zeros(len(keys), n, graphs[0][0].shape[1])
    adj = torch.zeros(len(keys), n, n)
    for i, (values, links) in enumerate(graphs):
        x[i, : len(values)] = torch.from_numpy(values)
        adj[i, : len(values), : len(values)] = torch.from_numpy(links)
    return keys, x, adj, masses, risks


def targets(root, keys, n):
    labels = {
        (r["id"], k): v
        for r in records(root, "train", "targets")
        for k, v in r["candidates"].items()
    }
    signed = torch.zeros(len(keys), n, 2)
    peak = torch.zeros(len(keys), 2)
    for i, key in enumerate(keys):
        for j, name in enumerate(CASES):
            load = labels[key]["loads"][name]
            for m in load["members"]:
                signed[i, m["member"] - 1, j] = math.copysign(m["ratio"], m["axial_kn"])
            peak[i, j] = max(
                signed[i, :, j].abs().max().item(),
                load["max_mpa"] / STRESS,
                load["peak_vertical_mm"] / TRAVEL,
            )
    return signed, peak.log()


class Encoder(nn.Module):
    def __init__(self, d):
        super().__init__()
        self.start = nn.Linear(d, WIDTH)
        self.layers = nn.ModuleList(nn.Linear(2 * WIDTH, WIDTH) for _ in range(2))

    def forward(self, x, adj, response=None):
        h = self.start(x)
        if response is not None:
            # Fixed injection into teacher channels. The student sees geometry and loads only.
            h = h + response.repeat(1, 1, WIDTH // 2)
        for layer in self.layers:
            h = h + F.silu(layer(torch.cat([h, adj @ h], dim=-1)))
        return h


class Ranker(nn.Module):
    def __init__(self, d):
        super().__init__()
        self.encoder = Encoder(d)
        self.readout = nn.Sequential(
            nn.Linear(2 * WIDTH, WIDTH), nn.SiLU(), nn.Linear(WIDTH, 2)
        )
        self.predictor = nn.Sequential(
            nn.Linear(WIDTH, WIDTH), nn.SiLU(), nn.Linear(WIDTH, WIDTH)
        )

    def forward(self, x, adj):
        h = self.encoder(x, adj)
        mask = adj.sum(-1, keepdim=True) > 0
        mean = (h * mask).sum(1) / mask.sum(1)
        peak = h.masked_fill(~mask, -torch.inf).amax(1)
        return self.readout(torch.cat([mean, peak], dim=1)), self.predictor(h)


def train(x, adj, signed, peak, method, seed):
    torch.manual_seed(seed)
    net = Ranker(x.size(-1))
    teacher = copy.deepcopy(net.encoder).requires_grad_(False)
    optimizer = torch.optim.AdamW(net.parameters(), lr=0.003)
    for _ in range(EPOCHS):
        for i in torch.randperm(len(x)).split(64):
            pred, latent = net(x[i], adj[i])
            mask = adj[i].sum(-1) > 0
            if method == "jepa":
                target = teacher(x[i], adj[i], signed[i])
                auxiliary = F.mse_loss(
                    F.layer_norm(latent[mask], (WIDTH,)),
                    F.layer_norm(target[mask], (WIDTH,)),
                )
            elif method == "direct":
                auxiliary = F.mse_loss(
                    latent[mask], signed[i].repeat(1, 1, WIDTH // 2)[mask]
                )
            else:
                raise ValueError(method)
            loss = F.mse_loss(pred, peak[i]) + 0.1 * auxiliary
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
            if method == "jepa":
                with torch.no_grad():
                    for t, s in zip(
                        teacher.parameters(), net.encoder.parameters(), strict=True
                    ):
                        t.lerp_(s, 0.02)
    return net.eval()


def ranking(keys, masses, risks):
    by_brief = {}
    for (name, key), kg, risk in zip(keys, masses, risks, strict=True):
        if not math.isfinite(risk):
            raise ValueError("Nonfinite risk")
        by_brief.setdefault(name, []).append((max(0.0, risk - 1), kg, key))
    return {name: [k for _, _, k in sorted(rows)] for name, rows in by_brief.items()}


def run(root, out):
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    keys, x, adj, _, _ = batch(records(root, "train", "inputs"))
    signed, peak = targets(root, keys, x.size(1))
    data = {s: batch(records(root, s, "inputs")) for s in SPLITS}
    orders = {}
    for s, (ids, _, _, kg, risk) in data.items():
        orders[s] = {
            "mass": ranking(ids, kg, [0] * len(ids)),
            "beam": ranking(ids, kg, risk),
        }
    for method in ("direct", "jepa"):
        for seed in SEEDS:
            net = train(x, adj, signed, peak, method, seed)
            with torch.no_grad():
                for s, (ids, values, links, kg, _) in data.items():
                    risks = net(values, links)[0].amax(1).exp().tolist()
                    orders[s][f"{method}-{seed}"] = ranking(ids, kg, risks)
            print(method, seed, flush=True)
    # Commit every ranking to disk before opening any evaluation labels.
    out.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(orders, sort_keys=True, separators=(",", ":")).encode()
    (out / "orders.json").write_bytes(raw)
    result = {
        "torch": str(torch.__version__),
        "numpy": np.__version__,
        "epochs": EPOCHS,
        "budget": BUDGET,
        "manifest_sha256": hashlib.sha256(
            (root / "manifest.json").read_bytes()
        ).hexdigest(),
        "orders_sha256": hashlib.sha256(raw).hexdigest(),
        "splits": {},
    }
    for split, methods in orders.items():
        result["splits"][split] = {
            name: score(root, split, BUDGET, lambda r, order=order: order[r["id"]])
            for name, order in methods.items()
        }
    (out / "summary.json").write_text(json.dumps(result, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=OUTPUT / "learning-v1")
    parser.add_argument("--out", type=Path, default=OUTPUT / "learning-benchmark")
    args = parser.parse_args()
    run(args.root, args.out)
