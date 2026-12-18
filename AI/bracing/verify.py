"""Replay every test prediction with all candidate responses removed."""

import json
from pathlib import Path

import numpy as np
import torch
from train import Ranker, inputs, metrics

rows = [json.loads(line) for line in Path("frames.jsonl").read_text().splitlines()]
train, test = [[r for r in rows if r["split"] == s] for s in ["train", "test"]]
assert len(train) == 240 and len(test) == 64
assert {tuple(r["layout"][:2]) for r in train} == {(1, 1), (1, 2), (2, 1)}
assert {tuple(r["layout"][:2]) for r in test} == {(2, 2)}
assert len({r["seed"] for r in rows}) == len(rows)
ratios = torch.tensor([[o["drift"] / r["drift"] for o in r["options"]] for r in test])
assert torch.isfinite(ratios).all() and (ratios > 0).all()
for r in test:
    r["options"] = [{"braces": op["braces"]} for op in r["options"]]
cases = [inputs(r, op) for r in test for op in r["options"]]
context = [
    torch.tensor(np.stack(v), dtype=torch.float32) for v in zip(*(c[0] for c in cases))
]
motion = torch.tensor([c[1] for c in cases], dtype=torch.float32).view(-1, 4)
expected = json.loads(Path("metrics.json").read_text())
assert metrics(motion, ratios) == expected["motion"]
for variant in ["gnn", "jepa"]:
    for seed in range(3):
        net = Ranker(context[0].size(-1))
        net.load_state_dict(torch.load(f"{variant}-{seed}.pt", weights_only=True))
        with torch.no_grad():
            scores, _ = net.eval()(*context)
        assert metrics(scores, ratios) == expected[variant][seed]
print(
    "Distinct layouts, finite targets, heuristic and six checkpoint results verified."
)
