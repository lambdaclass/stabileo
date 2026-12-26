"""A compact ranking model using summary statistics of unchanged-force projections."""

import json

import numpy as np

from .mechanics import AREA, OUT, RHO, capacity, save


def features(lengths, sizes, projected, upper, lower, reserve, demand, dx, dz):
    """Only pre-edit responses and proposed dimensions enter the predictor."""
    mass = lengths * AREA[sizes] * RHO
    changed = sizes != projected
    axial_limit = np.minimum(capacity(lengths, projected), 160000 * AREA[projected])
    utilization = np.maximum(-lower / axial_limit, upper / (160000 * AREA[projected]))
    exposed = utilization * changed
    margin = exposed.max(1)
    return np.column_stack(
        [
            (mass - lengths * AREA[projected]).sum(1) / mass.sum(),
            margin,
            np.clip(10 * (margin - 1), -1, 1),
            np.sort(exposed, axis=1)[:, -2],
            utilization.max(1),
            np.maximum(0, utilization - 0.95).sum(1),
            (demand * changed).max(1),
            demand.max() * np.ones_like(margin),
            changed.sum(1) / lengths.size,
            (changed * (1 - reserve)).max(1),
            np.max(abs(dx), axis=1),
            np.max(abs(dz), axis=1),
            np.max(sizes - projected, axis=1),
        ]
    ).astype(np.float32)


def from_view(v):
    x, a = v.edges, v.actions
    lengths = x[:, 5] * 10
    k = np.rint(x[:, 6] * 7).astype(int)
    new = k + np.rint(a[:, :, 3]).astype(int)
    return features(
        lengths,
        k,
        new,
        x[:, 11] * 300,
        x[:, 10] * 300,
        x[:, 8],
        x[:, 12],
        a[:, :, [5, 7]].reshape(len(a), -1),
        a[:, :, [6, 8]].reshape(len(a), -1),
    )


def inputs(game, moves):
    from .counterfactual import observation

    if game.b.stress_mpa != 160:
        raise ValueError("This compact ranker was trained at 160 MPa")
    p = observation(game, game.root, game.reverse_states[game.root.d])
    s = p.s
    k = np.array(p.d.bars)[:, 2]
    points = np.array([a.proposal.points for a in moves])
    delta = points - np.array(p.d.points)
    return features(
        s.lengths,
        k,
        np.array([a.proposal.bars for a in moves])[:, :, 2],
        s.axial.max(0),
        s.axial.min(0),
        s.reserve,
        s.demand.max(0),
        delta[:, :, 0],
        delta[:, :, 1],
    )


def train():
    import torch
    from torch import nn

    from .counterfactual import ROOT, read_examples

    torch.set_num_threads(1)
    torch.manual_seed(812)
    n = json.loads((ROOT / "manifest.json").read_text())["shards"]
    rows = []
    for index in range(n):
        for e in read_examples(ROOT / f"train-{index}.npz"):
            rows.append((from_view(e.obs), e.visits))
    m = max(len(x) for x, _ in rows)
    count = len(rows)
    features_all = np.concatenate([x for x, _ in rows])
    mean = features_all.mean(0)
    std = np.maximum(0.01, features_all.std(0))
    x = torch.zeros(count, m, len(mean))
    p = torch.zeros(count, m)
    valid = torch.zeros(count, m, dtype=torch.bool)
    for i, (a, y) in enumerate(rows):
        x[i, : len(a)] = torch.from_numpy((a - mean) / std)
        p[i, : len(y)] = torch.from_numpy(y)
        valid[i, : len(y)] = True
    net = nn.Sequential(nn.Linear(len(mean), 24), nn.ReLU(), nn.Linear(24, 1))
    optim = torch.optim.AdamW(net.parameters(), lr=0.005)
    for _ in range(28):
        for batch in torch.randperm(count).split(256):
            logits = net(x[batch]).squeeze(-1).masked_fill(~valid[batch], -1e5)
            loss = -(logits.log_softmax(-1) * p[batch]).sum(1).mean()
            optim.zero_grad(set_to_none=True)
            loss.backward()
            optim.step()
    weights = [w.detach().numpy() for w in net.parameters()]
    save(
        OUT / "tiny.json",
        {
            "states": count,
            "weights": [
                np.round(v.astype(float), 7).tolist() for v in [mean, std, *weights]
            ],
        },
    )
    print(count, sum(w.size for w in weights))


def policy(path):
    mean, std, w1, b1, w2, b2 = [
        np.array(v, dtype=np.float32) for v in json.loads(path.read_text())["weights"]
    ]

    def order(game, moves):
        x = (inputs(game, moves) - mean) / std
        score = np.maximum(0, x @ w1.T + b1) @ w2.T + b2
        return np.argsort(-score[:, 0], kind="stable")

    return order


if __name__ == "__main__":
    train()
