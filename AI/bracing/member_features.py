"""Encode each candidate from the observed structure and its single linear solve."""

import argparse
import json
from collections import Counter
from pathlib import Path

import numpy as np
from member_cases import records
from member_data import COHORTS

# The first coordinate follows the member. Both beam orientations use the same
# local axes. For columns the other axes are the two plan directions.
BASIS = ((0, 1, 2), (1, 0, 2), (2, 0, 1))
DIRECTIONS = tuple((axis, sign) for axis in range(3) for sign in (-1, 1))
STATIC = 18
CHANNELS = 3


def describe(obs):
    """Return observed features and a transform for future training targets only.

    An endpoint and its six axis-aligned neighbors form a local star. Every
    potential direction has a slot, including missing and out-of-grid edges.
    Neither indices nor absolute element IDs become features.
    """
    grid = obs.grid
    slots = grid.missing
    n = len(slots)
    if not n:
        raise ValueError("No missing frame edges")
    axes = np.asarray([BASIS[s.axis] for s in slots])
    ids = {key: i for i, key in enumerate(sorted(grid.node_ids))}
    positions = np.empty((len(ids), 3))
    for key, ijk in grid.coords.items():
        positions[ids[key]] = [v[i] for v, i in zip(grid.axes, ijk, strict=True)]
    forces = np.zeros_like(positions)
    for item in obs.model["loads"]:
        if item["type"] != "nodal":
            raise ValueError("Only nodal loads are supported")
        load = item["data"]
        forces[ids[load["nodeId"]]] += [load[k] for k in ("fx", "fy", "fz")]
    degree = Counter(p for pair in grid.braces for p in pair)
    present = {tuple(sorted(s.ends)) for s in grid.present}
    # Each star is directed out from the candidate endpoint. In the partner
    # direction the slot exists but its presence bit is zero.
    centers = np.empty((n, 2), dtype=int)
    edges = np.zeros((n, 2, 6, CHANNELS), dtype=np.float32)
    neighbors = np.empty((n, 2, 6), dtype=int)
    context = np.empty((n, STATIC), dtype=np.float32)
    for i, s in enumerate(slots):
        for j, p in enumerate(s.ends):
            center = centers[i, j] = ids[grid.ids[p]]
            for k, (local, sign) in enumerate(DIRECTIONS):
                axis = axes[i, local]
                other = list(p)
                other[axis] += sign
                other = tuple(other)
                neighbors[i, j, k] = center
                if other not in grid.ids or (p[2] == other[2] == 0):
                    continue
                neighbor = neighbors[i, j, k] = ids[grid.ids[other]]
                length = abs(positions[neighbor, axis] - positions[center, axis])
                edges[i, j, k] = [1, tuple(sorted((p, other))) in present, length / 6]
        levels = grid.shape[2]
        first = 2 if s.axis == 2 else 1
        others = [
            s.at(z) in grid.present for z in range(first, levels + 1) if z != s.story
        ]
        nearby = [
            s.at(z) in grid.present
            for z in (s.story - 1, s.story + 1)
            if first <= z <= levels
        ]
        a, b = centers[i]
        context[i] = [
            s.axis == 2,
            s.story / levels,
            len(others),
            np.mean(others),
            np.mean(nearby),
            s.story == levels,
            s.story == first,
            degree[s.ends[0]],
            degree[s.ends[1]],
            np.linalg.norm(positions[a] - positions[b]) / 6,
            *np.arcsinh(forces[a, axes[i]]),
            *np.arcsinh(forces[b, axes[i]]),
            s.x / grid.shape[0],
            s.y / grid.shape[1],
        ]

    def local_motion(u):
        # A single observed solution is broadcast across the candidates. During
        # training only, row i of the future tensor is the solve for adding i.
        if u.shape == positions.shape:
            u = np.broadcast_to(u, (n, *positions.shape))
        if u.shape != (n, *positions.shape):
            raise ValueError("Wrong displacement shape")
        ends = u[np.arange(n)[:, None], centers]
        relative = u[np.arange(n)[:, None, None], neighbors] - ends[:, :, None, :]
        # Scale each displacement in mm and preserve signs and small changes.
        values = np.concatenate([ends[:, :, None, :], relative], axis=2)
        return np.arcsinh(
            1000 * np.take_along_axis(values, axes[:, None, None, :], axis=-1)
        ).astype(np.float32)

    motion = local_motion(obs.motion)
    # An inexpensive translational proxy. The missing member's rotation and
    # redistribution of forces are unknown from this local measurement.
    diff = obs.motion[centers[:, 1]] - obs.motion[centers[:, 0]]
    local = np.take_along_axis(diff, axes, axis=1)
    length = context[:, 9] * 6
    # Approximate using the median A and I of existing members of each kind.
    sections = {v["id"]: v for v in obs.model["sections"].values()}
    groups = {
        col: [
            sections[e["sectionId"]]
            for s, e in grid.present.items()
            if (s.axis == 2) == col
        ]
        for col in (False, True)
    }
    if not all(groups.values()):
        raise ValueError("Need at least one beam and one column")
    properties = np.array(
        [
            [np.median([v[k] for v in groups[col]]) for k in ("a", "iy")]
            for col in (False, True)
        ]
    )
    area, inertia = properties[context[:, 0].astype(int)].T
    axial = area / length * local[:, 0] ** 2
    bending = 12 * inertia / length**3 * (local[:, 1:] ** 2).sum(1)
    proxies = np.stack([np.linalg.norm(local, axis=1), axial + bending], 1)
    material = np.column_stack((area * 100, inertia * 1e4)).astype(np.float32)
    inputs = {
        "context": np.column_stack((context, material)),
        "edges": edges,
        "motion": motion,
        "proxies": proxies.astype(np.float32),
    }
    return inputs, local_motion


def features(obs, ref):
    inputs, encode = describe(obs)
    return {
        **inputs,
        "future": encode(ref.future),
        "effect": ref.effect,
        "seed": ref.seed,
        "removed": ref.removed,
        "count": len(ref.effect),
    }


def pack(group):
    """Compact arrays speed up repeated training with different objectives."""
    rows = []
    for obs, ref in records(group):
        rows.append(features(obs, ref))
        if len(rows) % 512 == 0:
            print(group, len(rows), "graphs", flush=True)
    packed = {}
    for name in rows[0]:
        join = np.asarray if name in ("seed", "removed", "count") else np.concatenate
        packed[name] = join([r[name] for r in rows])
        if not np.isfinite(packed[name]).all():
            raise ValueError(f"Non-finite {name}")
    packed["version"] = json.loads(Path(group + ".json").read_text())["version"]
    tmp = Path(group + "-features.tmp")
    with tmp.open("wb") as f:
        np.savez(f, **packed)
    tmp.replace(group + "-features.npz")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("group", choices=COHORTS)
    pack(parser.parse_args().group)
