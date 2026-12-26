"""Rank complete layouts using the unbraced solution, then check them with Rust."""

import argparse
import json
from pathlib import Path

import numpy as np
import torch
from corner_model import CornerRanker, inputs
from hybrid import BUDGET, ensemble
from layout_train import tensors
from pairs_generate import prepare
from plan_data import FINAL, simulate
from story_review import story_movements


def load(name):
    nets = []
    for seed in range(3):
        model = CornerRanker()
        model.load_state_dict(torch.load(f"{name}{seed}.pt", weights_only=True))
        nets.append(model.eval())
    return nets


@torch.no_grad()
def rank(row, nets, groups=1):
    before, geometry, action = inputs(row)[0]
    scores = ensemble(nets, tensors([(before, geometry, action)]))[0].numpy()
    order = np.argsort(-scores, kind="stable").tolist()
    # Counts of braces along the two near and two far facades from corner 0.
    representatives = {}
    for i in order:
        pattern = tuple(action[i, 0, :, :2].ravel())
        representatives.setdefault(pattern, i)
        if len(representatives) == groups:
            break
    return [FINAL[i] for i in dict.fromkeys([*representatives.values(), *order])]


def search(row, nets, *, diverse=False, solve=simulate):
    layouts = rank(row, nets, groups=3 if diverse else 1)[:BUDGET]
    answers = solve(row, layouts)
    checked = [
        {"layout": s, **answer} for s, answer in zip(layouts, answers, strict=True)
    ]
    if any(not 0 < r["drift"] < np.inf for r in checked):
        raise ValueError("Invalid solver response")
    winner = min(checked, key=lambda r: r["drift"])
    return {
        "evaluations": checked,
        "winner": winner["layout"],
        "drift": winner["drift"],
        "stories": story_movements(row["model"], winner),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--diverse", action="store_true")
    diverse = parser.parse_args().diverse
    selected = json.loads(Path("selection.json").read_text())["selected"]
    row = prepare(5000)
    result = search(row, load(selected), diverse=diverse)
    for check in result["evaluations"]:
        print(
            "".join("ABCDEF"[i] for i in check["layout"]),
            f"{check['drift']:.6%}",
            check["warnings"],
        )
    print("Lowest drift among six", "".join("ABCDEF"[i] for i in result["winner"]))
    Path("live-diverse.json" if diverse else "live.json").write_text(
        json.dumps(
            {**row, **result, "method": selected, "diverse": diverse, "split": "live"},
            allow_nan=False,
        )
    )
