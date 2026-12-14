"""Independent reference for the Mander, Priestley and Park (1988) page: the stress-strain curves and the
moment-curvature of the two columns, in standard-library Python with no engine code.

Reads engine/tests/benchmarks/mander_1988.json (written by model.py) and writes
reference-results/reference.json:

- the Mander curve of each column's core and cover at fixed strains (Eq. 3, cover line to eps_sp),
- for each column, confined and unconfined: the axial load applied first at zero curvature, then the
  curvature raised in small steps; at every step the axial strain at the centroid is found by Newton's
  method so that the fibres carry the axial load. The steel keeps its history (bilinear, kinematic
  hardening, return mapping). The march ends at first hoop fracture (the extreme core fibre reaches eps_cu)
  for the confined column and where the extreme fibre reaches the spalling strain for the unconfined one,
- the curvature at first yield of the lowest bar and at the end of the march, and the moment at forty
  curvatures up to that end, which the engine test reproduces,
- every state computed as the engine computes it, with each fibre loaded straight from zero to its strain,
  and again with the steel keeping its history from step to step (the column's real path), to show how far
  apart the two are,
- the same moments with every fibre split in two along each direction, for the size of the discretization error.

Signs: compression negative, strain eps = eps0 - phi*y, so a positive curvature phi compresses the fibres
above the centroid (y > 0); the moment M = -sum(sigma A y) is positive then. Usage:
python3 -I research/benchmarks/mander-1988/reference.py
"""
import json
import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
CASE = json.loads((ROOT / "engine/tests/benchmarks/mander_1988.json").read_text())
OUT = HERE / "reference-results/reference.json"
POINTS = 40


def mander(mat):
    """The stress function (MPa, compression negative) of a concrete_mander fibre; no tension."""
    fco, fcc, eco = mat["fco"], mat["fcc"], mat["eps_co"]
    ec = 5000.0 * math.sqrt(fco)
    ecc = eco * (1.0 + 5.0 * (fcc / fco - 1.0))
    r = ec / (ec - fcc / ecc)
    cu, sp = mat.get("eps_cu", math.inf), mat.get("eps_sp")

    def curve(e):
        x = e / ecc
        return fcc * x * r / (r - 1.0 + x ** r)

    s2 = curve(2.0 * eco)

    def stress(eps):
        if eps >= 0.0:
            return 0.0
        e = -eps
        if e > cu:
            return 0.0
        if sp is not None:
            if e >= sp:
                return 0.0
            if e > 2.0 * eco:
                return -s2 * (sp - e) / (sp - 2.0 * eco)
        return -curve(e)

    return stress


class Steel:
    """Bilinear steel with kinematic hardening; post-yield slope alpha*E."""

    def __init__(self, mat):
        self.e, self.fy = mat["e"], mat["fy"]
        self.h = mat["hardening_ratio"] * self.e / (1.0 - mat["hardening_ratio"])
        self.plastic, self.back = 0.0, 0.0

    def stress(self, eps, commit=False):
        trial = self.e * (eps - self.plastic) - self.back
        plastic, back = self.plastic, self.back
        if abs(trial) > self.fy:
            d = (abs(trial) - self.fy) / (self.e + self.h)
            sign = 1.0 if trial > 0 else -1.0
            plastic += sign * d
            back += sign * self.h * d
        if commit:
            self.plastic, self.back = plastic, back
        return self.e * (eps - plastic)


class Section:
    def __init__(self, fibers, mats):
        self.fibers = fibers
        laws = [mander(mats[0]), mander(mats[1])]
        self.steel = {k: Steel(mats[2]) for k, f in enumerate(fibers) if f[3] == 2}
        self.laws = [self.steel[k].stress if f[3] == 2 else laws[f[3]] for k, f in enumerate(fibers)]

    def forces(self, eps0, phi, commit=False):
        n, m = [], []
        for k, (y, _, area, mat) in enumerate(self.fibers):
            e = eps0 - phi * y
            s = (self.laws[k](e, commit) if mat == 2 else self.laws[k](e)) * area * 1000.0
            n.append(s)
            m.append(-s * y)
        return math.fsum(n), math.fsum(m)

    def solve_axial(self, phi, target, guess):
        """The eps0 nearest the guess with N(eps0, phi) = target: a sign change searched outwards from the
        guess in growing steps, then the Illinois false-position method inside it."""
        f = lambda e: self.forces(e, phi)[0] - target
        tol = 1e-12 * abs(target) + 1e-9
        f0 = f(guess)
        if abs(f0) < tol:
            return guess
        bracket = None
        step = 1e-7
        left, fl, right, fr = guess, f0, guess, f0
        while bracket is None and step < 0.05:
            nl, nr = guess - step, guess + step
            gl, gr = f(nl), f(nr)
            if fr * gr <= 0:
                bracket = (right, fr, nr, gr)
            elif fl * gl <= 0:
                bracket = (nl, gl, left, fl)
            left, fl, right, fr = nl, gl, nr, gr
            step *= 1.5
        if bracket is None:
            raise ArithmeticError(f"no axial equilibrium at curvature {phi}")
        a, fa, b, fb = bracket
        side = 0
        for _ in range(300):
            c = (a * fb - b * fa) / (fb - fa)
            fc = f(c)
            if abs(fc) < tol or abs(b - a) < 1e-15:
                return c
            if fc * fb < 0:
                a, fa = b, fb
                side = 0
            else:
                fa = fa / 2.0 if side == -1 else fa
                side = -1
            b, fb = c, fc
        return c


STEP = 2e-4


def limits(case, variant):
    """Where the march ends: the height of the controlling fibre and its strain there; and the lowest bar."""
    conf, mats = case["confinement"], case["materials"][variant]
    if case["input"]["shape"] == "circular":
        core_top, outer = conf["ds"] / 2000.0, case["input"]["diameter"] / 2000.0
    else:
        core_top, outer = conf["dc"] / 2000.0, case["input"]["depth"] / 2000.0
    if variant == "confined":
        return core_top, -mats[0]["eps_cu"]
    return outer, -mats[1]["eps_sp"]


def march(case, variant, phis=None, history=False):
    """The axial load at zero curvature, then the curvature in steps of STEP (and at each of `phis`).

    With `history` the steel keeps its plastic strain from step to step (the column's real path); without
    it every state is computed with the fibres loaded straight from zero to their strains, as the engine
    does. Returns the curvature at the end, at first yield of the lowest bar, why it ended, and the points
    at `phis`."""
    mats = case["materials"][variant]
    sec = Section(case["fibers"], mats)
    target = -case["confinement"]["axialLoad"]
    limit_y, limit = limits(case, variant)
    low_bar = min(f[0] for f in case["fibers"] if f[3] == 2)
    ey = mats[2]["fy"] / mats[2]["e"]
    eps0 = sec.solve_axial(0.0, target, -1e-4)
    sec.forces(eps0, 0.0, commit=history)
    phi, phi_y, end, points = 0.0, None, "limit", []
    goals = list(phis or [])
    while True:
        nxt = phi + STEP
        if goals and goals[0] <= nxt:
            nxt = goals[0]
        try:
            e = sec.solve_axial(nxt, target, eps0)
        except ArithmeticError:
            end = "axial"
            break
        if phis is None and e - nxt * limit_y < limit:
            lo, hi = phi, nxt
            for _ in range(60):
                mid = 0.5 * (lo + hi)
                if sec.solve_axial(mid, target, eps0) - mid * limit_y < limit:
                    hi = mid
                else:
                    lo = mid
            nxt = 0.5 * (lo + hi)
            e = sec.solve_axial(nxt, target, eps0)
            goals = None
        if phi_y is None and e - nxt * low_bar >= ey:
            lo, hi = phi, nxt
            for _ in range(60):
                mid = 0.5 * (lo + hi)
                if sec.solve_axial(mid, target, eps0) - mid * low_bar >= ey:
                    hi = mid
                else:
                    lo = mid
            phi_y = 0.5 * (lo + hi)
        sec.forces(e, nxt, commit=history)
        phi, eps0 = nxt, e
        if phis is not None and goals and phi == goals[0]:
            points.append({"phi": phi, "eps0": eps0, "moment": sec.forces(eps0, phi)[1]})
            goals.pop(0)
            if not goals:
                break
        if goals is None:
            break
    return phi, phi_y, end, points


def load_model():
    import importlib.util
    spec = importlib.util.spec_from_file_location("mander_model", HERE / "model.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def refined_moments(case, variant, phis):
    """The moments of the same column with twice as many fibres in every direction of the concrete mesh."""
    model = load_model()
    model.MESH = {k: 2 * v for k, v in model.MESH.items()}
    fine = dict(case)
    fine["fibers"] = model.fibers(case["input"], case["confinement"])
    return [p["moment"] for p in march(fine, variant, phis)[3]]


def curve_samples(case):
    mats = case["materials"]["confined"]
    strains = [0.0005, 0.001, 0.002, 0.004, 0.006, 0.01, 0.02]
    return {
        "strains": strains,
        "core": [mander(mats[0])(-e) for e in strains],
        "cover": [mander(mats[1])(-e) for e in strains],
    }


def grid(phi_u):
    return [phi_u * (k / POINTS) ** 1.5 for k in range(1, POINTS + 1)]


def rounded(v, digits=10):
    if isinstance(v, float):
        return float(f"{v:.{digits}g}")
    if isinstance(v, dict):
        return {k: rounded(x, digits) for k, x in v.items()}
    if isinstance(v, list):
        return [rounded(x, digits) for x in v]
    return v


def main():
    result = {"about": "Written by research/benchmarks/mander-1988/reference.py from engine/tests/benchmarks/mander_1988.json.", "points": POINTS, "cases": {}}
    for key, case in CASE["cases"].items():
        entry = {"curve": curve_samples(case)}
        for variant in ("confined", "unconfined"):
            phi_u, phi_y, end, _ = march(case, variant)
            phis = grid(phi_u)
            pts = march(case, variant, phis)[3]
            staged = march(case, variant, phis, history=True)[3]
            fine = refined_moments(case, variant, phis)
            peak = max(p["moment"] for p in pts)
            entry[variant] = {
                "phiU": phi_u, "phiY": phi_y, "ductility": phi_u / phi_y, "end": end,
                "peakMoment": peak,
                "meshError": max(abs(a - p["moment"]) for a, p in zip(fine, pts)) / peak,
                "pathEffect": max(abs(a["moment"] - p["moment"]) for a, p in zip(staged, pts)) / peak,
                "stagedMoments": [a["moment"] for a in staged],
                "points": pts,
            }
        result["cases"][key] = entry
    OUT.write_text(json.dumps(rounded(result), indent=1) + "\n")


if __name__ == "__main__":
    main()
