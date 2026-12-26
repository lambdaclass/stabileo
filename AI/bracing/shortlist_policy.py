"""Compare how to spend three Rust checks across 924 six-stack layouts."""

import argparse
import gzip
import json
from concurrent.futures import ThreadPoolExecutor
from functools import partial

import numpy as np
import torch
from generate import SOLVER
from transfer_data import ROOT, digest, path
from transfer_eval import compare, excess, predict, report, top3
from transfer_features import INPUTS, public
from transfer_train import ZERO, filename, restore
from transfer_width import (
    PERIMETER,
    POLICY,
    REFITS,
    combine,
    dest,
    energy,
    frame,
    generate,
    solve,
    uniform_hit,
)

ACTIONS = PERIMETER["twelve_sixes"]
METHODS = ("four_labels", *ZERO)
OUTPUT = ROOT / "policy-report.json"


def proposals(picks):
    """Resolve collisions before consulting any edited result."""
    primary = picks["four_labels"]
    second = np.roll(primary, -1, axis=0)
    third = np.roll(primary, -2, axis=0)
    rule = picks["motion"]
    jepa, direct = picks["rank_jepa"], picks["rank_response"]
    return {
        "mixed": combine(primary, jepa, rule),
        "direct": combine(primary, direct, rule),
        "rank": combine(primary, picks["rank_only"], rule),
        "two_fours": combine(primary, second, rule),
        "jepa_repeat": combine(primary, jepa, primary),
        "direct_repeat": combine(primary, direct, primary),
        "three_fours": combine(primary, second, third),
        "four": primary,
        "motion": np.broadcast_to(rule, primary.shape),
    }


def load_models():
    nets, sources = {}, {}
    for group in ("four_train", "pretrain"):
        source = json.loads(path(group).with_suffix(".json").read_text())
        if source["solves"] != 55296 or source["frames"] != 6144:
            raise ValueError("Unexpected training budget")
        sources[group] = source
    for method in METHODS:
        inputs = "four_train" if method == "four_labels" else "pretrain"
        for seed in REFITS:
            model, provenance = restore(method, seed, None)
            info = json.loads(
                filename(method, seed, None).with_suffix(".json").read_text()
            )
            if (
                provenance != {inputs: sources[inputs]["data_sha256"]}
                or info["steps"] != 6144
            ):
                raise ValueError("Training protocol mismatch")
            nets[method, seed] = model
    return nets, sources


def rankings(rows, nets, pool):
    # Whitelist inputs to keep all edited solutions outside the ranking API.
    inputs = [
        {k: row[k] for k in ("layout", "stacks", "model", "base")} for row in rows
    ]
    fields = [public({**r, "actions": ACTIONS}) for r in inputs]
    x = [
        torch.tensor(np.stack([v[k] for v in fields]), dtype=torch.float32)
        for k in INPUTS
    ]
    del fields
    k = len(ACTIONS)

    def rank(net):
        return top3(predict(net, x)[None], k)[0]

    results = {key: pool.submit(rank, net) for key, net in nets.items()}
    motion = np.stack([energy(r, ACTIONS) for r in inputs])
    picks = {"motion": top3(motion[None], k)}
    for method in METHODS:
        picks[method] = np.stack([results[method, seed].result() for seed in REFITS])
    return proposals(picks)


def illustration(row, truth, choices, i):
    # Keep all frames and all seeds but only the checked and optimal drifts.
    best = int(truth.argmin())
    shown = {name: ids[:, i].tolist() for name, ids in choices.items()}
    used = {j for seeds in shown.values() for trial in seeds for j in trial}
    used.add(best)
    nodes = row["model"]["nodes"]
    return {
        "id": row["id"],
        "layout": row["layout"],
        "bay": nodes["2"]["y"],
        "height": nodes["17"]["z"],
        "stacks": [[s[0][0], s[1][0]] for s in row["stacks"]],
        "before": row["base"]["drift"],
        "best": best,
        "drift": {str(j): float(truth[j]) for j in sorted(used)},
        "choices": shown,
    }


def effect(a, b):
    left, right = a <= 0.01, b <= 0.01
    return {
        "points": compare(a, b),
        "gained": (left & ~right).sum(1).tolist(),
        "lost": (~left & right).sum(1).tolist(),
    }


def evaluate(group, nets, pool, solver_hash):
    start, n = POLICY[group]
    archive = dest(group)
    source = json.loads(archive.with_suffix(".json").read_text())
    if (
        source["solver_sha256"] != solver_hash
        or source["frames"] != n
        or source["solves"] != n * (1 + len(ACTIONS))
        or source["data_sha256"] != digest(archive)
    ):
        raise ValueError("Wrong simulation set")
    with gzip.open(archive, "rt") as file:
        rows = [json.loads(line) for line in file]
    if [r["id"] for r in rows] != list(range(start, start + n)) or any(
        r["split"] != group
        or r["layout"][:2] != [3, 3]
        or r["layout"][2] not in ((4,) if group == "policy_tall" else (2, 3))
        for r in rows
    ):
        raise ValueError("Unexpected buildings")
    choices = rankings(rows, nets, pool)
    truth = np.array([r["drifts"] for r in rows])
    errors = {name: excess(ids, truth, len(ACTIONS)) for name, ids in choices.items()}
    metrics = {}
    for name, e in errors.items():
        s, i = np.unravel_index(e.argmax(), e.shape)
        metrics[name] = {
            **report(e),
            "worst": {"id": rows[i]["id"], "seed": REFITS[s], "excess": float(e[s, i])},
        }
    result = {
        "source": source,
        "metrics": metrics,
        "uniform": uniform_hit(truth),
        "mixed_minus": {
            key: effect(errors["mixed"], v)
            for key, v in errors.items()
            if key != "mixed"
        },
        "motion_on_direct": effect(errors["direct"], errors["direct_repeat"]),
        "examples": [illustration(r, truth[i], choices, i) for i, r in enumerate(rows)],
    }
    print(
        group, {k: round(v["within"] * 100, 2) for k, v in metrics.items()}, flush=True
    )
    return result


def audit(group, item):
    row = frame(group, item["id"] - POLICY[group][0])
    ids = [int(k) for k in item["drift"]]
    solved = solve(row, [ACTIONS[k] for k in ids])
    np.testing.assert_allclose(
        [row["base"]["drift"], *[s["drift"] for s in solved]],
        [item["before"], *item["drift"].values()],
        rtol=0,
        atol=1e-12,
    )


def score(workers, check):
    torch.set_num_threads(1)
    nets, sources = load_models()
    solver_hash = sources["pretrain"]["solver_sha256"]
    if solver_hash != sources["four_train"]["solver_sha256"] or (
        not check and solver_hash != digest(SOLVER)
    ):
        raise ValueError("Mixed solver versions")
    study = {"training": sources, "seeds": list(REFITS), "cases": {}}
    with ThreadPoolExecutor(workers) as pool:
        for group in POLICY:
            result = evaluate(group, nets, pool, solver_hash)
            if not check:
                # Independently regenerate each base and replay only the displayed layouts.
                list(pool.map(partial(audit, group), result["examples"]))
            study["cases"][group] = result
    if check:
        if study != json.loads(OUTPUT.read_text()):
            raise ValueError("Policy results changed")
    else:
        tmp = OUTPUT.with_suffix(".tmp")
        tmp.write_text(json.dumps(study, allow_nan=False, separators=(",", ":")) + "\n")
        tmp.replace(OUTPUT)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("phase", choices=("generate", "score", "check"))
    parser.add_argument("--workers", type=int, choices=range(1, 13), default=2)
    args = parser.parse_args()
    if args.phase == "generate":
        for cohort in POLICY:
            generate(cohort, args.workers)
    else:
        score(args.workers, args.phase == "check")
