"""Action-conditioned prediction of deviations from a physical response forecast."""

import argparse
import copy
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass

import numpy as np
import torch
import torch.nn.functional as F
from torch import nn

from .hybrid_data import DIM, ROOT, masks
from .mechanics import save

MODES = ("direct", "jepa", "shuffled")
SEEDS = (1, 2, 3)


@dataclass
class Data:
    seeds: list
    actions: torch.Tensor
    prior: torch.Tensor
    actual: torch.Tensor
    gain: np.ndarray
    peak: np.ndarray


def load(split):
    rows = json.loads((ROOT / f"{split}.json").read_text())
    arrays = {k: [] for k in ("features", "prior", "actual", "gain", "peak")}
    for row in rows:
        with np.load(ROOT / split / f"{row['seed']}.npz", allow_pickle=False) as r:
            for k, v in arrays.items():
                v.append(r[k])
    return Data(
        [r["seed"] for r in rows],
        *[
            torch.from_numpy(np.stack(arrays[k]))
            for k in ("features", "prior", "actual")
        ],
        np.stack(arrays["gain"]),
        np.stack(arrays["peak"]),
    )


def encoder(width):
    return nn.Sequential(
        nn.Linear(2 * DIM, width),
        nn.SiLU(),
        nn.Linear(width, width),
        nn.LayerNorm(width),
    )


def state(x, base):
    return torch.cat([x, torch.asinh(1000 * (x - base))], -1)


class Hybrid(nn.Module):
    """Predict a latent correction and decode 22 response residuals, in any edit order."""

    def __init__(self, width=48):
        super().__init__()
        self.encode = encoder(width)
        self.action = nn.Sequential(
            nn.Linear(10 + DIM, width), nn.SiLU(), nn.Linear(width, width)
        )
        self.predict = nn.Sequential(
            nn.Linear(width * 3 + 1, width * 2),
            nn.SiLU(),
            nn.Linear(width * 2, width),
            nn.SiLU(),
            nn.Linear(width, width),
        )
        self.decode = nn.Sequential(
            nn.Linear(2 * width, width), nn.SiLU(), nn.Linear(width, DIM * 2)
        )

        self.local = nn.Sequential(
            nn.Linear(10, 24), nn.SiLU(), nn.Linear(24, 12), nn.SiLU(), nn.Linear(12, 1)
        )

    def forward(self, actions, prior, active, indices=None, basis=None):
        if basis is None:
            start = prior[:, :1]
            singles = prior[:, 1 << torch.arange(actions.size(1))]
        else:
            start, singles = basis[:, :1], basis[:, 1:]
        tokens = self.action(
            torch.cat([actions, torch.asinh(1000 * (singles - start))], -1)
        )
        if indices is not None:
            prior = prior[torch.arange(len(actions))[:, None], indices]
        context = self.encode(state(start, start)).expand(-1, prior.size(1), -1)
        z = self.encode(state(prior, start))
        pooled = active @ tokens
        count = active.sum(-1, keepdim=True).expand(len(actions), -1, -1)
        delta = self.predict(torch.cat([context, z, pooled, count / 10], -1))
        context = self.decode(torch.cat([z, delta], -1)).reshape(*prior.shape, 2)
        # Keep the sign of the single effects within each response family.
        change = singles - start
        pos = active @ change.relu()
        neg = active @ (-change).relu()
        square = (active @ change.square()).clamp_min(0).sqrt()
        movement = (torch.arange(DIM) % 2).expand_as(prior)
        local = torch.stack(
            [
                prior,
                movement,
                torch.asinh(1000 * (prior - start)),
                torch.asinh(1000 * pos),
                torch.asinh(1000 * neg),
                torch.asinh(1000 * square),
                torch.asinh(1000 * (prior - start - pos + neg)),
                count.expand_as(prior) / 10,
            ],
            -1,
        )
        residual = self.local(torch.cat([local, context], -1)).squeeze(-1)
        # Baseline and isolated edits are already known exactly.
        return residual * (count > 1), z + delta

    @torch.inference_mode()
    def forecast(self, actions, prior, active, basis=None):
        residual, _ = self(actions, prior, active, basis=basis)
        return (prior + torch.sinh(residual.clamp(-7, 7)) / 1000).clamp_min(0)


def objective(net, teacher, actions, prior, actual, active, idx, mode):
    rows = torch.arange(len(actions))[:, None]
    target = actual[rows, idx]
    estimate = prior[rows, idx]
    residual, z = net(actions, prior, active[idx], idx)
    truth = torch.asinh(1000 * (target - estimate))
    loss = F.smooth_l1_loss(residual, truth, beta=0.3, reduction="none")
    loss = loss.mean() + loss.gather(-1, estimate.argmax(-1, keepdim=True)).mean()
    if mode != "direct":
        with torch.no_grad():
            future = teacher(state(target, prior[:, :1]))
            if mode == "shuffled":
                # Same truss and distribution, wrong action-to-future pairing.
                future = future.roll(1, 1)
        loss = loss + 0.25 * F.mse_loss(z, future)
    return loss


def train(mode, seed, epochs=20):
    torch.manual_seed(seed)
    torch.set_num_threads(1)
    train = load("train")
    val = load("validation")
    active = torch.tensor(masks(train.actions.size(1)), dtype=torch.float32)
    eligible = torch.where(active.sum(1) > 1)[0]
    net = Hybrid()
    teacher = copy.deepcopy(net.encode).requires_grad_(False)
    opt = torch.optim.AdamW(net.parameters(), lr=0.003)
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(opt, epochs, eta_min=0.0002)
    best = float("inf")
    history = []
    folder = ROOT / f"{mode}-{seed}"
    folder.mkdir(exist_ok=True)
    for epoch in range(epochs):
        net.train()
        for rows in torch.randperm(len(train.seeds)).split(16):
            # Subsample independent bundles per truss and epoch.
            idx = eligible[torch.randint(len(eligible), (len(rows), 192))]
            loss = objective(
                net,
                teacher,
                train.actions[rows],
                train.prior[rows],
                train.actual[rows],
                active,
                idx,
                mode,
            )
            opt.zero_grad(set_to_none=True)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(), 1, error_if_nonfinite=True)
            opt.step()
            with torch.no_grad():
                for a, b in zip(
                    teacher.parameters(), net.encode.parameters(), strict=True
                ):
                    a.lerp_(b, 0.02)
        schedule.step()
        net.eval()
        pred = net.forecast(val.actions, val.prior, active)
        mae = float((pred[:, eligible] - val.actual[:, eligible]).abs().mean())
        history.append(mae)
        if mae < best:
            best = mae
            torch.save(net.state_dict(), folder / "model.pt")
    save(folder / "validation.json", {"mae": history})
    print(mode, seed, best, flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=MODES)
    parser.add_argument("--seed", type=int, default=1)
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()
    if args.mode:
        train(args.mode, args.seed)
        return

    def worker(job):
        mode, seed = job
        subprocess.run(
            [
                sys.executable,
                "-m",
                "arena.hybrid_model",
                "--mode",
                mode,
                "--seed",
                str(seed),
            ],
            check=True,
        )

    with ThreadPoolExecutor(args.workers) as pool:
        list(pool.map(worker, [(m, k) for k in SEEDS for m in MODES]))


if __name__ == "__main__":
    main()
