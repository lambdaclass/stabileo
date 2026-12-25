"""Learn from one proposed layout per training brief per round, retaining all tried scenarios."""

import numpy as np
import torch
from challenge import save
from duel import DESIGNS, TESTS, challenge_order, try_layout, weights
from duel_data import CASES, LAYOUTS, OUT, read
from duel_data import briefs as generate_briefs
from torch import nn
from torch.nn import functional as F

SEEDS = (11, 23, 47)
ROUNDS = 8


def features(brief):
    """Geometry and declared interventions only. No simulation outputs."""
    designs = []
    actions = []
    for s in LAYOUTS:
        gaps = np.diff(s)
        shared = [
            (brief["span"] - 30) / 4,
            brief["depth"] - 3.5,
            (brief["width"] - 6) / 2,
            brief["force"] / 100,
            np.log10(brief["stiffness"]) - 3,
            *[int(v == w) for v in brief["web"] for w in "DUX"],
            *[int(x in s) for x in range(1, 10)],
            gaps[0] / 4,
            max(gaps) / 5,
            np.std(gaps),
            len(s) / 10,
        ]
        designs.append(shared)
        row = []
        for k, (loss, bearing, sign) in enumerate(CASES):
            right = loss > 2
            far = loss in (2, 3)
            row.append(
                [
                    *shared,
                    int(k == 0),
                    int(k == 2),
                    int(bool(loss)),
                    int(bool(bearing)),
                    int(right == brief["right"]),
                    int(far == brief["far"]),
                    int((bearing > 11) == brief["far"]),
                    sign * (-1 if brief["far"] else 1),
                ]
            )
        actions.append(row)
    return tuple(torch.tensor(x, dtype=torch.float32) for x in (designs, actions))


def network(size):
    return nn.Sequential(
        nn.Linear(size, 48), nn.SiLU(), nn.Linear(48, 32), nn.SiLU(), nn.Linear(32, 1)
    )


def fit(x, y, seed, binary):
    torch.manual_seed(seed)
    net = network(x.shape[-1])
    opt = torch.optim.AdamW(net.parameters(), lr=0.008)
    target = torch.tensor(y, dtype=torch.float32)
    for _ in range(70):
        pred = net(x).squeeze(-1)
        loss = (
            F.binary_cross_entropy_with_logits(pred, target)
            if binary
            else F.smooth_l1_loss(pred, target)
        )
        opt.zero_grad()
        loss.backward()
        opt.step()
    return net.eval()


@torch.no_grad()
def scores(teams, inputs):
    d, c = inputs
    p = torch.stack([designer(d).squeeze(-1).sigmoid() for designer, _ in teams]).mean(
        0
    )
    severity = torch.stack([challenger(c).squeeze(-1) for _, challenger in teams]).mean(
        0
    )
    return p.numpy(), severity.numpy()


def load():
    sample = features(next(generate_briefs("train")))
    teams = []
    for seed in SEEDS:
        team = []
        for name, x in zip(("designer", "challenger"), sample, strict=True):
            net = network(x.shape[-1])
            net.load_state_dict(
                torch.load(
                    OUT / f"{name}-{seed}.pt", map_location="cpu", weights_only=True
                )
            )
            team.append(net.eval())
        teams.append(team)
    return teams


def train(briefs, query):
    rng = np.random.default_rng(678)
    inputs = [features(b) for b in briefs]
    kg = [weights(b) for b in briefs]
    unseen = [set(DESIGNS) for _ in briefs]
    previous = [None] * len(briefs)
    dx, dy, cx, cy = [], [], [], []
    teams = []
    rounds = []
    for r in range(ROUNDS):
        history = []
        for j, brief in enumerate(briefs):
            d, c = inputs[j]
            remaining = sorted(unseen[j], key=lambda i: (kg[j][i], i))
            if teams:
                p, critical = scores(teams, inputs[j])
            if r in (0, 3, 6):
                proposal = int(rng.choice(remaining))
            else:
                proposal = next(
                    (i for i in remaining if p[i] >= 0.5),
                    max(remaining, key=lambda i: p[i]),
                )
            unseen[j].remove(proposal)
            order = (
                challenge_order(brief, "duel", critical[proposal], previous[j])
                if teams
                else rng.permutation(len(TESTS)).tolist()
            )
            log = []
            decision, failed = try_layout(
                proposal, order, lambda i, k, j=j: query(j, i, k), log
            )
            if failed is not None:
                previous[j] = failed
            if decision != "unresolved":
                dx.append(d[proposal])
                dy.append(float(decision == "clear"))
            for item in log:
                cx.append(c[proposal, item["case"]])
                cy.append(np.log(min(item["factor"], item["refined"])))
            history.append(
                {"brief": j, "layout": proposal, "result": decision, "checks": log}
            )
        teams = [
            (fit(torch.stack(dx), dy, s, True), fit(torch.stack(cx), cy, s, False))
            for s in SEEDS
        ]
        rounds.append(history)
        print("round", r + 1, "layouts", len(dx), "queries", len(cx), flush=True)
    for seed, team in zip(SEEDS, teams, strict=True):
        for name, net in zip(("designer", "challenger"), team, strict=True):
            torch.save(net.state_dict(), OUT / f"{name}-{seed}.pt")
    save(OUT / "rounds.json", rounds)


if __name__ == "__main__":
    torch.set_num_threads(1)
    data = read("train")
    train([b for b, _ in data], lambda j, i, k: data[j][1][i, k])
