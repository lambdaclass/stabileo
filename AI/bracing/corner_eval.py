"""Choose a JEPA weight on validation frames and compare on fresh cases."""

import argparse
import json
from collections import Counter
from pathlib import Path

import numpy as np
from corner_data import FRESH
from corner_model import WEIGHTS
from corner_search import load, rank
from hybrid import BUDGET, models, search
from hybrid_data import cases
from hybrid_eval import output, priority
from plan_data import FINAL
from plan_eval import summary

ROOT = Path("../hybrid")
BUDGETS = (1, 3, BUDGET)


def excess(order, answers, minimum):
    return [min(answers[s]["drift"] for s in order[:k]) / minimum - 1 for k in BUDGETS]


def summarize(errors):
    return {
        str(k): summary(e)
        for k, e in zip(BUDGETS, zip(*errors, strict=True), strict=True)
    }


def select(check):
    networks = {n: load(n) for n in WEIGHTS}
    errors = {n: [] for n in networks}
    for row, answers in cases("validation", root=ROOT):
        minimum = min(answers[s]["drift"] for s in FINAL)
        for name, nets in networks.items():
            errors[name].append(excess(rank(row, nets), answers, minimum))
    scores = {name: summarize(e) for name, e in errors.items()}
    selected = min(
        (n for n in WEIGHTS if WEIGHTS[n]),
        key=lambda n: priority(scores[n][str(BUDGET)]),
    )
    output(
        "selection", {"selected": selected, "weights": WEIGHTS, "scores": scores}, check
    )
    print("Validation selected JEPA weight", WEIGHTS[selected])


def paired(a, b):
    delta = (np.asarray(a) <= 0.01).astype(int) - (np.asarray(b) <= 0.01).astype(int)
    draws = np.random.default_rng(42).integers(len(delta), size=(5000, len(delta)))
    return [
        float(delta.mean()),
        *np.quantile(delta[draws].mean(1), [0.025, 0.975]).tolist(),
    ]


def test(check):
    selected = json.loads(Path("selection.json").read_text())["selected"]
    assert WEIGHTS[selected] > 0
    nets = {"corners": load("supervised"), "corners_jepa": load(selected)}
    old = {k: models(k, root=ROOT) for k in ("rolling_motion", "direct:jepa")}
    errors = {k: [] for k in [*nets, "corners_diverse", "corners_jepa_diverse", *old]}
    warnings = Counter()
    records = []
    for row, answers in cases("fresh", ids=FRESH):
        for a in answers.values():
            warnings.update(a["warnings"])
            assert 0 < a["drift"] < np.inf
        best = min(FINAL, key=lambda s: answers[s]["drift"])
        minimum = answers[best]["drift"]
        traces = {}
        for name, ensemble in nets.items():
            order = rank(row, ensemble)[:BUDGET]
            errors[name].append(excess(order, answers, minimum))
            varied = rank(row, ensemble, groups=3)[:BUDGET]
            traces[name] = [{"layout": s} for s in order]
            traces[name + "_diverse"] = [{"layout": s} for s in varied]
            errors[name + "_diverse"].append(
                min(answers[s]["drift"] for s in varied) / minimum - 1
            )

        def replay(_row, layouts, answers=answers):
            return [answers[s] for s in layouts]

        for name, ensemble in old.items():
            result = search(row, name, ensemble, replay)
            traces[name] = [{"layout": s["layout"]} for s in result["evaluations"]]
            errors[name].append(result["drift"] / minimum - 1)
        records.append(
            {"id": row["id"], "traces": traces, "best": best, "minimum": minimum}
        )
    output("traces", records, check)
    scores = {
        name: summarize(e) if name in nets else {str(BUDGET): summary(e)}
        for name, e in errors.items()
    }
    six = {
        name: np.asarray(e)[:, -1] if name in nets else e for name, e in errors.items()
    }
    diffs = {
        name: paired(six["corners_jepa"], v)
        for name, v in six.items()
        if name != "corners_jepa"
    }
    output(
        "metrics",
        {
            "n": len(FRESH),
            "weight": WEIGHTS[selected],
            "scores": scores,
            "jepa_minus_at_six": diffs,
            "diverse_jepa_minus_supervised": paired(
                six["corners_jepa_diverse"], six["corners_diverse"]
            ),
            "diverse_jepa_minus_physics": paired(
                six["corners_jepa_diverse"], six["rolling_motion"]
            ),
            "warnings": warnings,
        },
        check,
    )
    for name, values in scores.items():
        for k, v in values.items():
            print(
                name,
                k,
                *[
                    round(100 * v[i], 4)
                    for i in ("within_1pct", "optimal", "mean_excess", "p95_excess")
                ],
            )
    print(diffs)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("phase", choices=["select", "test"])
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    (select if args.phase == "select" else test)(args.check)
