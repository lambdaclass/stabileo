"""The dynamic vibration absorber of Ormondroyd and Den Hartog (1928) as an engine model, and the cases the engine test and the page share.

Writes engine/tests/benchmarks/ormondroyd_1928.json.

The paper's system (its Fig. 2): a main mass M hangs from a spring K, the absorber mass m hangs from M on a
spring k, a dashpot c works beside k (damping in the absorber spring, case a) or on m alone (case b), and a
dashpot C beside K damps the main system (case c, Fig. 16). A force P0 sin wt acts on M. In the engine the
masses are nodal masses on a vertical line of nodes held against horizontal motion, the springs and dashpots
are axial connectors (kAxial, cAxial), and the force is a nodal load.

Units are the paper's: lb, in, s, with masses W/g (g = 386 in/s^2, the value that reproduces the paper's
curves; the paper does not state it). The engine is unit-free for this model: it has no materials.

Every case is given by the paper's parameters: the weight W of the main mass, w1 = sqrt(K/M), p = M/m, the
tuning f = wa/w1 with wa = sqrt(k/m) (the paper tunes k/m = K/M, f = 1), c and C in lb s/in, and where c
acts. Usage: python3 -I research/benchmarks/ormondroyd-1928/model.py
"""
import json
import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / "engine/tests/benchmarks/ormondroyd_1928.json"
PAPER = json.loads((HERE / "reference-results/paper-data.json").read_text())
G = PAPER["g"]
LOAD = 1.0
LEVELS = {"ceiling": 3.0, "main": 2.0, "absorber": 1.0, "floor": 0.0}
SEARCH = {"rLo": 0.4, "rHi": 1.8, "points": 281, "zoomPoints": 9, "zoomSteps": 14, "gammaLo": 0.005, "gammaHi": 3.0, "gammaPoints": 25, "outerSteps": 10}


def system(weight, omega1, p, tuning=1.0, c=0.0, big_c=0.0, location="relative", absorber="damped"):
    """absorber: "damped" (with c), "none" (the main system alone) or "locked" (m rigidly fixed to M)."""
    return {"weight": weight, "omega1": omega1, "p": p, "tuning": tuning, "c": c, "C": big_c, "location": location, "absorber": absorber}


def masses(s):
    big_m = s["weight"] / G
    m = big_m / s["p"]
    wa = s["tuning"] * s["omega1"]
    return big_m, big_m * (s["omega1"] * s["omega1"]), m, m * (wa * wa)


def model(s):
    """The engine input of a system: nodes 1 (ceiling), 2 (main mass), 3 (absorber), 4 (floor, for case b)."""
    big_m, big_k, m, k = masses(s)
    nodes = {"1": {"id": 1, "x": 0.0, "z": LEVELS["ceiling"]}, "2": {"id": 2, "x": 0.0, "z": LEVELS["main"]}}
    supports = {"1": {"id": 1, "nodeId": 1, "type": "fixed"}, "2": {"id": 2, "nodeId": 2, "type": "rollerZ"}}
    main = {"id": 1, "nodeI": 1, "nodeJ": 2, "kAxial": big_k}
    if s["C"] > 0:
        main["cAxial"] = s["C"]
    connectors = {"1": main}
    nodal = [{"nodeId": 2, "mass": big_m}]
    if s["absorber"] == "damped":
        nodes["3"] = {"id": 3, "x": 0.0, "z": LEVELS["absorber"]}
        supports["3"] = {"id": 3, "nodeId": 3, "type": "rollerZ"}
        spring = {"id": 2, "nodeI": 2, "nodeJ": 3, "kAxial": k}
        if s["location"] == "relative" and s["c"] > 0:
            spring["cAxial"] = s["c"]
        connectors["2"] = spring
        if s["location"] == "absolute" and s["c"] > 0:
            nodes["4"] = {"id": 4, "x": 0.0, "z": LEVELS["floor"]}
            supports["4"] = {"id": 4, "nodeId": 4, "type": "fixed"}
            connectors["3"] = {"id": 3, "nodeI": 3, "nodeJ": 4, "cAxial": s["c"]}
        nodal.append({"nodeId": 3, "mass": m})
    elif s["absorber"] == "locked":
        nodal[0]["mass"] = big_m + m
    return {
        "nodes": nodes, "materials": {}, "sections": {}, "elements": {}, "supports": supports,
        "loads": [{"type": "nodal", "data": {"nodeId": 2, "fx": 0.0, "fz": LOAD, "my": 0.0}}],
        "connectors": connectors, "masses": {"nodal": nodal},
    }


def geometric(lo, hi, n):
    return [lo * (hi / lo) ** (k / (n - 1)) for k in range(n)]


def main():
    fig12 = PAPER["fig12"]
    fig15 = PAPER["fig15"]
    fig16 = PAPER["fig16"]
    example = PAPER["example"]
    cases = {
        "fig10": {"system": system(100.0, 120.0, PAPER["fig10"]["p"])},
        "fig12": {"system": system(fig12["weight"], fig12["omega1"], fig12["p"]), "c": sorted({q["c"] for q in fig12["peaks"]})},
        "fig13": {"system": system(100.0, 120.0, 20), "c": [round(0.05 * k, 2) for k in range(1, 51)]},
        "fig14": {"weight": 100.0, "omega1": 120.0, "p": [5, 7.5, 10, 12.5, 15, 17.5, 20, 25, 30, 35, 40, 45, 50]},
        "example": {"system": system(example["scaled"]["weight"], example["scaled"]["omega1"], example["p"])},
        "fig15": {"system": system(fig15["weight"], fig15["omega1"], fig15["p"], c=fig15["c"], location="absolute")},
        "fig16": {"system": system(fig16["weight"], fig16["omega1"], fig16["p"]), "C": [0.0, fig16["C"]], "c": [round(0.02 * k, 2) for k in range(5, 51)]},
        "fig7": {"alpha": [round(0.2 * k, 1) for k in range(2, 11)], "inverseP": [round(0.05 * k, 2) for k in range(1, 11)]},
        "modelTest": {"p": PAPER["modelTest"]["p"], "rpm": PAPER["modelTest"]["tunedRpm"]},
        "later": {"mu": [0.01, 0.02, 0.05, 0.1, 0.15, 0.2, 0.25], "gammaForFixedPoints": [0.05, 0.2, 0.5, 2.0]},
    }
    page = {
        "default": system(100.0, 120.0, 20, c=0.32),
        "forcing": 1.0,
        "frf": {"rLo": 0.6, "rHi": 1.4, "points": 321},
        "frames": {"rLo": 0.7, "rHi": 1.3, "points": 61},
        "gammaSweep": [round(v, 6) for v in geometric(0.02, 2.0, 41)],
        "massRatios": [round(v, 6) for v in geometric(0.01, 0.25, 25)],
        "history": {"stepsPerCycle": 50, "cycles": 30},
    }
    samples = [
        system(100.0, 120.0, 20, c=0.32),
        system(20.0, 120.0, 10, c=0.155, location="absolute"),
        system(100.0, 360.0, 50, tuning=0.95, c=0.3, big_c=6.2),
        system(100.0, 120.0, 20, absorber="none"),
        system(100.0, 120.0, 20, absorber="locked"),
    ]
    out = {
        "source": "research/benchmarks/ormondroyd-1928/model.py",
        "units": "lb, in, s; masses W/g",
        "g": G,
        "load": LOAD,
        "levels": LEVELS,
        "search": SEARCH,
        "cases": cases,
        "page": page,
        "samples": [{"system": s, "solver": model(s)} for s in samples],
    }
    OUT.write_text(json.dumps(out, indent=1, sort_keys=True) + "\n")


if __name__ == "__main__":
    main()
