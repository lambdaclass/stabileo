"""The suspended cable of Irvine's Caltech report DYNL-108 (1974) as an engine model, and the cases the engine test and the page share.

Writes engine/tests/benchmarks/irvine_1974.json.

The cable hangs between two pinned supports at the same level, its nodes on the parabola z = -4 d x (l - x) / l^2,
as a chain of plane frame members with a tiny bending stiffness (EI = kappa H l^2). Its weight w per unit span
is a nodal load w l / n at every interior node, and its tension is built in as a lack of fit: each member gets the
uniform thermal strain -N/(EA) with N = H L / dx, H = w l^2 / (8 d), so that in the drawn shape the members carry
exactly the funicular tension and the dead load leaves every node where it is. The mass w/g per unit span is lumped
at the interior nodes and moves vertically only: like the theory, the model leaves out the longitudinal inertia.

Cases come from the report's worked examples, in their original imperial units converted exactly. A run is given by
the case, the ratio span/sag and a factor on EA. Usage: python3 -I research/benchmarks/irvine-1974/model.py
"""
import json
import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / "engine/tests/benchmarks/irvine_1974.json"
PAPER = json.loads((HERE / "reference-results/paper-data.json").read_text())
G = PAPER["g"]
FT = 0.3048
LBF = 4.4482216152605e-3
PSI = 6.894757293168361
IN2 = 6.4516e-4
ELEMENTS = 64
KAPPA = 1e-6
ALPHA = 1e-5
ITERATION = {"scale": 1e-2, "pdeltaMaxIter": 30, "pdeltaTolerance": 1e-9, "tolerance": 1e-9, "maxIterations": 60, "subspace": 3}
POINT_LOAD = 1e-5
TARGETS = [0.15, 0.3, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0, 2.25, None, 2.75, 3.0, 3.5, 4.0, 4.5, 5.0, 6.0, 7.0, 8.5, 10.0]


def case_si(key):
    imp = PAPER["cases"][key]["imperial"]
    span = imp["spanFt"] * FT
    ratio = imp["spanOverSag"] if "spanOverSag" in imp else imp["spanFt"] / imp["sagFt"]
    return {
        "span": span,
        "spanOverSag": ratio,
        "w": imp["weightLbPerFt"] * LBF / FT,
        "modulus": imp["modulusPsi"] * PSI,
        "area": imp["areaIn2"] * IN2,
    }


CASES = {key: case_si(key) for key in ("fox", "roof", "bridge")}


def geometry(case, ratio):
    span = case["span"]
    sag = span / ratio
    xs = [(span * i) / ELEMENTS for i in range(ELEMENTS + 1)]
    zs = [((-4.0 * sag) * x * (span - x)) / (span * span) + 0.0 for x in xs]
    return span, sag, xs, zs


def properties(case, ratio, ea_scale):
    span, sag, xs, zs = geometry(case, ratio)
    h = (case["w"] * span * span) / (8.0 * sag)
    area = case["area"] * ea_scale
    ea = case["modulus"] * area
    lengths = []
    for e in range(ELEMENTS):
        dx = xs[e + 1] - xs[e]
        dz = zs[e + 1] - zs[e]
        lengths.append((dx, math.sqrt(dx * dx + dz * dz)))
    le = math.fsum(length * length * length / (dx * dx) for dx, length in lengths)
    t = case["w"] * span / h
    lam2 = t * t * span * ea / (h * le)
    return {"span": span, "sag": sag, "xs": xs, "zs": zs, "H": h, "ea": ea, "area": area, "lengths": lengths, "Le": le, "lambda2": lam2}


def model(key, ratio, ea_scale):
    """The engine input: nodes, the frame chain, pinned ends, the dead load and the prestrain."""
    case = CASES[key]
    p = properties(case, ratio, ea_scale)
    span, xs, zs, h, ea = p["span"], p["xs"], p["zs"], p["H"], p["ea"]
    inertia = KAPPA * h * span * span / case["modulus"]
    nodes = {str(i + 1): {"id": i + 1, "x": xs[i], "z": zs[i]} for i in range(ELEMENTS + 1)}
    elements = {
        str(e + 1): {"id": e + 1, "type": "frame", "nodeI": e + 1, "nodeJ": e + 2, "materialId": 1, "sectionId": 1, "hingeStart": False, "hingeEnd": False}
        for e in range(ELEMENTS)
    }
    load = -(case["w"] * span) / ELEMENTS
    loads = [{"type": "nodal", "data": {"nodeId": i + 1, "fx": 0.0, "fz": load, "my": 0.0}} for i in range(1, ELEMENTS)]
    for e, (dx, length) in enumerate(p["lengths"]):
        tension = h * length / dx
        loads.append({"type": "thermal", "data": {"elementId": e + 1, "dtUniform": -tension / (ea * ALPHA), "dtGradient": 0.0, "alpha": ALPHA}})
    return {
        "nodes": nodes,
        "materials": {"1": {"id": 1, "e": case["modulus"] / 1000.0, "nu": 0.3}},
        "sections": {"1": {"id": 1, "a": p["area"], "iz": inertia}},
        "elements": elements,
        "supports": {"1": {"id": 1, "nodeId": 1, "type": "pinned"}, "2": {"id": 2, "nodeId": ELEMENTS + 1, "type": "pinned"}},
        "loads": loads,
    }


def ratio_for(case, target):
    """span/sag whose lambda equals target * pi on the model (bisection on log(span/sag)), rounded to 3 decimals."""
    lo, hi = math.log(5.0), math.log(5000.0)
    want = (target * math.pi) ** 2
    for _ in range(200):
        mid = 0.5 * (lo + hi)
        if properties(case, math.exp(mid), 1.0)["lambda2"] > want:
            lo = mid
        else:
            hi = mid
    return round(math.exp(0.5 * (lo + hi)), 3)


def main():
    fox = CASES["fox"]
    frames = [50.0 if t is None else ratio_for(fox, t) for t in TARGETS]
    out = {
        "g": G,
        "elements": ELEMENTS,
        "kappa": KAPPA,
        "alpha": ALPHA,
        "iteration": ITERATION,
        "pointLoad": POINT_LOAD,
        "cases": CASES,
        "frames": frames,
        "runs": {
            "fox": {"case": "fox", "spanOverSag": CASES["fox"]["spanOverSag"], "eaScale": 1.0},
            "roof": {"case": "roof", "spanOverSag": CASES["roof"]["spanOverSag"], "eaScale": 1.0},
            "bridge": {"case": "bridge", "spanOverSag": CASES["bridge"]["spanOverSag"], "eaScale": 1.0},
            "taut": {"case": "fox", "spanOverSag": 400.0, "eaScale": 1.0},
            "inextensible": {"case": "fox", "spanOverSag": 50.0, "eaScale": 100.0},
        },
        "crossover": {"case": "fox", "spanOverSag": 50.0, "brackets": [[0.4, 0.9], [1.8, 3.6]], "tolerance": 1e-10},
        "page": {"default": {"case": "fox", "spanOverSag": 50.0, "eaScale": 1.0}, "ranges": {"spanOverSag": [10.0, 400.0], "eaScale": [0.1, 10.0]}},
        "sample": {"run": {"case": "roof", "spanOverSag": 20.0, "eaScale": 0.5}, "solver": model("roof", 20.0, 0.5)},
    }
    OUT.write_text(json.dumps(out, indent=1, sort_keys=True) + "\n")


if __name__ == "__main__":
    main()
