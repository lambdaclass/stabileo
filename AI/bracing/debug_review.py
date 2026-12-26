"""Inspect regular 3D frame models and build paired examples for offline review."""

import argparse
import json
from pathlib import Path

import torch
from debug_data import SIDES, STRESS, TEST, pairs
from debug_eval import BITS, METHODS, ignore_openings, scores
from debug_model import load
from generate import sample
from pairs_generate import batch_evaluate, with_braces

DEMO = Path(__file__).resolve().parents[1] / "demo"


def panels(nodes):
    """Enumerate both possible brace directions on each exterior bay."""
    lookup = {(p["x"], p["y"], p["z"]): p["id"] for p in nodes.values()}
    x, y, z = [sorted({p[k] for p in nodes.values()}) for k in "xyz"]
    if not (
        len(x) == len(y)
        and 4 <= len(x) <= 6
        and 5 <= len(z) <= 7
        and len(nodes) == len(lookup) == len(x) * len(y) * len(z)
        and len(set(lookup.values())) == len(nodes)
    ):
        raise ValueError(
            "Expected a complete grid of 3–5 bays per side and 4–6 stories"
        )
    members = {}
    for f in range(4):
        side = 0 if f in (0, 2) else -1
        for i in range(len(z) - 1):
            for b in range(len(x) - 1):
                for d in (0, 1):
                    a, c = b + d, b + 1 - d
                    if f < 2:
                        start = (x[a], y[side], z[i])
                        end = (x[c], y[side], z[i + 1])
                    else:
                        start = (x[side], y[a], z[i])
                        end = (x[side], y[c], z[i + 1])
                    members[f, i, b, d] = (lookup[start], lookup[end])
    return members, (4, len(z) - 1, len(x) - 1)


def extract(model):
    members, shape = panels(model["nodes"])
    reverse = {frozenset(edge): key for key, edge in members.items()}
    cells = torch.zeros(shape, dtype=torch.long)
    for m in model["elements"].values():
        key = reverse.get(frozenset([m["nodeI"], m["nodeJ"]]))
        if key is None and m["type"] == "frame":
            continue
        if key is None or m["type"] != "truss":
            raise ValueError("Expected exterior one-bay, one-story truss diagonals")
        f, z, b, d = key
        if cells[f, z, b] & (1 << d):
            raise ValueError("Duplicate diagonal")
        cells[f, z, b] |= 1 << d
    return cells, members


def shortlist(values):
    flat = values.flatten()
    ranked = flat.argsort(descending=True, stable=True)[:3]
    ranked = ranked[flat[ranked] >= 0]
    return torch.stack(torch.unravel_index(ranked, values.shape), -1).tolist()


def report(model, openings=()):
    cells, members = extract(model)
    excluded = []
    for side, story, bay in openings:
        z, b = int(story) - 1, int(bay) - 1
        if (
            side.title() not in SIDES
            or not 0 <= z < cells.shape[1]
            or not 0 <= b < cells.shape[2]
        ):
            raise ValueError(f"Opening outside model: {side} {story} {bay}")
        excluded.append((SIDES.index(side.title()), z, b))
    values = ignore_openings(scores(cells[None], load("jepa")), [excluded])[0]
    findings = []
    for f, z, b, d in shortlist(values):
        findings.append(
            {
                "side": SIDES[f],
                "story": z + 1,
                "bay": b + 1,
                "endpoints": members[f, z, b, d],
            }
        )
    return {
        "scope": "Unverified pattern suggestions for review only",
        "openings": openings,
        "candidates": findings,
    }


def build():
    examples = []
    nets = {k: load(k) if k in ("jepa", "masked_ce") else k for k in METHODS}
    for group, cohort in (("Regular", TEST), ("Offset stress test", STRESS)):
        seeds, stories, bays = cohort
        clean, altered, faults, gaps = pairs(
            (seeds[:12], stories, bays), irregular=cohort == STRESS
        )
        for i, seed in enumerate(seeds[:12]):
            frame, _, _, height = sample(
                seed, plan=(bays, bays), stories=stories, geometry_only=True
            )
            members, _ = panels(frame["nodes"])
            graphs = torch.stack([clean[i], altered[i]])
            layouts = [
                [
                    members[tuple(edge)]
                    for edge in (g[..., None] & BITS).nonzero().tolist()
                ]
                for g in graphs
            ]
            responses = batch_evaluate(frame, layouts)
            if seed == TEST[0].start:
                model = with_braces(frame, layouts[1])
                assert torch.equal(extract(model)[0], altered[i])
                Path("example.json").write_text(json.dumps(model, allow_nan=False))
            states = [
                {
                    "cells": g.tolist(),
                    "mm": r["drift"] * height * 1000,
                    "warnings": r["warnings"],
                    "ranks": {},
                }
                for g, r in zip(graphs, responses, strict=True)
            ]
            for name, net in nets.items():
                values = scores(graphs, net)
                for label, v in (
                    (name, values),
                    (name + "_annotated", ignore_openings(values, [gaps[i]] * 2)),
                ):
                    for state, t in zip(states, v, strict=True):
                        state["ranks"][label] = shortlist(t)
            examples.append(
                {
                    "id": seed,
                    "group": group,
                    "states": states,
                    "gaps": gaps[i],
                    "missing": faults[i].tolist(),
                }
            )
    Path("examples.json").write_text(json.dumps(examples, allow_nan=False))


def bundle():
    template = (DEMO / "debug_template.html").read_text()
    data = Path("examples.json").read_text().replace("<", r"\u003c")
    script = (DEMO / "debug_view.js").read_text()
    Path("demo.html").write_text(
        template.replace("/*DEBUG_JS*/", script).replace("DEBUG_DATA", data)
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("task", choices=["build", "review", "demo"])
    parser.add_argument("--model", type=Path, default=Path("example.json"))
    parser.add_argument("--opening", action="append", nargs=3, default=[])
    args = parser.parse_args()
    if args.task == "build":
        build()
    elif args.task == "demo":
        bundle()
    else:
        if args.model.resolve() == Path("review.json").resolve():
            parser.error("Input model cannot be the review output path.")
        result = report(json.loads(args.model.read_text()), args.opening)
        print(json.dumps(result, indent=2))
        Path("review.json").write_text(json.dumps(result, indent=2) + "\n")
