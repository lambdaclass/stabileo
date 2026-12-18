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
    grid = obs.grid
    slots = grid.missing
    inputs = {k: torch.from_numpy(v)[None] for k, v in describe(obs)[0].items()}
    outputs = {name: (v, v) for name, v in rules(inputs).items()}
    for name, models in nets.items():
        outputs[name] = predict(models, inputs)
    order = tie_order(inputs["context"][0])
    ranks = {
        k: [rank(score[0].numpy(), order)[:3].tolist() for score in v]
        for k, v in outputs.items()
    }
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
        "ranks": ranks,
    }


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
    payload = json.dumps(
        {"frames": frames, "selected": selected}, separators=(",", ":"), allow_nan=False
    )
    template = (DEMO / "members.html").read_text()
    script = (DEMO / "members.js").read_text()
    Path("demo.html").write_text(
        template.replace("/*MEMBERS_JS*/", script).replace(
            "MEMBER_DATA", payload.replace("<", r"\u003c")
        )
    )


if __name__ == "__main__":
    build()
