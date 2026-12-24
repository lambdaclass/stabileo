"""Choose four equal-length brace stacks, then verify a shortlist in Rust."""

import argparse
import json
from pathlib import Path

import numpy as np
import torch
from audit import analyze
from data import COUNT, TERMINAL, building, case_weights, solver_input, validate_edit
from model import METHODS, SEEDS, Forecast, combine, load


def peak(steps):
    return np.linalg.norm(steps, axis=-1).max(axis=(-1, -2))


def choose(scores, checks=3):
    if not np.isfinite(scores).all() or len(scores) < checks or checks < 1:
        raise ValueError("Expected finite scores and enough candidates")
    return np.argsort(scores, kind="stable")[:checks]


def plan(forecast, weights, locked=(), excluded=(), width=8):
    """Grow a set of alternative paths. Identical layouts share a prediction."""
    validate_edit(locked)
    validate_edit(excluded)
    legal = [
        e
        for e in TERMINAL
        if set(locked) <= set(e) and not set(e).intersection(excluded)
    ]
    if not legal or width < 3:
        raise ValueError("Need a feasible four-stack layout and beam width >= 3")
    paths = {tuple(sorted(locked)): []}
    if len(locked) == 4:
        scores = peak(combine(forecast.basis(legal), weights)).max(1)
        return legal, [[]], legal, scores
    for _ in range(len(locked), 4):
        next_paths = {}
        for state, path in paths.items():
            for i in range(COUNT):
                if i not in state and i not in excluded:
                    child = tuple(sorted((*state, i)))
                    next_paths.setdefault(child, [*path, i])
        edits = sorted(next_paths)
        steps = combine(forecast.basis(edits), weights)
        scores = peak(steps).max(1)
        shortlist = choose(scores, min(width, len(scores)))
        paths = {edits[i]: next_paths[edits[i]] for i in shortlist}
    return legal, list(paths.values())[:3], list(paths)[:3], scores[shortlist[:3]]


def label(edit):
    return "".join("ABCDEFGH"[i] for i in edit)


def live(row, weights, models, locked=(), excluded=(), audit=False, export=None):
    weights = np.atleast_2d(weights)
    forecast = Forecast(models, row)
    legal, paths, picks, predicted = plan(forecast, weights, locked, excluded)
    h = float(forecast.g[-1][0])
    truth, warnings = analyze(row, picks, weights)
    values = peak(truth) / h
    best = int(values.max(1).argmin())
    report = {
        "frame": row["id"],
        "layout": row["layout"],
        "locked": label(locked),
        "excluded": label(excluded),
        "eligible": len(legal),
        "load_weights": np.asarray(weights).tolist(),
        "checks": [
            {
                "add": label(path),
                "layout": label(edit),
                "forecast_peak": float(score / h),
                "rust_by_case": v.tolist(),
            }
            for edit, path, score, v in zip(picks, paths, predicted, values)
        ],
        "best_checked": label(picks[best]),
        "analyses": int(values.size),
        "warnings": dict(warnings),
        "scope": "Synthetic linear drift study only. No design approval.",
    }
    if audit:
        rest = [e for e in legal if e not in picks]
        others, alerts = analyze(row, rest, weights) if rest else (None, {})
        optimal = float(values.max(1).min())
        if rest:
            optimal = min(optimal, float(peak(others).max(1).min() / h))
        report["audit"] = {
            "additional_analyses": len(rest) * len(weights),
            "warnings": dict(alerts),
            "best_possible": optimal,
            "excess_percent": 100 * (float(values.max(1).min()) / optimal - 1)
            if optimal
            else 0.0,
        }
    if export:
        export.mkdir(parents=True, exist_ok=False)
        for i, w in enumerate(weights):
            (export / f"case-{i + 1}.json").write_text(
                json.dumps(solver_input(row, picks[best], w)) + "\n"
            )
        (export / "report.json").write_text(json.dumps(report, indent=2) + "\n")
    return report


def selection(text):
    return tuple("ABCDEFGH".index(letter) for letter in text.upper())


if __name__ == "__main__":
    torch.set_num_threads(1)
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--frame", type=int, default=350000)
    p.add_argument("--grid", type=int, choices=(2, 3), nargs=2)
    p.add_argument("--stories", type=int, choices=(2, 3, 4))
    p.add_argument("--bay", type=float)
    p.add_argument("--angles", type=float, nargs="+", default=[0, 90, 225])
    p.add_argument("--wind", type=float, default=20)
    p.add_argument("--ex", type=float, default=0)
    p.add_argument("--ey", type=float, default=0)
    p.add_argument("--lock", type=selection, default=())
    p.add_argument("--exclude", type=selection, default=())
    p.add_argument("--audit", action="store_true")
    p.add_argument("--export", type=Path)
    p.add_argument("--method", choices=METHODS, default="direct")
    args = p.parse_args()
    row = building(args.frame, args.grid, args.stories, args.bay)
    weights = np.stack(
        [case_weights(a, args.wind, args.ex, args.ey) for a in args.angles]
    )
    report = live(
        row,
        weights,
        [load(args.method, s) for s in SEEDS],
        args.lock,
        args.exclude,
        args.audit,
        args.export,
    )
    print(json.dumps(report, indent=2, allow_nan=False))
