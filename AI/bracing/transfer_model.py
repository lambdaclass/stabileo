"""A graph transformer shared by three training protocols. No edited solves at inference."""

import copy
import math

import torch
from torch import nn
from torch.nn import functional as F
from transfer_features import CORNERS, FIELDS

WIDTH = 128
DEPTH = 6
HEADS = 4


class Block(nn.Module):
    def __init__(self):
        super().__init__()
        self.norm = nn.LayerNorm(WIDTH)
        self.qkv = nn.Linear(WIDTH, WIDTH * 3)
        self.output = nn.Linear(WIDTH, WIDTH)
        self.ff = nn.Sequential(
            nn.LayerNorm(WIDTH),
            nn.Linear(WIDTH, WIDTH * 3),
            nn.GELU(),
            nn.Linear(WIDTH * 3, WIDTH),
        )
        with torch.no_grad():
            for layer in (self.output, self.ff[-1]):
                layer.weight.div_(math.sqrt(2 * DEPTH))
                layer.bias.zero_()

    def forward(self, x, bias):
        b, n, _ = x.shape
        q, k, v = (
            self.qkv(self.norm(x))
            .reshape(b, n, 3, HEADS, WIDTH // HEADS)
            .permute(2, 0, 3, 1, 4)
            .unbind(0)
        )
        out = F.scaled_dot_product_attention(q, k, v, attn_mask=bias)
        x = x + self.output(out.transpose(1, 2).reshape(b, n, WIDTH))
        return x + self.ff(x)


class Encoder(nn.Module):
    def __init__(self):
        super().__init__()
        self.node = nn.Linear(FIELDS["geometry"] + 2 * FIELDS["before"], WIDTH)
        self.edge = nn.Sequential(
            nn.Linear(FIELDS["edges"], 32), nn.SiLU(), nn.Linear(32, HEADS)
        )
        self.blocks = nn.ModuleList(Block() for _ in range(DEPTH))
        self.norm = nn.LayerNorm(WIDTH)

    def forward(self, geometry, edges, motion):
        # Retain signs. Amplify the deviation from average corner translation.
        sway = motion[:, :CORNERS].mean(1, keepdim=True)
        x = self.node(torch.cat((geometry, motion, (motion - sway) * 4), dim=-1))
        bias = self.edge(edges).permute(0, 3, 1, 2).contiguous()
        for block in self.blocks:
            x = block(x, bias)
        return self.norm(x)


class Ranker(nn.Module):
    def __init__(self):
        super().__init__()
        self.encoder = Encoder()
        self.stack = nn.Sequential(
            nn.Linear(WIDTH, WIDTH), nn.GELU(), nn.Linear(WIDTH, WIDTH)
        )
        self.local = nn.Linear(FIELDS["local"], WIDTH)
        self.predict = nn.Sequential(
            nn.Linear(WIDTH * 3, WIDTH * 2),
            nn.GELU(),
            nn.Linear(WIDTH * 2, WIDTH),
            nn.LayerNorm(WIDTH),
            nn.GELU(),
            nn.Linear(WIDTH, WIDTH),
        )
        self.score = nn.Sequential(
            nn.LayerNorm(WIDTH), nn.Linear(WIDTH, 64), nn.SiLU(), nn.Linear(64, 1)
        )
        # Both pretraining methods get a projection, discarded for ranking.
        self.project = nn.Linear(WIDTH, WIDTH)
        self.readout = nn.Linear(WIDTH, FIELDS["before"])

    def represent(self, geometry, edges, before, actions, local):
        h = self.encoder(geometry, edges, before)
        selected = actions @ self.stack(h[:, CORNERS:])
        corner = h[:, None, :CORNERS].expand(-1, actions.size(1), -1, -1)
        chosen = selected[:, :, None].expand_as(corner)
        return self.predict(torch.cat((corner, chosen, self.local(local)), dim=-1))

    def forward(self, *inputs):
        return self.rank(self.represent(*inputs))

    def rank(self, z):
        # Pool the worst corner smoothly. Large logits are preferred.
        return -torch.logsumexp(self.score(z).squeeze(-1), dim=2)


def teacher(model):
    return copy.deepcopy(model.encoder).requires_grad_(False).eval()


@torch.no_grad()
def update(target, encoder, rate=0.01):
    for slow, fast in zip(target.parameters(), encoder.parameters(), strict=True):
        slow.lerp_(fast, rate)


def differences(x):
    # Remove the per-frame, per-token mean across actions so that copying
    # invariant geometry alone cannot explain any of the targets.
    x = x - x.mean(dim=1, keepdim=True)
    return x * torch.rsqrt(x.square().mean(dim=(1, 2, 3), keepdim=True) + 1e-7)


def pretext(model, target, inputs, after, z=None):
    if z is None:
        z = model.represent(*inputs)
    if target is None:
        prediction = model.readout(z)
        reference = after[:, :, :CORNERS]
    else:
        prediction = model.project(z)
        with torch.no_grad():
            geometry, edges = inputs[:2]
            edits = after.shape[1]
            encoded = target(
                geometry.repeat_interleave(edits, 0),
                edges.repeat_interleave(edits, 0),
                after.flatten(0, 1),
            )
            reference = encoded[:, :CORNERS].reshape(len(after), edits, CORNERS, WIDTH)
    return F.mse_loss(differences(prediction), differences(reference))


def rank_loss(scores, ratios):
    return F.cross_entropy(scores, (-32 * ratios.log()).softmax(dim=1))


def within_size_loss(scores, ratios):
    """Separate the four single-stack rankings from the four triple rankings."""
    if scores.shape != ratios.shape or scores.shape[1] != 8:
        raise ValueError("Expected four single-stack and four triple edits")
    return rank_loss(scores.reshape(-1, 4), ratios.reshape(-1, 4))
