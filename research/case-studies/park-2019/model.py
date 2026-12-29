"""Writes engine/tests/benchmarks/park_2019.json, the tower model the native test and the page share.

Geometry and the paper's results come from reference-results/paper-data.json (transcribed from Park,
Duthinh, Simiu and Yeo 2019); member sizes and the wind profile are ours (see README.md).
Usage: python3 -I research/case-studies/park-2019/model.py
"""
import json
import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / "engine/tests/benchmarks/park_2019.json"
GN_M = 1e6
EXPOSURE_ALPHA = 9.5


def r(v, digits=9):
    return round(v, digits) + 0.0


def box(width, wall):
    inner = width - 2 * wall
    i = (width ** 4 - inner ** 4) / 12
    mean = width - wall
    return {"a": r(width ** 2 - inner ** 2), "iy": r(i), "iz": r(i), "j": r(4 * mean ** 4 * wall / (4 * mean))}


def main():
    data = json.loads((HERE / "reference-results/paper-data.json").read_text())
    b = data["building"]
    height, width = b["heightM"]["value"], b["widthM"]["value"]
    stacks, per_stack, leg_stories = b["stacks"]["value"], b["floorsPerStack"]["value"], b["legStories"]["value"]
    levels = leg_stories + stacks * per_stack
    h = height / levels
    a = width / 2
    base = leg_stories

    nodes, elements, supports, diaphragms = [], [], [], []
    ids = {}

    def node(key, x, y, z):
        nodes.append([len(nodes) + 1, r(x), r(y), r(z)])
        ids[key] = len(nodes)
        return len(nodes)

    def element(role, i, j, stack=0, tag=""):
        elements.append([len(elements) + 1, role, ids[i], ids[j], stack, tag])

    faces = {"S": ((1, 0), (0, -1)), "E": ((0, 1), (1, 0)), "N": ((-1, 0), (0, 1)), "W": ((0, -1), (-1, 0))}
    ring = []
    for f, (along, normal) in faces.items():
        for k, s in enumerate((-1, -0.5, 0, 0.5)):
            kind = ("corner", "intermediate", "mast", "intermediate")[k]
            ring.append((f"{f}{k}", kind, normal[0] * a + along[0] * s * a, normal[1] * a + along[1] * s * a))

    for lev in range(levels + 1):
        z = lev * h
        if lev == 0 or lev >= base:
            node(("core", lev), 0, 0, z)
        if lev < base:
            for f, (_, normal) in faces.items():
                node((f"{f}2", lev), normal[0] * a, normal[1] * a, z)
        else:
            for key, _, x, y in ring:
                node((key, lev), x, y, z)
            diaphragms.append([ids[("core", lev)], [ids[(key, lev)] for key, *_ in ring]])

    for f in faces:
        supports.append(ids[(f"{f}2", 0)])
    supports.append(ids[("core", 0)])

    def stack_of(lev):
        return min(stacks, max(1, (lev - base) // per_stack + 1)) if lev >= base else 0

    element("core", ("core", 0), ("core", base), 0)
    for lev in range(levels):
        if lev >= base:
            element("core", ("core", lev), ("core", lev + 1), stack_of(lev))
        if lev < base:
            for f in faces:
                element("leg", (f"{f}2", lev), (f"{f}2", lev + 1), 0, f)
            continue
        s = stack_of(lev)
        top_of_stack = (lev - base) % per_stack == per_stack - 1
        for key, kind, *_ in ring:
            if kind == "corner" and top_of_stack:
                continue
            role = "mast" if kind == "mast" else kind
            element(role, (key, lev), (key, lev + 1), s, key[0] if kind == "mast" else key)

    for lev in range(base, levels + 1):
        keys = [key for key, *_ in ring]
        for k, key in enumerate(keys):
            element("beam", (key, lev), (keys[(k + 1) % len(keys)], lev), stack_of(min(lev, levels - 1)))

    chevrons = []
    for s in range(1, stacks + 1):
        bottom, mid, top = base + (s - 1) * per_stack, base + (s - 1) * per_stack + per_stack // 2, base + s * per_stack
        for f in faces:
            for side, corner, inter in ((1, f"{f}0", f"{f}1"), (2, f"{faces_next(f)}0", f"{f}3")):
                tag = f"{s}{f}{side}"
                first = len(elements) + 1
                element("chevron", (corner, top), (inter, mid), s, tag)
                element("chevron", (inter, mid), (f"{f}2", bottom), s, tag)
                chevrons.append({"id": tag, "stack": s, "face": f, "corner": CORNER_NAMES[corner], "elements": [first, first + 1]})

    for f in faces:
        for corner, inter in ((f"{f}0", f"{f}1"), (f"{faces_next(f)}0", f"{f}3")):
            element("transfer", (corner, base), (inter, base + 2), 1, f)
            element("transfer", (inter, base + 2), (f"{f}2", base), 1, f)

    kz = lambda z: (z / height) ** (2 / EXPOSURE_ALPHA)
    loaded = list(range(base, levels + 1))
    trib = {lev: h * (0.5 if lev in (base, levels) else 1.0) for lev in loaded}
    raw = {lev: kz(lev * h) * trib[lev] for lev in loaded}
    moment = sum(raw[lev] * lev * h for lev in loaded)
    profile = [[ids[("core", lev)], r(raw[lev] / moment * GN_M, 9)] for lev in loaded]

    t1, fig3 = data["table1PeakOverturningGNm"], data["figure3PeakResultantGNm"]

    def instant(which):
        along, across = fig3[which]["along"], fig3[which]["across"]
        resultant = t1[which]["resultant"]
        wind = 0.0 if which == "face" else 45.0
        angle = wind + math.degrees(math.atan2(across, along))
        return {"windDeg": wind, "forceDeg": r(angle, 6), "momentGNm": resultant}

    rolled = lambda xs: [r(v, 6) for v in xs]
    mast_area = rolled([1.0 - 0.15 * k for k in range(stacks)])
    chevron_area = rolled([0.12 - 0.015 * k for k in range(stacks)])
    sections = {"leg": {"id": 1, **box(3.5, 0.15)}, "core": {"id": 2, **box(4.0, 0.1)},
                "intermediate": {"id": 3, "a": 0.0442, "iy": 0.000866, "iz": 0.000866, "j": 0.0000362},
                "corner": {"id": 4, "a": 0.0442, "iy": 0.000866, "iz": 0.000866, "j": 0.0000362},
                "beam": {"id": 5, "a": 0.0159, "iy": 0.000986, "iz": 0.0000393, "j": 0.00000154},
                "transfer": {"id": 6, "a": 0.15, "iy": 0.02, "iz": 0.02, "j": 0.03}}
    for k in range(stacks):
        sections[f"mast{k + 1}"] = {"id": 10 + k + 1, **box(mast_area[k] / 0.4 + 0.1, 0.1)}
        sections[f"chevron{k + 1}"] = {"id": 20 + k + 1, "a": chevron_area[k], "iy": r(chevron_area[k] * 0.04), "iz": r(chevron_area[k] * 0.015), "j": r(chevron_area[k] * 0.002)}

    case = {
        "id": "park-2019",
        "about": "A tall building on four mid-side legs with chevron-braced eight-story stacks, after Park, Duthinh, Simiu and Yeo (2019), Fig. 2. Generated by research/case-studies/park-2019/model.py from reference-results/paper-data.json. x east, y north, z up from the base of the legs; m, kN, MPa. Elements: [id, role, node i, node j, stack, tag]; chevron, transfer and core members are trusses (the core carries gravity only).",
        "geometry": {"height": height, "width": width, "storyHeight": r(h), "levels": levels, "baseLevel": base, "stacks": stacks, "floorsPerStack": per_stack},
        "material": {"e": 200000, "nu": 0.3},
        "sections": sections,
        "trusses": ["chevron", "transfer", "core"],
        "nodes": nodes,
        "elements": elements,
        "supports": supports,
        "diaphragms": diaphragms,
        "chevrons": chevrons,
        "legs": {f: [e[0] for e in elements if e[1] == "leg" and e[5] == f and e[2] == ids[(f"{f}2", 0)]][0] for f in faces},
        "wind": {
            "profile": profile,
            "exposureAlpha": EXPOSURE_ALPHA,
            "directionOfForce": "a wind direction theta (0 = from the south, 45 = from the south-west) pushes along (sin theta, cos theta)",
            "sameMomentGNm": t1["face"]["resultant"],
            "measured": {"face": instant("face"), "corner": instant("corner")},
        },
        "paper": {
            "table1": t1,
            "table2": data["table2PeakLegAxialMN"],
            "figure3Uncertainty": fig3["readingUncertainty"],
        },
        "sweep": [0, 5, 10, 15, 20, 25, 30, 35, 40, 45],
    }
    OUT.write_text(json.dumps(case, separators=(",", ":"), ensure_ascii=False) + "\n")


CORNER_NAMES = {"S0": "SW", "E0": "SE", "N0": "NE", "W0": "NW"}


def faces_next(f):
    return {"S": "E", "E": "N", "N": "W", "W": "S"}[f]


if __name__ == "__main__":
    main()
