"""Two parallel paths of three successive edits, with FEM feedback after each round."""

import json
from pathlib import Path

import torch
from pairs_generate import prepare
from plan_data import simulate
from plan_train import Policy, as_tensors, features


def load(mode, seed=0):
    model = Policy()
    model.load_state_dict(torch.load(f"{mode}{seed}.pt", weights_only=True))
    return model.eval()


@torch.no_grad()
def plan(row, policy, solve=simulate):
    """solve receives exactly two distinct new layouts per step, never the training labels."""
    public = {key: row[key] for key in ("model", "base", "stacks")}
    paths = [[]]
    for step in range(3):
        layouts = [tuple(p[-1]["layout"]) if p else () for p in paths]
        responses = [p[-1]["result"] if p else public["base"] for p in paths]
        inputs = as_tensors(
            features(public, s, r) for s, r in zip(layouts, responses, strict=True)
        )
        if policy is None:
            scores = inputs[4][:, :, 0].masked_fill(inputs[5].bool(), -torch.inf)
        else:
            scores, _ = policy(*inputs)
        order = scores.argsort(descending=True, stable=True).tolist()
        proposals = []
        next_paths = []
        # Keep two different first choices. Extend each path once, skipping duplicates.
        for branch in range(2):
            parent = branch if step else 0
            for a in order[parent]:
                if a in layouts[parent]:
                    continue
                child = tuple(sorted((*layouts[parent], a)))
                if child not in proposals:
                    proposals.append(child)
                    next_paths.append([*paths[parent], {"layout": child, "add": a}])
                    break
        assert len(proposals) == 2
        for path, result in zip(next_paths, solve(public, proposals), strict=True):
            path[-1]["result"] = result
        paths = next_paths
    winner = min(range(2), key=lambda i: paths[i][-1]["result"]["drift"])
    return {"paths": paths, "winner": winner}


if __name__ == "__main__":
    row = prepare(1200)
    report = plan(row, load("jepa"))
    for i, path in enumerate(report["paths"]):
        print("Path", i + 1)
        for p in path:
            print(
                "Add",
                "ABCDEF"[p["add"]],
                f"{p['result']['drift']:.6%}",
                p["result"]["warnings"],
            )
    print("Lowest final drift on path", report["winner"] + 1)
    Path("live.json").write_text(
        json.dumps({**row, **report, "split": "live"}, allow_nan=False)
    )
