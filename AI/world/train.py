"""Matched response supervision with and without an action-conditioned EMA target."""

import argparse
import copy
import json

import numpy as np
import torch
from data import ROOT, SPLITS, building, digest
from model import METHODS, SEEDS, World, batch, checkpoint, orient, physical
from torch.nn import functional as F


def dataset(group):
    path = ROOT / f"{group}.npz"
    meta = json.loads(path.with_suffix(".json").read_text())
    start, size = SPLITS[group]
    if meta["archive"] != digest(path) or (start, size) != (
        meta["start"],
        meta["size"],
    ):
        raise ValueError("Unexpected data")
    graph = batch(building(i) for i in range(start, start + size))
    with np.load(path) as saved:
        return (
            graph,
            torch.from_numpy(saved["edits"]),
            torch.from_numpy(saved["fields"]),
        )


def peak(fields, weights):
    steps = (fields * weights[:, None, None, :, None, None]).sum(3)
    return torch.linalg.vector_norm(steps, dim=-1).flatten(2).amax(-1).clamp_min(1e-10)


def objective(m, teacher, g, acts, target):
    raw, z = m(m.encode(g), acts)
    pred = physical(raw, g)
    scale = g[5][:, None, None, :, None, None]
    loss = F.smooth_l1_loss(pred / scale, target / scale, beta=0.35)
    angle = torch.rand(len(acts), 1) * 6.283185
    xy = torch.cat([angle.cos(), angle.sin()], 1)
    weights = torch.cat(
        [xy, xy * (torch.rand_like(xy) * 3 - 1.5), torch.rand_like(angle)], 1
    )
    p, t = peak(pred, weights).log(), peak(target, weights).log()
    loss = (
        loss
        + 0.2 * F.smooth_l1_loss(p, t, beta=0.2)
        + 0.025 * F.cross_entropy(-8 * p, (-8 * t).softmax(1))
    )
    if teacher is not None:
        with torch.no_grad():
            hidden = teacher.context(g, orient(target / scale, g[3]))
            centered = hidden - hidden.mean(1, keepdim=True)
            latent = F.normalize(centered, dim=-1)
        error = (F.normalize(m.projector(z), dim=-1) - latent).square().sum(-1)
        loss = loss + 0.04 * (error * g[4][:, None, None, :, 0]).mean()
    return loss


@torch.no_grad()
def validate(m, data):
    g, edits, target = data
    pred = physical(m(m.encode(g), edits)[0], g)
    w = torch.tensor([[0.8, 0.6, 0.6, -0.3, 1.0]]).expand(len(edits), -1)
    return (peak(pred, w) / peak(target, w) - 1).abs().mean().item()


def train(method, seed, epochs):
    torch.manual_seed(seed)
    g, acts, target = dataset("train")
    dev = dataset("dev")
    m = World()
    teacher = copy.deepcopy(m).requires_grad_(False) if method == "jepa" else None
    opt = torch.optim.AdamW(m.parameters(), lr=0.003)
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(opt, epochs, eta_min=0.00012)
    history = []
    for epoch in range(epochs):
        for ids in torch.randperm(len(acts)).split(32):
            choice = torch.rand(len(ids), acts.size(1)).argsort(1)[:, :5]
            ix = (ids[:, None], choice)
            opt.zero_grad(set_to_none=True)
            loss = objective(m, teacher, tuple(v[ids] for v in g), acts[ix], target[ix])
            loss.backward()
            torch.nn.utils.clip_grad_norm_(m.parameters(), 1.0)
            opt.step()
            if teacher is not None:
                with torch.no_grad():
                    for t, p in zip(teacher.parameters(), m.parameters()):
                        t.lerp_(p, 0.015)
        schedule.step()
        score = validate(m, dev)
        print(method, seed, epoch + 1, round(score, 5), flush=True)
        if not np.isfinite(score):
            raise ValueError("Nonfinite validation error")
        if not history or score < min(history):
            torch.save(
                {
                    "method": method,
                    "seed": seed,
                    "epoch": epoch + 1,
                    "dev": score,
                    "model": m.state_dict(),
                },
                checkpoint(method, seed),
            )
        history.append(score)
    checkpoint(method, seed).with_suffix(".json").write_text(json.dumps(history) + "\n")


if __name__ == "__main__":
    torch.set_num_threads(1)
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("method", choices=METHODS)
    p.add_argument("seed", type=int, choices=SEEDS)
    p.add_argument("--epochs", type=int, default=36)
    args = p.parse_args()
    train(args.method, args.seed, args.epochs)
