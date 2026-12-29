"""Writes engine/tests/benchmarks/billah_1991.json, the bridge model the native test and the page share.

The 1940 Tacoma Narrows Bridge as one 3D frame: two cables over two towers into the side spans,
hangers every 50 ft, two plate girders joined by floor beams and a lateral X-bracing. Geometry from
WSDOT's statistical profile, the cable and deck properties from Song et al. (2022, Table 2), mass and
mass moment of inertia from Billah and Scanlan (1991), all in reference-results/paper-data.json; what
no source gives is marked "assumed" below and in README.md.
Usage: python3 -I research/case-studies/billah-1991/model.py
"""
import json
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / "engine/tests/benchmarks/billah_1991.json"
FT = 0.3048
G = 9.81
ALPHA = 1.2e-5
CABLE_LOW_POINT_FT = 6
TOWER_STRUTS = [-35.0, -8.0, 36.0]
ASSUMED = {
    "girder": {"a": 0.08, "iz": 0.01},
    "floorBeam": {"a": 0.02, "iy": 0.02, "iz": 0.002, "j": 1e-4},
    "bracing": {"a": 0.005},
    "hanger": {"a": 0.0025},
    "tie": {"a": 0.005},
    "cable": {"iy": 1e-4, "iz": 1e-4, "j": 2e-4},
    "towerLeg": {"a": 0.6, "iy": 1.0, "iz": 1.0, "j": 1.0},
    "towerStrut": {"a": 0.1, "iy": 0.05, "iz": 0.05, "j": 0.05},
}


def r(v, digits=9):
    return round(v, digits) + 0.0


def main():
    data = json.loads((HERE / "reference-results/paper-data.json").read_text())
    p, b, s = data["paper"], data["bridge"], data["song2022"]
    span = b["mainSpanFt"]["value"] * FT
    side = b["sideSpanFt"]["value"] * FT
    panel = b["hangerSpacingFt"]["value"] * FT
    half_width = b["cableSpacingFt"]["value"] * FT / 2
    sag = span / b["sagRatio"]["value"]
    low = CABLE_LOW_POINT_FT * FT
    top = low + sag
    base = top - b["towerAbovePiersFt"]["value"] * FT
    leg_base = b["towerLegSpacingBaseFt"]["value"] * FT / 2

    mass = 2 * p["massKgPerM"]["value"] / 1000
    cable_mass = s["cableMassKgPerM"]["value"] / 1000
    deck_mass = mass - 2 * cable_mass
    inertia = p["inertiaKgM2PerM"]["value"] / 1000
    edge_share = (inertia - 2 * cable_mass * half_width ** 2) / (deck_mass * half_width ** 2)
    load = mass * G / 2
    tension = load * span ** 2 / (8 * sag)
    side_sag = load * side ** 2 / (8 * tension)

    n_main, n_side = round(span / panel), round(side / panel)
    stations = [(-span / 2 - side) + k * panel for k in range(n_side + 1)]
    stations += [-span / 2 + k * panel for k in range(1, n_main + 1)]
    stations += [span / 2 + k * panel for k in range(1, n_side + 1)]
    towers = {n_side, n_side + n_main}
    ends = {0, len(stations) - 1}

    def cable_z(x):
        if abs(x) <= span / 2 + 1e-9:
            return low + sag * (2 * x / span) ** 2
        u = (abs(x) - span / 2) / side
        return top + (low - top) * u - 4 * side_sag * u * (1 - u)

    nodes, elements, masses, weights = [], [], [], []
    ids = {}

    def node(key, x, y, z):
        nodes.append([len(nodes) + 1, r(x), r(y), r(z)])
        ids[key] = len(nodes)

    def element(role, i, j):
        elements.append([len(elements) + 1, role, ids[i], ids[j]])

    for k, x in enumerate(stations):
        trib = panel / 2 if k in ends else panel
        for side_key, y in (("L", -half_width), ("R", half_width)):
            node(("girder", side_key, k), x, y, 0)
            node(("cable", side_key, k), x, y, cable_z(x))
            masses.append([ids[("girder", side_key, k)], r(edge_share * deck_mass * trib / 2)])
            masses.append([ids[("cable", side_key, k)], r(cable_mass * trib)])
        node(("centre", k), x, 0, 0)
        masses.append([ids[("centre", k)], r((1 - edge_share) * deck_mass * trib)])
    for nid, m in masses:
        weights.append([nid, r(-m * G)])

    for k in range(len(stations)):
        element("floorBeam", ("girder", "L", k), ("centre", k))
        element("floorBeam", ("centre", k), ("girder", "R", k))
        for side_key in "LR":
            if k not in towers and k not in ends:
                element("hanger", ("cable", side_key, k), ("girder", side_key, k))
    for k in range(len(stations) - 1):
        for side_key in "LR":
            element("girder", ("girder", side_key, k), ("girder", side_key, k + 1))
            element("cable", ("cable", side_key, k), ("cable", side_key, k + 1))
        element("bracing", ("girder", "L", k), ("girder", "R", k + 1))
        element("bracing", ("girder", "R", k), ("girder", "L", k + 1))
    middle = stations.index(0.0)
    for side_key in "LR":
        for k in (middle - 1, middle + 1):
            element("tie", ("cable", side_key, middle), ("girder", side_key, k))

    e_mpa = s["elasticModulusGPa"]["value"] * 1000
    levels = [base] + TOWER_STRUTS
    for t, k in enumerate(sorted(towers)):
        x = stations[k]
        for side_key, sign in (("L", -1), ("R", 1)):
            for lev, z in enumerate(levels):
                y = sign * (leg_base + (half_width - leg_base) * (z - base) / (top - base))
                node(("leg", t, side_key, lev), x, y, z)
            chain = [("leg", t, side_key, lev) for lev in range(len(levels))] + [("cable", side_key, k)]
            for a, c in zip(chain, chain[1:]):
                element("towerLeg", a, c)
        for lev in range(1, len(levels)):
            element("towerStrut", ("leg", t, "L", lev), ("leg", t, "R", lev))
        element("towerStrut", ("cable", "L", k), ("cable", "R", k))

    node_at = {n[0]: n for n in nodes}
    mass_of = dict(masses)
    prestrain = []
    for eid, role, i, j in elements:
        a, c = node_at[i], node_at[j]
        length = sum((c[d] - a[d]) ** 2 for d in (1, 2, 3)) ** 0.5
        if role == "cable":
            force = tension * length / abs(c[1] - a[1])
        elif role == "hanger":
            k = min(range(len(stations)), key=lambda q: abs(stations[q] - a[1]))
            girder = j if c[3] < a[3] else i
            force = (mass_of[girder] + mass_of[ids[("centre", k)]] / 2) * G
        else:
            continue
        area = s["cableAreaM2"]["value"] if role == "cable" else ASSUMED["hanger"]["a"]
        prestrain.append([eid, r(-force / (e_mpa * 1000 * area * ALPHA))])

    supports = []
    for t in range(2):
        for side_key in "LR":
            supports.append([ids[("leg", t, side_key, 0)], "fixed"])
    for k in sorted(towers):
        for side_key in "LR":
            supports.append([ids[("girder", side_key, k)], "bearing"])
    for k in sorted(ends):
        for side_key in "LR":
            supports.append([ids[("girder", side_key, k)], "end"])
            supports.append([ids[("cable", side_key, k)], "anchor"])

    sections = {
        "girder": {"id": 1, "a": ASSUMED["girder"]["a"], "iy": s["deckInertiaM4"]["value"] / 2, "iz": ASSUMED["girder"]["iz"], "j": s["deckTorsionM4"]["value"] / 2},
        "floorBeam": {"id": 2, **ASSUMED["floorBeam"]},
        "bracing": {"id": 3, "a": ASSUMED["bracing"]["a"], "iy": 0.0, "iz": 0.0, "j": 0.0},
        "hanger": {"id": 4, "a": ASSUMED["hanger"]["a"], "iy": 0.0, "iz": 0.0, "j": 0.0},
        "tie": {"id": 8, "a": ASSUMED["tie"]["a"], "iy": 0.0, "iz": 0.0, "j": 0.0},
        "cable": {"id": 5, "a": s["cableAreaM2"]["value"], **ASSUMED["cable"]},
        "towerLeg": {"id": 6, **ASSUMED["towerLeg"]},
        "towerStrut": {"id": 7, **ASSUMED["towerStrut"]},
    }
    case = {
        "id": "billah-1991",
        "about": "The 1940 Tacoma Narrows Bridge as one 3D frame (m, kN, MPa, t). Generated by research/case-studies/billah-1991/model.py from reference-results/paper-data.json. x along the bridge from midspan, y across (cables and girders at +-B/2), z up from the girders' axis. Hangers and lateral bracing are trusses; cables, girders, floor beams and towers are frames. masses: lumped mass per node (t), the girder lines carrying the share of the deck mass that, with the cables at +-B/2, gives the paper's mass moment of inertia. deadLoad: the weight of those masses, fz (kN) per node. prestrain: a uniform temperature change per cable and hanger (alpha given) that shortens each by the stretch of its dead-load tension (cables H L / |dx|, hangers the weight of their girder node and half the floor-beam centre), so that under the dead load the cables hang at the stated sag. Supports: fixed tower legs; girders on bearings at the towers and at the ends (uy, uz held), tied along the bridge only to the cables at midspan by four diagonal ties; cables anchored at the ends of the side spans (ux, uy, uz, rx).",
        "nodes": nodes,
        "elements": elements,
        "trusses": ["hanger", "bracing", "tie"],
        "sections": sections,
        "material": {"e": e_mpa, "nu": 0.3},
        "supports": supports,
        "supportTypes": {
            "fixed": [True, True, True, True, True, True],
            "bearing": [False, True, True, False, False, False],
            "end": [False, True, True, False, False, False],
            "anchor": [True, True, True, True, False, False],
        },
        "masses": masses,
        "prestrain": {"alpha": ALPHA, "dtUniform": prestrain},
        "deadLoad": weights,
        "stations": [r(x) for x in stations],
        "towers": sorted(towers),
        "geometry": {
            "span": r(span), "side": r(side), "panel": r(panel), "halfWidth": r(half_width), "sag": r(sag), "sideSag": r(side_sag),
            "cableLow": r(low), "towerTop": r(top), "towerBase": r(base), "girderDepth": r(b["girderDepthFt"]["value"] * FT),
        },
        "mass": {"total": r(mass), "cable": cable_mass, "deck": r(deck_mass), "edgeShare": r(edge_share), "polarInertia": inertia},
        "statics": {"weightPerCable": r(load), "horizontalTension": r(tension)},
        "girderTorsion": {"j": s["deckTorsionM4"]["value"] / 2, "shearModulusMPa": r(e_mpa / 2.6)},
        "inverseIteration": {"maxIter": 60, "tolerance": 1e-12, "scale": 1e-3, "iterations": 12},
    }
    OUT.write_text(json.dumps(case, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
