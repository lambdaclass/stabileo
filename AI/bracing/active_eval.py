"""Calibrate on separate controls and score measurement policies on new structures."""

import argparse
import json

import numpy as np
import torch
from active_data import DIRECTORY, GROUPS, batches, read_batch
from active_policy import BUDGET, METHODS, SIGMA, observe, pair_scores, prior
from member_cases import Observation
from member_data import example
from member_features import describe
from member_grid import Grid
from member_model import MODES, load, predict

REPEATS = 8
CONDITIONS = ("matched", "uniform", "localized", "columns")
CALIBRATION = DIRECTORY / "calibration.json"


def setup(obs, nominal, nets):
    x, _ = describe(obs)
    inputs = {k: torch.from_numpy(v)[None] for k, v in x.items()}
    logits = {
        name: predict(models, inputs)[0][0].double().numpy()
        for name, models in nets.items()
    }
    logits["flat"] = np.zeros(len(nominal) - 1)
    priors = {name: prior(v) for name, v in logits.items()}
    nx, ny, nz = obs.grid.shape
    ids = sorted(obs.grid.node_ids)
    if ids != list(range(1, len(ids) + 1)):
        raise ValueError("Unexpected ordering in generated sample")
    sites = np.array([i - 1 for i in ids if obs.grid.coords[i][2] > 0])
    roof = [obs.grid.ids[x, y, nz] - 1 for y in (0, ny) for x in (0, nx)]
    return priors, sites, np.searchsorted(sites, roof)


def trials(seed, fields, truth, sites):
    nominal = fields["nominal"][[0, truth]]
    cases = np.stack(
        (nominal, 1.02 * nominal, fields["localized"], fields["columns"])
    ).astype(float)
    noise = np.random.default_rng(982150 + seed).normal(
        0, SIGMA, (2, REPEATS, len(sites), 3)
    )
    hidden = cases[:, :, None, sites, :] * 1000 + noise[None]
    return hidden.reshape(-1, len(sites), 3)


def evaluate(obs, fields, truth, seed, nets):
    nominal = fields["nominal"]
    priors, sites, roof = setup(obs, nominal, nets)
    library = nominal[:, sites].astype(float) * 1000
    pairs = pair_scores(library)
    hidden = trials(seed, fields, truth, sites)

    def read(chosen):
        return hidden[np.arange(len(chosen)), chosen]

    rng = np.random.default_rng(378402 + seed)
    random = np.stack(
        [rng.choice(len(sites), BUDGET, replace=False) for _ in range(REPEATS)]
    )
    orders = {
        "roof": np.tile(roof, (len(hidden), 1)),
        "random": np.tile(random, (len(hidden) // REPEATS, 1)),
    }
    result = []
    for rule, belief in METHODS.values():
        track = observe(
            rule, priors[belief], library, len(hidden), read, orders.get(rule), pairs
        )
        result.append(track.reshape(3, len(CONDITIONS), 2, REPEATS, BUDGET))
    return np.stack(result, axis=1), sites


def cases(group, source=None):
    family, _ = GROUPS[group]
    for path, ids in batches(group):
        with np.load(path, allow_pickle=False) as saved:
            if source is None:
                source = str(saved["version"])
        for meta, fields in read_batch(path, ids, source):
            if "excluded" in meta:
                yield source, meta, None, None
                continue
            model, gaps, k, _ = example(meta["seed"], family)
            grid = Grid(model)
            if (
                grid.missing != gaps
                or k != meta["target"]
                or fields["nominal"].shape != (len(gaps) + 1, len(model["nodes"]), 3)
            ):
                raise ValueError("Misaligned candidates")
            yield source, meta, Observation(model, grid, fields["nominal"][0]), fields


def run(group, nets, expected=None):
    records = []
    solves = 0
    excluded = []
    for source, meta, obs, fields in cases(group, expected):
        solves += meta["solves"]
        if obs is None:
            excluded.append(meta["seed"])
            continue
        truth = meta["target"] + 1
        history, _ = evaluate(obs, fields, truth, meta["seed"], nets)
        prediction, confidence, _ = history
        records.append((prediction[:, :, 1] == truth, confidence))
        if len(records) % 256 == 0:
            print(group, len(records), flush=True)
    hits, confidence = map(np.stack, zip(*records, strict=True))
    meta = {
        "frames": len(records),
        "excluded": excluded,
        "solver_calls": solves,
        "version": source,
    }
    return meta, hits, confidence


def thresholds(confidence):
    # [frame, method, scenario, null/changed, replicate, step]
    clean = (
        confidence[:, :, 0, 0]
        .transpose(1, 3, 0, 2)
        .reshape(confidence.shape[1], BUDGET, -1)
    )
    return np.maximum(
        0.5, np.sort(clean, axis=-1)[:, :, ::-1][:, :, clean.shape[2] // 100]
    )


def counts(hit, confidence, limits):
    send = confidence > limits[None, :, None, None, None, :]
    positive = send[:, :, :, 1]
    correct = positive & hit
    return {
        "correct": correct,
        "wrong": positive & ~hit,
        "abstained": ~positive,
        "false_alarm": send[:, :, :, 0],
    }


def paired(frame_differences):
    rng = np.random.default_rng(9001)
    n = len(frame_differences)
    means = []
    for _ in range(20):
        draw = rng.integers(n, size=(100, n))
        means.append(frame_differences[draw].mean(axis=1))
    low, high = np.quantile(np.concatenate(means), [0.025, 0.975])
    return [round(float(v) * 100, 3) for v in (frame_differences.mean(), low, high)]


DEFAULT_PAIRS = (
    ("separation", "roof"),
    ("separation", "variance"),
    ("jepa", "response"),
    ("jepa", "separation"),
    ("jepa", "roof_jepa"),
    ("pattern", "separation"),
)


def report(
    hit,
    confidence,
    limits,
    methods=METHODS,
    conditions=CONDITIONS,
    comparisons=DEFAULT_PAIRS,
):
    result = counts(hit, confidence, limits)
    metrics = {}
    for i, method in enumerate(methods):
        metrics[method] = {}
        for j, condition in enumerate(conditions):
            metrics[method][condition] = {
                name: values[:, i, j].sum(axis=(0, 1)).tolist()
                for name, values in result.items()
            }
    primary = result["correct"][:, :, 0, :, 1].mean(axis=2)
    diffs = {}
    for a, b in comparisons:
        diffs[f"{a} minus {b}"] = paired(
            primary[:, list(methods).index(a)] - primary[:, list(methods).index(b)]
        )
    return {
        "trials_per_condition": len(hit) * REPEATS,
        "counts": metrics,
        "paired_points": diffs,
    }


def save(path, data, check):
    payload = json.dumps(data, allow_nan=False, indent=2) + "\n"
    if check:
        if json.loads(path.read_text()) != data:
            raise ValueError(f"Replay changed {path}")
    else:
        tmp = path.with_suffix(".tmp")
        tmp.write_text(payload)
        tmp.replace(path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("group", choices=GROUPS)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    nets = {name: load(name) for name in MODES}
    if args.group == "calibration":
        meta, hit, confidence = run(args.group, nets)
        limits = thresholds(confidence)
        save(
            CALIBRATION,
            {**meta, "methods": list(METHODS), "thresholds": limits.tolist()},
            args.check,
        )
    else:
        calibration = json.loads(CALIBRATION.read_text())
        if calibration["methods"] != list(METHODS):
            raise ValueError("Recalibrate the new policy set")
        limits = np.array(calibration["thresholds"])
        meta, hit, confidence = run(args.group, nets, calibration["version"])
        stats = report(hit, confidence, limits)
        save(DIRECTORY / f"{args.group}.json", {**meta, **stats}, args.check)
        print(stats["paired_points"])
