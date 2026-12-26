"""Score shortlists using only initial data, then compare to exhaustive Rust results."""

import argparse
import json

import numpy as np
import torch
from transfer_control import SMALL, initial, small_scores
from transfer_data import PAIRS, ROOT, TESTS
from transfer_model import Ranker
from transfer_train import BUDGETS, METHODS, SEEDS, ZERO, arrays, restore

PAIR_COUNT = len(PAIRS)
PROBES = ("random_probe", "response_probe", "jepa_probe")


def methods(n):
    if n == 0:
        return ["motion", *METHODS]
    return ["motion", *SMALL, *METHODS, *PROBES, *(["equal_cost"] if n == 128 else [])]


@torch.no_grad()
def predict(model, x, features=False):
    outputs = []
    # Limit the largest action-by-corner activations for the perimeter sweep.
    batch = 4 if x[3].size(1) > 70 else 64
    for start in range(0, len(x[0]), batch):
        inputs = [a[start : start + batch] for a in x]
        if features:
            z = model.represent(*inputs).mean(2)
            outputs.append(z - z.mean(1, keepdim=True))
        else:
            outputs.append(model(*inputs))
    return torch.cat(outputs).numpy()


def probe(method, seed, x):
    if method == "random_probe":
        torch.manual_seed(seed)
        net = Ranker().eval()
    else:
        net, _ = restore(method.removesuffix("_probe"), seed, None)
    return predict(net, x, features=True).astype(np.float64)


def variance(z):
    flat = z.reshape(-1, z.shape[-1])
    eig = np.linalg.eigvalsh(flat.T @ flat / len(flat)).clip(0)
    if eig.sum() < 1e-12:
        raise ValueError("Collapsed embedding")
    p = eig[eig > 0] / eig.sum()
    return {
        "effective_rank": float(np.exp(-p @ np.log(p))),
        "rms": float(np.sqrt(eig.mean())),
        "top_share": float(p.max()),
    }


def ridge(train, y, test):
    # Scale the L2 penalty to the mean total feature energy, invariant
    # under a global change in representation scale.
    x = train.reshape(-1, train.shape[-1])
    t = -np.log(y)
    centered = t - t.mean(1, keepdims=True)
    gram = x.T @ x
    reg = 0.001 * gram.trace()
    if not reg > 0:
        raise ValueError("No between-edit signal")
    weight = np.linalg.solve(gram + reg * np.eye(len(gram)), x.T @ centered.reshape(-1))
    return test @ weight


def shortlist_indices(scores, choice_count, checks):
    if not 1 <= checks <= choice_count:
        raise ValueError("Invalid number of checks")
    if (
        not np.isfinite(scores).all()
        or scores.ndim != 3
        or scores.shape[2] != choice_count
    ):
        raise ValueError("Invalid scores")
    return np.argsort(-scores, axis=-1, kind="stable")[:, :, :checks]


def top3(scores, choice_count=PAIR_COUNT):
    return shortlist_indices(scores, choice_count, 3)


def excess(ids, truth, choice_count=PAIR_COUNT):
    if (
        ids.ndim != 3
        or ids.shape[1:] != (len(truth), 3)
        or ids.min() < 0
        or ids.max() >= choice_count
        or (np.diff(np.sort(ids, axis=-1), axis=-1) == 0).any()
    ):
        raise ValueError("Bad shortlist")
    if (
        truth.shape != (len(truth), choice_count)
        or not np.isfinite(truth).all()
        or (truth <= 0).any()
    ):
        raise ValueError("Bad response")
    chosen = np.take_along_axis(truth[None, :, :], ids, axis=-1)
    return chosen.min(-1) / truth.min(1) - 1


def report(errors):
    hit = errors <= 0.01
    return {
        "within": float(hit.mean()),
        "exact": float((errors == 0).mean()),
        "mean_excess": float(errors.mean()),
        "p95_excess": float(np.quantile(errors, 0.95)),
        "within_by_seed": hit.sum(1).tolist(),
    }


def interval(per_frame):
    rng = np.random.default_rng(502)
    n = len(per_frame)
    draws = np.empty(5000)
    for batch in draws.reshape(-1, 100):
        batch[:] = per_frame[rng.integers(n, size=(len(batch), n))].mean(1)
    return [float(per_frame.mean()), *np.quantile(draws, [0.025, 0.975]).tolist()]


def compare(a, b):
    # Resample entire buildings. Initializations share every candidate and label.
    gain = (a <= 0.01).mean(0) - (b <= 0.01).mean(0)
    return interval(gain)


def evaluate(group, include_zero=True):
    torch.set_num_threads(1)
    x, truth, source = arrays(group)
    base = initial(group)
    # Unmodified energy heuristic from pairs_eval.py
    energy = base[4][:, :, 0].numpy()[None]
    train, y, _ = arrays("train")
    frozen = {}
    checks = {}
    for method in PROBES:
        stats = []
        forecasts = {n: [] for n in BUDGETS}
        for seed in SEEDS:
            z = probe(method, seed, train)
            test = probe(method, seed, x)
            stats.append(variance(test))
            for n in BUDGETS:
                forecasts[n].append(ridge(z[:n], y[:n].numpy(), test))
        frozen[method] = {n: np.stack(values) for n, values in forecasts.items()}
        checks[method] = stats
    result = {
        "group": group,
        "source": source,
        "n": len(truth),
        "seeds": list(SEEDS),
        "frozen": checks,
        "budgets": {},
    }
    selected = {}
    budgets = [*BUDGETS, 0] if include_zero else list(BUDGETS)
    for n in budgets:
        errors = {}
        for method in methods(n):
            if method == "motion":
                scores = energy
            elif n == 0:
                trained = ZERO[METHODS.index(method)]
                scores = np.stack(
                    [predict(restore(trained, seed, None)[0], x) for seed in SEEDS]
                )
            elif method in SMALL:
                scores = small_scores(method, n, base)
            elif method in PROBES:
                scores = frozen[method][n]
            else:
                scores = np.stack(
                    [predict(restore(method, seed, n)[0], x) for seed in SEEDS]
                )
            ids = top3(scores)
            selected[f"{method}_{n}"] = ids.astype(np.uint8)
            errors[method] = excess(ids, truth.numpy())
        result["budgets"][str(n)] = {
            "metrics": {k: report(v) for k, v in errors.items()},
            "jepa_minus": {
                k: compare(errors["jepa"], v)
                for k, v in errors.items()
                if k != "jepa" and k not in PROBES
            },
            "probe_minus": {
                k: compare(errors["jepa_probe"], errors[k]) for k in PROBES[:-1] if n
            },
        }
        print(
            group,
            n,
            {k: round((v <= 0.01).mean() * 100, 2) for k, v in errors.items()},
            flush=True,
        )
    return result, selected


def save(group, check):
    result, selected = evaluate(group)
    metrics = ROOT / f"results-{group}.json"
    choices = ROOT / f"shortlists-{group}.npz"
    if check:
        if json.loads(metrics.read_text()) != result:
            raise ValueError("Metrics changed")
        with np.load(choices, allow_pickle=False) as raw:
            if set(raw) != set(selected) or any(
                not np.array_equal(raw[k], v) for k, v in selected.items()
            ):
                raise ValueError("Ranking changed")
    else:
        np.savez_compressed(choices, **selected)
        metrics.write_text(json.dumps(result, allow_nan=False, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("groups", nargs="+", choices=("validation", *TESTS))
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    for group in args.groups:
        save(group, args.check)
