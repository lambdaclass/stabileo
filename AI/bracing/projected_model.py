"""Train on the changes that survive a two-factor nuisance load fit."""

import json
from pathlib import Path

import numpy as np
import torch
from load_basis import basis_version
from load_fit import residual
from sensor_data import READINGS, data
from sensor_model import train


def noise_projector(baseline, horizontal):
    """Orthogonal complement of the observed horizontal and vertical responses."""
    modes = torch.stack((horizontal, baseline - horizontal), -1).double()
    return (
        torch.eye(READINGS, dtype=modes.dtype)
        - modes @ torch.linalg.pinv(modes, rtol=1e-6)
    ).float()


def training_data(group):
    x, library, truth, seeds = data(group)
    manifest = json.loads(Path(group + ".json").read_text())
    with np.load(group + "-horizontal.npz", allow_pickle=False) as saved:
        if str(saved["version"]) != basis_version(
            manifest["version"]
        ) or not np.array_equal(seeds.numpy(), saved["seed"]):
            raise ValueError("Unmatched load basis archive")
        x["horizontal"] = torch.from_numpy(saved["horizontal"]).float()
    return x, library, truth, seeds


def targets(x, library):
    base = x["baseline"][:, None]
    h = x["horizontal"][:, None]
    # Changes are the training targets. The only new model input is the
    # observed horizontal response, available before ranking any edits.
    return residual(base + library, base, "separate", h)


if __name__ == "__main__":
    x, library, _, _ = training_data("train")
    x["projector"] = noise_projector(x["baseline"], x["horizontal"])
    train(x, targets(x, library), "projected")
