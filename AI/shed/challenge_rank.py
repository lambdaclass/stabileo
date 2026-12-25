"""Which single lower member loss should Rust try first under left-heavy uplift?"""

import copy
import json
from collections import defaultdict

import numpy as np
import torch
from challenge import PATH, save
from torch import nn
from torch.nn import functional as F

SEEDS = (11, 23, 47)
torch.set_num_threads(1)


def state(t):
    return [np.log(t["factor"]), *t["mode"]]


def dataset(rows):
    before, actions, after, groups, heuristic = [], [], [], [], []
    for group, row in enumerate(rows):
        trials = [t for t in row["trials"] if t["case"] == "uplift_left"]
        initial = next(t for t in trials if not t["edit"])
        # Report one orientation per panel. The transverse reflection gives
        # the same factor under the symmetric loading of these two trusses.
        seen = {}
        for t in trials:
            if len(t["edit"]) != 2:
                continue
            i, j = sorted((n - 1) % 22 for n in t["edit"])
            if (i, j) in seen:
                if abs(t["factor"] - seen[i, j]) > 1e-6:
                    raise ValueError("Transverse reflections differ")
                continue
            seen[i, j] = t["factor"]
            flags = [int(n in row["stations"]) for n in range(11)]
            mode = initial["mode"]
            before.append(state(initial))
            actions.append(
                [*flags, i / 10, j / 10, (j - i) / 10, int(i == j), mode[i], mode[j]]
            )
            after.append(state(t))
            groups.append(group)
            heuristic.append(
                [-(j - i), -max(mode[i], mode[j]), -abs(mode[j] - mode[i])]
            )
    return tuple(np.array(v) for v in (before, actions, after, groups, heuristic))


class Transition(nn.Module):
    def __init__(self):
        super().__init__()
        self.encoder = nn.Sequential(nn.Linear(12, 32), nn.SiLU(), nn.Linear(32, 16))
        self.predict = nn.Sequential(
            nn.Linear(33, 48),
            nn.SiLU(),
            nn.Linear(48, 48),
            nn.SiLU(),
            nn.Linear(48, 16),
        )
        self.readout = nn.Linear(16, 12)

    def forward(self, x, a):
        z = self.predict(torch.cat([self.encoder(x), a], dim=-1))
        return self.readout(z), z


def forecast(seed, jepa, x, a, y, train, test):
    torch.manual_seed(seed)
    net = Transition()
    teacher = copy.deepcopy(net.encoder).requires_grad_(False)
    opt = torch.optim.AdamW(net.parameters(), lr=0.005)
    target = y[train]
    for _ in range(160):
        predicted, z = net(x[train], a[train])
        loss = F.mse_loss(predicted[:, 0], target[:, 0]) + F.mse_loss(
            predicted[:, 1:], target[:, 1:]
        )
        if jepa:
            loss += F.mse_loss(F.normalize(z), F.normalize(teacher(target)))
        opt.zero_grad()
        loss.backward()
        opt.step()
        if jepa:
            with torch.no_grad():
                for p, q in zip(
                    teacher.parameters(), net.encoder.parameters(), strict=True
                ):
                    p.lerp_(q, 0.03)
    with torch.no_grad():
        return net(x[test], a[test])[0][:, 0].numpy()


def evaluate(groups, truth, score):
    metrics = {}
    for k in (1, 3):
        gaps = []
        for group in np.unique(groups):
            ix = np.flatnonzero(groups == group)
            chosen = ix[np.argsort(score[ix], kind="stable")[:k]]
            gaps.append(np.exp(truth[chosen].min() - truth[ix].min()) - 1.0)
        metrics[str(k)] = {
            "within_one_percent": int(np.sum(np.array(gaps) <= 0.01)),
            "mean_excess_percent": round(float(np.mean(gaps)) * 100, 4),
            "worst_excess_percent": round(float(max(gaps)) * 100, 4),
        }
    return metrics


def rank(rows):
    before, actions, after, groups, physics = dataset(rows)
    parents = np.unique(groups)
    if len(parents) != 32:
        raise ValueError("Expected all 32 layouts with lower bracing")
    splits = np.array_split(np.random.default_rng(2026).permutation(parents), 4)
    x, a, y = [torch.tensor(v, dtype=torch.float32) for v in (before, actions, after)]
    scores = {
        name: physics[:, i]
        for i, name in enumerate(("longest", "largest_motion", "motion_difference"))
    }
    seeds = defaultdict(list)
    for method in ("direct", "jepa"):
        for seed in SEEDS:
            out = np.full(len(groups), np.nan)
            for held in splits:
                test = np.isin(groups, held)
                out[test] = forecast(seed, method == "jepa", x, a, y, ~test, test)
            if not np.isfinite(out).all():
                raise ValueError("Non-finite or missing held-out score")
            seeds[method].append(out)
        scores[method] = np.mean(seeds[method], axis=0)
    return {
        "layouts": len(parents),
        "distinct_edits": len(groups),
        "folds": [s.tolist() for s in splits],
        "methods": {k: evaluate(groups, after[:, 0], v) for k, v in scores.items()},
        "seeds": {
            m: {
                str(seed): evaluate(groups, after[:, 0], v)
                for seed, v in zip(SEEDS, values, strict=True)
            }
            for m, values in seeds.items()
        },
    }


if __name__ == "__main__":
    result = rank(json.loads((PATH / "cases.json").read_text()))
    save(PATH / "ranking.json", result)
    print(json.dumps(result["methods"], indent=2))
