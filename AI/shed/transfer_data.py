"""Matched planar truss families for the four-factor transfer study."""

import itertools
import random

import numpy as np
from graph_cases import web_edges
from learning_data import group, planar_cases, write_dataset

TRAIN = 192
FAMILIES = 96
# Panel count, web orientation, roller position, load pattern.
CELLS = tuple("".join(bits) for bits in itertools.product("01", repeat=4))


def brief(index, cell=None):
    training = cell is None
    rng = random.Random(f"transfer-v1/{'train' if training else 'held'}/{index}")
    panels, web, support, load = map(int, cell or "0000")
    n = 8 + 2 * (index % 2) + 4 * panels
    return {
        "span": rng.uniform(24, 32),
        "depth": rng.uniform(3, 5),
        "lift": rng.uniform(0, 1.25),
        "gravity": rng.uniform(5, 11),
        "uplift": rng.uniform(7, 14),
        "panels": n,
        "web_direction": "U" if web else "D",
        "roller": n - support,
        "load_pattern": "patch" if load else "uniform",
    }


def geometry(b):
    n = b["panels"]
    t = np.arange(n + 1) / n
    lower = b["lift"] * np.clip(4 - 10 * abs(t - 0.5), 0, 1)
    upper = b["depth"] + 1.2 * (1 - 2 * abs(t - 0.5))
    points = np.c_[np.tile(t * b["span"], 2), np.r_[lower, upper]]
    # Tributary nodal loads. Redistribute 40% of gravity to the ridge and
    # mirror the suction zone without changing either imposed resultant.
    weights = np.ones(n + 1)
    weights[[0, -1]] = 0.5
    gravity = -weights * b["gravity"] * b["span"] / n
    uplift = (
        weights
        * np.where(t < 0.5, 1, np.where(t == 0.5, 0.7, 0.4))
        * b["uplift"]
        * b["span"]
        / n
    )
    if b["load_pattern"] == "patch":
        gravity *= 0.6
        gravity[n // 2] -= 0.4 * b["gravity"] * b["span"]
        uplift = uplift[::-1]
    return points, np.c_[np.zeros((2, n + 1)), np.stack([gravity, uplift])]


def patterns(b):
    end = b["panels"] // 2 - 1
    for crosses in ((), (0,), (end,), (0, end), (1, end - 1)):
        web = "".join(
            "X" if i in crosses else b["web_direction"] for i in range(end + 1)
        )
        edges, groups = web_edges(web)
        yield web, np.asarray(edges), np.asarray(groups)


def sample(index, cell=None):
    b = brief(index, cell)
    control = b["web_direction"] * (b["panels"] // 2) + "-0"
    examples = planar_cases(*geometry(b), b["roller"], patterns(b))
    return group(f"{cell or 'train'}-{index:03}", b, "planar", control, examples)


def generate(root):
    root.mkdir(parents=True)
    counts = {"train": TRAIN, **dict.fromkeys(CELLS, FAMILIES)}
    samples = (
        (split, sample(i, None if split == "train" else split))
        for split, count in counts.items()
        for i in range(count)
    )
    return write_dataset(root, samples=samples, expected=counts)
