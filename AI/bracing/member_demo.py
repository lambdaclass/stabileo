"""Bundle fixed, held-out member reviews and Rust responses into one offline file."""

import json
from itertools import islice
from pathlib import Path

import numpy as np
import torch
from member_cases import records
from member_eval import METHODS, rank, rules, tie_order
from member_features import describe
from member_model import MODES, load, predict

DEMO = Path(__file__).resolve().parents[1] / "demo"


def scene(group, obs, ref, nets):
    inputs = {k: torch.from_numpy(v)[None] for k, v in describe(obs)[0].items()}
    outputs = {name: (v, v) for name, v in rules(inputs).items()}
    for name, models in nets.items():
        outputs[name] = predict(models, inputs)
    order = tie_order(inputs["context"][0])
    ranks = {
        k: [rank(score[0].numpy(), order)[:3].tolist() for score in v]
        for k, v in outputs.items()
    }
    return {**geometry(group, obs, ref), "ranks": ranks}


def geometry(group, obs, ref):
    grid = obs.grid
    slots = grid.missing
    nodes = {k: [p[axis] for axis in "xyz"] for k, p in obs.model["nodes"].items()}
    return {
        "id": ref.seed,
        "group": group,
        "nodes": nodes,
        "members": [[*grid.endpoints(s), s.story] for s in grid.present],
        "braces": [[grid.ids[a], grid.ids[b], max(a[2], b[2])] for a, b in grid.braces],
        "gaps": [
            {
                "ends": grid.endpoints(s),
                "story": s.story,
                "kind": s.kind,
                "axis": "XYZ"[s.axis],
                "effect": float(effect),
            }
            for s, effect in zip(slots, ref.effect, strict=True)
        ],
        "removed": ref.removed,
        "maximum": int(np.argmax(ref.effect)),
    }


def bundle(name, output, data):
    payload = json.dumps(data, separators=(",", ":"), allow_nan=False)
    template = (DEMO / (name + ".html")).read_text()
    script = (
        (DEMO / "member_draw.js").read_text()
        + "\n"
        + (DEMO / (name + ".js")).read_text()
    )
    css = (DEMO / "member_review.css").read_text()
    Path(output).write_text(
        template.replace("/*MEMBER_CSS*/", css)
        .replace("/*MEMBERS_JS*/", script)
        .replace("MEMBER_DATA", payload.replace("<", r"\u003c"))
    )


def build():
    selection = json.loads(Path("selection.json").read_text())
    selected = [selection[key] for key in ("omission", "effect")]
    nets = {name: load(name) for name in MODES}
    frames = []
    for group in ("regular", "irregular"):
        for obs, ref in islice(records(group), 12):
            if not frames:
                Path("example.json").write_text(json.dumps(obs.model, allow_nan=False))
            frames.append(scene(group, obs, ref, nets))
    if len(frames) != 24 or not all(
        set(row["ranks"]) == set(METHODS) for row in frames
    ):
        raise ValueError("Incomplete demo")
    bundle("members", "demo.html", {"frames": frames, "selected": selected})


if __name__ == "__main__":
    build()
