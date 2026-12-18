"""Frozen model stress test on fresh frames with paired load perturbations."""

import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path

import numpy as np
import torch
from load_cases import shards
from load_fit import METHODS, residual
from member_cases import Observation
from member_data import example
from member_eval import write
from member_features import describe
from member_grid import Grid
from sensor_data import sensor_context
from sensor_eval import combine, hits, networks, paired, rankings, screened

SIGMA = 0.01


def dataset():
    version = json.loads(Path("irregular.json").read_text())["version"]
    key = hashlib.sha256(
        version.encode() + Path(__file__).with_name("load_cases.py").read_bytes()
    ).hexdigest()
    diagnostics = Counter()
    excluded = {}
    rows, truth, nominal, horizontal, local = [], [], [], [], []
    analyses = 0
    for path, ids in shards():
        with np.load(path, allow_pickle=False) as saved:
            if str(saved["version"]) != key:
                raise ValueError(
                    "Inconsistent load cases. Regenerate with the same solver."
                )
            for seed, row in zip(ids, json.loads(str(saved["meta"])), strict=True):
                if seed != row["seed"]:
                    raise ValueError("Wrong load case order")
                analyses += row["solves"]
                if "excluded" in row:
                    excluded[str(seed)] = row["excluded"]
                    continue
                model, slots, index, _ = example(seed, "irregular")
                obs = Observation(model, Grid(model), saved[f"{seed}_observed"])
                if slots != obs.grid.missing or row["removed"] != index:
                    raise ValueError("Pattern or label changed")
                for flags in row["diagnostics"].values():
                    for codes in flags:
                        diagnostics.update(codes)
                features = describe(obs)[0]
                base, features["position"] = sensor_context(obs)
                current = saved[f"{seed}_nominal"]
                wind = saved[f"{seed}_horizontal"]
                patch = saved[f"{seed}_localized"]
                if (
                    current.shape != (1 + len(slots), 12)
                    or wind.shape != current.shape
                    or patch.shape != (2, 12)
                    or not np.allclose(base, current[0], atol=1e-5)
                ):
                    raise ValueError("Invalid load case responses")
                rows.append(features)
                nominal.append(torch.from_numpy(current))
                horizontal.append(torch.from_numpy(wind))
                local.append(torch.from_numpy(patch))
                truth.append(index)
    counts = torch.tensor([len(row["position"]) for row in rows])
    valid = torch.arange(counts.max())[None] < counts[:, None]
    pad = torch.nn.utils.rnn.pad_sequence
    x = {
        k: pad([torch.from_numpy(row[k]) for row in rows], batch_first=True)
        for k in rows[0]
    }
    nominal, horizontal = [pad(a, batch_first=True) for a in (nominal, horizontal)]
    x["valid"] = valid
    x["baseline"] = nominal[:, 0].float()
    meta = {
        "n": len(rows),
        "excluded": excluded,
        "analyses": analyses,
        "warnings": dict(diagnostics),
    }
    return meta, x, torch.tensor(truth), nominal, horizontal, torch.stack(local)


def scenarios(nominal, horizontal, local, truth):
    """Each pair includes an unchanged control and a restored model."""
    idx = torch.stack([torch.zeros_like(truth), truth + 1], 1)
    rows = torch.arange(len(truth))[:, None]
    base, wind = nominal[rows, idx], horizontal[rows, idx]
    rng = torch.Generator().manual_seed(220341)
    noise = torch.randn(base.shape, generator=rng, dtype=base.dtype) * SIGMA
    return {
        "same": base + noise,
        "uniform": 1.02 * base + noise,
        "split": 1.10 * wind + 0.95 * (base - wind) + noise,
        "localized": local + noise,
    }


def evaluate(check):
    report, x, truth, nominal, horizontal, local = dataset()
    selection = json.loads(Path("sensor-selection.json").read_text())
    choice = selection["selected"]
    prior = selection["prior"]
    nets = networks(prior)
    report.update(
        noise_mm=SIGMA, cutoff=selection["cutoff"], selected=choice, prior=prior
    )
    for scenario, observations in scenarios(nominal, horizontal, local, truth).items():
        results = {}
        for method in METHODS:
            control, delta = residual(
                observations, nominal[:, :1], method, horizontal[:, :1]
            ).unbind(1)
            ranks = rankings(x, delta.float(), nets, prior)
            order = combine(ranks, choice["model"], choice["prior_weight"])
            errors = residual(
                observations[:, 1:2], nominal[:, 1:], method, horizontal[:, 1:]
            )
            distances = errors.square().sum(-1).masked_fill(~x["valid"], torch.inf)
            verdict = hits(order, truth, distances)
            if method == "fixed":
                fixed = verdict["verified"]
            results[method] = {
                **{k: int(v.sum()) for k, v in verdict.items()},
                **screened(
                    order, truth, distances, delta, control, SIGMA * selection["cutoff"]
                ),
                "all_candidates_first": int((distances.argmin(1) == truth).sum()),
                "verified_minus_fixed": paired(verdict["verified"], fixed),
            }
            print(scenario, method, results[method], flush=True)
        report[scenario] = results
    write(Path("load-metrics.json"), report, check)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    evaluate(parser.parse_args().check)
