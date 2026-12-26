"""Capture only public synthetic benchmark numbers and illustrative Rust outcomes."""

import argparse
import json

import numpy as np
from pairs_generate import evaluate
from transfer_budget import CHALLENGES
from transfer_data import PAIRS, ROOT, TESTS, digest, path, rows
from transfer_eval import excess, methods, report
from transfer_train import BUDGETS, SEEDS, arrays, filename
from transfer_width import ALL_GROUPS, audit


def example(row, picks, live):
    nx, ny, nz = row["layout"]
    nodes = row["model"]["nodes"]
    bay = nodes["2"]["y"]
    height = nodes[str((nx + 1) * (ny + 1) + 1)]["z"]
    if live:
        # Independently rerun all alternatives one at a time without the batch API.
        for edit, actual in zip(
            [(), *PAIRS], [row["base"], *row["results"]], strict=True
        ):
            braces = [edge for j in edit for edge in row["stacks"][j]]
            expected = evaluate(row["model"], braces)
            np.testing.assert_allclose(actual["u"], expected["u"], rtol=0, atol=1e-10)
            np.testing.assert_allclose(
                actual["drift"], expected["drift"], rtol=0, atol=1e-12
            )
            if sorted(actual["warnings"]) != sorted(expected["warnings"]):
                raise ValueError("Different solver warnings")
    return {
        "id": row["id"],
        "layout": [nx, ny, nz],
        "bay": bay,
        "height": height,
        "stacks": [[s[0][0], s[1][0]] for s in row["stacks"]],
        "before": row["base"]["drift"],
        "drift": [s["drift"] for s in row["results"]],
        "choices": picks,
    }


def capture(group, live):
    summary = json.loads((ROOT / f"results-{group}.json").read_text())
    _, labels, source = arrays(group)
    if (
        summary["source"] != source
        or source != digest(path(group))
        or summary["seeds"] != list(SEEDS)
    ):
        raise ValueError("Mismatched study inputs")
    targets = labels.numpy()
    with np.load(ROOT / f"shortlists-{group}.npz", allow_pickle=False) as saved:
        picks = {k: saved[k] for k in saved}
    # Include the first three cases, then examples in both directions. Only
    # the first seed drives frame selection. Never compute rates on this subset.
    selected = {0, 1, 2}
    for n in (*BUDGETS, 0):
        errors = {}
        for method in methods(n):
            e = excess(picks[f"{method}_{n}"], targets)
            stats = summary["budgets"][str(n)]["metrics"][method]
            if report(e) != stats:
                raise ValueError(f"Unreconciled {method} summary")
            errors[method] = e[0]
        for rival in ("response", "scratch"):
            delta = errors["jepa"] - errors[rival]
            selected.update((int(delta.argmax()), int(delta.argmin())))
    frames = []
    for i, row in enumerate(rows(group)):
        ratio = [s["drift"] / row["base"]["drift"] for s in row["results"]]
        np.testing.assert_array_equal(ratio, targets[i])
        if i not in selected:
            continue
        choices = {
            str(n): {
                m: picks[f"{m}_{n}"][0, i].tolist()
                for m in methods(n)
                if not m.endswith("_probe")
            }
            for n in (*BUDGETS, 0)
        }
        frames.append(example(row, choices, live))
    summary["frames"] = frames
    return summary


def build(live):
    provenance = {}
    for name in (
        "pretrain",
        "four_train",
        "train",
        "extra",
        "validation",
        *TESTS,
        *CHALLENGES,
    ):
        record = json.loads(path(name).with_suffix(".json").read_text())
        if record["data_sha256"] != digest(path(name)):
            raise ValueError("Data changed")
        provenance[name] = record
    if len({r["solver_sha256"] for r in provenance.values()}) != 1:
        raise ValueError("Different solver versions across splits")
    probes = {}
    acquisition = {}
    for g in TESTS:
        probes[g] = json.loads((ROOT / f"probe-{g}.json").read_text())
        if (
            probes[g]["source"] != provenance[g]["data_sha256"]
            or probes[g]["train"] != provenance["train"]["data_sha256"]
        ):
            raise ValueError("Stale frozen probe")
    for g in CHALLENGES:
        acquisition[g] = json.loads((ROOT / f"budget-{g}.json").read_text())
        if acquisition[g]["data_sha256"] != provenance[g]["data_sha256"]:
            raise ValueError("Stale cost comparison")
    width = {}
    for g in ALL_GROUPS:
        width[g] = json.loads((ROOT / f"results-{g}.json").read_text())
        if (
            width[g]["source"]["data_sha256"] != digest(path(g))
            or width[g]["source"]["solver_sha256"]
            != provenance["train"]["solver_sha256"]
        ):
            raise ValueError("Stale extrapolation study")
        if live:
            audit(g, width[g])
    perimeter = width.pop("perimeter")
    mixture = width.pop("mixture")
    params = {}
    for name in ("gnn", "jepa"):
        p = filename(name, SEEDS[0], 128).with_suffix(".json")
        params[name] = json.loads(p.read_text())["parameters"]
    return {
        "solves": provenance,
        "parameters": params,
        "probes": probes,
        "acquisition": acquisition,
        "perimeter": perimeter,
        "mixture": mixture,
        "width": width,
        "tests": {g: capture(g, live) for g in TESTS},
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--live",
        action="store_true",
        help="Repeat displayed cases and recorded worst misses with Rust.",
    )
    parser.add_argument(
        "--check", action="store_true", help="Check against an existing local report."
    )
    args = parser.parse_args()
    study = build(args.live)
    target = ROOT / "report.json"
    if args.check:
        if study != json.loads(target.read_text()):
            raise ValueError("Report changed")
    else:
        target.write_text(
            json.dumps(study, allow_nan=False, separators=(",", ":")) + "\n"
        )
    print("Frame counts", {g: len(s["frames"]) for g, s in study["tests"].items()})
