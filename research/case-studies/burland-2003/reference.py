"""The inverted pendulum of the paper (p. 67, Fig. 13) in closed form, independent of the engine and of model.py.

A rigid pole of height h carries the weight W at its top and stands, leaning theta0 when unloaded, on a
foundation whose rotation the ground resists with the stiffness k_alpha. Lowering the ground's rest
level by s under the outer north strip of the circular footprint (Winkler modulus k = k_alpha / J)
adds the moment k s times the strip's first moment of area. Writes reference-results/pendulum.json.
Usage: python3 -I research/case-studies/burland-2003/reference.py
"""
import json
import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
STRIPS = 10


def r(v, digits=9):
    return round(v, digits) + 0.0


def north_strip_first_moment(d):
    """The integral of the chord width times |x| over the outer north strip, one tenth of the diameter wide."""
    rad = d / 2
    a = rad - d / STRIPS
    return 2 / 3 * (rad * rad - a * a) ** 1.5


def solve(ka, w, h, lean, moment_extra):
    """Tilt towards the south (rad): linearised as P-delta is, and the exact rigid-body equilibrium."""
    linear = lean + (w * h * math.sin(lean) + moment_extra) / (ka - w * h * math.cos(lean))
    phi = linear - lean
    for _ in range(100):
        f = ka * phi - moment_extra - w * h * math.sin(lean + phi)
        phi -= f / (ka - w * h * math.cos(lean + phi))
    return linear, lean + phi


def main():
    data = json.loads((HERE / "reference-results/paper-data.json").read_text())
    t, lin, cw = data["tower"], data["linearModels"], data["counterweight"]
    d = t["foundationDiameterM"]["value"]
    j = math.pi * d ** 4 / 64
    w0, h0 = t["weightMN"]["value"] * 1000, t["centreOfGravityM"]["value"]
    stiffness = {
        "winkler": j * lin["winklerModulusMNm3"] * 1000,
        "halfSpace": lin["halfSpaceModulusMNm2"] * 1000 * d ** 3 / 6,
        "counterweight": cw["rotationalStiffnessMNm"] * 1000,
    }
    lowering = 0.05
    cases = []
    for name, ka in stiffness.items():
        for w, h in ((w0, h0), (135000.0, h0), (93000.0, h0), (w0, 18.0)):
            for lean_deg in (0.25, 0.5, 1.0):
                lean = math.radians(lean_deg)
                factor = ka / (w * h * math.cos(lean))
                row = {"stiffness": name, "weight": w, "centreOfGravity": h, "leanDeg": lean_deg, "lambda": r(factor, 12)}
                if factor > 1:
                    linear, exact = solve(ka, w, h, lean, 0.0)
                    extraction = -ka / j * lowering * north_strip_first_moment(d)
                    lowered, _ = solve(ka, w, h, lean, extraction)
                    row |= {"tiltDeg": r(math.degrees(linear), 12), "exactTiltDeg": r(math.degrees(exact), 12),
                            "lowering": lowering, "loweredTiltDeg": r(math.degrees(lowered), 12)}
                cases.append(row)
    out = {
        "about": "Closed-form inverted pendulum on a rotational spring (paper p. 67): critical load factor k_alpha / (W h cos theta0), tilt linearised as P-delta is, exact rigid-body tilt, and the tilt with the ground lowered under the outer north strip.",
        "stiffness": {k: r(v, 6) for k, v in stiffness.items()},
        "factorOfSafety": {k: r(v / (w0 * h0), 12) for k, v in stiffness.items()},
        "settlementWinkler": r(w0 / (lin["winklerModulusMNm3"] * 1000 * math.pi * d * d / 4), 12),
        "cases": cases,
    }
    (HERE / "reference-results/pendulum.json").write_text(json.dumps(out, indent=1) + "\n")


if __name__ == "__main__":
    main()
