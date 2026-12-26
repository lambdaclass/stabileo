"""Select a strategy on validation frames, then evaluate the fixed rules on new grids."""

import argparse
import json
from collections import Counter
from pathlib import Path

import numpy as np
from hybrid import BASELINES, BUDGET, CANDIDATES, models, search
from hybrid_data import cases
from plan_data import FINAL
from plan_eval import summary


def compare(cohort, methods):
    policies = {m: models(m) for m in methods}
    errors = {m: [] for m in methods}
    examples = []
    warnings = Counter()
    for r, answers in cases(cohort):
        for a in answers.values():
            warnings.update(a["warnings"])
            assert 0 < a["drift"] < np.inf
        optimum = min(FINAL, key=lambda s: answers[s]["drift"])
        minimum = answers[optimum]["drift"]
        traces = {}
        for m, nets in policies.items():

            def replay(_row, states, answers=answers):
                return [answers[s] for s in states]

            result = search(r, m, nets, replay)
            errors[m].append(result["drift"] / minimum - 1)
            traces[m] = [
                {"layout": p["layout"], "drift": p["drift"]}
                for p in result["evaluations"]
            ]
        examples.append(
            {"id": r["id"], "best": optimum, "minimum": minimum, "traces": traces}
        )
    scores = {m: summary(v) for m, v in errors.items()}
    for m, v in scores.items():
        print(
            m,
            *[
                round(100 * v[k], 3)
                for k in ("within_1pct", "optimal", "mean_excess", "p95_excess")
            ],
            flush=True,
        )
    return (
        {"n": len(examples), "budget": BUDGET, "scores": scores, "warnings": warnings},
        errors,
        examples,
    )


def priority(score):
    return (-score["within_1pct"], score["mean_excess"], -score["optimal"])


def output(name, data, check):
    text = (
        json.dumps(data, indent=None if name == "traces" else 2, allow_nan=False) + "\n"
    )
    file = Path(name + ".json")
    if check:
        assert json.loads(file.read_text()) == json.loads(text), name
    else:
        file.write_text(text)


def select(check):
    scores, _, _ = compare("validation", (*BASELINES, *CANDIDATES))
    scores["hybrid"] = min(CANDIDATES, key=lambda k: priority(scores["scores"][k]))
    scores["selected"] = min(
        (*BASELINES, scores["hybrid"]), key=lambda k: priority(scores["scores"][k])
    )
    output("selection", scores, check)
    print("Frozen hybrid:", scores["hybrid"], "default:", scores["selected"])


def test(check):
    chosen = json.loads(Path("selection.json").read_text())
    hybrid = chosen["hybrid"]
    assert hybrid in CANDIDATES and chosen["selected"] in (*BASELINES, hybrid)
    report, errors, examples = compare("holdout", (*BASELINES, hybrid))
    report.update(hybrid=hybrid, selected=chosen["selected"])
    rng = np.random.default_rng(42)
    # Pair by building, keeping the three-seed ensemble as one predictor.
    draws = rng.integers(0, len(examples), size=(5000, len(examples)))

    def differences(method, baseline):
        def good(name):
            return (np.array(errors[name]) <= 0.01).astype(int)

        diff = good(method) - good(baseline)
        ci = np.quantile(diff[draws].mean(1), [0.025, 0.975])
        return [float(diff.mean()), *ci.tolist()]

    report["hybrid_minus"] = {k: differences(hybrid, k) for k in BASELINES}
    report["selected_minus_motion"] = differences(chosen["selected"], "two_path:motion")
    output("metrics", report, check)
    output("traces", examples, check)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("task", choices=["select", "test"])
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    (select if args.task == "select" else test)(args.check)
