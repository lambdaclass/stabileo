"""Independent references for the Cross (1932) page, in standard-library Python with no engine code.

1. Fixed-end moments of every member from its loads, in closed form (two loads at the third points,
   one point load, a trapezoidal load), checked against the moments Cross assumed in Fig. 1.
2. The slope-deflection equations, M = FEM + (2 E I / L)(2 theta_near + theta_far - 3 psi), with the
   joint rotations (and, for a frame that sways, the floor displacements) as unknowns, solved by
   Gaussian elimination: the exact answer of the frames the methods idealise (inextensible members).
3. Moment distribution, written again from the paper: lock every joint, release, distribute the
   unbalanced moment by the members' stiffnesses 4 E I / L, carry half over to the far ends. Cross's
   arrangement (every joint balanced, then every carry-over), and one joint at a time in a given order.
   Its results after each distribution are compared with Table 1.
4. Pilkey's correction for side-sway: the frame held at the floors, then one configuration per storey
   with column fixed-end moments 6 E I Delta / h^2, each distributed, and the two configurations mixed so
   that each floor is in horizontal equilibrium.
Moments are in Cross's convention (sagging positive in girders; columns read with the sheet turned so
the top is the right end) unless a name says cw (clockwise on the member end, the slope-deflection sign).
Float sums use math.fsum, so the output is the same on every Python version and platform.
Writes reference-results/reference.json.
Usage: python3 -I research/benchmarks/cross-1932/reference.py
"""
import json
import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
CASE = json.loads((ROOT / "engine/tests/benchmarks/cross_1932.json").read_text())
PAPER = json.loads((HERE / "reference-results/paper-data.json").read_text())
E = CASE["e"] * 1000.0


def r(v, digits=10):
    return round(v, digits) + 0.0


def gauss(a, b):
    n = len(b)
    m = [row[:] + [b[i]] for i, row in enumerate(a)]
    for c in range(n):
        p = max(range(c, n), key=lambda k: abs(m[k][c]))
        m[c], m[p] = m[p], m[c]
        for k in range(n):
            if k != c and m[k][c] != 0.0:
                f = m[k][c] / m[c][c]
                for j in range(c, n + 1):
                    m[k][j] -= f * m[c][j]
    return [m[i][n] / m[i][i] for i in range(n)]


def geometry(frame, m):
    (x0, z0), (x1, z1) = [frame["nodes"][frame["joints"][j] - 1][1:] for j in (m["start"], m["end"])]
    return x0, z0, x1, z1


def fem_cw(frame, m):
    """Clockwise fixed-end moments (start, end) of a member from its loads, in closed form; `load` is the component toward the member's right-hand side (down for a girder drawn left to right)."""
    x0, z0, x1, z1 = geometry(frame, m)
    length = math.hypot(x1 - x0, z1 - z0)
    cx, cz = (x1 - x0) / length, (z1 - z0) / length
    ms, me = [], []
    for p in m.get("points", []):
        load = -(p["fz"] * cx - p["fx"] * cz)
        a = p["at"]
        b = length - a
        if m.get("cantilever"):
            ms.append(-load * a)
            continue
        ms.append(-load * a * b * b / length ** 2)
        me.append(load * a * a * b / length ** 2)
    if "q" in m:
        qi, qj = (-q for q in m["q"])
        ms.append(-length ** 2 * (3 * qi + 2 * qj) / 60)
        me.append(length ** 2 * (2 * qi + 3 * qj) / 60)
    return math.fsum(ms), math.fsum(me)


class Frame:
    """A frame's members as the methods see them: stiffness 4 E I / L at each end, carry-over 1/2."""

    def __init__(self, key, k_scale=None):
        self.data = CASE[key]
        self.members = [m for m in self.data["members"] if not m.get("cantilever")]
        self.cantilevers = [m for m in self.data["members"] if m.get("cantilever")]
        scale = k_scale or {}
        self.stiff = {m["name"]: 4 * E * m["i"] * scale.get(m["name"], 1.0) / m["length"] for m in self.members}
        self.free = self.data["free"]
        self.fem = {m["name"]: fem_cw(self.data, m) for m in self.data["members"]}

    def ends(self, joint):
        out = []
        for m in self.members:
            if m["start"] == joint:
                out.append((m["name"], 0))
            if m["end"] == joint:
                out.append((m["name"], 1))
        return out

    def external(self, joint):
        """The clockwise moment the cantilevers put on the joint's balance (their end moment, statically known)."""
        return math.fsum(self.fem[m["name"]][0] for m in self.cantilevers if m["start"] == joint)


def to_cross(moments):
    return {name: [r(s), r(-e)] for name, (s, e) in moments.items()}


def slope_deflection(fr, sway=False, loads=True):
    """Exact end moments (clockwise) by slope deflection: joint rotations, and with `sway` one horizontal displacement per floor."""
    floors = fr.data.get("floors", []) if sway else []
    index = {j: k for k, j in enumerate(fr.free)}
    n = len(fr.free) + len(floors)

    def terms(m, end):
        near, far = (m["start"], m["end"]) if end == 0 else (m["end"], m["start"])
        k = fr.stiff[m["name"]]
        row = {}
        if near in index:
            row[index[near]] = row.get(index[near], 0.0) + k
        if far in index:
            row[index[far]] = row.get(index[far], 0.0) + k / 2
        if floors and "storey" in m:
            h = m["length"]
            for f, sign in ((m["storey"], 1.0), (m["storey"] - 1, -1.0)):
                if f >= 1:
                    col = len(fr.free) + f - 1
                    row[col] = row.get(col, 0.0) - 1.5 * k * sign / h
        const = fr.fem[m["name"]][end] if loads else 0.0
        return row, const

    a = [[0.0] * n for _ in range(n)]
    b = [0.0] * n
    for m in fr.members:
        for end, joint in ((0, m["start"]), (1, m["end"])):
            if joint in index:
                row, const = terms(m, end)
                for c, v in row.items():
                    a[index[joint]][c] += v
                b[index[joint]] -= const
    for joint in fr.free:
        b[index[joint]] -= fr.external(joint) if loads else 0.0
    for f in range(1, len(floors) + 1):
        eq = len(fr.free) + f - 1
        for m in fr.members:
            if "storey" not in m:
                continue
            sign = 1.0 if m["storey"] == f else -1.0 if m["storey"] == f + 1 else 0.0
            if sign == 0.0:
                continue
            for end in (0, 1):
                row, const = terms(m, end)
                for c, v in row.items():
                    a[eq][c] += sign * v / m["length"]
                b[eq] -= sign * const / m["length"]
    x = gauss(a, b)
    moments = {}
    for m in fr.members:
        pair = []
        for end in (0, 1):
            row, const = terms(m, end)
            pair.append(math.fsum([const] + [v * x[c] for c, v in row.items()]))
        moments[m["name"]] = pair
    theta = {j: x[index[j]] for j in fr.free}
    return moments, theta, x[len(fr.free):]


def unbalance(fr, st, joint, loads=True):
    return math.fsum([st[name][end] for name, end in fr.ends(joint)] + [fr.external(joint) if loads else 0.0])


def release(fr, st, joint, theta, loads=True):
    """Balance one joint and return the moments distributed to its member ends (the carry-overs are the caller's)."""
    u = unbalance(fr, st, joint, loads)
    ends = fr.ends(joint)
    total = math.fsum(fr.stiff[name] for name, _ in ends)
    theta[joint] += -u / total
    return [(name, end, -u * fr.stiff[name] / total) for name, end in ends]


def carry(st, distributed):
    for name, end, d in distributed:
        st[name][1 - end] += d / 2


def distribute(fr, scheme, cycles, start=None, loads=True):
    """Moment distribution. scheme 'simultaneous' (Cross's arrangement: balance every joint, then carry
    every distributed moment over), a list of joints (one at a time in that order, each carry-over at
    once), or 'largest' (always the joint with the largest unbalanced moment). Returns, per cycle, the
    moments with the joints balanced (before the last carry-over, as Table 1 lists them; only for
    'simultaneous'), the moments after the carry-overs (the frame held at the rotations reached), the
    rotations and the largest unbalanced moment left."""
    st = {k: list(v) for k, v in (start or {m["name"]: fr.fem[m["name"]] for m in fr.members}).items()}
    theta = {j: 0.0 for j in fr.free}
    rows = [{"balanced": None, "held": {k: list(v) for k, v in st.items()}, "theta": dict(theta), "unbalance": max(abs(unbalance(fr, st, j, loads)) for j in fr.free)}]
    for _ in range(cycles):
        balanced = None
        if scheme == "simultaneous":
            moves = [release(fr, st, j, theta, loads) for j in fr.free]
            for joint_moves in moves:
                for name, end, d in joint_moves:
                    st[name][end] += d
            balanced = {k: list(v) for k, v in st.items()}
            for joint_moves in moves:
                carry(st, joint_moves)
        else:
            for step in range(len(fr.free)):
                if scheme == "largest":
                    joint = max(fr.free, key=lambda j: abs(unbalance(fr, st, j, loads)))
                else:
                    joint = scheme[step]
                moves = release(fr, st, joint, theta, loads)
                for name, end, d in moves:
                    st[name][end] += d
                carry(st, moves)
        rows.append({"balanced": balanced, "held": {k: list(v) for k, v in st.items()}, "theta": dict(theta), "unbalance": max(abs(unbalance(fr, st, j, loads)) for j in fr.free)})
    return rows


def table_value(fr, st, key):
    """A Table 1 entry from clockwise moments: 'A' is the moment at A in AB, 'C:CB' the moment at C in CB, and so on."""
    joint, _, member = key.partition(":")
    if not member:
        name, end = fr.ends(joint)[0]
    else:
        pair = member[::-1] if member[::-1] in fr.stiff else member
        name = pair
        end = 0 if fr.data["members"][[m["name"] for m in fr.data["members"]].index(name)]["start"] == joint else 1
    v = st[name][end]
    return v if end == 0 else -v


def column_sums(fr, moments, storey):
    """Horizontal force each column of a storey puts on the floor above, (M_bottom + M_top) / h with clockwise end moments, in Pilkey's order and sign."""
    return [-(moments[m["name"]][0] + moments[m["name"]][1]) / m["length"] for m in fr.members if m.get("storey") == storey]


def sway_correction(fr, cycles, scheme="simultaneous"):
    """Pilkey's steps: the frame held at the floors, then floor f alone displaced (the other held) for each
    floor, every case distributed; the floors' restraining forces fix the mix of the two displaced cases."""
    floors = fr.data["floors"]
    held = distribute(fr, scheme, cycles)[-1]["held"]
    cases = []
    for f in range(1, len(floors) + 1):
        start = {}
        for m in fr.members:
            s = 0.0
            if m.get("storey") == f:
                s = 1.0
            elif m.get("storey") == f + 1:
                s = -1.0
            fem = -1.5 * fr.stiff[m["name"]] * s / m["length"] if "storey" in m else 0.0
            start[m["name"]] = [fem, fem]
        cases.append(distribute(fr, scheme, cycles, start=start, loads=False)[-1]["held"])

    def restraint(moments):
        """The horizontal force that holds each floor: the shear of the storey above it minus the shear of the storey below."""
        shear = [math.fsum(column_sums(fr, moments, s)) for s in range(1, len(floors) + 1)] + [0.0]
        return [shear[f] - shear[f - 1] for f in range(1, len(floors) + 1)]

    r0 = restraint(held)
    rs = [restraint(c) for c in cases]
    coeff = gauss([[rs[c][f] for c in range(len(cases))] for f in range(len(floors))], [-v for v in r0])
    final = {m["name"]: [math.fsum([held[m["name"]][e]] + [coeff[c] * cases[c][m["name"]][e] for c in range(len(cases))]) for e in (0, 1)] for m in fr.members}
    return {"held": held, "cases": cases, "restraint": r0, "caseRestraints": rs, "coefficients": coeff, "final": final}


def main():
    out = {}

    cross = Frame("cross")
    paper_fem = cross.data["fem"]
    fem_error = max(abs(v - (paper_fem[k][0] if e == 0 else -paper_fem[k][1])) for k, pair in cross.fem.items() for e, v in enumerate(pair) if k in paper_fem)
    exact, theta, _ = slope_deflection(cross)
    table = PAPER["table1"]
    keys = table["rows"]
    rows = distribute(cross, "simultaneous", CASE["cycles"])
    ours = [[r(table_value(cross, row["balanced"], key), 6) for key in keys] for row in rows[1:]]
    published = table["values"]
    diff_table = max(abs(ours[c][k] - published[c][k]) for c in range(len(published)) for k in range(len(keys)))
    diff_exact = max(abs(table_value(cross, exact, key) - published[-1][k]) for k, key in enumerate(keys))
    residual_six = max(abs(table_value(cross, rows[6]["balanced"], key) - table_value(cross, exact, key)) for key in keys)
    orders = {"left": ["B", "C", "D", "E", "F"], "right": ["F", "E", "D", "C", "B"]}
    sequences = {name: distribute(cross, order, CASE["cycles"]) for name, order in orders.items()}
    sequences["largest"] = distribute(cross, "largest", CASE["cycles"])
    out["cross"] = {
        "femFromLoads": to_cross(cross.fem),
        "femError": r(fem_error, 12),
        "exact": to_cross(exact),
        "theta": {j: r(v, 15) for j, v in theta.items()},
        "table": {"rows": keys, "ours": ours, "maxDifference": r(diff_table, 6), "exactVsSix": r(diff_exact, 6), "residualSix": r(residual_six, 6)},
        "simultaneous": [{"held": to_cross(row["held"]), "theta": {j: r(v, 15) for j, v in row["theta"].items()}, "unbalance": r(row["unbalance"])} for row in rows],
        "sequential": {name: [{"held": to_cross(row["held"]), "theta": {j: r(v, 15) for j, v in row["theta"].items()}, "unbalance": r(row["unbalance"])} for row in seq] for name, seq in sequences.items()},
    }

    pil = Frame("pilkey")
    held_exact, _, _ = slope_deflection(pil)
    sway_exact, sway_theta, sway_delta = slope_deflection(pil, sway=True)
    correction = sway_correction(pil, 30)
    two = distribute(pil, "simultaneous", 2)[-1]["balanced"]
    girder = lambda st: st["2ab"][0]
    pct = lambda a, b: 100 * (abs(a) - abs(b)) / abs(a)
    study = []
    for n in range(1, 5):
        held_n = distribute(pil, "simultaneous", n)[-1]["held"]
        final_n = sway_correction(pil, n)["final"]
        study.append({"cycles": n, "held": r(girder(held_n), 6), "corrected": r(girder(final_n), 6), "percent": r(pct(girder(held_n), girder(final_n)), 6)})
    out["pilkey"] = {
        "heldExact": to_cross(held_exact),
        "swayExact": to_cross(sway_exact),
        "swayTheta": {j: r(v, 15) for j, v in sway_theta.items()},
        "swayDelta": [r(v, 15) for v in sway_delta],
        "columnForces": {str(s): [r(v, 6) for v in column_sums(pil, held_exact, s)] for s in (1, 2)},
        "restraint": [r(v, 6) for v in correction["restraint"]],
        "correction": {"final": to_cross(correction["final"]), "coefficients": [r(v, 15) for v in correction["coefficients"]]},
        "cycleStudy": study,
        "correctionVsExact": r(max(abs(correction["final"][k][e] - sway_exact[k][e]) for k in sway_exact for e in (0, 1)), 12),
        "girder": {"held": r(girder(held_exact), 6), "sway": r(girder(sway_exact), 6), "percent": r(pct(girder(held_exact), girder(sway_exact)), 6),
                   "twoCycles": r(girder(two), 6), "twoCycleError": r(abs(girder(two) - girder(held_exact)) / abs(girder(held_exact)), 6)},
    }
    (HERE / "reference-results/reference.json").write_text(json.dumps(out, indent=1, sort_keys=True) + "\n")


if __name__ == "__main__":
    main()
