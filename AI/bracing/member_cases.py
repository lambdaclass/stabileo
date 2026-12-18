"""Read versioned, paired experiments without exposing targets to inference."""

import json
from collections import Counter
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from member_data import COHORTS, example, shards
from member_grid import Grid


@dataclass
class Observation:
    model: dict
    grid: Grid
    motion: np.ndarray


@dataclass
class Reference:
    seed: int
    removed: int
    work: np.ndarray
    future: np.ndarray
    warnings: list

    @property
    def effect(self):
        """Fractional decrease in load-weighted displacement for each add-back."""
        return np.maximum(0, 1 - self.work[1:] / self.work[0])


def read_case(row, motion, group):
    seed = row["seed"]
    model, slots, index, _ = example(seed, group)
    grid = Grid(model)
    work = np.asarray(row["work"])
    count = len(slots) + 1
    if not (
        index == row["index"]
        and slots == grid.missing
        and len(work) == count
        and len(row["warnings"]) == count
        and motion.shape == (count, len(model["nodes"]), 3)
    ):
        raise ValueError(f"Misaligned labels or responses on frame {seed}")
    if not (
        np.isfinite(motion).all()
        and np.isfinite(work).all()
        and work.min() > 0
        and np.all(work[1:] <= work[0] * (1 + 1e-8))
    ):
        raise ValueError(f"Bad reference data on frame {seed}")
    # Recompute every F^T u. The archive stores motion as float32, work as float64.
    forces = np.zeros(motion.shape[1:])
    for item in model["loads"]:
        d = item["data"]
        forces[d["nodeId"] - 1] += [d[k] for k in ("fx", "fy", "fz")]
    if not np.allclose((forces * motion).sum((1, 2)), work, rtol=2e-6, atol=1e-9):
        raise ValueError(f"Inconsistent motion and loads on frame {seed}")
    observed = Observation(model, grid, motion[0].copy())
    reference = Reference(seed, index, work, motion[1:], row["warnings"])
    return observed, reference


def records(group):
    manifest = json.loads(Path(group + ".json").read_text())
    count = total = excluded_solves = 0
    excluded = {}
    warnings = Counter()
    for path, ids in shards(group):
        with np.load(path, allow_pickle=False) as saved:
            if str(saved["version"]) != manifest["version"]:
                raise ValueError(f"Wrong data version in {path}")
            for seed, row in zip(ids, json.loads(str(saved["meta"])), strict=True):
                if row["seed"] != seed:
                    raise ValueError(f"Unexpected seed in {path}")
                if "excluded" in row:
                    excluded[str(seed)] = row["excluded"]
                    excluded_solves += row["solves"]
                    continue
                for flags in row["warnings"]:
                    warnings.update(flags)
                    total += 1
                count += 1
                yield read_case(row, saved[str(seed)], group)
    if not (
        count + len(excluded) == len(COHORTS[group])
        and manifest["n"] == count
        and total == manifest["solves"]
        and excluded_solves == manifest["excluded_solves"]
        and excluded == manifest["excluded"]
        and dict(warnings) == manifest["warnings"]
    ):
        raise ValueError(f"Manifest mismatch for {group}")
