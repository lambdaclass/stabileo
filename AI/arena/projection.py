"""Forecast joint overload from two isolated effects on shared active constraints."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor

import numpy as np

from .audit import reverse
from .mechanics import AREA, capacity, evaluate
from .packing_game import Board, Edit, fixture
from .packing_search import ROOT
from .robust import design


def forecast(forces, motion, sizes, lengths, edges):
    """Keep the controlling force and motion measurements of each single response."""
    u = np.stack(motion)
    axial = np.stack(forces)
    k = np.stack(sizes)
    a, b = edges.T + 1

    # Particular components where any known design had its largest response.
    def effects(arr):
        index = np.unique(np.abs(arr).reshape(len(arr), -1).argmax(1))
        values = arr.reshape(len(arr), -1)[:, index]
        return np.abs(values[a] + values[b] - values[0]).max(1)

    sigma = 160000 * AREA[k]
    comp = np.minimum(capacity(lengths, k), sigma)
    ratios = np.maximum(-axial / comp[:, None, :], axial / sigma[:, None, :])
    index = np.unique(ratios.reshape(len(k), -1).argmax(1))
    member = index % len(lengths)
    projected = axial.reshape(len(k), -1)[:, index]
    f = projected[a] + projected[b] - projected[0]
    # The two changed member groups are disjoint, so the new capacity
    # at each measurement is exactly one of the known component capacities.
    strength = comp[a] + comp[b] - comp[0]
    stress = sigma[a] + sigma[b] - sigma[0]
    ratio = np.maximum(-f / strength[:, member], f / stress[:, member]).max(1)
    return np.column_stack([ratio, effects(u)])


def features(pair, base, edits, edges):
    board = Board(pair)
    choices = [base, *[board.apply(base, a) for a in edits]]
    forces = []
    motion = []
    for x in choices:
        result = pair.evaluate(x)
        forces.append(result.axial)
        motion.append(result.u[:, :, 1:] * 1000 / pair.b.travel_mm)
    estimates = [forecast(forces, motion, choices, pair.lengths, edges)]
    del forces, motion
    for flip in (False, True):
        memo = {}
        states = []
        tubes = []
        for x in choices:
            key = x[: pair.chord_count].tobytes()
            if key not in memo:
                d = design(pair, x)
                if flip:
                    d = reverse(pair.b, d)
                memo[key] = (evaluate(pair.b, d), np.array(d.bars)[:, 2])
            state, k = memo[key]
            states.append(state)
            tubes.append(k)
        estimates.append(
            forecast(
                [s.axial for s in states],
                [s.disp[:, 1::2] * 1000 / pair.b.travel_mm for s in states],
                tubes,
                states[0].lengths,
                edges,
            )
        )
    return np.column_stack(estimates).astype(np.float32)


def prepare(job):
    split, seed = job
    pair, _, keep = fixture(seed, split)
    with np.load(ROOT / split / f"{seed}.npz", allow_pickle=False) as data:
        np.testing.assert_array_equal(keep, data["keep"])
        base = data["x"]
        edges = data["pairs"][:, :2].astype(int)
        edits = [Edit(int(k), int(t)) for k, t in data["actions"]]
    x = features(pair, base, edits, edges)
    if not np.isfinite(x).all():
        raise ValueError("Invalid projection")
    np.save(ROOT / "projection" / f"{seed}.npy", x, allow_pickle=False)
    return seed


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--workers", type=int, default=2)
    p.add_argument("--splits", nargs="+", default=["train", "validation", "test"])
    args = p.parse_args()
    (ROOT / "projection").mkdir(exist_ok=True)
    with ProcessPoolExecutor(args.workers) as pool:
        for split in args.splits:
            manifest = json.loads((ROOT / f"{split}.json").read_text())
            jobs = [(split, r["seed"]) for r in manifest if "unresolved" not in r]
            for i, seed in enumerate(pool.map(prepare, jobs), 1):
                if i % 64 == 0:
                    print(split, i, flush=True)
