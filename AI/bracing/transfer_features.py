"""Tokenize the four corners and available candidate stacks of a transfer frame."""

import argparse
import json

import numpy as np
from transfer_data import DATASETS, ROOT, digest, path, rows

# The first four tokens are corner column lines. Each of the remaining tokens
# represents a potential brace stack through the height of the building.
CORNERS = 4
STACKS = 6
STORIES = 4
INPUTS = ("geometry", "edges", "before", "actions", "local")
FIELDS = {"geometry": 20, "edges": 7, "before": 8, "actions": 6, "local": 12}


def layout(row):
    model = row["model"]
    nodes = sorted(model["nodes"].values(), key=lambda n: n["id"])
    xyz = np.array([[n[k] for k in "xyz"] for n in nodes])
    nx, ny, nz = row["layout"]
    stride = (nx + 1) * (ny + 1)
    if (
        [v["id"] for v in nodes] != list(range(1, len(nodes) + 1))
        or len(nodes) != stride * (nz + 1)
        or not 2 <= nz <= STORIES
    ):
        raise ValueError("Expected a generated regular frame")
    plan = xyz[:stride, :2]
    extent = plan.max(0)
    h = xyz[stride, 2]
    bay = extent[0] / nx
    if not np.allclose(xyz[:, :2], np.tile(plan, (nz + 1, 1))) or not np.allclose(
        xyz[:, 2], np.repeat(np.arange(nz + 1) * h, stride)
    ):
        raise ValueError("Expected aligned stories")
    # Endpoints of each stack at ground level. The two first diagonals
    # start at opposite columns. Corners repeat their single column.
    ends = np.array([[stack[0][0] - 1, stack[1][0] - 1] for stack in row["stacks"]])
    if (
        ends.shape not in ((STACKS, 2), (8, 2), (12, 2))
        or ends.min() < 0
        or ends.max() >= stride
    ):
        raise ValueError("Bad stack endpoints")
    corner = np.array([0, ny, nx * (ny + 1), stride - 1])
    lines = np.vstack([np.repeat(corner[:, None], 2, axis=1), ends])
    scale = row["base"]["drift"] * h
    if not np.isfinite(scale) or scale <= 0:
        raise ValueError("Expected positive initial drift")
    raw = np.asarray(row["base"]["u"]).reshape(nz + 1, stride, 3)
    top = raw[-1, :, :2].mean(0)
    # Apply the same canonical rotation/reflection to geometry and motion,
    # using ONLY the original solution, including when encoding later states.
    order = np.argsort(-abs(top), kind="stable")
    signs = np.where(top[order] < 0, -1, 1)

    def motion(u):
        u = np.asarray(u).reshape(-1, nz + 1, stride, 3)
        delta = np.diff(u[..., :2], axis=1) / scale
        by_line = delta[:, :, lines].mean(axis=3)[:, :, :, order] * signs
        padded = np.pad(by_line, ((0, 0), (0, STORIES - nz), (0, 0), (0, 0)))
        return padded.transpose(0, 2, 1, 3).reshape(len(u), len(lines), -1)

    points = (2 * plan / extent - 1)[:, order] * signs
    pos = points[lines].mean(axis=1)
    axis = (abs(np.diff(points[lines], axis=1)[:, 0]) > 0).astype(float)
    weak = np.array(
        [
            e["nodeI"] - 1
            for e in model["elements"].values()
            if e["sectionId"] == 4 and e["nodeI"] <= stride
        ]
    )
    if weak.shape != (1,):
        raise ValueError("Expected one weakened column")
    sections = {s["id"]: s for s in model["sections"].values()}
    col, beam, brace, reduced = [sections[i] for i in (1, 2, 3, 4)]
    ratio = (
        2
        * brace["a"]
        * bay**2
        / (bay**2 + h**2) ** 1.5
        * h**3
        / (12 * col["iy"] * stride)
    )
    context = [
        *np.log(extent[order] / h),
        h / bay,
        np.log(ratio),
        np.log(beam["iy"] * h / (col["iy"] * bay)),
        np.log(col["iy"] * 1e4),
        reduced["iy"] / col["iy"],
        *points[weak[0]],
        *(np.arange(STORIES) < nz),
        np.log(bay / 5),
    ]
    geom = np.column_stack(
        (
            pos,
            axis,
            axis.sum(1),
            (lines == weak[0]).any(1),
            np.broadcast_to(context, (len(lines), len(context))),
        )
    )
    shared = (lines[:, None, :, None] == lines[None, :, None, :]).any(axis=(2, 3))
    delta = pos[:, None] - pos[None]
    edges = np.concatenate(
        (
            delta,
            abs(delta),
            shared[..., None],
            (axis @ axis.T)[..., None],
            np.eye(len(lines))[..., None],
        ),
        axis=2,
    )
    return geom, edges, motion


def public(row):
    """No edited displacements or drift labels are required here."""
    geometry, edges, motion = layout(row)
    count = len(row["stacks"])
    actions = np.zeros((len(row["actions"]), count))
    for i, edit in enumerate(row["actions"]):
        if (
            len(edit) != len(set(edit))
            or not edit
            or min(edit) < 0
            or max(edit) >= count
        ):
            raise ValueError("Invalid edit")
        actions[i, list(edit)] = 1
    # Axis-specific distances and incidences for selected stacks relative to
    # each corner. Summation makes the edit invariant to its member order.
    axis = geometry[CORNERS:, 2:4]
    rel = edges[:CORNERS, CORNERS:]
    local = np.concatenate((np.ones_like(rel[..., :1]), rel[..., :5]), -1)
    effects = np.einsum("as,sd,csf->acdf", actions, axis, local).reshape(
        len(actions), CORNERS, -1
    )
    return {
        "geometry": geometry,
        "edges": edges,
        "before": motion(row["base"]["u"])[0],
        "actions": actions,
        "local": effects,
    }


def sample(row, pretrain):
    inputs = public(
        {k: row[k] for k in ("layout", "model", "stacks", "base", "actions")}
    )
    if pretrain:
        _, _, motion = layout(row)
        inputs["after"] = motion([s["u"] for s in row["results"]])
    else:
        drift = np.array([s["drift"] for s in row["results"]])
        if not (drift > 0).all():
            raise ValueError("Invalid edited drift")
        inputs["ratio"] = drift / row["base"]["drift"]
    return inputs


def convert(group):
    meta = json.loads(path(group).with_suffix(".json").read_text())
    if meta["data_sha256"] != digest(path(group)):
        raise ValueError("Dataset digest mismatch")
    data = [sample(r, group == "pretrain") for r in rows(group)]
    out = {
        k: np.stack([r[k] for r in data]).astype(
            np.float64 if k == "ratio" else np.float32
        )
        for k in data[0]
    }
    if not all(np.isfinite(v).all() for v in out.values()):
        raise ValueError("Non-finite benchmark data")
    for k, dim in FIELDS.items():
        if out[k].shape[-1] != dim:
            raise ValueError(k)
    dest = ROOT / f"{group}.npz"
    temp = dest.with_suffix(".tmp.npz")
    np.savez(temp, **out, source=meta["data_sha256"])
    temp.replace(dest)
    print(group, {k: x.shape for k, x in out.items()}, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("groups", nargs="+", choices=tuple(DATASETS))
    for name in parser.parse_args().groups:
        convert(name)
