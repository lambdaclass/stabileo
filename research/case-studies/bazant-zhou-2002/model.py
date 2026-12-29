"""The two engine models of the Bažant and Zhou (2002) page, and the data the engine test and the page share.

Writes engine/tests/benchmarks/bazant_zhou_2002.json.

- The fall (Eq. 1): the lower part of the tower as an elastic spring of stiffness C = 71 GN/m (a vertical truss bar of
  axial stiffness C) and the upper part of the North Tower as a mass of 58 000 t on top of it. The upper part arrives
  after a free fall through one storey, h = 3.7 m, with v = sqrt(2 g h). In the engine's linear time history (Newmark,
  average acceleration) the impact is a force pulse 2 m v / dt at t = 0 falling linearly to zero at t = dt (the scheme
  integrates it to exactly m v), and the weight m g acts throughout.
- The tower (Appendix I): a uniform cantilever 416 m high (the top of the tower, p. 7) whose total mass follows from the
  paper's Meq = 141 000 t = 44 % of it, and whose bending stiffness gives the paper's first period, T1 = 14 s, by the
  exact first eigenvalue of a uniform cantilever, (beta L)^2 = 1.8751^2. The paper places the equivalent mass on a
  massless cantilever of the height of the impact; its stiffness there is 3 EI / z^3, so 44 % happens at
  z / H = (3 / (0.44 beta^4))^(1/3). The mesh has a node at that height, 41 elements below it and 9 above. The
  aircraft (179 000 kg at 550 km/h, p. 10) strikes that node as a horizontal pulse of its momentum.

Usage: python3 -I research/case-studies/bazant-zhou-2002/model.py
"""
import json
import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / "engine/tests/benchmarks/bazant_zhou_2002.json"
PAPER = json.loads((HERE / "reference-results/paper-data.json").read_text())
P = PAPER["printed"]
G = PAPER["g"]
BETA = 1.875104068711961
DROP_STEPS_PER_PERIOD = 4000
IMPACT_DT = 0.005
IMPACT_DURATION = 16.0
BELOW = 41
ABOVE = 9
PAGE = {
    "ranges": {"massT": [10000.0, 120000.0], "fallM": [0.5, 12.0], "stiffnessGNm": [10.0, 200.0], "nFloors": [1, 10]},
    "frames": 80,
    "deformScale": 60,
}


def sig10(v):
    return float(f"{v:.10g}") + 0.0


def drop_input(mass_kg, fall_m, stiffness_n_per_m):
    mass_t = mass_kg / 1000.0
    k = stiffness_n_per_m / 1000.0
    v = math.sqrt(2 * G * fall_m)
    period = 2 * math.pi * math.sqrt(mass_kg / stiffness_n_per_m)
    dt = sig10(period / DROP_STEPS_PER_PERIOD)
    steps = DROP_STEPS_PER_PERIOD * 3 // 5
    weight = -mass_t * G
    pulse = -2 * mass_t * v / dt
    solver = {
        "nodes": {"1": {"id": 1, "x": 0.0, "y": 0.0}, "2": {"id": 2, "x": 0.0, "y": 1.0}},
        "materials": {"1": {"id": 1, "e": k / 1000.0, "nu": 0.3}},
        "sections": {"1": {"id": 1, "a": 1.0, "iz": 1.0}},
        "elements": {"1": {"id": 1, "type": "truss", "nodeI": 1, "nodeJ": 2, "materialId": 1, "sectionId": 1, "hingeStart": False, "hingeEnd": False}},
        "supports": {"1": {"id": 1, "nodeId": 1, "type": "pinned"}, "2": {"id": 2, "nodeId": 2, "type": "rollerY"}},
        "loads": [],
        "masses": {"nodal": [{"nodeId": 2, "mass": mass_t}]},
    }
    history = [
        {"time": 0.0, "loads": [{"nodeId": 2, "fx": 0.0, "fy": sig10(weight + pulse), "mz": 0.0}]},
        {"time": dt, "loads": [{"nodeId": 2, "fx": 0.0, "fy": sig10(weight), "mz": 0.0}]},
    ]
    return {"solver": solver, "densities": {"1": 0.0}, "timeStep": dt, "nSteps": steps, "method": "newmark", "forceHistory": history}


def tower():
    height = P["freeFall"]["topM"]
    a = P["aircraft"]
    total = a["meqKg"] / a["meqFraction"]
    mu = total / height
    omega = 2 * math.pi / a["periodS"]
    ei = mu * height ** 4 * omega * omega / BETA ** 4
    z = height * (3 / (a["meqFraction"] * BETA ** 4)) ** (1 / 3)
    ys = [z * i / BELOW for i in range(BELOW + 1)] + [z + (height - z) * i / ABOVE for i in range(1, ABOVE + 1)]
    ys = [sig10(y) for y in ys]
    nodes = {str(i + 1): {"id": i + 1, "x": 0.0, "y": y} for i, y in enumerate(ys)}
    elements = {str(i): {"id": i, "type": "frame", "nodeI": i, "nodeJ": i + 1, "materialId": 1, "sectionId": 1, "hingeStart": False, "hingeEnd": False} for i in range(1, len(ys))}
    solver = {
        "nodes": nodes,
        "materials": {"1": {"id": 1, "e": sig10(ei / 1e6), "nu": 0.3}},
        "sections": {"1": {"id": 1, "a": 1000.0, "iz": 1.0}},
        "elements": elements,
        "supports": {"1": {"id": 1, "nodeId": 1, "type": "fixed"}},
        "loads": [],
        "masses": {"line": [{"elementId": i, "massPerLength": sig10(mu / 1000.0)} for i in range(1, len(ys))]},
    }
    impulse = a["massKg"] * a["speedKmH"] / 3.6 / 1000.0
    return solver, BELOW + 1, impulse, total


def impact_input(solver, node, impulse):
    history = [
        {"time": 0.0, "loads": [{"nodeId": node, "fx": sig10(2 * impulse / IMPACT_DT), "fy": 0.0, "mz": 0.0}]},
        {"time": IMPACT_DT, "loads": [{"nodeId": node, "fx": 0.0, "fy": 0.0, "mz": 0.0}]},
    ]
    return {"solver": solver, "densities": {"1": 0.0}, "timeStep": IMPACT_DT, "nSteps": round(IMPACT_DURATION / IMPACT_DT), "method": "newmark", "forceHistory": history}


def main():
    imp = P["impact"]
    solver, node, impulse, total = tower()
    case = {
        "name": "Bažant and Zhou (2002): the fall of the upper part on an elastic lower part, and the tower struck by the aircraft",
        "source": "research/case-studies/bazant-zhou-2002/model.py",
        "g": G,
        "page": PAGE,
        "drop": drop_input(imp["massKg"], imp["fallM"], imp["stiffnessNPerM"]),
        "dropStepsPerPeriod": DROP_STEPS_PER_PERIOD,
        "tower": {"solver": solver, "densities": {"1": 0.0}, "impactNode": node, "impulseKNs": sig10(impulse), "totalMassKg": sig10(total), "modes": 3, "firstSwingS": P["aircraft"]["periodS"] / 2},
        "impact": impact_input(solver, node, impulse),
    }
    OUT.write_text(json.dumps(case, indent=1, sort_keys=True) + "\n")


if __name__ == "__main__":
    main()
