"""Calibrate a single alert per building, then evaluate on unseen taller frames."""

import argparse
import json
import math
from pathlib import Path

import torch
from debug_data import STRESS, TEST, VALIDATION, pairs
from debug_model import load, predict

METHODS = ("neighbors", "repeat", "masked_ce", "jepa")
FALSE_ALARM_TARGET = 0.05
BITS = torch.tensor([1, 2])


def scores(cells, model):
    if model == "repeat":
        # A stronger hand-written baseline allows alternating diagonal directions.
        flip = torch.tensor([0, 2, 1, 3])
        alt = cells.clone()
        alt[:, :, 1::2] = flip[alt[:, :, 1::2]]
        counts = []
        for pattern in (cells, alt):
            observed = torch.nn.functional.one_hot(pattern, 4)
            counts.append(observed.sum(2, keepdim=True) - observed)
        counts[1][:, :, 1::2] = counts[1][:, :, 1::2, ..., flip]
        votes = torch.maximum(*counts).gather(-1, cells[..., None] | BITS) / (
            cells.size(2) - 1
        )
    elif model == "neighbors":
        # Compare with the fraction of immediate vertical neighbors having this brace.
        present = (cells[..., None] & BITS).bool().float()
        votes = torch.zeros_like(present)
        votes[:, :, 1:] += present[:, :, :-1]
        votes[:, :, :-1] += present[:, :, 1:]
        votes[:, :, 1:-1] /= 2
    else:
        # Score each possible one-member repair by its predicted panel class.
        probabilities = predict(model, cells).softmax(-1)
        votes = probabilities.gather(-1, cells[..., None] | BITS)
    if not torch.isfinite(votes).all():
        raise ValueError("Nonfinite model outputs")
    return votes.masked_fill((cells[..., None] & BITS).bool(), -1)


def ignore_openings(values, gaps):
    # The optional annotation excludes a whole panel. A second omission in
    # an annotated panel remains in the test set and can therefore be missed.
    filtered = values.clone()
    for row, panels in zip(filtered, gaps, strict=True):
        for panel in panels:
            row[tuple(panel)] = -1
    return filtered


def top(values):
    flat = values.flatten(1)
    scores, indices = flat.max(1)
    locations = torch.stack(torch.unravel_index(indices, values.shape[1:]), 1)
    return scores, locations


def threshold(values):
    # Strict > keeps ties together, which can make the rule conservative.
    k = math.floor(FALSE_ALARM_TARGET * len(values))
    return float(values.sort(descending=True).values[k])


def measure(clean_scores, fault_scores, truth, gaps, cutoff):
    ok, locations = top(clean_scores)
    bad, guesses = top(fault_scores)
    correct = (guesses == truth).all(1)
    signaled = bad > cutoff
    has_gap = torch.tensor([bool(g) for g in gaps])
    at_gap = torch.tensor(
        [tuple(loc[:3]) in g for loc, g in zip(locations.tolist(), gaps, strict=True)]
    )
    first_three = fault_scores.flatten(1).argsort(dim=1, descending=True, stable=True)[
        :, :3
    ]
    indices = torch.stack(
        torch.unravel_index(first_three, fault_scores.shape[1:]), dim=-1
    )
    in_three = (indices == truth[:, None]).all(-1).any(1)
    return {
        "threshold": cutoff,
        "top3_member": int(in_three.sum()),
        "clean_alerts": int((ok > cutoff).sum()),
        "clean_with_opening": int(has_gap.sum()),
        "alerts_on_open_buildings": int(((ok > cutoff) & has_gap).sum()),
        "alerts_at_opening": int(((ok > cutoff) & at_gap).sum()),
        "top1_member": int(correct.sum()),
        "top1_panel": int((guesses[:, :3] == truth[:, :3]).all(1).sum()),
        "correct_alerts": int((signaled & correct).sum()),
        "wrong_location_alerts": int((signaled & ~correct).sum()),
        "missed": int((~signaled).sum()),
    }


def evaluate(phase, check):
    validation = phase == "calibrate"
    cohort = {"calibrate": VALIDATION, "test": TEST, "stress": STRESS}[phase]
    clean, damaged, truth, gaps = pairs(cohort, irregular=phase == "stress")
    results = {"n": len(clean), "shape": list(clean.shape[1:]), "methods": {}}
    if not validation:
        saved = json.loads(Path("thresholds.json").read_text())
    for method in METHODS:
        model = load(method) if method in ("masked_ce", "jepa") else method
        good = scores(clean, model)
        bad = scores(damaged, model)
        for annotated in (False, True):
            label = method + ("_annotated" if annotated else "")
            if annotated:
                good = ignore_openings(good, gaps)
                bad = ignore_openings(bad, gaps)
            cutoff = (
                threshold(top(good)[0])
                if validation
                else saved["methods"][label]["threshold"]
            )
            result = measure(good, bad, truth, gaps, cutoff)
            results["methods"][label] = result
            print(label, result, flush=True)
    path = Path(
        {
            "calibrate": "thresholds.json",
            "test": "metrics.json",
            "stress": "stress.json",
        }[phase]
    )
    if check:
        assert json.loads(path.read_text()) == results
    else:
        path.write_text(json.dumps(results, indent=2, allow_nan=False) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("phase", choices=["calibrate", "test", "stress"])
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    evaluate(args.phase, args.check)
