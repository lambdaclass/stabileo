"""Independent references for the Ormondroyd and Den Hartog (1928) page, in standard-library Python with no engine code.

1. The steady state of the two masses under P0 sin wt from the 2 x 2 complex equations of motion, for damping
   in the absorber spring (case a), on the absorber mass (case b) and beside the main spring (case c), checked
   against the paper's own Eqs. 22 and 23 (beta = (w1/w)^2).
2. The largest amplitude of the main mass over the frequency (a dense grid, then golden-section search on
   every local maximum) and the absorber damping that makes it smallest (bracketed on a geometric grid of
   c/(m w1), then golden-section search), for Figs. 13, 14 and 16 and the example of p. 13.
3. The natural frequencies and mode shapes of the undamped system (Eq. 17, Figs. 7 and 10, the model test).
4. Later results, not in the 1928 paper: the two frequencies where every damping gives the same amplitude
   (the fixed points of Den Hartog's textbook), the tuning that makes them equally high, f = 1/(1 + mu), and
   Brock's (1946) damping ratio sqrt(3 mu / (8 (1 + mu)^3)).
5. The page's default case: its response curves, the frames of the replay, and the start from rest under
   P0 sin wt integrated with the average-acceleration (Newmark) rule written again here.

Writes reference-results/reference.json.
Usage: python3 -I research/benchmarks/ormondroyd-1928/reference.py
"""
import json
import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
CASE = json.loads((ROOT / "engine/tests/benchmarks/ormondroyd_1928.json").read_text())
PAPER = json.loads((HERE / "reference-results/paper-data.json").read_text())
G = CASE["g"]
P0 = CASE["load"]
SEARCH = CASE["search"]
GOLD = (math.sqrt(5.0) - 1.0) / 2.0


def r(v, digits=10):
    return round(v, digits) + 0.0


def parts(s):
    big_m = s["weight"] / G
    m = big_m / s["p"]
    wa = s["tuning"] * s["omega1"]
    return big_m, big_m * (s["omega1"] * s["omega1"]), m, m * (wa * wa)


def cmul(a, b):
    return (a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0])


def cdiv(a, b):
    d = b[0] * b[0] + b[1] * b[1]
    return ((a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d)


def cabs(a):
    return math.sqrt(a[0] * a[0] + a[1] * a[1])


def response(s, ratio):
    """Complex amplitudes (X1, X2), as (real, imaginary) pairs, of the main and absorber masses at w = ratio w1, over the
    static deflection P0/K. Plain float operations only (no complex type, no hypot), so every platform rounds alike."""
    big_m, big_k, m, k = parts(s)
    w = ratio * s["omega1"]
    xst = P0 / big_k
    scale = P0 / xst
    if s["absorber"] != "damped":
        mass = big_m + (m if s["absorber"] == "locked" else 0.0)
        return cdiv((scale, 0.0), (big_k - mass * w * w, w * s["C"])), (0.0, 0.0)
    c, big_c = s["c"], s["C"]
    if s["location"] == "relative":
        a11 = (big_k + k - big_m * w * w, w * (big_c + c))
        a12 = (-k, -w * c)
    else:
        a11 = (big_k + k - big_m * w * w, w * big_c)
        a12 = (-k, 0.0)
    a22 = (k - m * w * w, w * c)
    p, q = cmul(a11, a22), cmul(a12, a12)
    det = (p[0] - q[0], p[1] - q[1])
    x1 = cdiv((scale * a22[0], scale * a22[1]), det)
    x2 = cdiv((-scale * a12[0], -scale * a12[1]), det)
    return x1, x2


def eq22(s, ratio):
    """The paper's Eq. 22 (or Eq. 23 with main damping, or case b), tuned k/m = K/M."""
    big_m, _, m, _ = parts(s)
    p = s["p"]
    beta = 1.0 / (ratio * ratio)
    cc = s["c"] / (m * s["omega1"])
    bc = s["C"] / (m * s["omega1"])
    sq = lambda v: v * v
    num = cc * cc * beta + sq(1.0 - beta)
    if s["location"] == "absolute":
        den = cc * cc / beta * sq(p - (p + 1.0) * beta) + sq(p * sq(1.0 - beta) - beta) / sq(beta)
    else:
        den = sq(cc * (p + 1.0 - p * beta) + bc * (1.0 - beta)) / beta + sq(p * sq(1.0 - beta) - beta * (1.0 + bc * cc)) / sq(beta)
    return p * math.sqrt(num / den)


def amplitude(s, ratio):
    return cabs(response(s, ratio)[0])


def golden_max(f, a, b, steps):
    x1, x2 = b - GOLD * (b - a), a + GOLD * (b - a)
    f1, f2 = f(x1), f(x2)
    for _ in range(steps):
        if f1 < f2:
            a, x1, f1 = x1, x2, f2
            x2 = a + GOLD * (b - a)
            f2 = f(x2)
        else:
            b, x2, f2 = x2, x1, f1
            x1 = b - GOLD * (b - a)
            f1 = f(x1)
    x = (a + b) / 2.0
    return x, f(x)


def peaks(s):
    """Every local maximum of |X1| over w/w1, refined; returns [(ratio, value)] sorted by ratio."""
    n = 2801
    lo, hi = SEARCH["rLo"], SEARCH["rHi"]
    grid = [lo + (hi - lo) * k / (n - 1) for k in range(n)]
    vals = [amplitude(s, x) for x in grid]
    out = []
    for k in range(1, n - 1):
        if vals[k] >= vals[k - 1] and vals[k] > vals[k + 1]:
            out.append(golden_max(lambda x: amplitude(s, x), grid[k - 1], grid[k + 1], 70))
    return out


def peak(s):
    return max(peaks(s), key=lambda q: q[1])


def with_gamma(s, gamma):
    _, _, m, _ = parts(s)
    return {**s, "c": gamma * m * s["omega1"]}


def optimum(s):
    """The absorber damping c (as gamma = c/(m w1)) that makes the largest amplitude of the main mass smallest."""
    lo = SEARCH["gammaLo"]
    grid = [lo]
    while len(grid) < 60:
        grid.append(grid[-1] * 1.115)
    vals = [peak(with_gamma(s, g))[1] for g in grid]
    k = min(range(60), key=lambda i: vals[i])
    a, b = grid[max(k - 1, 0)], grid[min(k + 1, 59)]
    gamma, neg = golden_max(lambda g: -peak(with_gamma(s, g))[1], a, b, 60)
    _, _, m, _ = parts(s)
    return {"gamma": gamma, "c": gamma * m * s["omega1"], "amplitude": -neg}


def eq17(alpha, p):
    """Eq. 17: (w/w1)^2 of the two natural frequencies, low first."""
    b = ((alpha + 1.0) * p + alpha) / (2.0 * p)
    d = math.sqrt(b * b - alpha)
    return b - d, b + d


def mode_ratio(alpha, p, beta):
    """x2/x1 of the undamped mode with (w/w1)^2 = beta: k x1 = (k - m w^2) x2."""
    return alpha / (alpha - beta)


def fixed_points(mu, f):
    """Later result (Den Hartog's textbook): the two w/w1 where |X1| does not depend on the absorber damping, and that amplitude."""
    b = 1.0 + f * f + mu * f * f
    d = math.sqrt(b * b - 2.0 * (2.0 + mu) * f * f)
    pts = []
    for x2 in ((b - d) / (2.0 + mu), (b + d) / (2.0 + mu)):
        pts.append((math.sqrt(x2), abs(1.0 / (1.0 - (1.0 + mu) * x2))))
    return pts


def brock(mu):
    a = 1.0 + mu
    return math.sqrt(3.0 * mu / (8.0 * (a * a * a)))


def newmark(s, ratio, steps_per_cycle, cycles):
    """x1/xst from rest under P0 sin wt, average acceleration with the force sampled at every step."""
    big_m, big_k, m, k = parts(s)
    if s["absorber"] == "damped":
        c, big_c = s["c"], s["C"]
        mass = [[big_m, 0.0], [0.0, m]]
        stiff = [[big_k + k, -k], [-k, k]]
        damp = [[big_c + c, -c], [-c, c]] if s["location"] == "relative" else [[big_c, 0.0], [0.0, c]]
    else:
        mass, stiff, damp = [[big_m]], [[big_k]], [[s["C"]]]
    n = len(mass)
    w1 = s["omega1"]
    dt = 2.0 * math.pi / w1 / steps_per_cycle
    w = ratio * w1
    a0, a1 = 4.0 / (dt * dt), 2.0 / dt
    keff = [[stiff[i][j] + a0 * mass[i][j] + a1 * damp[i][j] for j in range(n)] for i in range(n)]

    def solve(a, b):
        if n == 1:
            return [b[0] / a[0][0]]
        det = a[0][0] * a[1][1] - a[0][1] * a[1][0]
        return [(b[0] * a[1][1] - a[0][1] * b[1]) / det, (a[0][0] * b[1] - a[1][0] * b[0]) / det]

    def mul(a, x):
        return [math.fsum(a[i][j] * x[j] for j in range(n)) for i in range(n)]

    u, v, acc = [0.0] * n, [0.0] * n, [0.0] * n
    xst = P0 / big_k
    out = [0.0]
    for step in range(1, steps_per_cycle * cycles + 1):
        force = [P0 * math.sin(w * step * dt)] + [0.0] * (n - 1)
        mterm = mul(mass, [a0 * u[i] + 4.0 / dt * v[i] + acc[i] for i in range(n)])
        cterm = mul(damp, [a1 * u[i] + v[i] for i in range(n)])
        un = solve(keff, [force[i] + mterm[i] + cterm[i] for i in range(n)])
        vn = [a1 * (un[i] - u[i]) - v[i] for i in range(n)]
        an = [a0 * (un[i] - u[i]) - 4.0 / dt * v[i] - acc[i] for i in range(n)]
        u, v, acc = un, vn, an
        out.append(u[0] / xst)
    return out


def curve(s, lo, hi, n):
    return [r(amplitude(s, lo + (hi - lo) * k / (n - 1))) for k in range(n)]


def main():
    cases = CASE["cases"]
    out = {}

    s12 = cases["fig12"]["system"]
    eq_err = 0.0
    for c in [0.05, 0.32, 1.0, 3.0]:
        for k in range(200):
            x = 0.5 + k * 0.006
            for big_c in (0.0, 6.2):
                t = {**s12, "c": c, "C": big_c}
                eq_err = max(eq_err, abs(amplitude(t, x) - eq22(t, x)) / eq22(t, x))
            t = {**s12, "c": c, "location": "absolute"}
            eq_err = max(eq_err, abs(amplitude(t, x) - eq22(t, x)) / eq22(t, x))
    out["eq22Check"] = r(eq_err, 15)

    out["fig12"] = {str(c): [[r(x), r(v)] for x, v in peaks({**s12, "c": c})] for c in cases["fig12"]["c"]}
    s13 = cases["fig13"]["system"]
    out["fig13"] = {"c": cases["fig13"]["c"], "amplitude": [r(peak({**s13, "c": c})[1]) for c in cases["fig13"]["c"]]}
    opt13 = optimum(s13)
    out["fig13"]["optimum"] = {k: r(v) for k, v in opt13.items()}
    f14 = cases["fig14"]
    rows = []
    for p in f14["p"]:
        o = optimum({**s13, "weight": f14["weight"], "omega1": f14["omega1"], "p": p})
        rows.append([p, r(o["c"]), r(o["amplitude"])])
    out["fig14"] = rows
    out["fig14FixedHeight"] = [[p, r(fixed_points(1.0 / p, 1.0)[0][1])] for p in f14["p"]]
    o = optimum(cases["example"]["system"])
    out["example"] = {k: r(v) for k, v in o.items()}
    out["fig15"] = [[r(x), r(v)] for x, v in peaks(cases["fig15"]["system"])]
    s16 = cases["fig16"]["system"]
    out["fig16"] = {}
    for big_c in cases["fig16"]["C"]:
        t = {**s16, "C": big_c}
        out["fig16"][str(big_c)] = {
            "amplitude": [r(peak({**t, "c": c})[1]) for c in cases["fig16"]["c"]],
            "optimum": {k: r(v) for k, v in optimum(t).items()},
        }
    big_m = s16["weight"] / G
    out["fig16"]["mainAlone"] = r(1.0 / (2.0 * PAPER["fig16"]["C"] / (2.0 * big_m * s16["omega1"])))

    p10 = cases["fig10"]["system"]["p"]
    lo, hi = eq17(1.0, p10)
    out["fig10"] = [{"omega": r(math.sqrt(b)), "x2OverX1": r(mode_ratio(1.0, p10, b)), "relativeOverX1": r(mode_ratio(1.0, p10, b) - 1.0)} for b in (lo, hi)]
    out["fig7"] = [[a, ip, r(math.sqrt(eq17(a, 1.0 / ip)[0])), r(math.sqrt(eq17(a, 1.0 / ip)[1]))] for a in cases["fig7"]["alpha"] for ip in cases["fig7"]["inverseP"]]
    mt = cases["modelTest"]
    lo, hi = eq17(1.0, mt["p"])
    out["modelTest"] = {str(int(rpm)): [r(rpm * math.sqrt(hi)), r(rpm * math.sqrt(lo))] for rpm in mt["rpm"]}

    later = []
    base = cases["fig13"]["system"]
    for mu in cases["later"]["mu"]:
        f = 1.0 / (1.0 + mu)
        z = brock(mu)
        t = {**base, "p": 1.0 / mu, "tuning": f}
        _, _, m, _ = parts(t)
        c = 2.0 * z * m * f * t["omega1"]
        pk = peak({**t, "c": c})
        fp = fixed_points(mu, f)
        later.append({"mu": mu, "tuning": r(f), "zeta": r(z), "fixedHeight": r(math.sqrt(1.0 + 2.0 / mu)), "points": [[r(x, 15), r(v)] for x, v in fp], "peak": r(pk[1])})
    out["later"] = later
    fp = fixed_points(1.0 / base["p"], 1.0)
    out["fixedPointsFig12"] = [[r(x, 15), r(v)] for x, v in fp]

    page = CASE["page"]
    d = page["default"]
    frf = page["frf"]
    out["page"] = {
        "damped": curve(d, frf["rLo"], frf["rHi"], frf["points"]),
        "undamped": curve({**d, "c": 0.0}, frf["rLo"], frf["rHi"], frf["points"]),
        "locked": curve({**d, "absorber": "locked"}, frf["rLo"], frf["rHi"], frf["points"]),
        "optimum": {k: r(v) for k, v in optimum(d).items()},
        "peak": [r(v) for v in peak(d)],
    }
    fr = page["frames"]
    frames = []
    for k in range(fr["points"]):
        x = fr["rLo"] + (fr["rHi"] - fr["rLo"]) * k / (fr["points"] - 1)
        x1, x2 = response(d, x)
        frames.append([r(x1[0]), r(x1[1]), r(x2[0]), r(x2[1])])
    out["page"]["frames"] = frames
    h = page["history"]
    out["page"]["history"] = {
        "with": [r(v) for v in newmark(d, page["forcing"], h["stepsPerCycle"], h["cycles"])],
        "without": [r(v) for v in newmark({**d, "absorber": "none"}, page["forcing"], h["stepsPerCycle"], h["cycles"])],
    }
    out["page"]["gammaSweep"] = [r(peak(with_gamma(d, g))[1]) for g in page["gammaSweep"]]
    out["page"]["massRatios"] = []
    for mu in page["massRatios"]:
        t = {**d, "p": 1.0 / mu}
        o = optimum(t)
        f = 1.0 / (1.0 + mu)
        tl = {**t, "tuning": f}
        _, _, m, _ = parts(tl)
        out["page"]["massRatios"].append([mu, r(o["gamma"]), r(o["amplitude"]), r(peak({**tl, "c": 2.0 * brock(mu) * m * f * tl["omega1"]})[1])])

    (HERE / "reference-results/reference.json").write_text(json.dumps(out, indent=1, sort_keys=True) + "\n")


if __name__ == "__main__":
    main()
