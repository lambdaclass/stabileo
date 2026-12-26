"""Compare decisions after four readings with stopping at the first suggestion."""

import argparse
import json

import numpy as np
from active_eval import REPEATS, paired, save, thresholds
from active_policy import BUDGET
from robust_data import GROUPS, ROOT, build, source
from robust_eval import CONDITIONS, POLICIES, run

# Register a disjoint cohort only in this opt-in experiment. Reuse the exact
# generator and source checks used by confirmation.
COHORT = "stopping"
SEEDS = range(67000, 68024)


def register():
    if any(
        set(SEEDS).intersection(ids) for name, ids in GROUPS.items() if name != COHORT
    ):
        raise ValueError("Repeated frame in stopping study")
    GROUPS[COHORT] = SEEDS


METHODS = ("adjusted_response", "adjusted_jepa")
LIMITS = ROOT / "stopping-limits.json"
REPORT = ROOT / "stopping.json"


def trajectory_threshold(matched_controls):
    """One eligible maximum per frame and noise draw. Strict threshold at 1%."""
    values = np.asarray(matched_controls)
    if (
        values.ndim != 3
        or values.shape[-1] != BUDGET
        or not values.size
        or not np.isfinite(values).all()
        or values.min() < 0
        or values.max() > 1
    ):
        raise ValueError("Invalid calibration scores")
    maxima = np.sort(values.max(axis=-1).ravel())[::-1]
    return max(0.5, float(maxima[len(maxima) // 100]))


def calibrate(check):
    previous = json.loads((ROOT / "calibration.json").read_text())
    meta, _, scores = run("calibration", previous["version"])
    fixed = thresholds(scores)
    if {**meta, "thresholds": fixed.tolist()} != previous:
        raise ValueError("Original calibration changed")
    data = {}
    for method in METHODS:
        j = list(POLICIES).index(method)
        controls = scores[:, j, 0, 0]
        limit = trajectory_threshold(controls)
        data[method] = {
            "fixed": fixed[j].tolist(),
            "trajectory": limit,
            "calibration_false_alarms": int((controls.max(axis=-1) > limit).sum()),
        }
    save(
        LIMITS,
        {
            "version": meta["version"],
            "calibration_trials": meta["frames"] * REPEATS,
            "methods": data,
        },
        check,
    )


def outcomes(hit, scores, limits, *, fourth_only=False):
    """Axes are frame, condition, unchanged/changed, repeat, step."""
    crossed = scores > np.asarray(limits)
    if fourth_only:
        crossed[..., :-1] = False
    suggested = crossed.any(axis=-1)
    first = crossed.argmax(axis=-1)
    used = np.where(suggested, first + 1, BUDGET)
    picked = np.take_along_axis(hit, first[:, :, 1, :, None], axis=-1)[..., 0]
    return {
        "false_alarm": suggested[:, :, 0],
        "correct": suggested[:, :, 1] & picked,
        "wrong": suggested[:, :, 1] & ~picked,
        "withheld": ~suggested[:, :, 1],
        "unchanged_readings": used[:, :, 0],
        "changed_readings": used[:, :, 1],
    }


def compare(hit, scores, limits):
    policies = {
        "fourth": outcomes(hit, scores, limits["fixed"], fourth_only=True),
        "first": outcomes(hit, scores, limits["fixed"]),
        "calibrated_first": outcomes(hit, scores, limits["trajectory"]),
    }
    metrics = {
        name: {
            condition: {key: int(v[:, j].sum()) for key, v in values.items()}
            for j, condition in enumerate(CONDITIONS)
        }
        for name, values in policies.items()
    }
    # Resample whole frames so each noise replicate stays with its peers.
    change = {}
    for key in ("false_alarm", "correct", "wrong"):
        calibrated = policies["calibrated_first"][key][:, 0].mean(axis=-1)
        first = policies["first"][key][:, 0].mean(axis=-1)
        change[key] = paired(calibrated - first)
    return {"counts": metrics, "paired_matched_points": change}


def evaluate(check):
    limits = json.loads(LIMITS.read_bytes())
    meta, hit, scores = run(COHORT, limits["version"])
    results = {}
    for method in METHODS:
        i = list(POLICIES).index(method)
        results[method] = compare(hit[:, i], scores[:, i], limits["methods"][method])
        print(method, results[method]["paired_matched_points"])
    save(
        REPORT,
        {
            "version": meta["version"],
            "frames": meta["frames"],
            "excluded": meta["excluded"],
            "trials_per_condition": meta["frames"] * REPEATS,
            "solver_calls": meta["solver_calls"],
            "calibration": limits["methods"],
            "results": results,
        },
        check,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("phase", choices=["generate", "calibrate", "evaluate"])
    parser.add_argument("--workers", type=int, default=2, choices=range(1, 9))
    parser.add_argument("--resume", action="store_true")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    register()
    if args.phase == "generate":
        if args.check:
            parser.error("Use --check for calibration or evaluation")
        settings = ROOT / "calibration.json"
        if (
            not settings.exists()
            or source() != json.loads(settings.read_bytes())["version"]
        ):
            parser.error(
                "Run confirm-active with this solver before generating stopping frames."
            )
        build(COHORT, args.workers, args.resume)
    elif args.phase == "calibrate":
        calibrate(args.check)
    else:
        evaluate(args.check)
