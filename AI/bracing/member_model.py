"""Two tasks on the same candidate set. Only the JEPA variant sees future motion."""

import argparse
import copy
import json
from pathlib import Path

import numpy as np
import torch
from member_features import CHANNELS, STATIC
from torch import nn
from torch.nn import functional as F

torch.set_num_threads(2)
MODES = ("context", "response", "jepa")
SEEDS = (11, 23, 47)
INPUTS = ("context", "edges", "motion", "proxies")
WIDTH = 24


def dataset(group):
    """Pad candidate sets, preserving building boundaries for the ranking loss."""
    manifest = json.loads(Path(group + ".json").read_text())
    with np.load(group + "-features.npz", allow_pickle=False) as f:
        if manifest["version"] != str(f["version"]) or len(f["seed"]) != manifest["n"]:
            raise ValueError("Dataset changed. Rebuild member features.")
        data = {
            name: torch.from_numpy(f[name]) for name in ("seed", "removed", "count")
        }
        count = data["count"]
        valid = torch.arange(count.max())[None, :] < count[:, None]
        data["valid"] = valid
        for name in (*INPUTS, "effect", "future"):
            source = torch.from_numpy(f[name])
            padded = source.new_zeros(*valid.shape, *source.shape[1:])
            padded[valid] = source
            data[name] = padded
    return data


class Reviewer(nn.Module):
    def __init__(self, mode):
        super().__init__()
        if mode not in MODES:
            raise ValueError(mode)
        self.mode = mode
        # A weight shared across endpoints embeds a joint and its six neighbors.
        self.encoder = nn.Sequential(
            nn.Linear(7 * 3, WIDTH), nn.SiLU(), nn.Linear(WIDTH, WIDTH)
        )
        self.geometry = nn.Sequential(nn.Linear(6 * CHANNELS, 16), nn.SiLU())
        # Geometry, two stars, local motion at each end, and two response proxies.
        width = STATIC + 2 + 2 * 16 + 2 * WIDTH + 2
        self.combine = nn.Sequential(
            nn.Linear(width, 64), nn.SiLU(), nn.Linear(64, 2 * WIDTH), nn.SiLU()
        )
        self.head = nn.Linear(2 * WIDTH, 2)
        self.predict = nn.Linear(2 * WIDTH, 2 * WIDTH)

    def forward(self, context, edges, motion, proxies):
        if self.mode == "context":
            motion = torch.zeros_like(motion)
            proxies = torch.zeros_like(proxies)
        state = self.encoder(motion.flatten(-2))
        geometry = self.geometry(edges.flatten(-2))
        proxy = torch.log(proxies.clamp_min(1e-15)) / 5
        joint = torch.cat([context, geometry.flatten(-2), state.flatten(-2), proxy], -1)
        h = self.combine(joint)
        omission, impact = self.head(h).unbind(-1)
        return omission, impact, self.predict(h).reshape_as(state)


def objective(net, teacher, batch):
    valid = batch["valid"]
    omission, impact, predicted = net(*(batch[k] for k in INPUTS))
    identify = F.cross_entropy(
        omission.masked_fill(~valid, -torch.inf), batch["removed"]
    )
    target = batch["effect"].float().clamp_min(1e-8).log() + 4
    scale = F.smooth_l1_loss(impact[valid], target[valid])
    # Include separate beam and column terms. Most maximum effects are columns.
    columns = batch["context"][..., 0].bool()
    rank = 0
    for subset in (valid & columns, valid & ~columns):
        desired = (target * 3).masked_fill(~subset, -1e5).softmax(1)
        rank = rank + F.cross_entropy((impact * 3).masked_fill(~subset, -1e5), desired)
    loss = identify + 0.25 * scale + 0.25 * rank
    if teacher is not None:
        # Predict how restoring a member changes the two endpoint embeddings.
        # No ground truth displacement is fed to the online encoder.
        with torch.no_grad():
            before = teacher(batch["motion"][valid].flatten(-2))
            after = teacher(batch["future"][valid].flatten(-2))
            change = after - before
        loss = (
            loss
            + 0.5 * (1 - F.cosine_similarity(predicted[valid], change, dim=-1)).mean()
        )
    return loss


def fit(data, mode, seed, epochs=24):
    torch.manual_seed(seed)
    model = Reviewer(mode)
    teacher = (
        copy.deepcopy(model.encoder).requires_grad_(False) if mode == "jepa" else None
    )
    optimizer = torch.optim.AdamW(model.parameters(), lr=0.003)
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(
        optimizer, epochs, eta_min=0.0003
    )
    fields = (*INPUTS, "valid", "effect", "removed") + (
        ("future",) if teacher is not None else ()
    )
    for epoch in range(epochs):
        total = 0.0
        for ids in torch.randperm(len(data["seed"])).split(64):
            batch = {name: data[name][ids] for name in fields}
            loss = objective(model, teacher, batch)
            optimizer.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(
                model.parameters(), 5, error_if_nonfinite=True
            )
            optimizer.step()
            total += float(loss.detach()) * len(ids)
            if teacher is not None:
                with torch.no_grad():
                    for t, p in zip(
                        teacher.parameters(), model.encoder.parameters(), strict=True
                    ):
                        t.lerp_(p, 0.02)
        schedule.step()
        if (epoch + 1) % 8 == 0:
            print(
                mode, seed, epoch + 1, round(total / len(data["seed"]), 4), flush=True
            )
    return model.eval()


def load(mode):
    nets = []
    for seed in SEEDS:
        net = Reviewer(mode)
        net.load_state_dict(
            torch.load(f"{mode}-{seed}.pt", map_location="cpu", weights_only=True)
        )
        nets.append(net.eval())
    return nets


@torch.no_grad()
def predict(nets, inputs):
    estimates = [net(*(inputs[k] for k in INPUTS))[:2] for net in nets]
    result = tuple(torch.stack(v).mean(0) for v in zip(*estimates, strict=True))
    if not all(torch.isfinite(v).all() for v in result):
        raise ValueError("Nonfinite member scores")
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=MODES)
    args = parser.parse_args()
    data = dataset("train")
    for mode in [args.mode] if args.mode else MODES:
        for seed in SEEDS:
            net = fit(data, mode, seed)
            tmp = Path(f"{mode}-{seed}.tmp")
            torch.save(net.state_dict(), tmp)
            tmp.replace(tmp.with_suffix(".pt"))
