"""Compact previously verified designs and wind profiles for the offline explorer."""

import argparse
import json

import numpy as np
from influence import ROOT, SIZES, design, world
from search import scenario
from study import METHODS
from taper import split

ZONES = {"taper": "strict", "combined": "protected"}


def compact(item, height):
    def mm(values):
        return [round(v * 1000 * height, 5) for v in values]

    return {
        "edit": item["edit"],
        "sizes": item["sizes"],
        "kg": round(item["kg"], 3),
        "mm": mm(item["drift"]),
        "compression": [round(v, 3) for v in item["compression_kN"]],
        "wind": mm(item["wind_curve"]),
        "max": mm([item["wind_peak"]])[0],
        "screen": item["wind_screen"],
        "euler": round(item["euler"], 4),
        "stress": round(item["stress_MPa"], 2),
        "warnings": list(item["audit"]["warnings"]),
    }


def pack(record, taper):
    row, cases, _ = scenario(record["index"], record["tall"])
    nodes = row["model"]["nodes"]
    n = len(row["model"]["supports"])
    height = nodes[n + 1]["z"]
    ids = record["ids"].copy()
    values = {key: compact(v, height) for key, v in record["solutions"].items()}
    if taper["edit"] != values[str(ids["original"])]["edit"]:
        raise ValueError("Different starting bays")
    for name, key in ZONES.items():
        candidate = taper["ids"][key]
        if candidate is None:
            raise ValueError("Missing two-zone solution")
        if candidate == taper["ids"]["original"]:
            ids[name] = ids["original"]
            continue
        label = f"zones-{candidate}"
        ids[name] = label
        item = compact(taper["checks"][str(candidate)], height)
        levels = np.array(item["sizes"]).reshape(4, taper["stories"])
        values[label] = {
            **item,
            "edit": taper["edit"],
            "sizes": levels[:, 0].tolist(),
            "upper": levels[:, -1].tolist(),
        }
    return {
        "id": record["index"],
        "layout": row["layout"],
        "height": round(height, 4),
        "bay": round(nodes[2]["y"], 4),
        "stacks": [[s[0][0], s[1][0]] for s in row["stacks"]],
        "loads": np.round(cases, 3).tolist(),
        "ids": ids,
        "solutions": values,
    }


def build(records, zones):
    data = {
        "sizes": SIZES,
        "frames": [pack(r, zones[r["index"]]) for r in records if "ids" in r],
    }
    (ROOT / "demo.json").write_text(
        json.dumps(data, separators=(",", ":"), allow_nan=False) + "\n"
    )


def export(record, method, angle, case, zones):
    row, _, w = scenario(record["index"], record["tall"])
    if method in ZONES:
        entry = zones[record["index"]]
        row = split(row, entry["edit"])
        solution = entry["checks"][str(entry["ids"][ZONES[method]])]
    else:
        solution = record["solutions"][str(record["ids"][method])]
    load = w[case - 1] if angle is None else world.case_weights(angle, 40)
    return design(row, solution["edit"], solution["sizes"], load)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--frame", type=int, help="Print a synthetic solver input to stdout")
    p.add_argument(
        "--method", choices=("original", *METHODS, *ZONES), default="guarded"
    )
    g = p.add_mutually_exclusive_group()
    g.add_argument("--angle", type=float, help="Uniform 40 kN wind at roof")
    g.add_argument("--case", type=int, choices=(1, 2, 3), default=1)
    args = p.parse_args()
    records = json.loads((ROOT / "frames.json").read_text())
    zones = {
        r["index"]: r for r in json.loads((ROOT / "taper-frames.json").read_text())
    }
    if args.frame is None:
        build(records, zones)
    else:
        entry = next((r for r in records if r["index"] == args.frame), None)
        if (
            entry is None
            or args.method not in ZONES
            and entry.get("ids", {}).get(args.method) is None
        ):
            p.error("Unknown frame or missing design")
        print(
            json.dumps(
                export(entry, args.method, args.angle, args.case, zones),
                allow_nan=False,
            )
        )
