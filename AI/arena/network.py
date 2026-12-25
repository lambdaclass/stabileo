"""Shared member-graph policy and value network with optional predictive training."""

import copy
from dataclasses import dataclass

import numpy as np
import torch
import torch.nn.functional as F
from torch import nn

from .game import ATTACK, DESIGN
from .mechanics import AREA, RHO, capacity

EDGE = 22
ACT = 11


@dataclass
class View:
    edges: np.ndarray
    adjacent: np.ndarray
    actions: np.ndarray


def encode(game, p, moves):
    """Observation boundary. No post-edit outcomes or unexposed attack labels."""
    b, d, s = game.b, p.d, p.s
    i, j, k = np.array(d.bars).T
    xy = np.array(d.points)
    m = len(i)
    hit = np.zeros(m)
    if p.case is not None:
        hit[(p.case - 5) % m] = 1
    geometry = xy[j] - xy[i]
    ends = np.eye(len(xy), dtype=np.float32)[i] + np.eye(len(xy), dtype=np.float32)[j]
    adjacency = ends @ ends.T
    np.fill_diagonal(adjacency, 0)
    adjacency /= np.maximum(1, adjacency.sum(1, keepdims=True))
    demand = p.visible().max(0)
    axial = (
        s.axial
        if p.role == DESIGN
        else s.axial[:5]
        if p.case is None
        else s.axial[[0, 1, 2, 3, 4, p.case]]
    )
    prev_compression = capacity(s.lengths, np.maximum(k - 1, 0))
    edges = np.column_stack(
        [
            (xy[i] + xy[j]) / [b.span * 2, b.depth * 2],
            abs(geometry) / [10, 5],
            np.sign(geometry[:, 0] * geometry[:, 1]),
            s.lengths / 10,
            k / 7,
            AREA[k] / 0.006,
            s.reserve,
            hit,
            axial.min(0) / 300,
            axial.max(0) / 300,
            demand,
            np.minimum(3, -axial.min(0) / prev_compression),
            s.demand[:3].max(0),
            s.demand[3:5].max(0),
            np.tile(
                [float(p.role == r) for r in range(4)]
                + [1 - s.mass / game.root.s.mass, min(3, p.peak())],
                (m, 1),
            ),
        ]
    ).astype(np.float32)
    features = np.zeros((len(moves), m, ACT), np.float32)
    for idx, a in enumerate(moves):
        f = features[idx]
        if p.role == ATTACK:
            c = (a.case - 5) // m
            t = (a.case - 5) % m
            f[t, 0] = 1
            f[t, 1] = c
            f[t, 2] = min(5, abs(s.axial[c, t]) / 300 / np.sqrt(s.reserve[t]))
        else:
            points = np.array(a.proposal.points)
            sizes = np.array(a.proposal.bars)[:, 2]
            lengths = np.linalg.norm(points[j] - points[i], axis=1)
            delta = points - xy
            f[:, 0] = (sizes != k) | (abs(lengths - s.lengths) > 1e-8)
            f[:, 3] = sizes - k
            f[:, 4] = (s.lengths * AREA[k] - lengths * AREA[sizes]) * RHO / 100
            f[:, 5:7] = delta[i]
            f[:, 7:9] = delta[j]
            f[:, 9] = np.minimum(3, -axial.min(0) / capacity(lengths, sizes))
            f[:, 10] = f[:, 4].sum() / 5
    return View(edges, adjacency, features)


def batch(views):
    size = len(views)
    m = max(len(v.edges) for v in views)
    n = max(1, max(len(v.actions) for v in views))
    x = np.zeros((size, m, EDGE), np.float32)
    adj = np.zeros((size, m, m), np.float32)
    acts = np.zeros((size, n, m, ACT), np.float32)
    emask = np.zeros((size, m), bool)
    amask = np.zeros((size, n), bool)
    for i, v in enumerate(views):
        k = len(v.edges)
        a = len(v.actions)
        x[i, :k] = v.edges
        adj[i, :k, :k] = v.adjacent
        acts[i, :a, :k] = v.actions
        emask[i, :k] = True
        amask[i, :a] = True
    return tuple(torch.from_numpy(v) for v in (x, adj, acts, emask, amask))


def mlp(a, w, b):
    return nn.Sequential(nn.Linear(a, w), nn.SiLU(), nn.Linear(w, b))


class Net(nn.Module):
    def __init__(self, width=48):
        super().__init__()
        self.input = nn.Linear(EDGE, width)
        self.updates = nn.ModuleList(mlp(width * 2, width, width) for _ in range(2))
        self.norm = nn.LayerNorm(width)
        self.context = mlp(2 * width, width, width)
        self.action = mlp(width + ACT, width, width)
        self.combine = mlp(width * 3, width, width)
        self.policy = nn.Linear(width, 1)
        self.value = mlp(width, width, 1)
        self.predict = mlp(width, width, width)
        self.outcome = nn.Linear(width, 2)

    def embed(self, x, adj, acts, emask, amask):
        h = F.silu(self.input(x))
        for update in self.updates:
            h = h + update(torch.cat([h, adj @ h], dim=-1))
        h = self.norm(h)
        valid = emask.unsqueeze(-1)
        avg = (h * valid).sum(1) / valid.sum(1)
        peak = h.masked_fill(~valid, -1e5).amax(1)
        return h, self.context(torch.cat([avg, peak], dim=-1))

    def forward(self, x, adj, acts, emask, amask):
        h, z = self.embed(x, adj, acts, emask, amask)
        count = acts.shape[1]
        ha = self.action(
            torch.cat([h[:, None].expand(-1, count, -1, -1), acts], dim=-1)
        )
        weight = (acts[..., 0:1] + 0.01) * emask[:, None, :, None]
        avg = (ha * weight).sum(2) / weight.sum(2)
        peak = ha.masked_fill(~emask[:, None, :, None], -1e5).amax(2)
        joint = self.combine(
            torch.cat([avg, peak, z[:, None].expand(-1, count, -1)], dim=-1)
        )
        logits = self.policy(joint).squeeze(-1).masked_fill(~amask, -1e5)
        return (
            logits,
            self.value(z).squeeze(-1).tanh(),
            self.predict(joint),
            self.outcome(joint),
            z,
        )

    @torch.inference_mode()
    def infer(self, view):
        logits, value, *_ = self(*batch([view]))
        return logits[0].softmax(-1).numpy().astype(float), float(value[0])


@dataclass
class Example:
    obs: View
    visits: np.ndarray
    action: int
    after: View | None
    outcome: tuple
    value: float


class Trainer:
    def __init__(self, mode, lr=0.0015):
        self.model = Net()
        self.ema = copy.deepcopy(self.model).requires_grad_(False)
        self.mode = mode
        self.optim = torch.optim.AdamW(self.model.parameters(), lr=lr)

    def update(self, rows):
        inputs = batch([x.obs for x in rows])
        logits, v, pred, aux, z = self.model(*inputs)
        action = torch.tensor([x.action for x in rows])
        index = torch.arange(len(rows))
        targets = torch.zeros_like(logits)
        for i, x in enumerate(rows):
            targets[i, : len(x.visits)] = torch.as_tensor(x.visits)
        policy = -(targets * logits.log_softmax(-1)).sum(-1).mean()
        value = F.mse_loss(v, torch.tensor([x.value for x in rows], dtype=torch.float))
        loss = policy + value
        outcomes = torch.tensor([x.outcome for x in rows], dtype=torch.float)
        direct = F.smooth_l1_loss(aux[index, action], outcomes)
        if self.mode != "policy":
            loss = loss + direct
        joint = torch.zeros(())
        if self.mode in ("jepa", "shuffled"):
            valid = torch.tensor([x.after is not None for x in rows])
            with torch.no_grad():
                _, next_z = self.ema.embed(
                    *batch([x.after if x.after else x.obs for x in rows])
                )
                if self.mode == "shuffled":
                    next_z = next_z.roll(1, 0)
                # Standardize the EMA targets across this training minibatch.
                target = (next_z - next_z.mean(0)) / (
                    next_z.std(0, correction=0) + 0.01
                )
            predicted = pred[index, action]
            joint = (
                (predicted - target).square().mean(-1) * valid
            ).sum() / valid.sum().clamp(min=1)
            variance = F.relu(0.5 - z.std(0, correction=0)).mean()
            loss = loss + 0.5 * joint + 0.05 * variance
        self.optim.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(self.model.parameters(), 2.0)
        self.optim.step()
        with torch.no_grad():
            for t, o in zip(
                self.ema.parameters(), self.model.parameters(), strict=True
            ):
                t.lerp_(o, 0.02)
        return [float(t.detach()) for t in (policy, value, direct, joint)]
