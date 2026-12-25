"""Prioritize whole brace moves for Rust review without observing their solutions."""

import argparse
import json
import math

import numpy as np
import torch
from force_data import ALL_GROUPS, CASES, OUT, read, scenario
from force_eval import predict, predictors
from plan import label

LIMIT = 5.0
BUDGETS = (10, 20, 40)
RULES = ("magnitude", "spread", "disagreement", "adjustment", "combined")


def forecasts(row, edits, weights, models, *, include_fields=False):
    """Calculate all warning signals from geometry and frozen predictions only."""
    if np.shape(weights) != (len(CASES), 5) or not np.array_equal(
        weights[-1], [0, 0, 0, 0, 1]
    ):
        raise ValueError("Expected two wind cases followed by gravity alone")
    ensemble, heads = models
    members = {f"seed_{i}": [net] for i, net in enumerate(heads["correction"])}
    predictions = predict(row, edits, weights, ensemble, heads | members)
    n = len(row["model"]["supports"])
    nz = row["layout"][2]
    corrected = predictions["correction"]
    spread = np.ptp(np.stack([predictions[k] for k in members]), axis=0)
    difference = abs(predictions["decoder"] - corrected)
    adjustment = abs(predictions["reduced"] - corrected)

    def peak(values):
        return values[:, :, :n, :nz].max(axis=(1, 2, 3))

    weak = next(
        e["nodeI"]
        for e in row["model"]["elements"].values()
        if e["sectionId"] == 4 and e["nodeI"] <= n
    )
    ends = [(s[0][0], s[1][0]) for s in row["stacks"]]
    touched = np.array(
        [
            any(weak in ends[i] for i in set(edits[0]) ^ set(after))
            for after in edits[1:]
        ]
    )
    sections = row["model"]["sections"]
    weakness = 1 - sections[4]["iy"] / sections[1]["iy"]
    features = {
        "magnitude": peak(abs(corrected)),
        "spread": peak(spread),
        "disagreement": peak(difference),
        "adjustment": peak(adjustment),
        "support_gap": difference[:, :, :n, -1].max((1, 2)),
        "support_spread": spread[:, :, :n, -1].max((1, 2)),
        "gravity_gap": peak(difference[:, 2:3]),
        "gravity_adjustment": peak(adjustment[:, 2:3]),
        "weakness": np.full(len(touched), weakness),
        "touch": touched * weakness,
        "stories": np.full(len(touched), nz),
        "lines": np.full(len(touched), n),
    }
    if include_fields:
        return features, predictions, spread
    return [
        ({k: float(v[j]) for k, v in features.items()}, corrected[j, :, :n, :nz])
        for j in range(len(touched))
    ]


def fit(signals, errors):
    """Regularized linear regression on log errors, using only the old benchmark."""
    names = list(signals[0])
    x = np.log1p([[r[k] for k in names] for r in signals])
    center = x.mean(0)
    scale = x.std(0).clip(min=1e-8)
    x = (x - center) / scale
    y = np.log(np.asarray(errors) + 0.05)
    coef = (
        np.linalg.solve(x.T @ x + 10 * np.eye(len(names)), x.T @ (y - y.mean())) / scale
    )
    return {
        "coefficients": dict(zip(names, coef.tolist())),
        "intercept": float(y.mean() - center @ coef),
    }


def scores(fitted, signals):
    linear = fitted["intercept"] + sum(
        w * math.log1p(signals[k]) for k, w in fitted["coefficients"].items()
    )
    return {**{k: signals[k] for k in RULES[:-1]}, "combined": math.exp(linear)}


def calibrate(rows):
    """Choose a multiplier on independent frame maxima at the 95% level."""
    ratios = sorted(r["error"] / r["scores"]["combined"] for r in rows)
    rank = math.ceil(0.95 * (len(rows) + 1))
    if rank > len(rows):
        raise ValueError("Too few calibration frames")
    return ratios[rank - 1]


def evaluate_group(group, models, fitted=None, multiplier=None):
    start, size = ALL_GROUPS[group]
    pending = []
    for index in range(start, start + size):
        row, edits, weights = scenario(group, index)
        for j, (signals, values) in enumerate(forecasts(row, edits, weights, models)):
            record = {
                "frame": row["id"],
                "index": index,
                "layout": [label(edits[0]), label(edits[j + 1])],
                "arm": ("near", "control")[j] if group == "challenge" else group,
                "signals": signals,
            }
            if fitted is not None:
                record["scores"] = scores(fitted, signals)
            if multiplier is not None:
                record["upper"] = record["scores"]["combined"] * multiplier
            pending.append((record, j, values))
    # All forecasts and scores for this split are fixed before loading its labels.
    truth, meta = read(group)
    rows = []
    for record, j, values in pending:
        pair = truth[record["index"] - start]
        delta = pair[j + 1] - pair[0]
        target = delta[:, : values.shape[1], : values.shape[2]]
        error = abs(values - target)
        c, line, story = np.unravel_index(error.argmax(), error.shape)
        record.update(
            error=float(error.max()),
            case=CASES[c],
            base_node=int(line + 1),
            story=int(story + 1),
            predicted=float(values[c, line, story]),
            rust=float(target[c, line, story]),
            wrong_direction=bool(
                np.any((abs(target) >= LIMIT) & (target * values <= 0))
            ),
        )
        rows.append(record)
    print(group, len(rows), flush=True)
    return rows, meta


def counts(errors, wrong, selected):
    large = errors >= LIMIT
    return {
        "checked": int(selected.sum()),
        "caught": int((large & selected).sum()),
        "missed": int((large & ~selected).sum()),
        "sign_misses": int((wrong & ~selected).sum()),
        "worst_unchecked": float(errors[~selected].max(initial=0)),
    }


def summarize(rows):
    errors = np.array([r["error"] for r in rows])
    wrong = np.array([r["wrong_direction"] for r in rows])
    upper = np.array([r["upper"] for r in rows])
    result = {
        "frames": len(rows),
        "large": int((errors >= LIMIT).sum()),
        "wrong_direction": int(wrong.sum()),
        "covered": int((errors <= upper).sum()),
        "warning": counts(errors, wrong, upper >= LIMIT),
        "budgets": {},
    }
    for pct in BUDGETS:
        budget = math.ceil(len(rows) * pct / 100)
        comparison = {}
        for rule in RULES:
            priority = np.array([r["scores"][rule] for r in rows])
            selected = np.zeros(len(rows), bool)
            selected[np.argsort(-priority, kind="stable")[:budget]] = True
            comparison[rule] = counts(errors, wrong, selected)
        result["budgets"][str(pct)] = comparison
    return result


def order(rows, rule):
    """Rank by model signals alone. Input order breaks ties."""
    return np.argsort([-r["scores"][rule] for r in rows], kind="stable")


def allocate(priority, budget, observe):
    """Check one per frame, then advance other moves of frames with a confirmed miss."""
    size, width = priority.shape
    if not size <= budget <= size * width:
        raise ValueError("Need between one and all moves per building")
    selected = np.zeros_like(priority, dtype=bool)
    alerted = np.zeros(size, dtype=bool)

    def check(i, j):
        selected[i, j] = True
        if observe(i, j) >= LIMIT:
            alerted[i] = True

    for i in range(size):
        check(i, int(priority[i].argmax()))
    for _ in range(budget - size):
        eligible = (~selected) & alerted[:, None]
        if not eligible.any():
            eligible = ~selected
        idx = np.where(eligible, priority, -np.inf).argmax()
        check(*np.unravel_index(idx, priority.shape))
    return selected


def allocation_report(frames, errors, wrong):
    shape = (len(frames), 16)
    budget = len(frames) * 3
    scores = np.array([[r["scores"]["combined"] for r in frame] for frame in frames])
    actual = errors.reshape(shape)

    def top(values, k):
        return np.argsort(-values, kind="stable").argsort() < k

    policies = {
        "three_each": top(scores, 3),
        "pooled": top(scores.ravel(), budget).reshape(shape),
        "one_then_global": top(scores, 1),
        "one_then_escalate": allocate(scores, budget, lambda i, j: actual[i, j]),
    }
    first = policies["one_then_global"]
    first |= top(
        np.where(first, -np.inf, scores).ravel(), budget - len(frames)
    ).reshape(shape)
    report = {}
    for key, selected in policies.items():
        large = actual >= LIMIT
        report[key] = {
            **counts(errors, wrong, selected.ravel()),
            "frames_reviewed": int(selected.any(1).sum()),
            "frames_caught": int((large & selected).any(1).sum()),
            "frames_fully_caught": int(
                (large.any(1) & ~(large & ~selected).any(1)).sum()
            ),
        }
    return report


def within_building(rows):
    """Compare checks within each building and estimate paired uncertainty by frame."""
    frames = [rows[i : i + 16] for i in range(0, len(rows), 16)]
    for group in frames:
        if (
            len({r["frame"] for r in group}) != 1
            or len({r["layout"][1] for r in group}) != 16
        ):
            raise ValueError("Expected all 16 moves of one frame")
    errors = np.array([r["error"] for r in rows])
    wrong = np.array([r["wrong_direction"] for r in rows])
    large = (errors >= LIMIT).reshape(-1, 16)
    result = {
        "frames": len(frames),
        "large": int(large.sum()),
        "wrong_direction": int(wrong.sum()),
        "affected": int(large.any(1).sum()),
        "budgets": {},
    }
    result["allocation"] = allocation_report(frames, errors, wrong)
    ranks = {k: np.stack([order(g, k).argsort() for g in frames]) for k in RULES}
    for budget in (1, 3, 6, 10):
        comparison = {}
        for k, rank in ranks.items():
            selected = rank < budget
            hits = large & selected
            comparison[k] = {
                **counts(errors, wrong, selected.ravel()),
                "frames_caught": int(hits.any(1).sum()),
                "frames_fully_caught": int(
                    (large.any(1) & ~(large & ~selected).any(1)).sum()
                ),
            }
        result["budgets"][str(budget)] = comparison
    result["three_check_advantage_pp"] = {}
    rng = np.random.default_rng(936)
    ix = rng.integers(len(frames), size=(4000, len(frames)))
    totals = large.sum(1)[ix].sum(1)
    for k in ("magnitude", "disagreement"):
        diff = (large & (ranks["combined"] < 3)).sum(1) - (large & (ranks[k] < 3)).sum(
            1
        )
        boot = 100 * diff[ix].sum(1)[totals > 0] / totals[totals > 0]
        if boot.size:
            result["three_check_advantage_pp"][k] = [
                100 * diff.sum() / large.sum(),
                *np.quantile(boot, [0.025, 0.975]),
            ]
    return result


def demo(rows):
    """Save the exact ranking of every move. Only displayed quantities are rounded."""
    frames = []
    global_ranks = {k: order(rows, k).argsort() for k in RULES}
    for i in range(0, len(rows), 16):
        group = rows[i : i + 16]
        row, edits, _ = scenario("alternatives", group[0]["index"])
        n = len(row["model"]["supports"])
        frame = {
            "id": row["id"],
            "layout": row["layout"],
            "bay": round(row["model"]["nodes"][2]["y"], 5),
            "height": round(row["model"]["nodes"][n + 1]["z"], 5),
            "stacks": [[s[0][0], s[1][0]] for s in row["stacks"]],
            "initial": list(edits[0]),
            "global": {k: r[i : i + 16].tolist() for k, r in global_ranks.items()},
            "moves": [
                [
                    CASES.index(r["case"]),
                    r["base_node"],
                    r["story"],
                    round(r["predicted"], 4),
                    round(r["rust"], 4),
                    r["error"] >= LIMIT,
                ]
                for r in group
            ],
        }
        frames.append(frame)
    return {"limit": LIMIT, "frames": frames}


def study():
    models = predictors()
    old = []
    metadata = {}
    for group in ("fresh", "tall"):
        rows, metadata[group] = evaluate_group(group, models)
        old.extend(rows)
    fitted = fit([r["signals"] for r in old], [r["error"] for r in old])
    calibration, metadata["calibration"] = evaluate_group("calibration", models, fitted)
    multiplier = calibrate(calibration)
    audit, metadata["audit"] = evaluate_group("audit", models, fitted, multiplier)
    challenge, metadata["challenge"] = evaluate_group(
        "challenge", models, fitted, multiplier
    )
    alternatives, metadata["alternatives"] = evaluate_group(
        "alternatives", models, fitted, multiplier
    )
    repeat, metadata["repeat"] = evaluate_group("repeat", models, fitted, multiplier)
    if len({m["solver"] for m in metadata.values()}) != 1:
        raise ValueError("Inconsistent solver versions")
    metrics = {
        "inputs": metadata,
        "fit": fitted,
        "multiplier": multiplier,
        "limit_kN": LIMIT,
        "audit": summarize(audit),
        "alternatives": within_building(alternatives),
        "repeat": within_building(repeat),
    }
    for arm in ("near", "control"):
        metrics[arm] = summarize([r for r in challenge if r["arm"] == arm])
    return metrics, audit + challenge + alternatives + repeat, demo(alternatives)


if __name__ == "__main__":
    torch.set_num_threads(1)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    metrics, records, preview = study()
    for name, obj in (
        ("review", metrics),
        ("review-cases", records),
        ("priority", preview),
    ):
        dest = OUT / f"{name}.json"
        if args.check:
            if json.loads(dest.read_text()) != obj:
                raise ValueError(f"Replay differs in {name}")
        else:
            dest.write_text(
                json.dumps(
                    obj,
                    separators=(",", ":") if name == "priority" else None,
                    indent=2 if name == "review" else None,
                    allow_nan=False,
                )
                + "\n"
            )
    print(json.dumps(metrics["audit"], indent=2))
