"""Can a model trained after load fitting recover the lost shortlist accuracy?"""

import argparse
import json
from pathlib import Path

import torch
from load_cases import CONFIRM
from load_eval import SIGMA, dataset, scenarios
from load_fit import METHODS, residual
from member_eval import write
from projected_model import training_data
from sensor_eval import WEIGHTS, combine, decisions, networks, paired, queries, rankings
from sensor_model import MODES


def select(check):
    original = json.loads(Path("sensor-selection.json").read_text())
    prior = original["prior"]
    x, library, truth, seeds = training_data("validation")
    delta, _ = queries(x, library, truth, seeds, "low")
    base = x["baseline"]
    query = residual(base + delta, base, "separate", x["horizontal"])
    ranks = rankings(x, query, networks(prior, True), prior)
    candidates = []
    for name in MODES:
        for weight in WEIGHTS:
            order = combine(ranks, name, weight)
            position = order[torch.arange(len(truth)), truth]
            candidates.append(
                {
                    "model": name,
                    "prior_weight": weight,
                    "three": int((position < 3).sum()),
                    "first": int((position == 0).sum()),
                }
            )
    best = max(candidates, key=lambda c: (c["three"], c["first"], -c["prior_weight"]))
    result = {
        "prior": prior,
        "cutoff": original["cutoff"],
        "n": len(truth),
        "selected": best,
        "candidates": candidates,
    }
    print("Selected on validation", best, flush=True)
    write(Path("projected-selection.json"), result, check)


def model_ranks(x, delta, settings, models):
    standard, projected = settings
    prior = standard["prior"]
    a = rankings(x, delta.float(), models[0], prior)
    b = rankings(x, delta.float(), models[1], prior)
    base = standard["selected"]
    new = projected["selected"]
    return {
        "pattern": a["pattern"],
        "standard": combine(a, base["model"], base["prior_weight"]),
        **{k: combine(b, k, new["prior_weight"]) for k in MODES},
    }


def assess(readings, nominal, horizontal, x, settings, models):
    threshold = SIGMA * settings[0]["cutoff"]
    results, orders = {}, {}
    for method in METHODS:
        delta = residual(readings, nominal[:, 0], method, horizontal[:, 0])
        if method == "separate":
            ranks = model_ranks(x, delta, settings, models)
        else:
            # The original network has no input for the extra load basis.
            original = settings[0]
            base = original["selected"]
            raw = rankings(x, delta.float(), models[0], original["prior"])
            ranks = {method: combine(raw, base["model"], base["prior_weight"])}
        # Only after ranking is the full candidate library available for scoring.
        errors = residual(readings[:, None], nominal[:, 1:], method, horizontal[:, 1:])
        distances = errors.square().sum(-1).masked_fill(~x["valid"], torch.inf)
        for name, order in ranks.items():
            results[name] = decisions(order, distances, delta, threshold)
        orders.update(ranks)
    return results, orders


def test(check):
    settings = [
        json.loads(Path(name + "-selection.json").read_text())
        for name in ("sensor", "projected")
    ]
    original, adapted = settings
    if original["prior"] != adapted["prior"] or original["cutoff"] != adapted["cutoff"]:
        raise ValueError("Validation selection changed")
    choice = adapted["selected"]["model"]
    report, x, truth, nominal, horizontal, extras = dataset(CONFIRM)
    x["horizontal"] = horizontal[:, 0].float()
    nets = [
        networks(original["prior"], modes=(original["selected"]["model"],)),
        networks(original["prior"], projected=True),
    ]
    report.update(
        standard=original["selected"],
        selected=adapted["selected"],
        cutoff=original["cutoff"],
        noise_mm=SIGMA,
    )
    rows = torch.arange(len(truth))
    for condition, pair in scenarios(nominal, horizontal, extras, truth).items():
        control, _ = assess(pair[:, 0], nominal, horizontal, x, settings, nets)
        trial, ranks = assess(pair[:, 1], nominal, horizontal, x, settings, nets)
        counts = {}
        for key, (idx, alarm, better, consistent) in trial.items():
            correct = idx == truth
            _, null_alarm, null_better, null_match = control[key]
            counts[key] = {
                "three": int((ranks[key][rows, truth] < 3).sum()),
                "verified": int(correct.sum()),
                "alarms": int(alarm.sum()),
                "improved": int(better.sum()),
                "correct_improved": int((better & correct).sum()),
                "consistent": int(consistent.sum()),
                "correct_consistent": int((consistent & correct).sum()),
                "null_alarms": int(null_alarm.sum()),
                "null_improved": int(null_better.sum()),
                "null_consistent": int(null_match.sum()),
            }
        verified = {k: result[0] == truth for k, result in trial.items()}
        included = {k: order[rows, truth] < 3 for k, order in ranks.items()}
        report[condition] = {
            "scores": counts,
            "selected_minus_standard_three": paired(
                included[choice], included["standard"]
            ),
            "selected_minus_standard_verified": paired(
                verified[choice], verified["standard"]
            ),
            "jepa_minus_contrastive_verified": paired(
                verified["jepa"], verified["contrastive"]
            ),
        }
        print(condition, choice, counts[choice], flush=True)
    write(Path("projected-metrics.json"), report, check)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("phase", choices=("select", "test"))
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    (select if args.phase == "select" else test)(args.check)
