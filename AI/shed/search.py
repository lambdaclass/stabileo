"""Compare catalogue search from one known design with and without a JEPA loss."""

import argparse
import copy
import json
from time import perf_counter

import numpy as np
import torch
from catalogue import (
    DESIGNS,
    OUTPUT,
    SPLITS,
    STRESS,
    TRAVEL,
    binary,
    cohort,
    fingerprint,
    read,
    request,
)
from compare import metrics
from statics import bars, direct, grid, permitted, winner
from torch import nn
from torch.nn import functional as F

SEEDS = (11, 23, 47)
START = DESIGNS.index((0, 2200, 2200, 1500))
LIMITS = np.array([STRESS, TRAVEL] * 2)
BUDGETS = [1, 3, 8]
MARGINS = [0.0, 0.01, 0.02, 0.04, 0.08, 0.12]
KINDS = ("direct", "jepa")
PATH = OUTPUT / "search"
torch.set_num_threads(2)


def briefs(group):
    return [(name, b) for name, b in cohort() if name.startswith(group + "-")]


def load(group):
    source = fingerprint()
    cases = briefs(group)
    if len(cases) != SPLITS[group]:
        raise ValueError("Bad cohort")
    tables = []
    for name, b in cases:
        data = read(OUTPUT / "catalogues" / f"{name}.json", b, source)
        tables.append(data["rows"])
    return [b for _, b in cases], np.asarray(tables)


def actions():
    raw = np.array(DESIGNS)
    flips = (raw[:, 0, None] >> np.arange(5)) & 1
    return torch.tensor(np.c_[flips, np.log(raw[:, 1:] / 1500)], dtype=torch.float32)


def state(briefs, initial):
    x = np.asarray(
        [[b[k] for k in ("span", "depth", "lift", "gravity", "uplift")] for b in briefs]
    )
    scaled = (x - [28, 4, 0.75, 8, 10.5]) / [4, 1, 0.75, 3, 3.5]
    return torch.tensor(np.c_[scaled, np.log(initial / LIMITS)], dtype=torch.float32)


def quantities(b):
    """Mass uses geometry and areas only. No hidden Rust response is needed."""
    nodes = grid(b)
    ends = np.stack([bars(m) for m in range(32)])
    lengths = np.linalg.norm(nodes[ends[:, :, 0]] - nodes[ends[:, :, 1]], axis=-1)
    groups = lengths[:, :30].reshape(32, 10, 3).sum(axis=1)
    groups[:, 2] += lengths[:, 30:].sum(axis=1)
    sizes = np.array(DESIGNS[:216])[:, 1:]
    return (groups @ sizes.T * 0.00785).ravel()


class Transition(nn.Module):
    def __init__(self):
        super().__init__()
        self.encoder = nn.Sequential(nn.Linear(4, 24), nn.SiLU(), nn.Linear(24, 16))
        self.predict = nn.Sequential(
            nn.Linear(16 + 5 + 8, 64),
            nn.SiLU(),
            nn.Linear(64, 64),
            nn.SiLU(),
            nn.Linear(64, 64),
            nn.SiLU(),
            nn.Linear(64, 16),
        )
        self.head = nn.Linear(16, 4)

    def forward(self, before, action):
        z = self.encoder(before[:, 5:])
        after = self.predict(torch.cat([before[:, :5], z, action], dim=1))
        return self.head(after), after


def fit(kind, seed, x, targets, epochs=24):
    torch.manual_seed(seed)
    net = Transition()
    teacher = (
        copy.deepcopy(net.encoder).requires_grad_(False) if kind == "jepa" else None
    )
    optimizer = torch.optim.AdamW(net.parameters(), lr=0.003)
    decay = torch.optim.lr_scheduler.CosineAnnealingLR(
        optimizer, epochs, eta_min=0.0001
    )
    edits = actions()
    start = perf_counter()
    for epoch in range(epochs):
        total = 0.0
        for batch in torch.randperm(len(targets)).split(4096):
            y = targets[batch]
            pred, z = net(x[batch // len(edits)], edits[batch % len(edits)])
            loss = F.smooth_l1_loss(pred, y, beta=0.05)
            if teacher is not None:
                loss = loss + 0.05 * (1 - F.cosine_similarity(z, teacher(y))).mean()
            optimizer.zero_grad(set_to_none=True)
            loss.backward()
            optimizer.step()
            if teacher is not None:
                with torch.no_grad():
                    for p, q in zip(
                        teacher.parameters(), net.encoder.parameters(), strict=True
                    ):
                        p.lerp_(q, 0.01)
            total += loss.detach().item() * len(batch)
        decay.step()
        if (epoch + 1) % 4 == 0:
            print(
                kind,
                seed,
                epoch + 1,
                round(total / len(targets), 5),
                round(perf_counter() - start, 1),
                flush=True,
            )
    return net


def train():
    PATH.mkdir(exist_ok=True, parents=True)
    geometry, rows = load("train")
    x = state(geometry, rows[:, START, 1:])
    y = torch.tensor(np.log(rows[:, :, 1:] / LIMITS), dtype=torch.float32).reshape(
        -1, 4
    )
    for seed in SEEDS:
        for kind in KINDS:
            net = fit(kind, seed, x, y)
            tmp = PATH / "checkpoint.tmp"
            torch.save({"source": fingerprint(), "state": net.state_dict()}, tmp)
            tmp.replace(PATH / f"{kind}-{seed}.pt")


def models():
    result = {}
    source = fingerprint()
    for kind in KINDS:
        nets = []
        for seed in SEEDS:
            net = Transition()
            checkpoint = torch.load(
                PATH / f"{kind}-{seed}.pt", map_location="cpu", weights_only=True
            )
            if checkpoint["source"] != source:
                raise ValueError("Incompatible catalogue source")
            net.load_state_dict(checkpoint["state"])
            nets.append(net.eval())
        result[kind] = nets
    return result


@torch.no_grad()
def forecast(nets, edits, b, initial):
    before = state([b], initial[None]).expand(len(edits), -1)
    return torch.stack([net(before, edits)[0] for net in nets]).mean(0).exp().numpy()


def ranked(mass, ratios, margin=0.0):
    """Try the lightest predicted passes first. Fall back to least predicted violation."""
    if not np.isfinite(ratios).all():
        raise ValueError("Invalid prediction")
    over = np.maximum(0.0, ratios.max(axis=1) - (1.0 - margin))
    order = np.lexsort((mass, over))
    return order[order != START][: max(BUDGETS)]


def measure(rows, order, budgets=BUDGETS):
    """Every accepted result must be a passing catalogue row, including the baseline."""
    best = winner(rows)
    if best is None:
        return None
    floor = rows[best, 0]
    selected = np.r_[START, order]
    actual = rows[selected]
    running = np.minimum.accumulate(np.where(permitted(actual), actual[:, 0], np.inf))
    return [
        [
            int(np.isfinite(running[k])),
            int(running[k] <= 1.01 * floor),
            int(running[k] <= floor + 1e-6),
        ]
        for k in budgets
    ]


def select(nets):
    briefs, rows = load("validation")
    edits = actions()
    margins = {}
    for name, ensemble in nets.items():
        counts = np.zeros(len(MARGINS))
        for b, table in zip(briefs, rows, strict=True):
            mass = quantities(b)
            ratios = forecast(ensemble, edits, b, table[START, 1:])
            for k, margin in enumerate(MARGINS):
                outcome = measure(table, ranked(mass, ratios, margin))
                if outcome is not None:
                    counts[k] += outcome[1][1]
        margins[name] = MARGINS[int(np.argmax(counts))]
    return margins


def verify_choices(exe, b, table, order):
    # Recreate the starting design, every trial and the best passing design at
    # the primary three-trial budget. Each check includes both load cases.
    selected = [START, *order]
    valid = [i for i in selected[:4] if permitted(table[[i]])[0]]
    if valid:
        selected.append(min(valid, key=lambda i: table[i, 0]))
    for index in selected:
        mask, *sizes = DESIGNS[index]
        row = metrics(request(exe, "check", b, mask=mask, sizes=sizes))
        np.testing.assert_allclose(row, table[index], atol=1e-6, rtol=0.0)
        if permitted(np.array([row]))[0] != permitted(table[[index]])[0]:
            raise ValueError("Disagreement at a filter boundary")
    return 2 * len(selected)


def benchmark(group, nets, margins, exe):
    briefs, rows = load(group)
    edits = actions()
    stats = {
        name: np.zeros((len(BUDGETS), 3), dtype=int)
        for name in ["conventional", "no_weight", *KINDS, "statics"]
    }
    baseline = feasible = calls = 0
    times = {name: [] for name in stats}
    for b, table in zip(briefs, rows, strict=True):
        if winner(table) is None:
            continue
        feasible += 1
        baseline += int(permitted(table[[START]])[0])
        mass = quantities(b)
        np.testing.assert_allclose(mass, table[:, 0], atol=1e-6, rtol=0)
        for name in stats:
            start = perf_counter()
            if name == "conventional":
                # Restrict the exact calculation to the first mask for selection.
                ratios = direct(b, conventional=True)[:, 1:] / LIMITS
                order = ranked(mass[:216], ratios[:216])
            else:
                if name in KINDS:
                    ratios = forecast(nets[name], edits, b, table[START, 1:])
                else:
                    ratios = direct(b, weight=name == "statics")[:, 1:] / LIMITS
                order = ranked(mass, ratios, margins.get(name, 0.0))
            times[name].append(perf_counter() - start)
            if exe:
                calls += verify_choices(exe, b, table, order)
            stats[name] += measure(table, order)
    print("Additional Rust load cases replayed", calls, flush=True)
    print(
        group,
        "median selection ms",
        {k: round(np.median(v) * 1000, 2) for k, v in times.items()},
    )
    return {
        "briefs": len(briefs),
        "with_pass": feasible,
        "start_pass": baseline,
        "counts": {k: v.tolist() for k, v in stats.items()},
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage", choices=["train", "evaluate", "check"])
    parser.add_argument(
        "--live",
        action="store_true",
        help="Re-run the starting model, every shortlisted design and the best after three trials in Rust.",
    )
    args = parser.parse_args()
    if args.stage == "train":
        train()
    else:
        nets = models()
        margins = select(nets)
        result = {"margins": margins, "additional_checks": BUDGETS}
        exe = binary() if args.live else None
        for group in ("test", "long"):
            result[group] = benchmark(group, nets, margins, exe)
        path = PATH / "metrics.json"
        if args.stage == "check":
            if result != json.loads(path.read_text()):
                raise ValueError("Shed search replay changed")
        else:
            path.write_text(json.dumps(result, indent=2) + "\n")
        print(result)
