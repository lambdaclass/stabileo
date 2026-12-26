"""Rank continuous area changes on the 256 held-out briefs with Rust."""

import json
import statistics
import subprocess

from catalogue import HERE, OUTPUT, TRAVEL, cohort


def summarize(rows):
    if len(rows) != 512:
        raise ValueError("Incomplete sensitivity sweep")
    report = {}
    for suction in (False, True):
        group = [r for r in rows if r["suction"] == suction]
        if [r["mask"] for r in group] != list(range(32)) * 8:
            raise ValueError("Layout order changed")
        counts = {}
        for key in ("gradient_mm", "stress_mm"):
            relative = [r[key] / r["best_mm"] for r in group]
            counts[key] = {
                "within_one_percent": sum(v >= 0.99 for v in relative),
                "made_worse": sum(v < 0 for v in relative),
                "mean_fraction": round(statistics.mean(relative), 6),
            }
        reductions = [
            edit for row in group for edit in row["grouped"] if edit["delta_kg"] < 0
        ]
        predicted = [edit for edit in reductions if abs(edit["predicted"]) <= TRAVEL]
        misses = [edit for edit in predicted if abs(edit["actual"]) > TRAVEL]
        counts["lower_size"] = {
            "tested": len(reductions),
            "predicted_within_limit": len(predicted),
            "actually_over": len(misses),
            "max_missed_mm": max(
                (abs(e["actual"]) - TRAVEL for e in misses), default=0.0
            ),
        }
        accurate = 0
        for row in group:
            increases = [edit for edit in row["grouped"] if edit["delta_kg"] > 0]

            def benefit(metric, initial=row["initial_mm"], increases=increases):
                return [
                    (abs(initial) - abs(item[metric])) / item["delta_kg"]
                    for item in increases
                ]

            forecast = benefit("predicted")
            measured = benefit("actual")
            accurate += int(
                measured[forecast.index(max(forecast))] >= 0.99 * max(measured)
            )
        counts["group_upgrade_within_one_percent"] = accurate
        counts["largest_abs_error"] = max(r["max_error"] for r in group)
        counts["median_selected_error_mm"] = statistics.median(
            abs(r["forecast_mm"] - r["gradient_mm"]) for r in group
        )
        report["uplift" if suction else "gravity"] = counts
    return report


if __name__ == "__main__":
    briefs = [b for name, b in cohort() if name.startswith(("test-", "long-"))]
    payload = "".join(json.dumps(b) + "\n" for b in briefs)
    run = subprocess.run(
        ["cargo", "run", "--release", "--locked", "--example", "sensitivity"],
        cwd=HERE,
        check=True,
        text=True,
        input=payload,
        stdout=subprocess.PIPE,
    )
    rows = [json.loads(line) for line in run.stdout.splitlines()]
    report = summarize(rows)
    OUTPUT.mkdir(exist_ok=True, parents=True)
    (OUTPUT / "sensitivity.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))
    for method in ["adjoint_seconds", "central_seconds"]:
        print(method, statistics.median(r[method] for r in rows))
