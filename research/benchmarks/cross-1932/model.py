"""The frames the engine test and the page share, from Cross (1932) and Pilkey's discussion of it.

Writes engine/tests/benchmarks/cross_1932.json. Two plane frames, units kN and m:

- Cross's Fig. 1: the members, their relative I/L (the numbers in circles) and the fixed-end moments
  he assumed. Cross gives no lengths or loads ("arbitrarily assumed" moments), so the lengths are ours
  and each member carries a load chosen so that its fixed-end moments are exactly his: two equal loads
  at the third points of BC, one load at the third point of CD nearer C, a trapezoidal load on CF
  pointing left, a uniform load on GC pointing right, and a load at the tip of the cantilever beyond E.
  The paper assumes the joints do not move, so B and C are held against translation as D, E and F are.
- Pilkey's two-storey bent (Figs. 10 and 11 of his discussion): spans 16, 24 and 18, storeys 15 and 12
  (his feet entered as metres), his relative stiffnesses, and one load at the middle of the top left
  girder whose fixed-end moments are his -1000. Only the bases are fixed, so the bent sways.

Every member is split into stations for the moment diagrams; I = (I/L) L I_PER_K for every member, so
the relative stiffnesses are the paper's. The member areas are large (the methods treat members as
inextensible). Both the Rust test and the page build the engine models from this file.
Usage: python3 -I research/benchmarks/cross-1932/model.py
"""
import json
import pathlib
from fractions import Fraction as Q

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / "engine/tests/benchmarks/cross_1932.json"

E = 200000.0
I_PER_K = 1e-4
AREA = 10.0
SEGMENTS = 6


def frame(joints, supports, members, extra=None):
    nodes, elements, loads, chains = [], [], [], {}
    ids = {}
    for name, (x, z) in joints.items():
        ids[name] = len(nodes) + 1
        nodes.append([ids[name], x, z])
    for m in members:
        (x0, z0), (x1, z1) = joints[m["start"]], joints[m["end"]]
        length = ((x1 - x0) ** 2 + (z1 - z0) ** 2) ** 0.5
        m["length"] = length
        assert x0 == x1 or z0 == z1, f"{m['name']} is neither horizontal nor vertical; the exact stations assume it is"
        span = Q(x1) - Q(x0) + Q(z1) - Q(z0)
        stations = sorted({Q(k, SEGMENTS) for k in range(SEGMENTS + 1)} | {Q(p["at"]) / abs(span) for p in m.get("points", [])})
        chain = [ids[m["start"]]]
        for s in stations[1:-1]:
            nodes.append([len(nodes) + 1, float(Q(x0) + s * (Q(x1) - Q(x0))), float(Q(z0) + s * (Q(z1) - Q(z0)))])
            chain.append(len(nodes))
        chain.append(ids[m["end"]])
        first = len(elements) + 1
        for k in range(len(chain) - 1):
            elements.append([len(elements) + 1, chain[k], chain[k + 1]])
            if "q" in m:
                qi, qj = m["q"]
                a, b = stations[k], stations[k + 1]
                loads.append({"type": "distributed", "element": len(elements), "qI": float(qi + (Q(qj) - Q(qi)) * a), "qJ": float(qi + (Q(qj) - Q(qi)) * b)})
        for p in m.get("points", []):
            node = chain[stations.index(Q(p["at"]) / abs(span))]
            loads.append({"type": "nodal", "node": node, "fx": p["fx"], "fz": p["fz"]})
        chains[m["name"]] = {"nodes": chain, "elements": list(range(first, len(elements) + 1)), "stations": [float(s * abs(span)) for s in stations]}
        m["i"] = m["k"] * length * I_PER_K
    out = {
        "joints": ids,
        "nodes": nodes,
        "elements": elements,
        "members": members,
        "chains": chains,
        "supports": supports,
        "loads": loads,
    }
    if extra:
        out.update(extra)
    return out


def cross():
    joints = {"A": (0.0, 0.0), "B": (0.0, 5.0), "C": (6.0, 5.0), "D": (10.5, 5.0), "E": (14.5, 5.0), "F": (6.0, 9.0), "G": (6.0, 1.0), "T": (15.5, 5.0)}
    members = [
        {"name": "AB", "start": "A", "end": "B", "k": 2},
        {"name": "BC", "start": "B", "end": "C", "k": 4, "points": [{"at": 2.0, "fx": 0.0, "fz": -75.0}, {"at": 4.0, "fx": 0.0, "fz": -75.0}]},
        {"name": "CD", "start": "C", "end": "D", "k": 5, "points": [{"at": 1.5, "fx": 0.0, "fz": -300.0}]},
        {"name": "DE", "start": "D", "end": "E", "k": 3},
        {"name": "CF", "start": "C", "end": "F", "k": 2, "q": [90.0, 15.0]},
        {"name": "GC", "start": "G", "end": "C", "k": 1, "q": [-37.5, -37.5]},
        {"name": "ET", "start": "E", "end": "T", "k": 3, "cantilever": True, "points": [{"at": 1.0, "fx": 0.0, "fz": -10.0}]},
    ]
    supports = {"A": "fixed", "G": "fixed", "F": "pinned", "D": "pinned", "E": "rollerX", "B": "pinned", "C": "pinned"}
    return frame(joints, supports, members, {
        "free": ["B", "C", "D", "E", "F"],
        "fixedJoints": ["A", "G"],
        "held": ["B", "C"],
        "fem": {"AB": [0, 0], "BC": [-100, -100], "CD": [-200, -100], "DE": [0, 0], "CF": [80, 60], "GC": [-50, -50], "ET": [-10, 0]},
    })


def pilkey():
    xs, levels = [0.0, 16.0, 40.0, 58.0], [0.0, 15.0, 27.0]
    joints = {f"{s}{c}": (x, z) for s, z in enumerate(levels) for c, x in zip("abcd", xs)}
    kc, kg = [0.389, 0.479], [0.144, 0.395, 0.168]
    members = []
    for s in (1, 2):
        for c in "abcd":
            members.append({"name": f"{c}{s}", "start": f"{s - 1}{c}", "end": f"{s}{c}", "k": kc[s - 1], "storey": s})
        for b in range(3):
            m = {"name": f"{s}{'abcd'[b]}{'abcd'[b + 1]}", "start": f"{s}{'abcd'[b]}", "end": f"{s}{'abcd'[b + 1]}", "k": kg[b]}
            if s == 2 and b == 0:
                m["points"] = [{"at": 8.0, "fx": 0.0, "fz": -500.0}]
            members.append(m)
    supports = {f"0{c}": "fixed" for c in "abcd"}
    return frame(joints, supports, members, {
        "free": [f"{s}{c}" for s in (1, 2) for c in "abcd"],
        "fixedJoints": [f"0{c}" for c in "abcd"],
        "floors": [{"level": s, "height": levels[s] - levels[s - 1], "joints": [f"{s}{c}" for c in "abcd"]} for s in (1, 2)],
        "fem": {"2ab": [-1000, -1000]},
    })


def main():
    case = {
        "about": "Cross (1932), Fig. 1, and Pilkey's two-storey bent from the discussion (Figs. 10 and 11). Written by research/benchmarks/cross-1932/model.py.",
        "e": E,
        "nu": 0.3,
        "area": AREA,
        "iPerK": I_PER_K,
        "segments": SEGMENTS,
        "cycles": 16,
        "cross": cross(),
        "pilkey": pilkey(),
    }
    OUT.write_text(json.dumps(case, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
