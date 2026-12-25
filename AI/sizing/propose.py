"""Shortlist three trials or search the catalogue. Check retained changes in Rust."""

import argparse
import json
from pathlib import Path

import numpy as np
import torch
from influence import AREA, DENSITY, REFERENCE, SIZES, Influence, design, direct, world
from portfolio import menu, ranks
from proposal import METHODS, SEEDS, Policy, load, predict
from proposal_check import measurements, passes
from proposal_data import GROUPS, OUT, actions, given_layout, observation, read
from search import (
    DRIFT_ATOL,
    EULER_RATIO,
    FORCE_ATOL,
    STRESS_MPA,
    enumerate_designs,
    scenario,
)
from taper import assignments, catalogue, split

SETTINGS = (512, 1, 1)
PACK = OUT / "portable.pt"


def freeze():
    train = read("train")
    bundle = {
        "version": 1,
        "sizes": SIZES,
        "menus": {h: menu(train, h).tolist() for h in (2, 3, 4)},
        "models": {m: [load(m, s).state_dict() for s in SEEDS] for m in METHODS},
    }
    torch.save(bundle, PACK)


def restore(file):
    pack = torch.load(file, weights_only=True, map_location="cpu")
    if pack["version"] != 1 or pack["sizes"] != SIZES:
        raise ValueError("Unexpected section catalogue")
    menus = {h: np.array(v) for h, v in pack["menus"].items()}
    models = {}
    for method in METHODS:
        models[method] = []
        for state in pack["models"][method]:
            net = Policy()
            net.load_state_dict(state)
            models[method].append(net.eval())
    return menus, models


def check(row, weights, sizes, baseline):
    edit = tuple(range(len(sizes)))
    fields, warnings = direct(row, edit, sizes, weights)
    values = measurements(row, sizes, fields)
    d, c, s, r = values
    m = row["model"]
    floor = m["nodes"][1 + len(m["supports"])]["z"]
    diagonal = np.hypot(floor, m["nodes"][2]["y"])
    mass = 2 * DENSITY * diagonal * AREA[sizes].sum()
    limits = values if baseline is None else baseline
    failures = []
    if np.any(d > limits[0] + DRIFT_ATOL):
        failures.append("drift")
    if np.any(c > limits[1] + FORCE_ATOL):
        failures.append("compression")
    if s > STRESS_MPA:
        failures.append("stress")
    if r > EULER_RATIO:
        failures.append("Euler ratio")
    if bool(failures) == passes(values, limits):
        raise ValueError("Inconsistent screening decision")
    record = {
        "sizes": np.array(sizes).reshape(4, -1)[:, [0, -1]].tolist(),
        "kg": float(mass),
        "mm": (1000 * floor * d).tolist(),
        "compression": c.tolist(),
        "stress": float(s),
        "ratio": float(r),
        "failures": failures,
        "warnings": dict(warnings),
    }
    return record, fields, values


def reduced(row, weights, ids=None):
    """Check the whole finite menu or all two-zone options, then nominate one."""
    table = Influence(row, weights)
    h = row["layout"][2]
    if ids is None:
        cat = catalogue(table)
    else:
        choices = np.vstack((np.full((1, 4 * h), REFERENCE), assignments(h)[ids]))
        cat = enumerate_designs(table, choices, [tuple(range(4 * h))])
    ref = cat.original()
    if ref is None:
        raise ValueError("Initial design did not pass the reduced check")
    i = cat.best(cat.limits(ref)["strict"])
    pick = (
        []
        if cat.mass[i] >= cat.mass[ref] - 1e-6
        else [i if ids is None else int(ids[i - 1])]
    )
    return pick, {
        "options": len(cat.mass),
        "basis_rhs": table.solves,
        "warnings": dict(table.warnings),
    }


def propose(bundle, index, tall, methods, edit=None, wind=None):
    menus, models = bundle
    row, cases, weights = scenario(index, tall)
    if wind is not None:
        angle, magnitude = wind
        cases = [
            [(angle + offset) % 360, magnitude, *old[2:]]
            for offset, old in zip((0, 90, 225), cases, strict=True)
        ]
        weights = [world.case_weights(*case) for case in cases]
    if edit is None:
        edit = given_layout(row)
    if len(set(edit)) != 4 or len(edit) != 4 or any(i not in range(8) for i in edit):
        raise ValueError("Expected four unique bays from A through H")
    h = row["layout"][2]
    test = split(row, edit)
    original, fields, reference = check(test, weights, [REFERENCE] * (h * 4), None)
    if original["failures"]:
        raise ValueError("Initial design outside screens. No proposal issued.")
    geometry, force, _ = observation(row, edit, fields)
    _, saved = actions(h)
    ids = menus.get(h)
    orders = {}
    searches = {}
    for method in methods:
        if method in ("exhaustive", "menu"):
            orders[method], searches[method] = reduced(
                test, weights, ids if method == "menu" else None
            )
            continue
        if method == "fixed":
            top = ids[:3]
        else:
            scores = predict(models[method], h, geometry[None], force[None], ids)
            top = ranks(ids, saved, scores, SETTINGS)[0]
        if len(set(top)) != 3 or any(saved[i] <= 1e-8 for i in top):
            raise ValueError("Expected three distinct lighter assignments")
        orders[method] = top.tolist()
    # All shortlists are frozen before checking any revision.
    tested = {}
    winners = {}
    for method, top in orders.items():
        for i in top:
            if i not in tested:
                tested[i] = check(test, weights, assignments(h)[i].tolist(), reference)[
                    0
                ]
        acceptable = [i for i in top if not tested[i]["failures"]]
        if method in searches and acceptable != top:
            raise ValueError("Reduced choice failed independent verification")
        winners[method] = min(acceptable, key=lambda i: tested[i]["kg"], default=None)
    model = row["model"]
    result = {
        "id": index,
        "layout": row["layout"],
        "stacks": [[s[0][0], s[1][0]] for s in row["stacks"]],
        "bay": model["nodes"][2]["y"],
        "height": model["nodes"][len(model["supports"]) + 1]["z"],
        "edit": edit,
        "cases": cases,
        "base": original,
        "orders": orders,
        "tested": tested,
        "winners": winners,
        "analyses": 3 * (1 + len(tested)),
    }
    if searches:
        result["searches"] = searches
    return result, test, weights


def demo(bundle):
    frames = []
    targets = json.loads((OUT / "portfolio-picks.json").read_text())
    for group in ("given", "given_tall"):
        start, _ = GROUPS[group]
        rows = {r["index"]: r for r in targets[group]}
        for index in range(start, start + 16):
            result, _, _ = propose(
                bundle, index, group.endswith("tall"), ("fixed", *METHODS)
            )
            for m, key in (
                ("fixed", "fixed"),
                ("jepa", "jepa"),
                ("direct", "direct_alt"),
            ):
                if result["orders"][m] != rows[index]["picks"][key]:
                    raise ValueError("Live and archived rankings disagree")
            frames.append(result)
    return {"sizes": SIZES, "frames": frames}


def main():
    torch.set_num_threads(1)
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--frame", type=int, default=710000)
    p.add_argument("--tall", action="store_true")
    p.add_argument("--bays", help="Four distinct letters A to H")
    p.add_argument("--wind", nargs=2, type=float, metavar=("DEG", "KN"))
    p.add_argument(
        "--method", choices=(*METHODS, "fixed", "menu", "exhaustive"), default="direct"
    )
    p.add_argument("--pack", type=Path, default=PACK)
    p.add_argument(
        "--export", type=Path, help="New directory for the three retained solver inputs"
    )
    p.add_argument("--demo", action="store_true")
    p.add_argument("--check", action="store_true")
    args = p.parse_args()
    if args.check and not args.demo:
        p.error("--check applies to --demo")
    if args.demo and not args.check:
        freeze()
    bundle = (
        ({}, {})
        if args.method == "exhaustive" and not args.demo
        else restore(args.pack)
    )
    if args.demo:
        file = OUT / "demo.json"
        result = demo(bundle)
        payload = json.dumps(result, separators=(",", ":"), allow_nan=False) + "\n"
        if args.check:
            if file.read_text() != payload:
                raise ValueError("Proposal demo mismatch")
        else:
            file.write_text(payload)
        print("Live proposal replay passed")
        return
    edit = tuple(sorted(ord(c) - 65 for c in args.bays.upper())) if args.bays else None
    result, row, weights = propose(
        bundle, args.frame, args.tall, [args.method], edit, args.wind
    )
    chosen = result["winners"][args.method]
    if args.export:
        args.export.mkdir(parents=True, exist_ok=False)
        h = row["layout"][2]
        sizes = (
            [REFERENCE] * (4 * h) if chosen is None else assignments(h)[chosen].tolist()
        )
        for i, w in enumerate(weights, 1):
            model = design(row, tuple(range(4 * h)), sizes, w)
            (args.export / f"case-{i}.json").write_text(
                json.dumps(model, allow_nan=False) + "\n"
            )
        (args.export / "report.json").write_text(
            json.dumps(result | {"catalogue": SIZES}, indent=2, allow_nan=False) + "\n"
        )
    print("Synthetic linear study only. Second-order warnings apply.")
    print(
        "Bays",
        "".join("ABCDEFGH"[i] for i in result["edit"]),
        "·",
        result["analyses"],
        "direct Rust analyses",
    )
    if "searches" in result:
        search = result["searches"][args.method]
        print(
            search["options"],
            "patterns including original ·",
            search["basis_rhs"],
            "base load solves",
        )
    print("Original", round(result["base"]["kg"], 1), "kg of braces")
    if chosen is not None:
        pick = result["tested"][chosen]
        print(
            "Brace mass change",
            f"{100 * (pick['kg'] / result['base']['kg'] - 1):+.2f}%",
        )
        for bay, pair in zip(result["edit"], pick["sizes"], strict=True):
            sections = ["×".join(map(str, SIZES[i])) for i in pair]
            print("ABCDEFGH"[bay], "lower → upper", " → ".join(sections), "mm")
    for i in result["orders"][args.method]:
        x = result["tested"][i]
        reason = ", ".join(x["failures"]) or "meets study limits"
        print(i, round(x["kg"], 1), "kg", reason, "← selected" if chosen == i else "")
    if chosen is None:
        print("Keep the original. No checked change met the study limits.")


if __name__ == "__main__":
    main()
