"""Stress the frozen weights on larger candidate sets and an unseen edit size."""

import argparse
import gzip
import itertools
import json
import math
import random
from collections import Counter
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from functools import partial

import numpy as np
import torch
from generate import SOLVER
from pairs_generate import batch_evaluate, prepare
from transfer_data import LARGE, PAIRS, ROOT, digest
from transfer_eval import compare, excess, predict, report, top3
from transfer_features import INPUTS, public
from transfer_train import SEEDS, ZERO, restore

GROUPS = {"wide": (190000, 1024), "wide_tall": (192000, 512)}
CONFIRM = {"repeat_wide": (196000, 1024), "repeat_wide_tall": (198000, 512)}
REFITS = (73, 101, 137)
MIX = {"mixture": (199300, 128)}
SCALE = {"perimeter": (199000, 128), **MIX}
COHORTS = {**GROUPS, **CONFIRM}
ALL_GROUPS = {**COHORTS, **SCALE}
# Separate policy experiment. Keep the earlier benchmark and its report fixed.
POLICY = {"policy": (199440, 384), "policy_tall": (199824, 168)}
DATASETS = {**ALL_GROUPS, **POLICY}
TWO = list(itertools.combinations(range(8), 2))
FOUR = list(itertools.combinations(range(8), 4))
SETS = {"six_pairs": PAIRS, "eight_pairs": TWO, "eight_fours": FOUR}
CASES = TWO + FOUR
PERIMETER = {
    "twelve_fours": list(itertools.combinations(range(12), 4)),
    "twelve_sixes": list(itertools.combinations(range(12), 6)),
}
LAYOUTS = {**SETS, **PERIMETER}
ALL_EDITS = PERIMETER["twelve_fours"] + PERIMETER["twelve_sixes"]


def frame(group, i):
    start, n = DATASETS[group]
    if not 0 <= i < n:
        raise ValueError("Invalid frame")
    idx = start + i
    if group in SCALE or group in POLICY:
        row = prepare(
            idx,
            plan=(3, 3),
            candidates=12,
            stories=4 if group == "policy_tall" else None,
        )
        row["split"] = group
        return row
    tall = group.endswith("_tall")
    plan = (3, 3) if tall else random.Random(f"width/{idx}").choice(LARGE)
    row = prepare(idx, plan=plan, stories=4 if tall else None, candidates=8)
    row["split"] = group
    return row


def solve(row, actions):
    return batch_evaluate(
        row["model"],
        ([edge for j in edit for edge in row["stacks"][j]] for edit in actions),
    )


def edits(group):
    if group in MIX or group in POLICY:
        return PERIMETER["twelve_sixes"]
    if group in SCALE:
        return ALL_EDITS
    return FOUR if group in CONFIRM else CASES


def case(group, i):
    row = frame(group, i)
    actions = edits(group)
    row["drifts"] = []
    warnings = Counter(row["base"]["warnings"])
    # Bound Rust and Python response buffers for large sweeps.
    for start in range(0, len(actions), 100):
        for solution in solve(row, actions[start : start + 100]):
            row["drifts"].append(solution["drift"])
            warnings.update(solution["warnings"])
    row["warnings"] = dict(warnings)
    return row


def dest(group):
    return ROOT / f"{group}.jsonl.gz"


def generate(group, workers):
    ROOT.mkdir(exist_ok=True, parents=True)
    _, size = DATASETS[group]
    tmp = dest(group).with_suffix(".tmp")
    alerts = Counter()
    large = group in SCALE or group in POLICY
    executor = ProcessPoolExecutor if large else ThreadPoolExecutor
    batch = 24 if group in POLICY else 16 if large else 32
    with (
        executor(workers) as pool,
        tmp.open("wb") as f,
        gzip.GzipFile(
            filename="", fileobj=f, mode="wb", mtime=0, compresslevel=2
        ) as archive,
    ):
        for start in range(0, size, batch):
            for r in pool.map(
                partial(case, group), range(start, min(size, start + batch))
            ):
                archive.write(
                    (
                        json.dumps(r, allow_nan=False, separators=(",", ":")) + "\n"
                    ).encode()
                )
                alerts.update(r["warnings"])
            if large or (start + batch) % 128 == 0:
                print(
                    group,
                    start + batch,
                    "frames",
                    (start + batch) * (1 + len(edits(group))),
                    "analyses",
                    flush=True,
                )
    tmp.replace(dest(group))
    info = {
        "frames": size,
        "solves": size * (1 + len(edits(group))),
        "warnings": dict(alerts),
        "solver_sha256": digest(SOLVER),
        "data_sha256": digest(dest(group)),
    }
    dest(group).with_suffix(".json").write_text(json.dumps(info, indent=2) + "\n")


def energy(row, actions):
    nodes = sorted(row["model"]["nodes"].values(), key=lambda n: n["id"])
    xyz = np.array([[n[k] for k in "xyz"] for n in nodes])
    u = np.asarray(row["base"]["u"])
    i, j = (np.asarray(row["stacks"]) - 1).transpose(2, 0, 1)
    edge = xyz[j] - xyz[i]
    projection = ((u[j] - u[i]) * edge).sum(-1) / np.linalg.norm(edge, axis=-1)
    scale = xyz[xyz[:, 2] > 0, 2].min() * row["base"]["drift"]
    values = ((projection / scale) ** 2).mean(1)
    return values[np.asarray(actions)].sum(1)


def uniform_hit(truth):
    k = truth.shape[1]
    misses = (truth / truth.min(1, keepdims=True) - 1 > 0.01).sum(1)
    return float(np.mean([1 - math.comb(int(n), 3) / math.comb(k, 3) for n in misses]))


def coverage(scores, truth):
    """Fraction within 1% after each prefix of an unchanged ranking."""
    order = np.argsort(-scores, axis=-1, kind="stable")
    drifts = np.take_along_axis(truth[None], order, axis=-1)
    best = np.minimum.accumulate(drifts, axis=-1)
    hits = best / truth.min(1)[None, :, None] - 1 <= 0.01
    return {
        str(k): float(hits[..., k - 1].mean()) for k in (1, 3, 5, 10, 20, len(FOUR))
    }


def combine(first, second, third):
    """One unique layout from each top three, in priority order."""
    a, b, c = np.broadcast_arrays(first, second, third)
    result = np.empty_like(a)
    for i, order in enumerate((a, b, c)):
        free = (order[..., :, None] != result[..., None, :i]).all(axis=-1)
        if not free.any(-1).all():
            raise ValueError("No distinct choice available")
        result[..., i] = np.take_along_axis(
            order, free.argmax(-1, keepdims=True), axis=-1
        )[..., 0]
    return result


def evaluate(rows, task, group, seeds):
    actions = LAYOUTS[task]
    count = 6 if task == "six_pairs" else len(rows[0]["stacks"])
    inputs = [
        public(
            {
                "actions": actions,
                "stacks": r["stacks"][:count],
                **{k: r[k] for k in ("model", "layout", "base")},
            }
        )
        for r in rows
    ]
    x = [
        torch.tensor(np.stack([r[k] for r in inputs]), dtype=torch.float32)
        for k in INPUTS
    ]
    k = len(actions)
    scores = {"motion": np.stack([energy(r, actions) for r in rows])[None]}
    control = "four_labels" if group not in GROUPS else "equal_cost"
    for method in (*ZERO, control):
        n = 128 if method == "equal_cost" else None
        scores[method] = np.stack(
            [predict(restore(method, seed, n)[0], x) for seed in seeds]
        )
    choices = {method: top3(v, k) for method, v in scores.items()}
    if group in MIX:
        model, jepa, rule = (
            choices[key] for key in ("four_labels", "rank_jepa", "motion")
        )
        choices["four_motion"] = combine(model, model, rule)
        choices["jepa_motion"] = combine(jepa, jepa, rule)
        choices["both_motion"] = combine(model, jepa, rule)
    # Look up the exhaustive results only once the shortlists have been fixed.
    truth = np.array([r["drifts"] for r in rows])[
        :, [edits(group).index(a) for a in actions]
    ]
    errors = {}
    failures = {}
    picks = {}
    for method, chosen in choices.items():
        picks[method] = chosen[0]
        err = excess(chosen, truth, k)
        errors[method] = err
        s, i = np.unravel_index(err.argmax(), err.shape)
        failures[method] = {
            "id": rows[i]["id"],
            "seed": seeds[s] if method != "motion" else None,
            "actions": [list(actions[j]) for j in chosen[s, i]],
            "best": list(actions[truth[i].argmin()]),
            "excess": float(err[s, i]),
        }
    frames = []
    if task == "eight_fours":
        selected = {0, 1, 2}
        for rival in ("rank_response", "rank_only"):
            gap = errors["rank_jepa"][0] - errors[rival][0]
            selected.update((int(gap.argmax()), int(gap.argmin())))
        for i in sorted(selected):
            row = rows[i]
            nx, ny, _ = row["layout"]
            nodes = row["model"]["nodes"]
            frames.append(
                {
                    "id": row["id"],
                    "layout": row["layout"],
                    "bay": nodes["2"]["y"],
                    "height": nodes[str((nx + 1) * (ny + 1) + 1)]["z"],
                    "stacks": [[s[0][0], s[1][0]] for s in row["stacks"]],
                    "before": row["base"]["drift"],
                    "drift": truth[i].tolist(),
                    "choices": {m: a[i].tolist() for m, a in picks.items()},
                }
            )
    result = {
        "coverage": {key: coverage(v, truth) for key, v in scores.items()}
        if k >= len(FOUR)
        else {},
        "examples": frames,
        "layouts": k,
        "uniform": uniform_hit(truth),
        "metrics": {key: report(v) for key, v in errors.items()},
        "jepa_minus": {
            key: compare(errors["rank_jepa"], v)
            for key, v in errors.items()
            if key != "rank_jepa"
        },
        "worst": failures,
    }
    if group in MIX:
        result["changes"] = {
            method: compare(errors[method], errors[reference])
            for method, reference in (
                ("four_motion", "four_labels"),
                ("jepa_motion", "rank_jepa"),
                ("both_motion", "four_labels"),
            )
        }
    return result


def study(group):
    torch.set_num_threads(1)
    info = json.loads(dest(group).with_suffix(".json").read_text())
    start, n = ALL_GROUPS[group]
    if info["data_sha256"] != digest(dest(group)) or info["solves"] != n * (
        1 + len(edits(group))
    ):
        raise ValueError("Wrong simulation set")
    with gzip.open(dest(group), "rt") as file:
        rows = [json.loads(line) for line in file]
    if [r["id"] for r in rows] != list(range(start, start + n)):
        raise ValueError("Frame order changed")
    seeds = SEEDS if group in GROUPS else REFITS
    out = {"source": info, "seeds": list(seeds), "sets": {}}
    if group in MIX:
        tasks = ("twelve_sixes",)
    elif group in SCALE:
        tasks = PERIMETER
    elif group in CONFIRM:
        tasks = ("eight_fours",)
    else:
        tasks = SETS
    for task in tasks:
        result = evaluate(rows, task, group, seeds)
        out["sets"][task] = result
        print(
            group,
            task,
            {m: round(v["within"] * 100, 2) for m, v in result["metrics"].items()},
            "random",
            round(result["uniform"] * 100, 2),
            flush=True,
        )
    return out


def audit(group, out):
    start, _ = ALL_GROUPS[group]
    for task, summary in out["sets"].items():
        for item in summary["examples"]:
            row = frame(group, item["id"] - start)
            np.testing.assert_allclose(
                row["base"]["drift"], item["before"], rtol=0, atol=1e-12
            )
            trials = solve(row, LAYOUTS[task])
            np.testing.assert_allclose(
                [s["drift"] for s in trials], item["drift"], rtol=0, atol=1e-12
            )
        for failure in summary["worst"].values():
            row = frame(group, failure["id"] - start)
            actions = failure["actions"] + [failure["best"]]
            values = [r["drift"] for r in solve(row, actions)]
            if not all(tuple(a) in LAYOUTS[task] for a in actions):
                raise ValueError("Wrong edit size")
            np.testing.assert_allclose(
                min(values[:3]) / values[3] - 1, failure["excess"], rtol=0, atol=1e-9
            )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("phase", choices=("generate", "score", "check", "refit"))
    parser.add_argument("--workers", type=int, choices=range(1, 13), default=2)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--mix", action="store_true", help="Only the second perimeter sample"
    )
    mode.add_argument(
        "--scale", action="store_true", help="Use all twelve perimeter bays"
    )
    mode.add_argument(
        "--confirm",
        action="store_true",
        help="Use the new four-stack test cohorts and training seeds",
    )
    args = parser.parse_args()
    if args.phase == "refit":
        from transfer_train import fit

        for method in (*ZERO, "four_labels"):
            for seed in REFITS:
                fit(method, seed, None)
        raise SystemExit(0)
    groups = GROUPS
    if args.mix:
        groups = MIX
    elif args.scale:
        groups = SCALE
    elif args.confirm:
        groups = CONFIRM
    for group in groups:
        if args.phase == "generate":
            generate(group, args.workers)
            continue
        out = study(group)
        results = ROOT / f"results-{group}.json"
        if args.phase == "score":
            audit(group, out)
            results.write_text(json.dumps(out, allow_nan=False, indent=2) + "\n")
        elif out != json.loads(results.read_text()):
            raise ValueError("Wide results changed")
