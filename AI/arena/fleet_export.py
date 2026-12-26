"""Export traceable cutting lists and a standalone offline research viewer."""

import csv
import gzip
import json
from zipfile import ZIP_DEFLATED, ZipFile

import numpy as np

from .fleet import GAP, STOCK, manifest
from .fleet_audit import chosen
from .fleet_data import ROOT
from .fleet_order import FEE
from .fleet_view import render
from .mechanics import OUT, TUBES
from .openings import geometry
from .packing_game import COST


def check_cuts(plans, cuts):
    expected = {
        (p["seed"], i): (mm, k)
        for p in plans
        for i, (mm, k) in enumerate(zip(p["mm"], p["sizes"], strict=True))
    }
    counts = np.zeros(len(COST), int)
    if len(expected) != sum(len(p["mm"]) for p in plans):
        raise ValueError("Duplicate roof")
    for k, stick in cuts:
        if (
            not 1 <= len(stick) <= 2
            or sum(v[0] for v in stick) + (len(stick) - 1) * GAP > STOCK
        ):
            raise ValueError("Stock length exceeded")
        for mm, seed, i in stick:
            if expected.pop((seed, i), None) != (mm, k):
                raise ValueError("Wrong member or section")
        counts[k] += 1
    if expected:
        raise ValueError("Incomplete cutting list")
    return counts


def write_cuts(folder, plans, batch, expected):
    path = folder / f"cuts-{batch}.csv"
    total = 0.0
    with path.open("w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(
            [
                "batch",
                "stock_id",
                "od_mm",
                "wall_mm",
                "roof_a",
                "member_a",
                "length_a_mm",
                "roof_b",
                "member_b",
                "length_b_mm",
                "gap_mm",
                "remaining_mm",
            ]
        )
        for start in range(0, len(plans), batch):
            group = plans[start : start + batch]
            cuts = list(manifest(group))
            total += float(check_cuts(group, cuts) @ COST)
            for serial, (k, stick) in enumerate(cuts, 1):
                used = sum(piece[0] for piece in stick)
                gap = GAP * (len(stick) - 1)
                ids = [v for mm, seed, i in stick for v in (seed, i + 1, mm)]
                writer.writerow(
                    [
                        start // batch + 1,
                        serial,
                        *TUBES[k],
                        *ids,
                        *([""] * (6 - len(ids))),
                        gap,
                        STOCK - used - gap,
                    ]
                )
    np.testing.assert_allclose(total, expected, rtol=1e-10)
    return path


def export():
    study = json.loads((OUT / "fleet-study.json").read_text())
    audit = json.loads((OUT / "fleet-audit.json").read_text())
    orders = json.loads((OUT / "fleet-orders.json").read_text())
    main = next(v for v in orders if v["fee"] == FEE)
    if study["selected"] != main["joint"]:
        raise ValueError("Mismatched order")
    jobs = chosen()
    if len(jobs) != study["briefs"] or len(jobs) != audit["designs"]:
        raise ValueError("Missing results")
    folder = ROOT / "export"
    folder.mkdir(parents=True, exist_ok=True)
    buildings = []
    with (
        (folder / "roofs.csv").open("w", newline="") as a,
        (folder / "members.csv").open("w", newline="") as b,
    ):
        roofs = csv.writer(a)
        members = csv.writer(b)
        roofs.writerow(
            [
                "seed",
                "opening",
                "restraint",
                "layout",
                "installed_kg",
                "separate_order_kg",
                "static_peak",
                "ideal_buckling_factor",
                "warnings",
            ]
        )
        members.writerow(
            ["seed", "member", "node_i", "node_j", "od_mm", "wall_mm", "length_mm"]
        )
        for kind, p in jobs:
            seed = p["seed"]
            check = json.loads((ROOT / "audit" / f"{seed}.json").read_text())
            if (
                check["plan"] != p
                or check["kind"] != kind
                or check["peak"] > 1
                or check["min_factor"] <= 1
            ):
                raise ValueError("Audit mismatch")
            roofs.writerow(
                [
                    seed,
                    kind,
                    p["support"],
                    p["index"],
                    p["kg"],
                    p["stock"],
                    check["peak"],
                    check["min_factor"],
                    "|".join(check["warnings"]),
                ]
            )
            bars = []
            side = geometry(seed, True).d.points
            xyz = np.array([(x, y, z) for y in (0.0, 6.0) for x, z in side])
            for i, ((u, v), k, mm) in enumerate(
                zip(check["ends"], p["sizes"], p["mm"], strict=True)
            ):
                if int(np.ceil(np.linalg.norm(xyz[u] - xyz[v]) * 1000 - 1e-8)) != mm:
                    raise ValueError("Drawing length mismatch")
                members.writerow([seed, i + 1, u + 1, v + 1, *TUBES[k], mm])
                bars.append([u, v, k, mm])
            buildings.append(
                {
                    "seed": seed,
                    "kind": kind,
                    "support": p["support"],
                    "kg": round(p["kg"], 2),
                    "factor": round(check["min_factor"], 4),
                    "peak": round(check["peak"], 6),
                    "xyz": xyz.round(5).tolist(),
                    "bars": bars,
                }
            )
    plans = [p for _, p in jobs]
    paths = [folder / "roofs.csv", folder / "members.csv"]
    for row in study["joint_batches"]:
        if row["batch"] in (16, len(jobs)):
            paths.append(write_cuts(folder, plans, row["batch"], row["stock"]))
    notes = folder / "README.txt"
    notes.write_text(f"""Stabileo synthetic purchasing study
Research only. These lists are unsuitable for fabrication or construction.
Use either cutting list, never both. cuts-16 groups roofs by ascending seed.
The larger batch pools all roofs. Member and node numbers start at one within
each roof. Stock is 12000 mm per tube. The 4 mm gap applies between pieces.
Length rounding, kerf and leftovers are included in purchased steel.
The optional lateral restraint fee is {FEE} kg of steel equivalent. Its physical
mass is excluded. The designs retain solver warnings. Joint details, actual
clearances, procurement prices and construction checks remain unresolved.
""")
    with ZipFile(OUT / "fleet-cuts.zip", "w", compression=ZIP_DEFLATED) as archive:
        for path in [notes, *paths]:
            archive.write(path, path.name)
    stress = json.loads((ROOT / "margin.json").read_text())
    for b, test in zip(buildings, stress, strict=True):
        if b["seed"] != test["seed"]:
            raise ValueError("Wrong stress case")
        b["peaks"] = test["peaks"]
    data = {"roofs": buildings, "tubes": TUBES.tolist(), "fee": FEE}
    payload = json.dumps(data, separators=(",", ":"), allow_nan=False).encode()
    (OUT / "fleet-roofs.json.gz").write_bytes(gzip.compress(payload, mtime=0))
    render(OUT)


if __name__ == "__main__":
    export()
