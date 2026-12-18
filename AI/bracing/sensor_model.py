"""Match four roof readings to a hypothetical restoration using one observed solve."""

import copy
from pathlib import Path

import torch
from sensor_data import READINGS, data
from torch import nn
from torch.nn import functional as F

MODES = ("vector", "contrastive", "jepa")
SEEDS = (11, 23, 47)
WIDTH = 48
SCALE_MM = 0.01


def signature(x):
    return torch.asinh(x / SCALE_MM)


class SensorModel(nn.Module):
    def __init__(self, mode, projected=False):
        super().__init__()
        self.mode = mode
        self.projected = projected
        self.sensor = nn.Sequential(
            nn.Linear(READINGS, 64),
            nn.SiLU(),
            nn.Linear(64, WIDTH),
            nn.LayerNorm(WIDTH),
        )
        # 20 candidate features, 36 connectivity values, 42 local motions,
        # two movement proxies and nine position/size features.
        self.state = nn.Sequential(
            nn.Linear(109 + WIDTH + (READINGS if projected else 0), 128),
            nn.SiLU(),
            nn.Linear(128, 96),
            nn.SiLU(),
            nn.Linear(96, READINGS if mode == "vector" else WIDTH),
        )

    def forward(self, x):
        n = x["context"].shape[1]
        baseline = self.sensor(torch.asinh(x["baseline"]))
        if self.projected:
            baseline = torch.cat([baseline, torch.asinh(x["horizontal"])], dim=-1)
        return self.state(
            torch.cat(
                (
                    x["context"],
                    x["edges"].flatten(2),
                    x["motion"].flatten(2),
                    torch.log(x["proxies"].clamp_min(1e-15)) / 5,
                    x["position"],
                    baseline[:, None].expand(-1, n, -1),
                ),
                dim=-1,
            )
        )

    def similarity(self, prediction, measured_delta):
        # Each query supplies one vector of 4 x 3 relative readings in mm.
        query = signature(measured_delta)
        if self.mode == "vector":
            return -(prediction - query[:, None]).square().mean(-1)
        return (
            F.normalize(self.sensor(query), dim=-1)[:, None]
            * F.normalize(prediction, dim=-1)
        ).sum(-1)


def objective(model, target, x, future):
    predicted = model(x)
    valid = x["valid"]
    if model.mode == "vector":
        return F.smooth_l1_loss(predicted[valid], signature(future[valid]))
    # Each restoration supplies a positive pair. Other gaps in the same
    # building are negatives. The planted omission never enters training.
    b, n = future.shape[:2]
    std = future.new_tensor([0.0, 0.01, 0.1])[torch.randint(3, (b, n, 1))]
    noise = std * torch.randn_like(future)
    if model.projected:
        noise = noise @ x["projector"]
    noisy = future + noise
    queries = F.normalize(model.sensor(signature(noisy)), dim=-1)
    normalized = F.normalize(predicted, dim=-1)
    logits = queries @ normalized.transpose(1, 2) / 0.06
    labels = torch.arange(n)[None].expand(b, -1)
    loss = F.cross_entropy(
        logits.masked_fill(~valid[:, None], -1e5)[valid], labels[valid]
    )
    if target is not None:
        with torch.no_grad():
            clean = target(signature(future[valid]))
        loss = loss + 0.5 * (1 - F.cosine_similarity(predicted[valid], clean)).mean()
    return loss


def fit(observed, changes, mode, seed, epochs=40):
    torch.manual_seed(seed)
    model = SensorModel(mode, projected="projector" in observed)
    teacher = (
        copy.deepcopy(model.sensor).requires_grad_(False) if mode == "jepa" else None
    )
    opt = torch.optim.AdamW(model.parameters(), lr=0.0025)
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(opt, epochs, eta_min=0.00015)
    for epoch in range(epochs):
        running = 0
        for ids in torch.randperm(len(changes)).split(64):
            batch = {k: v[ids] for k, v in observed.items()}
            loss = objective(model, teacher, batch, changes[ids])
            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(
                model.parameters(), 5, error_if_nonfinite=True
            )
            opt.step()
            running += float(loss.detach()) * len(ids)
            if teacher is not None:
                with torch.no_grad():
                    for t, p in zip(
                        teacher.parameters(), model.sensor.parameters(), strict=True
                    ):
                        t.lerp_(p, 0.02)
        schedule.step()
        if (epoch + 1) % 10 == 0:
            print(mode, seed, epoch + 1, round(running / len(changes), 5), flush=True)
    return model.eval()


def load(mode, projected=False):
    prefix = "projected" if projected else "roof"
    nets = []
    for seed in SEEDS:
        model = SensorModel(mode, projected)
        model.load_state_dict(
            torch.load(f"{prefix}-{mode}-{seed}.pt", weights_only=True)
        )
        nets.append(model.eval())
    return nets


@torch.no_grad()
def scores(nets, x, delta):
    values = torch.stack([m.similarity(m(x), delta) for m in nets]).mean(0)
    if not torch.isfinite(values).all():
        raise ValueError("Nonfinite sensor scores")
    return values.masked_fill(~x["valid"], -torch.inf)


def train(observed, changes, prefix="roof"):
    for name in MODES:
        for init in SEEDS:
            model = fit(observed, changes, name, init)
            path = Path(f"{prefix}-{name}-{init}.tmp")
            torch.save(model.state_dict(), path)
            path.replace(path.with_suffix(".pt"))


if __name__ == "__main__":
    observed, changes, _, _ = data("train")
    train(observed, changes)
