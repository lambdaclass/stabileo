"""Six modified-frame solves. The same code drives replay and live inference."""

import argparse
import json
from pathlib import Path

import numpy as np
import torch
from layout_train import TRIPLES, Ranker, describe, tensors
from pairs_generate import prepare
from plan_data import FINAL, simulate
from plan_train import Policy, features
from planner import plan
from story_review import story_movements

BUDGET = 6
BASELINES = (
    "static_motion",
    "rolling_motion",
    "two_path:motion",
    "two_path:jepa",
    "direct:gnn",
    "direct:jepa",
)
# Freeze this menu before selection. Each hybrid keeps the best motion proposal.
CANDIDATES = (
    "two_path:hybrid",
    *[f"{kind}:{limit}" for kind in ("screen", "anchor") for limit in (10, 14, 18)],
)


def models(name, *, root=Path(".")):
    policy = name.startswith("two_path:")
    kind = "gnn" if name == "direct:gnn" else "jepa"
    if "motion" in name:
        return []
    if policy:
        root = root / "../planner"
    result = []
    for seed in range(3):
        net = Policy() if policy else Ranker()
        net.load_state_dict(torch.load(root / f"{kind}{seed}.pt", weights_only=True))
        result.append(net.eval())
    return result


def ensemble(nets, inputs):
    scores = torch.stack([net(*inputs)[0] for net in nets]).mean(0)
    if not torch.isfinite(scores).all():
        raise ValueError("Non-finite model score")
    return scores


def screened_policy(nets, hybrid):
    def score(*inputs):
        values = ensemble(nets, inputs)
        if hybrid:
            # One greedy physics branch. For the other, rerank the top three
            # remaining motions by predicted long-term value at each step.
            motion = inputs[4][:, :, 0].masked_fill(inputs[5].bool(), -torch.inf)
            choices = motion.argsort(descending=True, stable=True)[:, :3]
            candidates = torch.zeros_like(values, dtype=torch.bool).scatter_(
                1, choices, True
            )
            values = values.masked_fill(~candidates, -torch.inf)
            if len(values) == 1:
                values[0, choices[0, 0]] = torch.inf
            else:
                values[0] = motion[0]
        return values, None

    return score


@torch.no_grad()
def search(row, method, nets, solve=simulate):
    if method not in (*BASELINES, *CANDIDATES):
        raise ValueError(method)
    public = {k: row[k] for k in ("base", "model", "stacks")}
    visited = {}

    def check(_row, layouts):
        if len(visited) + len(layouts) > BUDGET or any(s in visited for s in layouts):
            raise ValueError("Search exceeded its solve budget or repeated a layout")
        results = solve(public, layouts)
        for layout, r in zip(layouts, results, strict=True):
            if layout in visited or not np.isfinite(r["drift"]) or r["drift"] <= 0:
                raise ValueError("Duplicate layout or invalid solver response")
            visited[layout] = r
        return results

    if method.startswith("two_path:"):
        policy = screened_policy(nets, method == "two_path:hybrid") if nets else None
        plan(public, policy, check)
    else:
        energy = features(public, (), public["base"])[4][:, 0]
        order = np.argsort(-energy[TRIPLES].sum(1), kind="stable").tolist()
        if method == "static_motion":
            indices = order[:BUDGET]
        else:
            anchors = []
            if method.startswith("anchor:") or method == "rolling_motion":
                # Lock in one physics-guided triple via two successive solves.
                placed = ()
                for _ in range(2):
                    addition = next(
                        int(i)
                        for i in np.argsort(-energy, kind="stable")
                        if i not in placed
                    )
                    placed = tuple(sorted((*placed, addition)))
                    response = check(public, [placed])[0]
                    energy = features(public, placed, response)[4][:, 0]
                third = next(
                    int(i)
                    for i in np.argsort(-energy, kind="stable")
                    if i not in placed
                )
                anchors = [FINAL.index(tuple(sorted((*placed, third))))]
            elif method.startswith("screen:"):
                anchors = [order[0]]
            if method == "rolling_motion":
                ranked = order
            else:
                inputs = tensors([describe(public)[0]])
                values = ensemble(nets, inputs)[0].numpy()
                limit = (
                    len(FINAL)
                    if method.startswith("direct:")
                    else int(method.split(":")[1])
                )
                ranked = sorted(order[:limit], key=lambda i: -values[i])
            indices = list(dict.fromkeys(anchors + ranked))[: BUDGET - len(visited)]
        check(public, [FINAL[i] for i in indices])
    assert len(visited) == BUDGET
    winner = min((s for s in visited if len(s) == 3), key=lambda s: visited[s]["drift"])
    return {
        "method": method,
        "winner": winner,
        "drift": visited[winner]["drift"],
        "evaluations": [{"layout": s, **r} for s, r in visited.items()],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "strategy", choices=("selected", "hybrid"), nargs="?", default="selected"
    )
    strategy = parser.parse_args().strategy
    selection = json.loads(Path("selection.json").read_text())
    method = selection[strategy]
    row = prepare(5000)
    result = search(row, method, models(method))
    print(method, "base plus six modified-frame solves")
    for case in result["evaluations"]:
        print(
            "".join("ABCDEF"[i] for i in case["layout"]),
            f"{case['drift']:.6%}",
            case["warnings"],
        )
    print(
        "Lowest drift among evaluated triples:",
        "".join("ABCDEF"[i] for i in result["winner"]),
    )
    best = next(e for e in result["evaluations"] if e["layout"] == result["winner"])
    review = {
        k: story_movements(row["model"], v)
        for k, v in (("before", row["base"]), ("after", best))
    }
    for label, stories in review.items():
        peak = max(stories, key=lambda s: s["peak_mm"])
        print(
            f"{label} · story {peak['story']} · column {peak['column_id']} · {peak['peak_mm']:.2f} mm"
        )
    output = "live.json" if strategy == "selected" else "live-hybrid.json"
    Path(output).write_text(
        json.dumps(
            {**row, **result, "review": review, "split": "live"}, allow_nan=False
        )
    )
