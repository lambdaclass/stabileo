"""Action-conditioned two-zone size ranking, with an optional EMA latent target."""

import argparse
import copy

import numpy as np
import torch
from influence import AREA, INERTIA, REFERENCE, world
from proposal_data import OUT, actions, path, read
from torch import nn
from torch.nn import functional as F

METHODS = ("direct", "jepa")
SEEDS = (11, 23, 47)
HIDDEN = 48
EPOCHS = 32


def mlp(d, out):
    return nn.Sequential(nn.Linear(d, HIDDEN), nn.SiLU(), nn.Linear(HIDDEN, out))


def attributes(zones):
    a = AREA[zones] / AREA[REFERENCE]
    b = INERTIA[zones] / INERTIA[REFERENCE]
    return torch.tensor(
        np.concatenate([a - 1, np.log(b), 1 / a - 1], axis=-1), dtype=torch.float32
    )


class Policy(nn.Module):
    """Share section edits across bays. Pool over the four occupied bays."""

    def __init__(self):
        super().__init__()
        self.encoder = mlp(18, 24)
        self.before = nn.Linear(21 + 24, HIDDEN)
        self.edit = nn.Linear(6, HIDDEN, bias=False)
        self.local = nn.Sequential(nn.SiLU(), nn.Linear(HIDDEN, HIDDEN), nn.SiLU())
        self.pool = mlp(HIDDEN * 2, HIDDEN)
        self.rank = mlp(HIDDEN, 8)
        self.forces = mlp(HIDDEN, 18)
        self.predict = mlp(HIDDEN, 24)

    def forward(self, geometry, force, action, *, rank_only=False):
        x = self.before(torch.cat([geometry, self.encoder(force)], -1))
        z = self.local(x[:, None] + self.edit(action))
        aggregate = self.pool(torch.cat((z.mean(2), z.amax(2)), dim=-1))
        estimates = self.rank(aggregate)
        if rank_only:
            return estimates
        state = z + aggregate.unsqueeze(2)
        return estimates, self.forces(state), self.predict(state)


def objective(model, teacher, batch):
    geometry, force, action, targets, valid, after = batch
    estimates, delta, latent = model(geometry, force, action)
    # Both controls see the same solved targets. Centering is within frame only.
    score = F.binary_cross_entropy_with_logits(estimates[..., 0], valid)
    margins = F.smooth_l1_loss(estimates[..., 1:], targets, beta=0.15)
    response = F.smooth_l1_loss(delta, (after - force[:, None]) * 10, beta=0.2)
    loss = score + margins + 0.5 * response
    if teacher is not None:
        with torch.no_grad():
            encoded = teacher(after)
            target = encoded - encoded.mean(1, keepdim=True)
        centered = latent - latent.mean(1, keepdim=True)
        loss = (
            loss
            + 0.2
            * (
                1 - F.cosine_similarity(centered.flatten(2), target.flatten(2), dim=2)
            ).mean()
        )
    return loss, score


def tensors(group):
    data = read(group)
    return (
        torch.tensor(data["geometry"]),
        torch.tensor(data["force"]),
        attributes(data["zones"]),
        torch.tensor(data["target"]),
        torch.tensor(data["pass"], dtype=torch.float32),
        torch.tensor(data["future"]),
    )


def checkpoint(method, seed):
    return OUT / f"{method}-{seed}.pt"


def versions():
    return [world.digest(path(group)) for group in ("train", "dev")]


def load(method, seed):
    state = torch.load(checkpoint(method, seed), map_location="cpu", weights_only=True)
    if (
        state["method"] != method
        or state["seed"] != seed
        or state["versions"] != versions()
    ):
        raise ValueError("Wrong proposal checkpoint")
    model = Policy()
    model.load_state_dict(state["model"])
    return model.eval()


def train(method, seed, epochs=EPOCHS):
    torch.manual_seed(seed)
    model = Policy()
    teacher = (
        copy.deepcopy(model.encoder).requires_grad_(False) if method == "jepa" else None
    )
    optimizer = torch.optim.AdamW(model.parameters(), lr=0.003)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(
        optimizer, epochs, eta_min=0.0002
    )
    data, dev = tensors("train"), tensors("dev")
    best = float("inf")
    fingerprints = versions()
    for epoch in range(epochs):
        for batch in torch.randperm(len(data[0])).split(24):
            loss, _ = objective(model, teacher, tuple(v[batch] for v in data))
            optimizer.zero_grad(set_to_none=True)
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 5, error_if_nonfinite=True)
            optimizer.step()
            if teacher is not None:
                with torch.no_grad():
                    for a, b in zip(
                        teacher.parameters(), model.encoder.parameters(), strict=True
                    ):
                        a.lerp_(b, 0.015)
        scheduler.step()
        with torch.no_grad():
            scores = []
            for batch in torch.arange(len(dev[0])).split(32):
                _, value = objective(model, None, tuple(v[batch] for v in dev))
                scores.append(float(value))
            score = float(np.mean(scores))
        if score < best:
            best = score
            torch.save(
                {
                    "seed": seed,
                    "method": method,
                    "epoch": epoch + 1,
                    "validation_bce": score,
                    "model": model.state_dict(),
                    "versions": fingerprints,
                },
                checkpoint(method, seed),
            )
        if epoch == 0 or (epoch + 1) % 4 == 0:
            print(method, seed, epoch + 1, round(best, 5), flush=True)


@torch.no_grad()
def predict(models, h, geometry, force, subset=None):
    """Score every section pattern without inspecting candidate responses."""
    geometry = torch.as_tensor(geometry, dtype=torch.float32)
    force = torch.as_tensor(force, dtype=torch.float32)
    patterns = actions(h)[0]
    choices = attributes(patterns if subset is None else patterns[subset])
    outputs = []
    for part in choices.split(1024):
        pred = torch.stack(
            [net(geometry, force, part[None], rank_only=True) for net in models]
        ).mean(0)
        outputs.append(pred[..., 0].numpy())
    return np.concatenate(outputs, axis=1)


if __name__ == "__main__":
    torch.set_num_threads(1)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--method", choices=METHODS)
    parser.add_argument("--seed", type=int, choices=SEEDS)
    args = parser.parse_args()
    for method in METHODS if args.method is None else [args.method]:
        for seed in SEEDS if args.seed is None else [args.seed]:
            train(method, seed)
