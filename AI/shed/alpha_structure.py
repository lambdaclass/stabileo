"""AlphaStructure v2. Spend unused physics checks on a tree of web edits."""

import argparse
import json
from collections import defaultdict
from dataclasses import asdict, dataclass
from pathlib import Path

import numpy as np
import torch
from open_truss import Genome, assemble, solve
from portfolio_live import check_brief
from strategy_portfolio import BUDGET, REF, features, prepare, run_policy, selected
from torch import nn
from transfer_data import geometry
from tubes import OPEN_CHECKS, TUBES

OUT = REF.parent / "alpha-v2"
SEEDS = (11, 23, 47)
METHODS = ("physics", "mass", "uniform", "prior", "tree")
TOL = 1e-9


def genome(row):
    d = row["design"]
    return Genome(d["web"], tuple(d["sizes"]), tuple(d["offsets"]))


def proved(data, base):
    winner = selected(base)
    if winner is None:
        return False
    seen = {genome(r) for r in base["trace"]}
    return all(
        g in seen or kg >= winner["kg"] * (1 - TOL)
        for g, kg in zip(data[4], data[1], strict=True)
    )


def webs(b, g):
    """Generate one-panel, mirrored and compound changes in deterministic order."""
    n = b["panels"]
    pts, _ = geometry(b)
    c = n + 1
    shortest = "".join(
        "D"
        if np.linalg.norm(pts[i + c] - pts[i + 1])
        < np.linalg.norm(pts[i] - pts[i + c + 1])
        else "U"
        for i in range(n)
    )
    for i, old in enumerate(g.web):
        for w in "DUX":
            if old == w:
                continue
            web = list(g.web)
            web[i] = w
            yield 0, "".join(web)
            if i < n // 2:
                web[-1 - i] = {"D": "U", "U": "D", "X": "X"}[w]
                yield 1, "".join(web)
    for target in (shortest, g.web.translate(str.maketrans("DU", "UD"))):
        for lo, hi in (
            (0, n),
            (0, n // 2),
            (n // 2, n),
            (1, n - 1),
            (n // 2 - 2, n // 2 + 2),
        ):
            yield 2, g.web[:lo] + target[lo:hi] + g.web[hi:]


@dataclass(frozen=True)
class Edit:
    design: Genome
    kg: float
    group: int
    operation: int
    x: tuple


def pool(b, data, base, *, after_proof=True):
    if len(base["trace"]) >= BUDGET or (after_proof and not proved(data, base)):
        return []
    winner = selected(base)
    g = genome(winner)
    seen = {d.web for d in data[4]}
    context = [
        *features(b, data),
        *g.sizes,
        max(winner["axial"]),
        max(winner["travel"]),
        winner["risk"],
        len(base["trace"]) / BUDGET,
    ]
    edits = []
    for op, web in webs(b, g):
        if web in seen:
            continue
        seen.add(web)
        changed = [
            i for i, (old, new) in enumerate(zip(g.web, web, strict=True)) if old != new
        ]
        for group in range(4):
            sizes = list(g.sizes)
            if group:
                if sizes[group - 1] == 3:
                    continue
                sizes[group - 1] -= 1
            proposal = Genome(web, tuple(sizes), g.offsets)
            kg = assemble(b, proposal)[-1]
            if kg >= winner["kg"] * (1 - TOL):
                continue
            n = len(web)
            x = (
                *context,
                *np.eye(4)[group],
                *np.eye(3)[op],
                kg / winner["kg"],
                len(changed) / n,
                changed[0] / n,
                changed[-1] / n,
                web.count("X") - g.web.count("X"),
                web.count("U") - g.web.count("U"),
                *(float(web[changed[0]] == w) for w in "DUX"),
            )
            edits.append(Edit(proposal, kg, group, op, x))
    return edits


class PolicyValue(nn.Module):
    """Shared edit encoder, ranking logit and probability of passing."""

    def __init__(self, n):
        super().__init__()
        self.body = nn.Sequential(
            nn.Linear(n, 48), nn.SiLU(), nn.Linear(48, 32), nn.SiLU(), nn.Linear(32, 2)
        )
        self.register_buffer("center", torch.zeros(n))
        self.register_buffer("scale", torch.ones(n))

    def forward(self, x):
        return self.body((x - self.center) / self.scale).unbind(-1)


def restore(path):
    with np.load(path, allow_pickle=False) as weights:
        net = PolicyValue(len(weights["center"]))
        net.load_state_dict({k: torch.from_numpy(v) for k, v in weights.items()})
    return net.eval()


@torch.no_grad()
def search_edits(edits, anchor, remaining, method, query, net=None):
    """Each visit descends size group, web operation and concrete edit."""
    if method not in METHODS or not 0 <= remaining <= BUDGET:
        raise ValueError("Invalid search")
    if not edits or method == "physics" or not remaining:
        return []
    mass = np.array([e.kg for e in edits])
    if np.any(mass >= anchor * (1 - TOL)) or len({e.design for e in edits}) != len(
        edits
    ):
        raise ValueError("Invalid edit pool")
    gain = (anchor - mass) / (anchor - mass.min())
    prior = np.ones(len(edits))
    value = np.zeros(len(edits))
    if method in ("tree", "prior"):
        if net is None:
            raise ValueError("Missing edit model")
        logits, passing = net(torch.tensor([e.x for e in edits], dtype=torch.float32))
        prior = logits.double().softmax(0).numpy()
        value = passing.sigmoid().numpy() * gain
    visits = defaultdict(int)
    reward = defaultdict(float)
    path = []
    incumbent = anchor
    for _ in range(remaining):
        active = [
            i
            for i in np.flatnonzero(mass < incumbent * (1 - TOL)).tolist()
            if i not in path
        ]
        if not active:
            break
        prefix = ()
        if method == "mass":
            k = min(active, key=mass.__getitem__)
        elif method == "prior":
            k = max(active, key=prior.__getitem__)
        else:
            for depth in range(3):
                children = defaultdict(list)
                for i in active:
                    e = edits[i]
                    children[(*prefix, (e.group, e.operation, i)[depth])].append(i)
                total = prior[active].sum()
                scores = {}
                for child, ids in children.items():
                    p = prior[ids].sum() / total
                    estimate = np.average(value[ids], weights=prior[ids])
                    scores[child] = (
                        reward[child] + estimate + 1.5 * p * np.sqrt(1 + visits[prefix])
                    ) / (1 + visits[child])
                prefix = max(scores, key=scores.get)
                active = children[prefix]
            k = active[0]
        row = query(k)
        if not np.isclose(row["kg"], mass[k], rtol=1e-10, atol=0):
            raise ValueError("Unexpected verification mass")
        path.append(k)
        if row["passed"]:
            incumbent = mass[k]
        for depth in range(len(prefix) + 1):
            node = prefix[:depth]
            visits[node] += 1
            reward[node] += gain[k] if row["passed"] else 0.0
    return path


def plan(b, method="mass", seed=11):
    """Live search never reads a benchmark response table."""
    outside = check_brief(b)
    if method not in METHODS or seed not in SEEDS:
        raise ValueError("Unknown strategy or model seed")
    data = prepare(b)
    base = run_policy(b, data, "physics", seed)
    trace = base["trace"].copy()
    edits = pool(b, data, base) if method != "physics" else []

    def query(k):
        g = edits[k].design
        row = solve(assemble(b, g))
        row.update(design=asdict(g), novel=True)
        trace.append(row)
        return row

    if edits:
        net = (
            restore(OUT / f"edits-{seed}.npz") if method in ("tree", "prior") else None
        )
        search_edits(
            edits, selected(base)["kg"], BUDGET - len(trace), method, query, net
        )
    best = min(
        (i for i, r in enumerate(trace) if r["passed"]),
        key=lambda i: trace[i]["kg"],
        default=None,
    )
    return {
        "brief": b,
        "method": method,
        "seed": seed,
        "outside_training_range": bool(outside),
        "extrapolated_fields": outside,
        "catalogue_proved": proved(data, base),
        "physics_calls": len(base["trace"]),
        "trace": trace,
        "pick": best,
        "tubes_mm": None
        if best is None
        else TUBES[list(genome(trace[best]).sizes)].tolist(),
        "eligible_for_design": False,
        "unevaluated": OPEN_CHECKS + ["nonlinear_stability", "joint_detailing"],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("brief", type=Path)
    parser.add_argument("--method", choices=METHODS, default="mass")
    parser.add_argument("--seed", type=int, choices=SEEDS, default=11)
    args = parser.parse_args()
    print(
        json.dumps(
            plan(json.loads(args.brief.read_text()), args.method, args.seed),
            allow_nan=False,
            indent=2,
        )
    )
