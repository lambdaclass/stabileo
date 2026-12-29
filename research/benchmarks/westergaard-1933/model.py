"""The gravity dam of the Westergaard (1933) page as engine input, and the data the engine test and the page share.

Writes engine/tests/benchmarks/westergaard_1933.json.

The dam is the paper's straight gravity dam with a vertical up-stream face and a triangular cross-section (p. 419):
height H equal to the depth of the reservoir h, base B = 0.8 H, E = 2 000 000 lb/in², concrete of 144 lb/ft³ (p. 433).
A one-metre slice of it is a plane-stress membrane of the engine's three-node shells (constant-strain membrane), meshed
in rows: row j at height H j / N has M + 1 equally spaced nodes across its width, and the top row is a fan of triangles
to the crest. The nodes of the base are fixed; every other node keeps its two in-plane translations and the drilling rotation that
the engine's shell carries with a small penalty (G t / 1000) against the membrane's own rotation. Poisson's
ratio (0.2) is ours: the paper does not use one. Masses are the engine's (lumped, a third of a triangle to each node).
The paper's units are converted with its own constants (Eqs. 10, g = 32.2 ft/s²), so a pound of water weighs a pound.
Values that pass through sines, cosines or square roots of non-squares (the earthquake loads, the added masses) are
written to ten significant digits, so the file regenerates identically on any platform's libm.

Usage: python3 -I research/benchmarks/westergaard-1933/model.py
"""
import json
import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / "engine/tests/benchmarks/westergaard_1933.json"
PAPER = json.loads((HERE / "reference-results/paper-data.json").read_text())
CONST = PAPER["constants"]

FT = 0.3048
LBF = 4.4482216152605
PSI = LBF / (0.0254 * 0.0254)
G = CONST["gFtS2"] * FT
GAMMA_W = CONST["unitWeightWaterTonFt3"] * CONST["tonLb"] * LBF / (FT * FT * FT) / 1000.0
GAMMA_C = CONST["concreteWeightLbFt3"] * LBF / (FT * FT * FT) / 1000.0
BULK = CONST["bulkModulusPsi"] * PSI / 1000.0
E_MPA = CONST["concreteModulusPsi"] * PSI / 1e6
NU = 0.2
BASE_OVER_HEIGHT = 0.8
MESH = {"rows": 24, "columns": 12}
DEFAULT = {"depthFt": 600.0, "period": 4.0 / 3.0, "alpha": 0.1}
PAGE = {
    "ranges": {"depthM": [30.0, 250.0], "period": [0.5, 3.0], "alpha": [0.0, 0.3]},
    "presetsFt": [200.0, 600.0, 800.0],
    "modes": 3,
    "deformScale": 400,
}


def mesh(height, rows, columns):
    base = BASE_OVER_HEIGHT * height
    rows_of_ids, xy, nid = [], [], 0
    for j in range(rows + 1):
        y = height * j / rows
        width = base * (1 - j / rows)
        count = 1 if j == rows else columns + 1
        ids = []
        for i in range(count):
            nid += 1
            xy.append([width * i / columns if count > 1 else 0.0, y])
            ids.append(nid)
        rows_of_ids.append(ids)
    tris = []
    for j in range(rows - 1):
        a, b = rows_of_ids[j], rows_of_ids[j + 1]
        for i in range(columns):
            tris.append([a[i], a[i + 1], b[i + 1]])
            tris.append([b[i + 1], b[i], a[i]])
    apex = rows_of_ids[rows][0]
    last = rows_of_ids[rows - 1]
    for i in range(columns):
        tris.append([last[i], last[i + 1], apex])
    return xy, tris, rows_of_ids


def solver(height, rows, columns):
    xy, tris, ids = mesh(height, rows, columns)
    base = set(ids[0])
    nodes = {str(k + 1): {"id": k + 1, "x": x + 0.0, "y": y + 0.0, "z": 0.0} for k, (x, y) in enumerate(xy)}
    plates = {str(e + 1): {"id": e + 1, "nodes": t, "materialId": 1, "thickness": 1.0} for e, t in enumerate(tris)}
    supports = {}
    for k in range(1, len(xy) + 1):
        fixed = k in base
        supports[str(k)] = {"nodeId": k, "rx": fixed, "ry": fixed, "rz": True, "rrx": True, "rry": True, "rrz": fixed}
    return {
        "nodes": nodes, "materials": {"1": {"id": 1, "e": E_MPA, "nu": NU}}, "sections": {}, "elements": {},
        "supports": supports, "plates": plates, "loads": [],
    }


TERMS = 20000


def c_n(n, depth, period):
    return math.sqrt(1 - 16 * GAMMA_W * depth * depth / (n * n * G * BULK * period * period))


def face(ids, height, rows):
    return [(ids[j][0], height - height * j / rows) for j in range(rows + 1)]


def segment_shares(column, integrate):
    """Consistent nodal shares of a load along the up-stream face: integrate(da, db) gives (int f (db-d)/L, int f (d-da)/L)."""
    out = {}
    for (na, da), (nb, db) in zip(column, column[1:]):
        lo, hi = (nb, db), (na, da)
        to_lo, to_hi = integrate(lo[1], hi[1])
        out[lo[0]] = out.get(lo[0], 0.0) + to_lo
        out[hi[0]] = out.get(hi[0], 0.0) + to_hi
    return out


def water_quake(column, depth, period):
    """Eq. 31 at alpha = 1 (kN per metre of dam), integrated exactly against the linear shape functions of each segment."""
    coef = 8 * GAMMA_W * depth / (math.pi * math.pi)

    def integrate(da, db):
        length = db - da
        a = b = 0.0
        for k in range(TERMS):
            n = 2 * k + 1
            kk = n * math.pi / (2 * depth)
            w = coef / (n * n * c_n(n, depth, period))
            s0 = (math.cos(kk * da) - math.cos(kk * db)) / kk
            s1 = (-db * math.cos(kk * db) + da * math.cos(kk * da)) / kk + (math.sin(kk * db) - math.sin(kk * da)) / (kk * kk)
            a += w * (db * s0 - s1) / length
            b += w * (s1 - da * s0) / length
        return a, b

    return segment_shares(column, integrate)


def hydrostatic(column):
    def integrate(da, db):
        length = db - da
        return GAMMA_W * length * (2 * da + db) / 6, GAMMA_W * length * (da + 2 * db) / 6

    return segment_shares(column, integrate)


def added_mass(column, depth):
    """The body of water of Fig. 3, b = 7/8 sqrt(h y), lumped consistently on the face (tonnes per metre of dam)."""
    rho = GAMMA_W / G * 0.875 * math.sqrt(depth)

    def integrate(da, db):
        length = db - da
        i0 = 2 / 3 * (db * math.sqrt(db) - da * math.sqrt(da))
        i1 = 2 / 5 * (db * db * math.sqrt(db) - da * da * math.sqrt(da))
        return rho * (db * i0 - i1) / length, rho * (i1 - da * i0) / length

    return segment_shares(column, integrate)


def body(xy, tris):
    out = {}
    for t in tris:
        (x1, y1), (x2, y2), (x3, y3) = (xy[k - 1] for k in t)
        third = GAMMA_C * 0.5 * abs((x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1)) / 3
        for k in t:
            out[k] = out.get(k, 0.0) + third
    return out


def sig10(v):
    return float(f"{v:.10g}") + 0.0


def nodal(forces, direction, digits=None):
    loads = []
    for k in sorted(forces):
        v = (sig10(forces[k]) if digits else forces[k]) + 0.0
        loads.append({"type": "nodal", "data": {"nodeId": k, "fx": v if direction == "x" else 0.0, "fy": v if direction == "y" else 0.0, "fz": 0.0, "mx": 0.0, "my": 0.0, "mz": 0.0}})
    return loads


def load_cases(height, period, rows, columns):
    xy, tris, ids = mesh(height, rows, columns)
    column = face(ids, height, rows)
    weights = body(xy, tris)
    return {
        "gravity": nodal({k: -v for k, v in weights.items()}, "y"),
        "hydrostatic": nodal(hydrostatic(column), "x"),
        "inertia": nodal(weights, "x"),
        "water": nodal(water_quake(column, height, period), "x", digits=10),
    }


def main():
    height = DEFAULT["depthFt"] * FT
    xy, tris, ids = mesh(height, MESH["rows"], MESH["columns"])
    masses = added_mass(face(ids, height, MESH["rows"]), height)
    case = {
        "name": "Westergaard (1933): a triangular gravity dam with a vertical up-stream face, as a plane-stress slice",
        "source": "research/benchmarks/westergaard-1933/model.py",
        "units": {"ft": FT, "lbf": LBF, "psi": PSI, "g": G},
        "gammaWater": GAMMA_W,
        "gammaConcrete": GAMMA_C,
        "densityConcrete": GAMMA_C * 1000.0 / G,
        "bulkModulus": BULK,
        "eMpa": E_MPA,
        "nu": NU,
        "baseOverHeight": BASE_OVER_HEIGHT,
        "mesh": MESH,
        "defaults": DEFAULT,
        "page": PAGE,
        "terms": TERMS,
        "sample": solver(height, MESH["rows"], MESH["columns"]),
        "loads": load_cases(height, DEFAULT["period"], MESH["rows"], MESH["columns"]),
        "addedMass": [{"nodeId": k, "mass": 0.0, "massX": sig10(masses[k])} for k in sorted(masses) if masses[k] > 0],
    }
    OUT.write_text(json.dumps(case, indent=1, sort_keys=True) + "\n")


if __name__ == "__main__":
    main()
