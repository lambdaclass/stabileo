"""Blind replication of the superposition rule and a physics-guided PUCT prior."""

import numpy as np
import torch

from .mechanics import OUT, save
from .packing_evaluate import BUDGETS, counts, measure
from .packing_search import ROOT, dataset, heuristic, tree
from .packing_train import Guided
from .report import pack, paired


def forecast(p):
    x = np.load(ROOT / "projection" / f"{p.seed}.npy", allow_pickle=False)
    if x.shape != (len(p.ends), 6) or not np.isfinite(x).all():
        raise ValueError("Missing response projections")
    return x.max(1)


def order(p, ratios):
    # Try projected passes in descending saving order, then least projected overload.
    return np.lexsort((ratios, -p.gain, np.maximum(0.0, ratios - 1.0)))


def guide(p, ratios, outputs):
    logits, value, second = outputs
    # A prior, never a rejection. The value unit in tree() is 250 kg.
    bonus = p.gain / 250 / (1 + np.exp(np.clip(250 * (ratios - 1), -30, 30)))
    prior = np.zeros(len(value))
    for indices in p.ends.T:
        np.maximum.at(prior, indices, bonus)
    return (
        0.15 * logits + 10 * prior,
        0.1 * value + 0.9 * prior,
        second * 0.1 + 250 * bonus,
    )


def run(split):
    torch.set_num_threads(1)
    players = []
    for seed in (1, 2, 3):
        model = Guided()
        model.load_state_dict(
            torch.load(
                ROOT / f"puct-{seed}" / "model.pt",
                weights_only=True,
                map_location="cpu",
            )
        )
        players.append(model.eval())
    boards = dataset(split)
    oracle = np.array([np.max(p.gain * (p.peak <= 1)) for p in boards])
    results = {m: [] for m in ("rule", "projection", "puct", "guided", "flat")}
    for p in boards:
        ratios = forecast(p)
        results["rule"].append([measure(p, heuristic(p, 0.9))])
        results["projection"].append([measure(p, order(p, ratios))])
        curves = {"puct": [], "guided": [], "flat": []}
        for net in players:
            raw = net.infer(p)
            informed = guide(p, ratios, raw)
            for key, prior in [("puct", raw), ("guided", informed)]:
                queries, _ = tree(p, prior, int(BUDGETS[-1]))
                curves[key].append(measure(p, queries))
            curves["flat"].append(
                measure(p, np.argsort(-raw[2].mean(0), kind="stable"))
            )
        for key, rows in curves.items():
            results[key].append(rows)
    out = {
        "split": split,
        "cohort": counts(split),
        "budgets": BUDGETS.tolist(),
        "oracle_kg": float(oracle.mean()),
        "metrics": {},
    }
    ref = np.array(results["projection"]).mean(1)
    for key, curves in results.items():
        values = np.array(curves)
        positive = oracle > 0
        out["metrics"][key] = {
            "kg": pack(values.mean((0, 1))),
            "fraction": pack(values.mean((0, 1)) / oracle.mean()),
            "optimal_on_positive": pack(
                (abs(values[positive] - oracle[positive, None, None]) < 1e-6).mean(
                    (0, 1)
                )
            ),
            "paired_minus_projection": [paired(v) for v in (values.mean(1) - ref).T],
        }
    return out


if __name__ == "__main__":
    result = run("replication")
    save(OUT / "forecast.json", result)
    print(result["cohort"])
    for m, entry in result["metrics"].items():
        print(m, entry["kg"])
