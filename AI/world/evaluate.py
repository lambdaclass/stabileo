"""Blind ranking by worst peak across three loads. Pair every comparison by frame."""

import argparse
import json

import numpy as np
import torch
from audit import GROUPS, scenario
from data import ROOT, SPLITS, TERMINAL, digest, mask
from model import METHODS, SEEDS, Forecast, combine, load
from plan import choose, peak, plan


def spring_field(row, weights, edits):
    """Rigid floor with two translations and yaw, all columns fixed against rotation."""
    nx, ny, _ = row["layout"]
    n = (nx + 1) * (ny + 1)
    model = row["model"]
    h, bay = model["nodes"][n + 1]["z"], model["nodes"][2]["y"]
    x, y = (
        np.array([divmod(i, ny + 1) for i in range(n)]).T - np.array([[nx], [ny]]) / 2
    )
    # Displacements under unit translation X, translation Y and rotation.
    u = np.zeros((n, 2, 3))
    u[:, 0, 0] = u[:, 1, 1] = 1
    u[:, 0, 2], u[:, 1, 2] = -bay * y, bay * x
    sec = model["sections"]
    columns = [
        e
        for e in model["elements"].values()
        if e["sectionId"] in (1, 4) and e["nodeI"] <= n
    ]
    k = np.zeros((3, 3))
    for col in columns:
        d = u[col["nodeI"] - 1]
        k += 12 * sec[col["sectionId"]]["iy"] / h**3 * (d.T @ d)
    brace_k = 2 * sec[3]["a"] * bay**2 / (bay**2 + h**2) ** 1.5
    stacks = []
    for stack in row["stacks"]:
        i, j = stack[0][0] - 1, stack[1][0] - 1
        d = u[i, int(x[i] == x[j])]
        stacks.append(brace_k * np.outer(d, d))
    stiffness = k + np.einsum("ab,bij->aij", mask(edits), stacks)
    ax, ay, tx, ty, _ = weights.T[:, :, None]
    f = np.stack([ax + tx * y / ny, ay + ty * x / nx], -1)
    rhs = np.einsum("nid,cni->dc", u, f)
    q = np.linalg.solve(stiffness, rhs)
    return np.einsum("nid,adc->acni", u, q)


def springs(row, weights):
    return np.linalg.norm(spring_field(row, weights, TERMINAL), axis=-1).max((1, 2))


def predict(row, weights, models):
    picks = {"springs": choose(springs(row, weights))}
    fields = {}
    for method, group in models.items():
        estimates = []
        for seed, m in zip(SEEDS, group):
            basis = Forecast([m], row).basis(TERMINAL)
            estimates.append(basis)
            scores = peak(combine(basis, weights)).max(1)
            picks[f"{method}-{seed}"] = choose(scores)
        fields[method] = combine(np.mean(estimates, axis=0), weights)
        picks[method] = choose(peak(fields[method]).max(1))
        _, _, edits, _ = plan(Forecast(group, row), weights)
        picks[f"{method}-beam"] = [TERMINAL.index(e) for e in edits]
    return picks, fields


def errors(p, t, n):
    pp, tt = peak(p), peak(t)

    def story(v):
        return np.linalg.norm(v, axis=-1).max(2).argmax(-1)

    roof = (p[:, :, :n] - t[:, :, :n]).sum(3)
    return {
        "peak_mape_pct": 100 * np.abs(pp / tt - 1).mean(),
        "roof_mean_distance_mm": 1000 * np.linalg.norm(roof, axis=-1).mean(),
        "story_accuracy_pct": 100 * (story(p) == story(t)).mean(),
        "field_relative_l2_pct": 100 * np.linalg.norm(p - t) / np.linalg.norm(t),
    }


def paired(differences):
    d = np.asarray(differences) * 100.0
    rng = np.random.default_rng(717)
    draws = rng.choice(d, (5000, len(d))).mean(1)
    return [d.mean(), *np.quantile(draws, [0.025, 0.975])]


def score(group, models):
    start, size = SPLITS[group]
    path = ROOT / f"{group}.npy"
    meta = json.loads(path.with_suffix(".json").read_text())
    if meta["archive"] != digest(path) or (start, size) != (
        meta["start"],
        meta["size"],
    ):
        raise ValueError("Unexpected evaluation labels")
    truth = np.load(path, mmap_mode="r")
    records = []
    for i in range(size):
        row, w = scenario(start + i, group)
        picks, predictions = predict(row, w, models)
        t = truth[i].astype(float)
        nx, ny, _ = row["layout"]
        costs = peak(t).max(1)
        excess = {k: float(costs[v].min() / costs.min() - 1) for k, v in picks.items()}
        count = int((costs <= 1.01 * costs.min()).sum())
        random_hit = 1 - np.prod(
            [(len(costs) - count - j) / (len(costs) - j) for j in range(3)]
        )
        records.append(
            {
                "id": start + i,
                "excess": excess,
                "random": random_hit,
                "picks": {k: np.asarray(v).tolist() for k, v in picks.items()},
                "errors": {
                    k: errors(p, t, (nx + 1) * (ny + 1)) for k, p in predictions.items()
                },
            }
        )
    strategies = {}
    hits = {}
    for k in records[0]["excess"]:
        v = np.array([r["excess"][k] for r in records])
        hits[k] = (v <= 0.01).astype(int)
        strategies[k] = {
            "hits": int(hits[k].sum()),
            "mean_excess_pct": 100 * v.mean(),
            "max_excess_pct": 100 * v.max(),
        }
    report = {
        "frames": size,
        "warnings": meta["warnings"],
        "strategies": strategies,
        "expected_random_hits": sum(r["random"] for r in records),
        "jepa_minus_direct_pp": paired(hits["jepa"] - hits["direct"]),
        "errors": {
            k: {
                metric: np.mean([r["errors"][k][metric] for r in records])
                for metric in records[0]["errors"][k]
            }
            for k in METHODS
        },
    }
    return report, records


if __name__ == "__main__":
    torch.set_num_threads(1)
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--check", action="store_true")
    args = p.parse_args()
    models = {m: [load(m, s) for s in SEEDS] for m in METHODS}
    for group in GROUPS:
        report, rows = score(group, models)
        print(group, json.dumps(report, indent=2), flush=True)
        for key, obj in (("metrics", report), ("decisions", rows)):
            dest = ROOT / f"{group}-{key}.json"
            if args.check:
                if json.loads(dest.read_text()) != json.loads(json.dumps(obj)):
                    raise ValueError(f"Replay differs in {dest}")
            else:
                dest.write_text(json.dumps(obj, indent=2, allow_nan=False) + "\n")
