"""Pretrain on intact graphs by hiding entire bays, including both diagonals."""

import copy
from functools import cache

import torch
from debug_data import TRAIN, clean
from torch import nn
from torch.nn import functional as F

torch.set_num_threads(2)
WIDTH = 24
MASK = 4


@cache
def edges(stories, bays):
    """Typed, degree-normalized edges on a facade. No edge depends on a brace."""
    z, b = (
        torch.arange(stories * bays).div(bays, rounding_mode="floor"),
        torch.arange(stories * bays) % bays,
    )
    dz = (z[:, None] - z).abs()
    db = (b[:, None] - b).abs()
    relations = torch.stack(
        [
            (db == 0) & (dz == 1),
            (db == 0) & (dz == 2),
            (db == 0) & (dz > 2),
            (db == 1) & (dz == 0),
            (db == 1) & (dz == 1),
            (db > 1) & (dz == 0),
        ]
    ).float()
    return F.normalize(relations, p=1, dim=-1).flatten(0, 1)


class Encoder(nn.Module):
    def __init__(self):
        super().__init__()
        self.embed = nn.Embedding(5, WIDTH)
        self.layers = nn.ModuleList(nn.Linear(7 * WIDTH, WIDTH) for _ in range(2))

    def forward(self, x, graph):
        h = self.embed(x)
        batch, n, width = h.shape
        for layer in self.layers:
            neighbors = (
                (graph @ h).reshape(batch, 6, n, width).transpose(1, 2).flatten(2)
            )
            h = h + F.silu(layer(torch.cat((h, neighbors), dim=-1)))
        return h


class Model(nn.Module):
    def __init__(self):
        super().__init__()
        self.encoder = Encoder()
        self.predict = nn.Sequential(
            nn.Linear(WIDTH, WIDTH), nn.SiLU(), nn.Linear(WIDTH, WIDTH)
        )
        self.readout = nn.Linear(WIDTH, 4)

    def forward(self, x, graph):
        return self.readout(self.predict(self.encoder(x, graph)))


def batches(data):
    for panels, graph in data:
        for ids in torch.randperm(len(panels)).split(128):
            x = panels[ids]
            mask = torch.rand(x.shape) < 0.15
            yield x, mask, graph


def fit(data, jepa):
    torch.manual_seed(47)
    model = Model()
    teacher = copy.deepcopy(model.encoder).requires_grad_(False)
    opt = torch.optim.AdamW(model.parameters(), lr=0.003)
    for _ in range(25):
        for x, mask, graph in batches(data):
            visible = x.masked_fill(mask, MASK)
            z = model.predict(model.encoder(visible, graph)[mask])
            if jepa:
                with torch.no_grad():
                    target = teacher(x, graph)[mask]
                    target = F.normalize(target - target.mean(0), dim=-1)
                loss = 1 - F.cosine_similarity(z, target).mean()
            else:
                loss = F.cross_entropy(model.readout(z), x[mask])
            opt.zero_grad()
            loss.backward()
            opt.step()
            if jepa:
                with torch.no_grad():
                    for t, s in zip(
                        teacher.parameters(), model.encoder.parameters(), strict=True
                    ):
                        t.lerp_(s, 0.02)
    if jepa:
        # Probe the frozen predictions using only the original panel classes.
        model.requires_grad_(False)
        model.readout.requires_grad_(True)
        opt = torch.optim.AdamW(model.readout.parameters(), lr=0.02)
        for _ in range(12):
            for x, mask, graph in batches(data):
                logits = model(x.masked_fill(mask, MASK), graph)[mask]
                loss = F.cross_entropy(logits, x[mask])
                opt.zero_grad()
                loss.backward()
                opt.step()
    return model.eval()


def load(name):
    model = Model()
    model.load_state_dict(torch.load(name + ".pt", weights_only=True))
    return model.eval()


@torch.no_grad()
def predict(model, cells):
    """Mask each location separately so its own members cannot reveal the answer."""
    stories, bays = cells.shape[-2:]
    n = stories * bays
    graph = edges(stories, bays)
    output = []
    i = torch.arange(n)
    for batch in cells.reshape(-1, n).split(64):
        panels = batch[:, None, :].expand(-1, n, -1).clone()
        panels[:, i, i] = MASK
        logits = model(panels.flatten(0, 1), graph).reshape(-1, n, n, 4)
        output.append(logits[:, i, i])
    return torch.cat(output).reshape(*cells.shape, 4)


if __name__ == "__main__":
    data = [(clean(c).flatten(0, 1).flatten(1), edges(*c[1:])) for c in TRAIN]
    for name in ("jepa", "masked_ce"):
        model = fit(data, name == "jepa")
        torch.save(model.state_dict(), name + ".pt")
        print("Saved", name, flush=True)
