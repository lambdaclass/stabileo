"""Single-agent policy improvement from search visits and best checked descendants."""

import argparse
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import torch
import torch.nn.functional as F
from torch import nn

from .mechanics import save
from .rewire import ROOT
from .rewire_search import dataset, puct, targets

SEEDS = (1, 2, 3)


class Policy(nn.Module):
    def __init__(self, width):
        super().__init__()
        self.layers = nn.Sequential(
            nn.Linear(width, 64),
            nn.SiLU(),
            nn.Linear(64, 48),
            nn.SiLU(),
            nn.Linear(48, 2),
        )

    def forward(self, x):
        out = self.layers(x)
        return out[..., 0], F.softplus(out[..., 1])

    @torch.inference_mode()
    def infer(self, features):
        policy, value = self(torch.from_numpy(features))
        return policy.numpy(), value.numpy()


def update(net, opt, items):
    features = []
    values = []
    ix = []
    weights = []
    offset = 0
    for view, t in items:
        seen = [0, *t.ids]
        renumber = {j: k + offset for k, j in enumerate(seen)}
        features.append(view.x[seen])
        values.append(t.earned[seen])
        for children, prob in targets(view, t):
            for j in children:
                if j not in renumber:
                    renumber[j] = offset + len(renumber)
                    features.append(view.x[j : j + 1])
                    values.append([np.nan])
            ix.append(torch.tensor([renumber[j] for j in children]))
            weights.append(torch.tensor(prob, dtype=torch.float32))
        offset += len(renumber)
    logits, pred = net(torch.from_numpy(np.concatenate(features)))
    target = torch.tensor(np.concatenate(values), dtype=torch.float32)
    mask = torch.isfinite(target)
    loss = F.mse_loss(pred[mask], target[mask])
    if ix:
        pad = nn.utils.rnn.pad_sequence
        index = pad(ix, batch_first=True, padding_value=-1)
        predicted = logits[index].masked_fill(index < 0, -1e6)
        loss = (
            loss
            - (pad(weights, batch_first=True) * predicted.log_softmax(1)).sum(1).mean()
        )
    opt.zero_grad(set_to_none=True)
    loss.backward()
    nn.utils.clip_grad_norm_(net.parameters(), 2, error_if_nonfinite=True)
    opt.step()


def guide(view, logits, values):
    hint = view.orientation()
    return logits + 2 * hint, values + 0.25 * hint


def train(job):
    seed, guided = job
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    rng = np.random.default_rng(seed)
    data = dataset("train")
    validation = dataset("validation")
    net = Policy(data[0].view.x.shape[1])
    opt = torch.optim.AdamW(net.parameters(), lr=0.003)
    best = -1
    log = []
    folder = ROOT / f"{'guided' if guided else 'policy'}-{seed}"
    folder.mkdir(exist_ok=True)
    replay = []
    for epoch in range(8):
        episodes = []
        for item in data:
            view = item.view
            if epoch == 0:
                logits = np.zeros(len(view.x)) if guided else 2 * view.orientation()
                values = np.zeros(len(view.x))
            else:
                logits, values = net.infer(view.x)
            if guided:
                logits, values = guide(view, logits, values)
            t = puct(view, item.gain.__getitem__, logits, values, 48, rng)
            episodes.append((view, t))
        replay = (replay + episodes)[-2 * len(data) :]
        for _ in range(3):
            rng.shuffle(replay)
            for k in range(0, len(replay), 16):
                update(net, opt, replay[k : k + 16])
        scores = []
        for item in validation:
            predictions = net.infer(item.view.x)
            if guided:
                predictions = guide(item.view, *predictions)
            t = puct(item.view, item.gain.__getitem__, *predictions, 32)
            scores.append(t.earned[0] * 200)
        score = float(np.mean(scores))
        if score > best:
            best = score
            torch.save(net.state_dict(), folder / "model.pt")
        log.append(
            {
                "round": epoch + 1,
                "kg": score,
                "calls": sum(len(t.ids) for _, t in episodes),
            }
        )
        save(folder / "history.json", log)
        print(seed, guided, log[-1], flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--guided-only", action="store_true")
    args = parser.parse_args()
    with ProcessPoolExecutor(min(args.workers, len(SEEDS))) as pool:
        list(
            pool.map(
                train,
                [
                    (s, g)
                    for g in (False, True)
                    if g or not args.guided_only
                    for s in SEEDS
                ],
            )
        )
