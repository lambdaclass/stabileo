"""Bounded local JSON interface for inspecting the 30 m experiment."""

import argparse
import json
import math
import sys

import numpy as np

from .audit import reverse
from .cuts import subset
from .gallery import variants
from .mechanics import OUT, REFERENCE, TUBES, Brief, Design, evaluate
from .pair import LOADS
from .resilience import Pair
from .robust import design, rust_case

LABELS = [*"ABCDE", "fixed", "reference"]
LAYOUT = {"type": "string", "enum": LABELS}
RATE = {"type": "number", "minimum": 0, "maximum": 1e6}
INDEX = {"type": "integer", "minimum": 0, "maximum": 255}


def specification(name, description, properties):
    return {
        "type": "function",
        "name": name,
        "description": description,
        "parameters": {
            "type": "object",
            "additionalProperties": False,
            "required": list(properties),
            "properties": properties,
        },
    }


TOOLS = [
    specification("compare", "List repaired pair masses and inventories.", {}),
    specification(
        "estimate",
        "Apply user-supplied price and emissions assumptions to repaired pairs.",
        {"price_per_kg": RATE, "price_per_joint": RATE, "kg_co2e_per_kg": RATE},
    ),
    specification(
        "challenge",
        "Identify unstable losses before repair and the worst case after repair.",
        {"layout": LAYOUT},
    ),
    specification(
        "inspect",
        "Replay one member loss on a repaired 3D pair. Indices start at zero.",
        {
            "layout": LAYOUT,
            "member": INDEX,
            "load": {"type": "string", "enum": list(LOADS)},
        },
    ),
    specification(
        "trial",
        "Resize a single tie or a mirrored pair of truss bars and check every loss.",
        {
            "layout": LAYOUT,
            "member": INDEX,
            "tube": {"type": "integer", "minimum": 0, "maximum": len(TUBES) - 1},
        },
    ),
    specification(
        "propose",
        "Rank planar edits with a local checkpoint or physics and check the best visited pair.",
        {
            "layout": LAYOUT,
            "method": {"type": "string", "enum": ["risk", "tiny", "jepa", "direct"]},
            "budget": {"type": "integer", "minimum": 1, "maximum": 32},
        },
    ),
]


def validate(name, args):
    schema = next((x["parameters"] for x in TOOLS if x["name"] == name), None)
    if schema is None or type(args) is not dict or set(args) != set(schema["required"]):
        raise ValueError("Unknown tool or invalid arguments. See --schema.")
    for key, value in args.items():
        spec = schema["properties"][key]
        if spec["type"] == "string":
            if value not in spec["enum"]:
                raise ValueError(key)
        elif (
            type(value) not in (float, int)
            or (spec["type"] == "integer" and type(value) is not int)
            or not spec["minimum"] <= value <= spec["maximum"]
            or not math.isfinite(value)
        ):
            raise ValueError(key)


def portfolio(rows, args):
    output = []
    for label, (row, record) in rows.items():
        kg = record["final"]["kg"]
        joints = len(row["design"]["points"]) * 2
        data = {
            "layout": label,
            "kg": kg,
            "joints": joints,
            "members": len(record["sizes"]),
            "unique_tubes": len(set(record["sizes"])),
            "seats_m": row["design"]["points"][:2],
            "peak_ratio": record["final"]["worst"],
        }
        if args:
            data.update(
                price=kg * args["price_per_kg"] + joints * args["price_per_joint"],
                kg_co2e=kg * args["kg_co2e_per_kg"],
            )
        output.append(data)
    return {"assumptions": args, "pairs": output}


def propose(b, d, method, budget):
    from .anytime import search
    from .sparse import plan
    from .tiny import policy
    from .train import load

    net = None
    if method == "tiny":
        method = policy(REFERENCE / "tiny.json")
    elif method != "risk":
        path = OUT / "main" / f"{method}-1" / "model.pt"
        if not path.is_file():
            raise ValueError(
                "Missing local checkpoint. Run the arena-train stage first."
            )
        net = load(path)
    game = search(b, d, method, net, 42, budget)
    pair, sizes, _, info = plan(Pair(b, game.best))
    return (
        pair,
        sizes,
        {
            "attempts": game.calls,
            "reverse_checks": game.reversals,
            "improvements": game.improvements,
            "planar_proposal_kg": game.kg,
            "planar_start_kg": game.start,
            "proposed_points": game.best.points,
            "selected_braces": info["keep"],
            "paired_sizes": sizes.tolist(),
        },
    )


def invoke(name, args):
    validate(name, args)
    rows = {
        r["label"]: (row, r)
        for row, r in variants(
            json.loads((REFERENCE / "shortlist.json").read_text()), "sparse"
        )
    }
    if name in ("compare", "estimate"):
        return portfolio(rows, args)
    row, record = rows[args["layout"]]
    b, d = Brief(**row["brief"]), Design.make(**row["design"])
    pair = subset(Pair(b, d), record["keep"])
    sizes = np.array(record["sizes"])
    k = args.get("member")
    if k is not None and k >= pair.m:
        raise ValueError("Member index outside this pair")
    extra = {"original_repaired_kg": record["final"]["kg"]}
    if name == "trial":
        ids = (
            [k]
            if k >= 2 * pair.chord_count
            else [k % pair.chord_count, k % pair.chord_count + pair.chord_count]
        )
        extra.update(
            edited=ids,
            previous=sizes[ids].tolist(),
            tube_mm=TUBES[args["tube"]].tolist(),
        )
        sizes[ids] = args["tube"]
    if name == "propose":
        pair, sizes, steps = propose(
            b, design(pair, sizes), args["method"], args["budget"]
        )
        extra.update(steps)
    if name == "challenge":
        original = Pair(b, d, row["pair"]["pattern"], row["pair"]["size"])
        extra.update(
            original_pair_kg=row["pair"]["kg"],
            original_mechanisms=[
                {"index": j, "nodes": original.ids[j].tolist()}
                for j in original.mechanisms()
            ],
            uniform_sparse_ratio=pair.evaluate(pair.sizes).worst,
        )
    longitudinal = design(pair, sizes)
    planar = [
        evaluate(b, x).summary() for x in (longitudinal, reverse(b, longitudinal))
    ]
    state = pair.evaluate(sizes)
    idx = (
        4 + LOADS.index(args["load"]) * pair.m + k
        if name == "inspect"
        else int(state.peaks.argmax())
    )
    checked = rust_case(pair, sizes, state, idx, check_modes=False)
    worst = int(state.ratios[idx].argmax())
    loss = (idx - 4) % pair.m if idx >= 4 else None
    return {
        **extra,
        "selected_member_nodes": pair.ids[k].tolist() if k is not None else None,
        "kg_change": state.kg - extra["original_repaired_kg"],
        "planar_both_directions": planar,
        "pair_static": state.summary(),
        "static_screen_passed": state.clear and all(s["clear"] for s in planar),
        "rust_static_replay": {
            **checked,
            "case_index": idx,
            "removed": loss,
            "load": LOADS[(idx - 4) // pair.m if idx >= 4 else idx],
            "peak_ratio": float(state.peaks[idx]),
            "peak_axial_member": worst,
            "peak_axial_kn": float(state.axial[idx, worst]),
            "peak_axial_tube_mm": TUBES[sizes[worst]].tolist(),
            "max_yz_mm": float(1000 * abs(state.u[idx, :, 1:]).max()),
        },
    }


def handle(request):
    if type(request) is not dict or set(request) != {"name", "arguments"}:
        raise ValueError("Expected name and arguments")
    return {
        "request": request,
        "eligible_for_design": False,
        "scope": "Synthetic linear research. Live replay checks one static case. Trial and proposal results still require full Rust and buckling replay.",
        "result": invoke(request["name"], request["arguments"]),
    }


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--schema", action="store_true")
    flags = p.parse_args()
    try:
        result = TOOLS if flags.schema else handle(json.loads(sys.stdin.read(8193)))
        print(json.dumps(result, indent=2, allow_nan=False))
    except (ValueError, RuntimeError, AssertionError, OSError) as exc:
        print(json.dumps({"error": str(exc), "eligible_for_design": False}))
        sys.exit(1)
