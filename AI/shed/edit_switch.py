"""Decide when to leave the catalogue and which of its solved roofs to edit."""

import numpy as np
import torch
from edit_plan import BUDGET, LONGEST
from edit_study import genomes, problem
from edit_world import context
from torch import nn

RULES = ("lightest", "outlook")
SEEDS = (11, 23, 47)
# Log-mass charge for finishing without a passing roof.
FAILED = 0.3


def source(roof):
    return roof.get("brief") or problem(roof["cohort"], roof["index"])


def edited(row, name, checks):
    """Lightest passing mass after this many edit checks from one catalogue roof."""
    kg = [r["kg"] for r in row[name]["trace"][:checks] if r["passed"]]
    return min([*kg, row["kg"] if row["passed"] else np.inf])


def finish(roof, name, n, i):
    """Final mass when item i is edited after n catalogue checks."""
    path = roof["path"][:n]
    held = min((r["kg"] for r in path if r["passed"]), default=np.inf)
    return min(held, edited(path[i], name, BUDGET - n))


def pick(roof, name, rule, n):
    path = roof["path"][:n]
    if rule == "outlook":
        return min(range(len(path)), key=lambda i: path[i][name]["outlook"])
    return min(
        range(len(path)),
        key=lambda i: (
            not path[i]["passed"],
            path[i]["kg"] if path[i]["passed"] else max(path[i]["peak"]),
        ),
    )


def fixed(roof, name, rule, n):
    n = min(n, len(roof["path"]))
    return finish(roof, name, n, pick(roof, name, rule, n))


def loss(kg, reference):
    """Mean log-mass gap to a reference, charging failures on feasible roofs."""
    kg, reference = np.array(kg), np.array(reference)
    ok = np.isfinite(reference)
    return float(np.minimum(np.log(kg[ok] / reference[ok]), FAILED).mean())


def best_known(roof, names):
    return min(edited(r, n, BUDGET) for r in roof["path"] for n in names)


def tune(roofs, name):
    """Best fixed rule and switch time on tuning roofs only."""
    reference = [best_known(r, [name]) for r in roofs]
    scores = {
        (rule, n): loss([fixed(r, name, rule, n) for r in roofs], reference)
        for rule in RULES
        for n in range(1, LONGEST + 1)
    }
    return min(scores, key=scores.get), scores


def item_features(roof, name, i):
    b = source(roof)
    r = roof["path"][i]
    web = list(genomes(b))[r["web"]]
    estimate = np.array(roof["estimate"])
    return np.concatenate(
        [
            context(b, web),
            [np.log(r[name]["outlook"] / r["kg"]), float(r["passed"])],
            np.log(np.maximum(r["peak"], 1e-4)),
            np.array(r["sizes"]) - 4,
            np.eye(5)[r["web"]],
            [np.log(estimate[r["web"]] / estimate.min())],
        ]
    )


class Net(nn.Module):
    def __init__(self, n, width=64):
        super().__init__()
        self.body = nn.Sequential(
            nn.Linear(n, width),
            nn.SiLU(),
            nn.Linear(width, width),
            nn.SiLU(),
            nn.Linear(width, 1),
        )
        self.register_buffer("center", torch.zeros(n))
        self.register_buffer("scale", torch.ones(n))

    def forward(self, x):
        z = ((x - self.center) / self.scale).clamp(-5, 5)
        return self.body(z).squeeze(-1)


def regress(x, y, seed, updates=3000, batch=512):
    torch.manual_seed(seed)
    rng = np.random.default_rng(seed)
    x = torch.tensor(np.array(x), dtype=torch.float32)
    y = torch.tensor(np.array(y), dtype=torch.float32)
    net = Net(x.shape[1])
    net.center.copy_(x.mean(0))
    net.scale.copy_(x.std(0).clamp(min=0.01))
    opt = torch.optim.AdamW(net.parameters(), lr=0.002, weight_decay=0.01)
    plan = torch.optim.lr_scheduler.CosineAnnealingLR(opt, updates)
    for _ in range(updates):
        k = torch.from_numpy(rng.integers(len(y), size=batch))
        error = torch.nn.functional.mse_loss(net(x[k]), y[k])
        opt.zero_grad()
        error.backward()
        opt.step()
        plan.step()
    return net.eval()


@torch.no_grad()
def mean(nets, x):
    x = torch.tensor(np.atleast_2d(x), dtype=torch.float32)
    return torch.stack([net(x) for net in nets]).mean(0).double().numpy()


def fit_value(roofs, name, seeds=SEEDS):
    x, y = [], []
    for roof in roofs:
        for i, row in enumerate(roof["path"]):
            f = item_features(roof, name, i)
            for checks in range(2, BUDGET):
                gap = np.log(edited(row, name, checks) / row[name]["outlook"])
                x.append([*f, checks / BUDGET])
                y.append(min(gap, FAILED))
    return [regress(x, y, s) for s in seeds]


class Watch:
    """Value estimates revealed one catalogue check at a time."""

    def __init__(self, value, roof, name):
        self.roof = roof
        path = roof["path"]
        self.outlook = np.log([r[name]["outlook"] for r in path])
        self.kg = np.log([r["kg"] if r["passed"] else np.inf for r in path])
        b = source(roof)
        self.context = context(b, next(iter(genomes(b))))[:-2]
        f = np.array([item_features(roof, name, i) for i in range(len(path))])
        grid = [
            np.column_stack([f, np.full(len(f), c / BUDGET)]) for c in range(BUDGET)
        ]
        self.value = mean(value, np.concatenate(grid)).reshape(BUDGET, -1)

    def now(self, n):
        """Predicted final log mass and the roof to edit if we switch here."""
        guess = self.outlook[:n] + self.value[BUDGET - n, :n]
        i = int(guess.argmin())
        return min(float(guess[i]), float(self.kg[:n].min())), i

    def features(self, n):
        level, _ = self.now(n)
        estimate = np.log(self.roof["estimate"]) - level
        best = np.full(5, 0.5)
        guess = self.outlook[:n] + self.value[BUDGET - n, :n]
        for i in range(n):
            w = self.roof["path"][i]["web"]
            best[w] = min(best[w], guess[i] - level)
        seen = best < 0.5
        held = min(float(self.kg[:n].min()) - level, 1.0)
        last = min(float(guess[-1] - level), 0.5)
        return np.concatenate(
            [self.context, estimate, best, seen, [held, last, n / BUDGET]]
        )


def realized(watch, name, n):
    level, i = watch.now(n)
    kg = finish(watch.roof, name, n, i)
    return np.log(kg) if np.isfinite(kg) else level + FAILED


def fit_stop(watches, name, seeds=SEEDS):
    """Fitted backward induction on the realized benefit of continuing."""
    models = {}
    after = [None] * len(watches)
    for n in range(LONGEST, 0, -1):
        rows = [(k, w) for k, w in enumerate(watches) if len(w.roof["path"]) > n]
        if n < LONGEST:
            x = [w.features(n) for _, w in rows]
            y = [
                np.clip(after[k] - realized(w, name, n), -FAILED, FAILED)
                for k, w in rows
            ]
            models[n] = [regress(x, y, s, updates=1500) for s in seeds]
            go = mean(models[n], x) < 0
            proceed = {k for (k, _), g in zip(rows, go, strict=True) if g}
        else:
            proceed = set()
        for k, w in enumerate(watches):
            if len(w.roof["path"]) >= n and k not in proceed:
                after[k] = realized(w, name, n)
    return models


def decide(watch, gains, cap, margin):
    """Switch once waiting looks worse by the margin, and never after the cap."""
    last = min(len(watch.roof["path"]), cap)
    for n in range(1, last + 1):
        if n == last or (np.isfinite(margin) and gains[n] >= margin):
            return n, watch.now(n)[1]


def gains(watch, models):
    """Predicted log-mass change from waiting at every possible switch time."""
    return {
        n: float(mean(models[n], watch.features(n))[0])
        for n in range(1, len(watch.roof["path"]))
        if n in models
    }


MARGINS = (0.0, 0.0025, 0.005, 0.01, 0.02, 0.04, np.inf)


def train(roofs, name):
    """Cross-fit both stages, then tune one cap and margin on held-out halves."""
    halves = [roofs[: len(roofs) // 2], roofs[len(roofs) // 2 :]]
    values = [fit_value(h, name) for h in halves]
    watches = [
        [Watch(values[1 - k], roof, name) for roof in h] for k, h in enumerate(halves)
    ]
    stops = [fit_stop(w, name) for w in watches]
    cases = [
        (w, gains(w, stops[1 - k])) for k, group in enumerate(watches) for w in group
    ]
    reference = [best_known(w.roof, [name]) for w, _ in cases]
    scores = {
        (cap, margin): loss(
            [finish(w.roof, name, *decide(w, g, cap, margin)) for w, g in cases],
            reference,
        )
        for cap in range(1, LONGEST + 1)
        for margin in MARGINS
    }
    cap, margin = min(scores, key=scores.get)
    steady = min(range(1, LONGEST + 1), key=lambda n: scores[n, np.inf])
    return {
        "value": [net for v in values for net in v],
        "stop": {n: stops[0][n] + stops[1][n] for n in stops[0]},
        "cap": cap,
        "margin": margin,
        "steady": steady,
        "scores": scores,
    }
