"""Exhaustive paired X-bracing benchmark. All choices are made before solving."""

import itertools
import json
import math
import random
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from generate import check_response, invoke, sample, solve


def geometry(index, *, plan=None, stories=None, candidates=6):
    """Construct candidate stacks without requesting a Rust response."""
    seed = 50000 + index
    rng = random.Random(seed)
    split = "train" if index < 320 else "same" if index < 416 else "larger"
    nx, ny = (
        plan
        if plan is not None
        else rng.choice(
            [(3, 2), (2, 3)] if split == "larger" else [(1, 2), (2, 1), (2, 2)]
        )
    )
    model, ids, nz, _ = sample(seed, plan=(nx, ny), geometry_only=True, stories=stories)
    # One randomly chosen column line has a smaller idealized square section.
    factor = rng.uniform(0.65, 0.95)
    sec = model["sections"][1]
    model["sections"][4] = {
        "id": 4,
        **{
            k: sec[k] * factor ** (2 if k == "a" else 4) for k in ("a", "iy", "iz", "j")
        },
    }
    line = rng.randrange(nx + 1), rng.randrange(ny + 1)
    lower = {ids[*line, z] for z in range(nz)}
    elements = model["elements"]
    for e in elements.values():
        if e["sectionId"] == 1 and e["nodeI"] in lower:
            e["sectionId"] = 4
    stacks = []
    for x_axis in (True, False):
        for side in (0, ny if x_axis else nx):
            for k in range(nx if x_axis else ny):
                edges = []
                for z in range(nz):
                    for d in (0, 1):
                        a, b = k + d, k + 1 - d
                        i = ids[a, side, z] if x_axis else ids[side, a, z]
                        j = ids[b, side, z + 1] if x_axis else ids[side, b, z + 1]
                        edges.append([i, j])
                stacks.append(edges)
    selected = rng.sample(stacks, candidates)
    return {
        "id": index,
        "split": split,
        "layout": [nx, ny, nz],
        "model": model,
        "stacks": selected,
    }


def prepare(index, *, plan=None, stories=None, candidates=6):
    row = geometry(index, plan=plan, stories=stories, candidates=candidates)
    row["base"] = evaluate(row["model"])
    return row


def additions(model, braces):
    for t, (a, b) in enumerate(braces, len(model["elements"]) + 1):
        yield {
            "id": t,
            "type": "truss",
            "nodeI": a,
            "nodeJ": b,
            "materialId": 1,
            "sectionId": 3,
        }


def with_braces(model, braces):
    elements = model["elements"].copy()
    for member in additions(model, braces):
        elements[member["id"]] = member
    return {**model, "elements": elements}


def evaluate(model, braces=()):
    return summarize(model, *solve(with_braces(model, braces)))


def batch_evaluate(model, layouts):
    cases = [list(additions(model, braces)) for braces in layouts]
    results = invoke("--3d-batch", {"model": model, "additions": cases})
    if len(results) != len(cases):
        raise ValueError("Incomplete solver batch")
    return [summarize(model, *check_response(model, r)) for r in results]


def summarize(model, u, w):
    elements = model["elements"]
    h = min(p["z"] for p in model["nodes"].values() if p["z"] > 0)
    drift = max(
        math.dist(u[e["nodeI"] - 1][:2], u[e["nodeJ"] - 1][:2]) / h
        for e in elements.values()
        if e["sectionId"] in (1, 4)
    )
    return {
        "u": u,
        "warnings": [
            d["code"] if d.get("code") == "sparse_fill_ratio" else d["phase"] for d in w
        ],
        "drift": drift,
    }


def case(index):
    row = prepare(index)
    row["results"] = batch_evaluate(
        row["model"], (a + b for a, b in itertools.combinations(row["stacks"], 2))
    )
    return row


if __name__ == "__main__":
    path = Path("frames.tmp")
    with ThreadPoolExecutor(8) as pool, path.open("w") as f:
        for i, r in enumerate(pool.map(case, range(536))):
            print(json.dumps(r, allow_nan=False, separators=(",", ":")), file=f)
            if i % 50 == 0:
                print(i, flush=True)
    path.replace("frames.jsonl")
