"""Use a frozen JEPA-assisted ranker before running the shortlisted FEM analyses."""

import json

import torch
from pairs_generate import evaluate, prepare
from pairs_train import PAIRS, ROOT, Model, tensors


@torch.no_grad()
def shortlist(index=536):
    # IDs 0 through 535 were used for training or benchmark evaluation.
    row = prepare(index)
    net = Model("jepa")
    net.load_state_dict(torch.load(ROOT / "jepa0.pt", weights_only=True))
    scores, _ = net.eval()(*tensors([row])[:5])
    assert torch.isfinite(scores).all()
    choices = scores[0].argsort(descending=True)[:3]
    candidates = []
    for i, j in PAIRS[choices.numpy()]:
        braces = row["stacks"][i] + row["stacks"][j]
        result = evaluate(row["model"], braces)
        candidates.append(
            {"bays": "ABCDEF"[i] + "ABCDEF"[j], "braces": braces, **result}
        )
    best = min(candidates, key=lambda c: c["drift"])
    return {
        **row,
        "split": "inference",
        "checkpoint": "jepa0.pt",
        "shortlist": candidates,
        "best_of_three": best["bays"],
    }


if __name__ == "__main__":
    report = shortlist()
    print("First-order drift only. One unbraced solve and three of 15 layouts.")
    for item in [report["base"], *report["shortlist"]]:
        print(item.get("bays", "Unbraced"), f"{item['drift']:.6%}", item["warnings"])
    print("Lowest drift among three:", report["best_of_three"])
    (ROOT / "shortlist.json").write_text(
        json.dumps(report, indent=2, allow_nan=False) + "\n"
    )
