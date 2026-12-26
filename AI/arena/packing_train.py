"""Policy improvement for a two-edit game on local optima in 3D."""

import argparse
from time import monotonic

import numpy as np
import torch
import torch.nn.functional as F
from torch import nn

from .mechanics import save
from .packing_search import ROOT, dataset, tree


def head(n, w=32):
    return nn.Sequential(nn.Linear(n, w), nn.SiLU(), nn.Linear(w, 1))


class Player(nn.Module):
    def __init__(self):
        super().__init__()
        self.embed = nn.Sequential(
            nn.Linear(17, 32), nn.SiLU(), nn.Linear(32, 24), nn.LayerNorm(24)
        )
        self.policy = head(24)
        self.value = head(24)
        self.pair = head(54, 48)

    def forward(self, x, index, features):
        h = self.embed(x)
        return (
            self.policy(h).flatten(),
            self.value(h).sigmoid().flatten(),
            self.pair(torch.cat([h[index[0]], h[index[1]], features], dim=1)).flatten(),
        )

    @torch.inference_mode()
    def infer(self, p):
        directed = np.vstack([p.ends, p.ends[:, ::-1]])
        first, value, last = self(
            torch.from_numpy(p.singles),
            torch.from_numpy(directed.T),
            torch.from_numpy(np.tile(p.features, (2, 1))),
        )
        return first.numpy(), value.numpy(), last.numpy().reshape(2, -1)


def update(net, optimizer, examples, use_visits):
    # Only active queries are used as terminal labels. Include failures.
    nodes, indices, states = [], [], []
    policies, values, weights, actual = [], [], [], []
    shift = 0
    for p, trace, branches in examples:
        n = len(p.singles)
        k = p.ends[trace]
        targets = np.array([p.answer(idx) for idx in trace]) / 250
        visits = np.bincount(branches, minlength=n)
        reward = np.bincount(branches, weights=targets, minlength=n) / np.maximum(
            1, visits
        )
        if use_visits:
            probs = visits / len(trace)
        else:
            # Direct feedback split across the two interchangeable orientations.
            gain = np.bincount(k.ravel(), weights=np.repeat(targets, 2), minlength=n)
            probs = (gain + 0.001) / (gain + 0.001).sum()
        policies.append(probs)
        values.append(reward)
        weights.append(visits > 0)
        actual.append(np.tile(targets, 2))
        nodes.append(p.singles)
        indices.append(np.vstack([k, k[:, ::-1]]) + shift)
        states.append(np.tile(p.features[trace], (2, 1)))
        shift += n
    policy, value, second = net(
        torch.from_numpy(np.concatenate(nodes)),
        torch.from_numpy(np.concatenate(indices).T),
        torch.from_numpy(np.concatenate(states)),
    )
    target = torch.as_tensor(np.concatenate(actual), dtype=torch.float32)
    # Learn a probability of a clear end state. Weight its rank by exact steel saved.
    expected = torch.as_tensor(np.concatenate(values), dtype=torch.float32)
    observed = torch.as_tensor(np.concatenate(weights))
    value_loss = F.mse_loss(value[observed], expected[observed])
    policy_loss = torch.stack(
        [
            -(torch.as_tensor(y, dtype=torch.float32) * a.log_softmax(0)).sum()
            for y, a in zip(
                policies, policy.split([len(v) for v in nodes]), strict=True
            )
        ]
    ).mean()
    pair_loss = F.binary_cross_entropy_with_logits(second, (target > 0).float())
    optimizer.zero_grad(set_to_none=True)
    loss = policy_loss + 4 * value_loss + pair_loss
    loss.backward()
    torch.nn.utils.clip_grad_norm_(net.parameters(), 2.0)
    optimizer.step()
    return float(loss.detach())


class Guided(Player):
    def infer(self, p):
        first, value, second = super().infer(p)
        prob = 1 / (1 + np.exp(np.clip(-second, -60, 60)))
        return first, value, prob * p.gain


def train(seed, iterations, budget, mode):
    torch.manual_seed(seed)
    torch.set_num_threads(1)
    rng = np.random.default_rng(seed)
    boards = dataset("train")
    net = Guided()
    optimizer = torch.optim.AdamW(net.parameters(), lr=0.002)
    folder = ROOT / f"{mode}-{seed}"
    folder.mkdir(exist_ok=True)
    replay = []
    logs = []
    t = monotonic()
    for n in range(iterations):
        epoch = []
        best = []
        for idx in rng.permutation(len(boards)):
            p = boards[idx]
            if mode == "random":
                trace = rng.choice(len(p.ends), min(budget, len(p.ends)), replace=False)
                branches = p.ends[trace, 0]
            else:
                trace, branches = tree(p, net.infer(p), budget, rng)
            best.append(max(p.answer(k) for k in trace))
            epoch.append((p, trace, branches))
        replay = (replay + epoch)[-2 * len(boards) :]
        losses = []
        for _ in range(2):
            rng.shuffle(replay)
            for offset in range(0, len(replay), 32):
                losses.append(
                    update(net, optimizer, replay[offset : offset + 32], mode == "puct")
                )
        logs.append(
            {
                "iteration": n + 1,
                "games": len(boards),
                "kg": float(np.mean(best)),
                "loss": float(np.mean(losses)),
                "seconds": monotonic() - t,
            }
        )
        torch.save(net.state_dict(), folder / "model.pt")
        save(
            folder / "training.json",
            {"mode": mode, "seed": seed, "budget": budget, "history": logs},
        )
        print(mode, seed, logs[-1], flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--seed", type=int, default=1)
    p.add_argument("--iterations", type=int, default=8)
    p.add_argument("--budget", type=int, default=24)
    p.add_argument("--mode", choices=["puct", "direct", "random"], default="puct")
    args = p.parse_args()
    train(args.seed, args.iterations, args.budget, args.mode)
