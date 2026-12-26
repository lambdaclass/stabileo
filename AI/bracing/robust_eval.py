"""Confirm adaptive selection with three extra baseline solves and a restricted library."""

import argparse
import json

import numpy as np
from active_eval import REPEATS, report, save, setup, thresholds
from active_policy import SCALE_SD, SIGMA, normalize, observe, pair_scores
from member_cases import Observation
from member_data import example
from member_grid import Grid
from member_model import load
from robust_data import CHALLENGES, ROOT, batches, records

CONDITIONS = ("matched", *CHALLENGES)
# Ensemble prior, include baseline sensitivities, restrict to three changes.
POLICIES = {
    "flat": ("flat", False, False),
    "response": ("response", False, False),
    "jepa": ("jepa", False, False),
    "adjusted_flat": ("flat", True, False),
    "adjusted_response": ("response", True, False),
    "adjusted_jepa": ("jepa", True, False),
    "three_response": ("response", True, True),
    "three_jepa": ("jepa", True, True),
    "scaled_response": ("response", True, False),
    "scaled_jepa": ("jepa", True, False),
    "scaled_three": ("response", True, True),
}
PAIRS = (
    ("adjusted_jepa", "jepa"),
    ("adjusted_jepa", "adjusted_response"),
    ("adjusted_jepa", "adjusted_flat"),
    ("three_jepa", "adjusted_jepa"),
    ("three_jepa", "three_response"),
    ("scaled_response", "adjusted_response"),
    ("scaled_jepa", "adjusted_jepa"),
    ("scaled_three", "three_response"),
)


class Adjusted:
    """Integrate three common directions and the candidate's own scale."""

    def __init__(self, initial, n, directions):
        self.directions = directions
        self.weights = np.tile(initial, (n, 1))
        self.log_prior = np.log(initial)
        self.history = []

    def update(self, x, y, site):
        self.history.append((x, y, self.directions[site]))
        # A covariance shared across candidates permits one small solve per
        # trial. Only the rank-one load scale depends on the tested member.
        preds = np.concatenate([h[0] for h in self.history], axis=2)
        obs = np.concatenate([h[1] for h in self.history], axis=1)
        directions = np.concatenate([h[2] for h in self.history], axis=1)
        covariance = directions @ directions.transpose(0, 2, 1) + SIGMA**2 * np.eye(
            obs.shape[1]
        )
        rhs = np.concatenate([preds, obs[:, None, :]], axis=1)
        whitened = np.linalg.solve(
            np.linalg.cholesky(covariance), rhs.transpose(0, 2, 1)
        )
        a = whitened[:, :, :-1]
        delta = whitened[:, :, [-1]] - a
        precision = SCALE_SD**-2 + np.sum(a * a, axis=1)
        residual = np.sum(delta**2, axis=1) - np.sum(delta * a, axis=1) ** 2 / precision
        self.weights = normalize(self.log_prior - 0.5 * (residual + np.log(precision)))
        return residual


def directions(fields, sites):
    base = fields["nominal"][0, sites].astype(float)
    return 1000 * np.stack(
        [
            0.03 * fields["horizontal"][0, sites],
            fields["right"][0, sites] - base,
            fields["columns"][0, sites] - base,
        ],
        axis=-1,
    )


def site_scores(policy, forecast, nuisance):
    if not policy.startswith("scaled_"):
        return pair_scores(forecast)
    # Downweight directions confounded with uncertainty at that site. Keep
    # the original, unwhitened observations for the joint likelihood update.
    scale = SCALE_SD * forecast[0]
    covariance = (
        SIGMA**2 * np.eye(3)
        + nuisance @ nuisance.transpose(0, 2, 1)
        + scale[:, :, None] * scale[:, None, :]
    )
    white = np.linalg.solve(np.linalg.cholesky(covariance), forecast.transpose(1, 2, 0))
    return pair_scores(SIGMA * white.transpose(2, 0, 1))


def restrict(weights, short):
    if not short:
        return np.arange(len(weights)), weights
    selected = np.argsort(-weights[1:], kind="stable")[:3] + 1
    subset = weights[selected]
    return np.r_[0, selected], np.r_[0.5, 0.5 * subset / subset.sum()]


def evaluate(obs, fields, seed, k, nets):
    nominal = fields["nominal"]
    priors, sites, _ = setup(obs, nets)
    nuisance = directions(fields, sites)
    variants = np.stack([nominal[[0, k]], *[fields[case] for case in CHALLENGES]])
    noise = np.random.default_rng(992300 + seed).normal(
        0, SIGMA, (2, REPEATS, len(sites), 3)
    )
    hidden = variants[:, :, None, sites, :].astype(float) * 1000 + noise[None]
    data = hidden.reshape(-1, len(sites), 3)

    def read(site):
        return data[np.arange(len(data)), site]

    result = []
    cost = []
    for policy, (name, adjusted, short) in POLICIES.items():
        ids, weights = restrict(priors[name], short)
        forecast = nominal[ids][:, sites].astype(float) * 1000
        state = Adjusted(weights, len(data), nuisance) if adjusted else None
        history = observe(
            "separate",
            weights,
            forecast,
            len(data),
            read,
            pairs=site_scores(policy, forecast, nuisance),
            state=state,
        )
        history[0] = ids[history[0].astype(int)]
        result.append(history.reshape(3, len(CONDITIONS), 2, REPEATS, -1))
        cost.append(len(ids) + 3 * adjusted)
    return np.stack(result, axis=1), cost


def run(group, version=None):
    nets = {key: load(key) for key in ("response", "jepa")}
    results = []
    calls = 0
    costs = []
    excluded = []
    for path, ids in batches(group):
        if version is None:
            with np.load(path, allow_pickle=False) as archive:
                version = str(archive["version"])
        for item, fields in records(path, ids, version):
            calls += item["solves"]
            seed = item["seed"]
            if "excluded" in item:
                excluded.append(seed)
                continue
            m, gaps, k, _ = example(seed, "irregular")
            grid = Grid(m)
            if (
                k != item["target"]
                or gaps != grid.missing
                or fields["nominal"].shape != (len(gaps) + 1, len(m["nodes"]), 3)
            ):
                raise ValueError("Frame changed")
            obs = Observation(m, grid, fields["nominal"][0])
            history, cost = evaluate(obs, fields, seed, k + 1, nets)
            prediction, confidence, _ = history
            results.append((prediction[:, :, 1] == k + 1, confidence))
            costs.append(cost)
            if len(results) % 256 == 0:
                print(group, len(results), flush=True)
    hit, confidence = map(np.stack, zip(*results, strict=True))
    meta = {
        "frames": len(hit),
        "version": version,
        "excluded": excluded,
        "solver_calls": calls,
        "mean_forecasts": np.mean(costs, axis=0).round(4).tolist(),
        "methods": list(POLICIES),
    }
    return meta, hit, confidence


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("phase", choices=["calibration", "confirmation"])
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    calibration = ROOT / "calibration.json"
    if args.phase == "calibration":
        meta, hit, scores = run(args.phase)
        save(
            calibration, {**meta, "thresholds": thresholds(scores).tolist()}, args.check
        )
    else:
        prior = json.loads(calibration.read_text())
        if prior["methods"] != list(POLICIES):
            raise ValueError("Recalibrate")
        meta, hit, scores = run(args.phase, prior["version"])
        result = report(
            hit, scores, np.array(prior["thresholds"]), POLICIES, CONDITIONS, PAIRS
        )
        save(ROOT / "confirmation.json", {**meta, **result}, args.check)
        print(result["paired_points"])
