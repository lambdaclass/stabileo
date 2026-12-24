"""Predict five signed response fields from a column graph and an edit set."""

import math

import numpy as np
import torch
from data import COUNT, LINES, ROOT, STORIES, mask
from torch import nn

WIDTH = 64
SEEDS = (11, 23, 47)
METHODS = ("direct", "jepa")


def graph(row):
    nx, ny, nz = row["layout"]
    m = row["model"]
    n = (nx + 1) * (ny + 1)
    h, bay = m["nodes"][n + 1]["z"], m["nodes"][2]["y"]
    sec = m["sections"]
    inertia = sec[1]["iy"]
    scale = 20 * h**3 * nz / (12 * m["materials"][1]["e"] * 1000 * inertia * n)
    coords = np.zeros((LINES, 2))
    coords[:n] = [divmod(i, ny + 1) for i in range(n)]
    adjacency = np.zeros((2, LINES, LINES))
    weak = None
    for e in m["elements"].values():
        i, j = e["nodeI"] - 1, e["nodeJ"] - 1
        if e["sectionId"] == 4 and i < n:
            weak = i
        if e["sectionId"] == 2 and n <= i < 2 * n:
            i, j = i - n, j - n
            axis = int(coords[i, 0] == coords[j, 0])
            adjacency[axis, i, j] = adjacency[axis, j, i] = 1
    if weak is None:
        raise ValueError("Expected one reduced column line")
    ends = np.array([[stack[0][0] - 1, stack[1][0] - 1] for stack in row["stacks"]])
    if ends.shape != (COUNT, 2):
        raise ValueError("Expected eight stacks")
    incident = (ends[None, :, :] == np.arange(LINES)[:, None, None]).any(-1)
    active = np.arange(LINES) < n
    # Each horizontal component sees the same network in its own coordinate
    # system. Reflect the query into the positive quadrant and undo signs below.
    nodes, edges, signs = [], [], []
    for a in range(2):
        b = 1 - a
        length, depth = (nx, ny) if a == 0 else (ny, nx)
        x, y = (2 * coords[:, [a, b]] / [length, depth] - 1).T
        sx, sy = np.where(x < 0, -1, 1), np.where(y < 0, -1, 1)
        signs.append(np.stack([np.ones_like(x), sx * sy, sy, sy, sx], -1))
        globals_ = [
            length - 2,
            depth - 2,
            nz - 3,
            float(nz == 3),
            h - 3.4,
            bay - 5.5,
            math.log(inertia / 0.00015),
            math.log(sec[2]["iy"] * h / (inertia * bay)),
            sec[4]["iy"] / inertia,
            math.log(
                2
                * sec[3]["a"]
                * bay**2
                * h**3
                / (12 * inertia * n * (bay**2 + h**2) ** 1.5)
            ),
        ]
        nodes.append(
            np.column_stack(
                [
                    abs(x),
                    abs(y),
                    sx * x[weak],
                    sy * y[weak],
                    np.arange(LINES) == weak,
                    np.tile(globals_, (LINES, 1)),
                ]
            )
        )
        along = x[ends[:, 0]] != x[ends[:, 1]]
        mx, my = sx[:, None] * x[ends].mean(1), sy[:, None] * y[ends].mean(1)
        side = np.where(along, my, mx)
        edges.append(
            np.stack(
                [
                    along & (side > 0),
                    along & (side < 0),
                    ~along & (side > 0),
                    ~along & (side < 0),
                    mx,
                    my,
                    mx - abs(x[:, None]),
                    my - abs(y[:, None]),
                    incident,
                    incident * along,
                    np.broadcast_to(incident[weak], mx.shape),
                ],
                -1,
            )
        )
    valid = active[:, None] & (np.arange(STORIES) < nz)
    return tuple(
        np.asarray(v, np.float32)
        for v in (
            nodes,
            adjacency,
            edges,
            signs,
            valid,
            scale * np.array([1, 1, 0.3, 0.3, 0.04]),
            h,
        )
    )


def batch(rows):
    return tuple(torch.from_numpy(np.stack(x)) for x in zip(*(graph(r) for r in rows)))


def orient(values, signs):
    # [B,A,N,load,story,xy] -> [B,A,xy,N,load*story]
    x = values[..., 0]
    y = values[..., 1].index_select(3, torch.tensor([1, 0, 3, 2, 4]))
    return (torch.stack([x, y], 2) * signs[:, None, ..., None]).flatten(-2)


def physical(values, g):
    v = values.unflatten(-1, (5, 4)) * g[3][:, None, ..., None]
    x, y = v.unbind(2)
    out = torch.stack([x, y.index_select(3, torch.tensor([1, 0, 3, 2, 4]))], -1)
    return out * g[5][:, None, None, :, None, None] * g[4][:, None, :, None, :, None]


def mlp(inputs, outputs):
    return nn.Sequential(nn.Linear(inputs, WIDTH), nn.SiLU(), nn.Linear(WIDTH, outputs))


class World(nn.Module):
    def __init__(self):
        super().__init__()
        self.node = nn.Linear(15, WIDTH)
        self.messages = mlp(3 * WIDTH, WIDTH)
        self.edge = mlp(11, 24)
        self.transition = mlp(WIDTH + 24 + 11, WIDTH)
        self.refine = mlp(WIDTH, WIDTH)
        self.decoder = nn.Linear(WIDTH, 20)
        self.projector = mlp(WIDTH, WIDTH)

    def context(self, g, solved=None):
        x = self.node(g[0])[:, None]
        if solved is not None:
            # Teacher only. Tie the response embedding to the EMA readout.
            x = x + solved @ self.decoder.weight
        x = x * g[4][:, None, None, :, :1]
        adj = g[1][:, None]
        return x + self.messages(torch.cat([x, adj @ x, adj.flip(2) @ x], -1))

    def encode(self, g):
        edge = torch.cat([g[2], self.edge(g[2])], -1)
        return self.context(g), edge.transpose(1, 3).flatten(2)

    def forward(self, encoded, actions):
        h, e = encoded
        edits = (actions @ e).unflatten(-1, (LINES, 2, 35)).transpose(2, 3)
        z = h + self.transition(
            torch.cat([h.expand(-1, actions.size(1), -1, -1, -1), edits], -1)
        )
        z = z + self.refine(z)
        return self.decoder(z), z


def checkpoint(method, seed):
    return ROOT / f"{method}-{seed}.pt"


def load(method, seed):
    model = World()
    state = torch.load(checkpoint(method, seed), map_location="cpu", weights_only=True)
    if (method, seed) != (state["method"], state["seed"]):
        raise ValueError("Mismatched checkpoint")
    model.load_state_dict(state["model"])
    return model.eval()


class Forecast:
    """Cache one unsolved graph. Supply a new graph for any geometry change."""

    @torch.no_grad()
    def __init__(self, models, row):
        self.g = batch([row])
        self.contexts = [(m, m.encode(self.g)) for m in models]

    @torch.no_grad()
    def basis(self, edits):
        a = torch.from_numpy(mask(edits))[None]
        raw = torch.stack([m(h, a)[0] for m, h in self.contexts]).mean(0)
        return physical(raw, self.g)[0].numpy()


def combine(basis, weights):
    """[edits,lines,bases,stories,XY] -> [edits,cases,lines,stories,XY]."""
    return np.einsum("anlsd,cl->acnsd", basis, np.atleast_2d(weights))
