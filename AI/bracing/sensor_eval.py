"""Identify mismatched members from four simulated three-axis roof readings."""

import argparse
import json
from pathlib import Path

import numpy as np
import torch
from load_fit import residual
from member_eval import RULES, rules, tie_order, write
from member_model import load as member_models
from member_model import predict as member_prediction
from sensor_data import data
from sensor_model import MODES, load, scores

# Noise is a standard deviation per coordinate, in mm. The shifted scenario
# deliberately violates the requirement of equal loads on both models.
SCENARIOS = {
    "exact": (0.0, 1.0),
    "low": (0.01, 1.0),
    "high": (0.1, 1.0),
    "shifted": (0.01, 1.02),
    "low_fit": (0.01, 1.0),
    "shifted_fit": (0.01, 1.02),
}
WEIGHTS = (0.0, 0.25, 0.5, 0.75, 1.0)


def queries(x, library, truth, seeds, scenario):
    """Only the evaluator may read the planted target to simulate measurements."""
    sigma, scale = SCENARIOS[scenario]
    baseline = x["baseline"]
    change = library[torch.arange(len(truth)), truth]
    rng = torch.Generator().manual_seed(78131 + int(seeds[0]))
    noise = torch.randn(baseline.shape, generator=rng) * sigma
    null_noise = torch.randn(baseline.shape, generator=rng) * sigma
    shift = (scale - 1) * baseline
    return change * scale + shift + noise, shift + null_noise


def gate(delta, sigma):
    rms = delta.square().mean(1).sqrt()
    return rms / sigma if sigma else rms


def calibrate(null):
    # Strict > is used at inference. Avoid splitting ties.
    return float(null.sort(descending=True).values[len(null) // 20])


def networks(prior, projected=False, modes=MODES):
    nets = {name: load(name, projected) for name in modes}
    if prior not in RULES:
        nets["prior"] = member_models(prior)
    return nets


def rank_matrix(values, x):
    """Return each candidate's zero-based rank, with common tie breaking."""
    ranks = []
    for i, n in enumerate(x["valid"].sum(1).tolist()):
        order = tie_order(x["context"][i, :n])
        idx = order[np.argsort(-values[i, order].numpy(), kind="stable")]
        row = torch.full((values.size(1),), values.size(1), dtype=torch.long)
        row[idx] = torch.arange(n)
        ranks.append(row)
    return torch.stack(ranks)


@torch.no_grad()
def rankings(x, delta, nets, prior):
    raw = rules(x)[prior] if prior in RULES else member_prediction(nets["prior"], x)[0]
    ranks = {"pattern": rank_matrix(raw, x)}
    for name in MODES:
        if name in nets:
            ranks[name] = rank_matrix(scores(nets[name], x, delta), x)
    return ranks


def combine(ranks, name, weight):
    # Equal ranks favor the measurement model. At weight 1 only the prior matters.
    blended = weight * ranks["pattern"] + (1 - weight) * ranks[name]
    sensor_order = ranks[name].argsort(dim=1, stable=True)
    sorted_blend = blended.gather(1, sensor_order).argsort(dim=1, stable=True)
    order = sensor_order.gather(1, sorted_blend)
    return order.argsort(1)


def hits(rank, truth, distances):
    rows = torch.arange(len(truth))
    top_three = rank[rows, truth] < 3
    reranked = distances.masked_fill(rank >= 3, torch.inf).argmin(1)
    return {
        "first": rank[rows, truth] == 0,
        "three": top_three,
        "verified": reranked == truth,
    }


def decisions(rank, distances, delta, cutoff):
    """Check the fit before and after the proposed addition."""
    closest = distances.masked_fill(rank >= 3, torch.inf).min(1)
    before = gate(delta, 0)
    after = (closest.values / delta.size(-1)).sqrt()
    alarm = before > cutoff
    better = alarm & (after < before)
    consistent = better & (after <= cutoff)
    return closest.indices, alarm, better, consistent


def screened(rank, truth, distances, delta, control, threshold):
    """Report both the initial improvement and the stricter consistency rule."""
    best, detected, better, consistent = decisions(rank, distances, delta, threshold)
    return {
        "alarms": int(detected.sum()),
        "null_alarms": int((gate(control, 0) > threshold).sum()),
        "returned": int(better.sum()),
        "correct_alarms": int((better & (best == truth)).sum()),
        "consistent": int(consistent.sum()),
        "correct_consistent": int((consistent & (best == truth)).sum()),
    }


def distances_to_library(delta, library, valid):
    return (delta[:, None] - library).square().sum(-1).masked_fill(~valid, torch.inf)


def paired(a, b):
    delta = a.double().numpy() - b.double().numpy()
    samples = np.random.default_rng(2026).integers(len(delta), size=(5000, len(delta)))
    return [
        float(delta.mean()),
        *np.quantile(delta[samples].mean(1), [0.025, 0.975]).tolist(),
    ]


def select(check):
    prior = json.loads(Path("selection.json").read_text())["omission"]
    x, library, truth, seeds = data("validation")
    delta, control = queries(x, library, truth, seeds, "low")
    cutoff = calibrate(gate(control, SCENARIOS["low"][0]))
    ranks = rankings(x, delta, networks(prior), prior)
    distances = distances_to_library(delta, library, x["valid"])
    candidates = []
    for name in MODES:
        for weight in WEIGHTS:
            result = hits(combine(ranks, name, weight), truth, distances)
            candidates.append(
                {
                    "model": name,
                    "prior_weight": weight,
                    **{k: int(v.sum()) for k, v in result.items()},
                }
            )
    choice = max(candidates, key=lambda c: (c["three"], c["first"], -c["prior_weight"]))
    report = {
        "n": len(truth),
        "cutoff": cutoff,
        "prior": prior,
        "selected": choice,
        "candidates": candidates,
    }
    print(
        "Selected on validation:",
        choice,
        "alarm threshold",
        round(cutoff, 3),
        flush=True,
    )
    write(Path("sensor-selection.json"), report, check)


def compare(x, library, truth, seeds, setting, nets, scenario):
    delta, control = queries(x, library, truth, seeds, scenario)
    if scenario.endswith("_fit"):
        baseline = x["baseline"]
        measured = baseline + delta
        delta = residual(measured, baseline)
        control = residual(baseline + control, baseline)
        fitted = residual(measured[:, None], baseline[:, None] + library)
        distances = fitted.square().sum(-1).masked_fill(~x["valid"], torch.inf)
    else:
        distances = distances_to_library(delta, library, x["valid"])
    ranks = rankings(x, delta, nets, setting["prior"])
    choice = setting["selected"]
    for name in MODES:
        ranks[name + "_combined"] = combine(ranks, name, choice["prior_weight"])
    ranks["continuity"] = rank_matrix(rules(x)["continuity"], x)
    ranks["selected"] = ranks[choice["model"] + "_combined"]
    return delta, control, ranks, distances


def unchanged(x, library, truth, seeds, setting, nets, scenario, threshold):
    """Run controls through the same shortlist and consistency screen."""
    _, control = queries(x, library, truth, seeds, scenario)
    if scenario.endswith("_fit"):
        baseline = x["baseline"]
        measured = baseline + control
        control = residual(measured, baseline)
        errors = residual(measured[:, None], baseline[:, None] + library)
        distances = errors.square().sum(-1).masked_fill(~x["valid"], torch.inf)
    else:
        distances = distances_to_library(control, library, x["valid"])
    choice = setting["selected"]
    ranks = rankings(x, control, nets, setting["prior"])
    order = combine(ranks, choice["model"], choice["prior_weight"])
    _, _, improved, consistent = decisions(order, distances, control, threshold)
    return {
        "null_improved": int(improved.sum()),
        "null_consistent": int(consistent.sum()),
    }


def evaluate(x, library, truth, seeds, setting, nets, scenario):
    delta, control, ranks, distances = compare(
        x, library, truth, seeds, setting, nets, scenario
    )
    sigma = SCENARIOS[scenario][0]
    threshold = max(1e-5, setting["cutoff"] * sigma)
    results = {name: hits(r, truth, distances) for name, r in ranks.items()}
    columns = x["context"][torch.arange(len(truth)), truth, 0].bool()
    scores = {}
    for name, v in results.items():
        scores[name] = {k: int(t.sum()) for k, t in v.items()}
        scores[name]["three_beam"] = int((v["three"] & ~columns).sum())
        scores[name]["three_column"] = int((v["three"] & columns).sum())
    exhaustive = distances.argmin(1) == truth
    chosen = results["selected"]
    print(
        scenario,
        "top three",
        *(f"{name} {row['three']}" for name, row in scores.items()),
        "checks",
        int(chosen["verified"].sum()),
        "exhaustive",
        int(exhaustive.sum()),
        flush=True,
    )
    return {
        "scores": scores,
        "all_candidates_first": int(exhaustive.sum()),
        **screened(ranks["selected"], truth, distances, delta, control, threshold),
        **unchanged(x, library, truth, seeds, setting, nets, scenario, threshold),
        "selected_minus_pattern": paired(chosen["three"], results["pattern"]["three"]),
        "selected_minus_pattern_verified": paired(
            chosen["verified"], results["pattern"]["verified"]
        ),
        "combined_jepa_minus_contrastive": paired(
            results["jepa_combined"]["verified"],
            results["contrastive_combined"]["verified"],
        ),
        "jepa_minus_contrastive": paired(
            results["jepa"]["three"], results["contrastive"]["three"]
        ),
    }


def test(check):
    setting = json.loads(Path("sensor-selection.json").read_text())
    nets = networks(setting["prior"])
    report = {
        "selected": setting["selected"],
        "prior": setting["prior"],
        "cutoff": setting["cutoff"],
    }
    for group in ("regular", "irregular"):
        x, library, truth, seeds = data(group)
        print(group, len(truth), flush=True)
        stats = {
            "n": len(truth),
            "columns": int(x["context"][torch.arange(len(truth)), truth, 0].sum()),
        }
        for scenario in SCENARIOS:
            stats[scenario] = evaluate(
                x, library, truth, seeds, setting, nets, scenario
            )
        report[group] = stats
    write(Path("sensor-metrics.json"), report, check)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("phase", choices=["select", "test"])
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    (select if args.phase == "select" else test)(args.check)
