"""The plane frame of the Fajfar (2000) page as engine input, and the data the engine test and the page share.

Writes engine/tests/benchmarks/fajfar_2000.json.

The frame has the test building's geometry (Fig. 4: two bays of 4.0 and 6.0 m, storeys of 3.5, 3.0, 3.0 and 3.0 m)
and its storey masses (87, 86, 86, 83 t). The building's three parallel frames act as one plane frame: every member
stands for the three members of its line, so its area, second moment and plastic moment are the sums of the three
(columns 40/40, the central column of the middle frame 45/45, beams 30/45). The paper gives neither the
reinforcement nor the stiffness of its model, so both are ours: E I = 18.6 GPa times the gross second moment, and
plastic moments of 190 kN m per beam, 250 kN m per 40/40 column and 310 kN m per 45/45 column, chosen so that the
idealised period and yield acceleration come near the paper's (0.79 s and 0.39 g). Members are elastic-perfectly
plastic at their ends (the engine's 3D event-to-event plastic analysis); every free node is held out of the plane.
A storey's mass and lateral force are shared by its three nodes in proportion to their tributary width.

Usage: python3 -I research/benchmarks/fajfar-2000/model.py
"""
import json
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / "engine/tests/benchmarks/fajfar_2000.json"
PAPER = json.loads((HERE / "reference-results/paper-data.json").read_text())
EX = PAPER["example"]

BAYS = EX["bays"]
STOREYS = EX["storeyHeights"]
MASSES = EX["masses"]
E_EFFECTIVE = 18600.0
MP = {"beam": 190.0, "column": 250.0, "centralColumn": 310.0}
LINES = 3
SPECTRUM = {"g": PAPER["g"], "atZero": 1.0, "plateau": 2.5, "tb": 0.15, "tc": 0.6, "cutOff": 3.0}
PAGE = {
    "default": {"pattern": "paper", "ag": 0.6, "tc": 0.6},
    "ranges": {"ag": [0.05, 1.0], "tc": [0.2, 1.2]},
    "levels": [0.15, 0.3, 0.6],
    "ductilities": [1.5, 2, 3, 4, 6],
    "deformScale": 10,
}


def rect(b, h):
    return {"a": b * h, "i": b * h * h * h / 12.0}


def sections():
    col = rect(0.4, 0.4)
    central = rect(0.45, 0.45)
    beam = rect(0.3, 0.45)
    lines = {
        1: {"a": LINES * col["a"], "i": LINES * col["i"], "mp": LINES * MP["column"]},
        2: {"a": 2 * col["a"] + central["a"], "i": 2 * col["i"] + central["i"], "mp": 2 * MP["column"] + MP["centralColumn"]},
        3: {"a": LINES * col["a"], "i": LINES * col["i"], "mp": LINES * MP["column"]},
        4: {"a": LINES * beam["a"], "i": LINES * beam["i"], "mp": LINES * MP["beam"]},
    }
    return lines


def node_id(column, floor):
    return 1 + 3 * floor + column


def geometry():
    xs = [0.0, BAYS[0], BAYS[0] + BAYS[1]]
    zs = [0.0]
    for h in STOREYS:
        zs.append(zs[-1] + h)
    nodes = []
    for f, z in enumerate(zs):
        for c, x in enumerate(xs):
            nodes.append({"id": node_id(c, f), "x": x, "y": 0.0, "z": z})
    elements = []
    for f in range(4):
        for c in range(3):
            elements.append({"id": len(elements) + 1, "nodeI": node_id(c, f), "nodeJ": node_id(c, f + 1), "sectionId": c + 1, "kind": "column"})
    for f in range(1, 5):
        for c in range(2):
            elements.append({"id": len(elements) + 1, "nodeI": node_id(c, f), "nodeJ": node_id(c + 1, f), "sectionId": 4, "kind": "beam"})
    return xs, zs, nodes, elements


def shares(xs):
    width = xs[-1] - xs[0]
    trib = [(xs[1] - xs[0]) / 2.0, (xs[2] - xs[0]) / 2.0, (xs[2] - xs[1]) / 2.0]
    return [t / width for t in trib]


def solver_input(loads):
    xs, zs, nodes, elements = geometry()
    secs = sections()
    supports = {}
    for c in range(3):
        n = node_id(c, 0)
        supports[str(n)] = {"nodeId": n, "rx": True, "ry": True, "rz": True, "rrx": True, "rry": True, "rrz": True}
    for f in range(1, 5):
        for c in range(3):
            n = node_id(c, f)
            supports[str(n)] = {"nodeId": n, "rx": False, "ry": True, "rz": False, "rrx": True, "rry": False, "rrz": True}
    return {
        "nodes": {str(n["id"]): n for n in nodes},
        "materials": {"1": {"id": 1, "e": E_EFFECTIVE, "nu": 0.2}},
        "sections": {str(k): {"id": k, "a": s["a"], "iy": s["i"], "iz": s["i"], "j": 2.0 * s["i"]} for k, s in secs.items()},
        "elements": {str(e["id"]): {
            "id": e["id"], "type": "frame", "nodeI": e["nodeI"], "nodeJ": e["nodeJ"], "materialId": 1, "sectionId": e["sectionId"],
            "releaseMyStart": False, "releaseMyEnd": False, "releaseMzStart": False, "releaseMzEnd": False, "releaseTStart": False, "releaseTEnd": False,
        } for e in elements},
        "supports": supports,
        "loads": loads,
    }


def lateral_loads(phi):
    xs, _, _, _ = geometry()
    sh = shares(xs)
    top = MASSES[3] * phi[3]
    loads = []
    for f in range(1, 5):
        p = MASSES[f - 1] * phi[f - 1] / top
        for c in range(3):
            loads.append({"type": "nodal", "data": {"nodeId": node_id(c, f), "fx": p * sh[c], "fy": 0.0, "fz": 0.0, "mx": 0.0, "my": 0.0, "mz": 0.0}})
    return loads


def plastic_input(phi):
    secs = sections()
    return {
        "solver": solver_input(lateral_loads(phi)),
        "sections": {str(k): {"a": s["a"], "iy": s["i"], "iz": s["i"], "materialId": 1} for k, s in secs.items()},
        "materials": {"1": {"fy": 1.0}},
        "mpOverrides": {str(k): [s["mp"], s["mp"]] for k, s in secs.items()},
        "maxHinges": 60,
    }


def modal_masses():
    xs, _, _, _ = geometry()
    sh = shares(xs)
    return [{"nodeId": node_id(c, f), "mass": 0.0, "massX": MASSES[f - 1] * sh[c]} for f in range(1, 5) for c in range(3)]


def main():
    xs, zs, nodes, elements = geometry()
    secs = sections()
    case = {
        "name": "Fajfar (2000), the N2 method: a four-storey plane frame with the test building's geometry and masses",
        "source": "research/benchmarks/fajfar-2000/model.py",
        "xs": xs,
        "zs": zs,
        "masses": MASSES,
        "shares": shares(xs),
        "phi": {"paper": EX["phi"], "uniform": [1.0, 1.0, 1.0, 1.0]},
        "eEffective": E_EFFECTIVE,
        "mpPerMember": MP,
        "sections": {str(k): s for k, s in secs.items()},
        "nodes": nodes,
        "elements": elements,
        "spectrum": SPECTRUM,
        "page": PAGE,
        "modal": {"modes": 3, "densities": {"1": 0.0}},
        "sample": plastic_input(EX["phi"]),
        "modalMasses": modal_masses(),
    }
    OUT.write_text(json.dumps(case, indent=1, sort_keys=True) + "\n")


if __name__ == "__main__":
    main()
