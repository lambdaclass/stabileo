"""Sparse synthetic measurements on the same member-review cohorts."""

import argparse
import json
from pathlib import Path

import numpy as np
import torch
from member_cases import records
from member_data import COHORTS
from member_model import INPUTS, dataset

# All coordinates, sensor positions and measurements use global X, Y, Z order.
SITES = ("SW", "SE", "NW", "NE")
READINGS = 3 * len(SITES)


def roof_indices(grid):
    nx, ny, nz = grid.shape
    keys = [grid.ids[x, y, nz] for y in (0, ny) for x in (0, nx)]
    index = {key: i for i, key in enumerate(sorted(grid.node_ids))}
    return keys, np.array([index[k] for k in keys])


def sensor_context(obs):
    """Return the baseline sensor response and extra geometry for each candidate."""
    grid = obs.grid
    _, sites = roof_indices(grid)
    roof = obs.motion[sites].reshape(-1) * 1000
    extent = np.array([ax[-1] - ax[0] for ax in grid.axes])
    features = []
    for slot in grid.missing:
        center = []
        for k, ax in enumerate(grid.axes):
            a, b = slot.ends
            center.append(((ax[a[k]] + ax[b[k]]) / 2 - ax[0]) / extent[k])
        features.append([*np.eye(3)[slot.axis], *center, *(extent / 20)])
    return roof.astype(np.float32), np.asarray(features, dtype=np.float32)


def pack(group):
    seeds, baseline, context, targets = [], [], [], []
    for obs, ref in records(group):
        base, geometry = sensor_context(obs)
        _, indices = roof_indices(obs.grid)
        future = ref.future[:, indices].reshape(len(ref.future), READINGS) * 1000
        seeds.append(ref.seed)
        baseline.append(base)
        context.append(geometry)
        targets.append(future - base)
    manifest = json.loads(Path(group + ".json").read_text())
    tmp = Path(group + "-roof.tmp")
    with tmp.open("wb") as file:
        np.savez(
            file,
            version=manifest["version"],
            seed=seeds,
            baseline=baseline,
            context=np.concatenate(context),
            changes=np.concatenate(targets),
        )
    tmp.replace(group + "-roof.npz")
    print(group, len(seeds), "roofs", flush=True)


def data(group):
    """Keep the candidate library separate from the observation features."""
    rows = dataset(group)
    observed = {k: rows[k] for k in (*INPUTS, "valid")}
    valid = rows["valid"]
    manifest = json.loads(Path(group + ".json").read_text())
    with np.load(group + "-roof.npz", allow_pickle=False) as f:
        if str(f["version"]) != manifest["version"] or not np.array_equal(
            f["seed"], rows["seed"].numpy()
        ):
            raise ValueError("Unmatched roof and member archives")
        observed["baseline"] = torch.from_numpy(f["baseline"])
        for key in ("context", "changes"):
            source = torch.from_numpy(f[key])
            padded = source.new_zeros(*valid.shape, source.size(-1))
            padded[valid] = source
            if key == "context":
                observed["position"] = padded
            else:
                library = padded
    return observed, library, rows["removed"], rows["seed"]


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("group", choices=COHORTS)
    args = parser.parse_args()
    pack(args.group)
