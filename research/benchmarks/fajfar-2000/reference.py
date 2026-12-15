"""Independent reference for the Fajfar (2000) page: the N2 method on the paper's printed data and on the page's frame.

Standard-library Python, no engine code. Reads engine/tests/benchmarks/fajfar_2000.json (written by model.py) and
reference-results/paper-data.json; writes reference-results/reference.json.

1. The paper's worked example from its printed data: Gamma, m*, the load pattern, T*, S_ay and the demand at 0.6, 0.3
   and 0.15 g (Eqs. 1-5, 13-24), each with the spread that the rounding of the printed F*_y and D*_y allows.
2. The page's plane frame assembled again (2D Euler-Bernoulli members, three degrees of freedom per node): its first
   mode by static condensation onto the horizontal degrees of freedom and Jacobi rotations; its pushover by the
   event-to-event method, a plastic hinge being a rotation degree of freedom of its own at the member end, under the
   paper's pattern, a uniform one and the first-mode one; the collapse mechanism with the roof pushed by one unit.
3. N2 on those pushovers: the bilinear idealisation (yield force at the mechanism, equal areas up to it), T*, the
   demand, the target displacement and the storey drifts there.

Usage: python3 -I research/benchmarks/fajfar-2000/reference.py
"""
import json
import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
CASE = json.loads((ROOT / "engine/tests/benchmarks/fajfar_2000.json").read_text())
PAPER = json.loads((HERE / "reference-results/paper-data.json").read_text())
OUT = HERE / "reference-results/reference.json"
G = CASE["spectrum"]["g"]
TWO_PI = 2.0 * math.pi
FOUR_PI2 = 4.0 * math.pi * math.pi
TIE = 1e-9


def r10(v):
    if v == 0 or not math.isfinite(v):
        return 0.0 if v == 0 else v
    return float("%.10g" % v) + 0.0


def spectrum(t, ag, tc):
    s = CASE["spectrum"]
    if t < s["tb"]:
        f = s["atZero"] + (s["plateau"] - s["atZero"]) * t / s["tb"]
    elif t <= tc:
        f = s["plateau"]
    else:
        f = s["plateau"] * tc / t
    return f * ag * G


def demand(t_star, f_y, d_y, m_star, ag, tc):
    sae = spectrum(t_star, ag, tc)
    sde = sae * t_star * t_star / FOUR_PI2
    say = f_y / m_star
    r = sae / say
    if r <= 1.0 or t_star >= tc:
        sd = sde
    else:
        sd = sde / r * (1.0 + (r - 1.0) * tc / t_star)
    return {"sae": sae, "sde": sde, "say": say, "r": r, "sd": sd, "mu": sd / d_y}


def transformation(phi):
    masses = CASE["masses"]
    m_star = math.fsum(m * p for m, p in zip(masses, phi))
    gamma = m_star / math.fsum(m * p * p for m, p in zip(masses, phi))
    return m_star, gamma


def paper_chain():
    ex = PAPER["example"]
    pr = ex["printed"]
    m_star, gamma = transformation(ex["phi"])
    top = ex["masses"][3] * ex["phi"][3]
    pattern = [m * p / top for m, p in zip(ex["masses"], ex["phi"])]

    def chain(f_y, d_y):
        t_star = TWO_PI * math.sqrt(m_star * d_y / f_y)
        out = {"TStar": t_star, "Say": f_y / m_star / G, "SayMs2": f_y / m_star}
        for ag in ("0.6", "0.3", "0.15"):
            d = demand(t_star, f_y, d_y, m_star, float(ag), PAPER["spectrum"]["tc"])
            out[ag] = {"Sae": d["sae"] / G, "SdeCm": 100.0 * d["sde"], "Rmu": d["r"], "mu": d["r"] if d["r"] > 1.0 else 1.0,
                       "SdCm": 100.0 * d["sd"], "DtCm": 100.0 * gamma * d["sd"]}
        return out

    fy, dy = pr["FyStar"], pr["DyStarCm"] / 100.0
    nominal = chain(fy, dy)
    corners = [chain(fy + a, dy + b) for a in (-0.5, 0.5) for b in (-0.0005, 0.0005)]

    def spread(get):
        v = get(nominal)
        return max(abs(get(c) - v) / abs(v) for c in corners)

    rows = {}
    for key in ("TStar", "Say", "SayMs2"):
        rows[key] = {"value": nominal[key], "spread": spread(lambda c, k=key: c[k])}
    for ag, keys in (("0.6", ("Sae", "SdeCm", "Rmu", "mu", "SdCm", "DtCm")), ("0.3", ("SdCm", "mu", "DtCm")), ("0.15", ("SdeCm", "DtCm"))):
        for k in keys:
            rows[ag + ":" + k] = {"value": nominal[ag][k], "spread": spread(lambda c, a=ag, kk=k: c[a][kk])}
    return {"mStar": m_star, "gamma": gamma, "P": pattern, "rows": {k: {"value": r10(v["value"]), "spread": r10(v["spread"])} for k, v in rows.items()}}


class Frame:
    def __init__(self):
        self.nodes = {n["id"]: (n["x"], n["z"]) for n in CASE["nodes"]}
        self.fixed = {n["id"] for n in CASE["nodes"] if n["z"] == 0.0}
        self.elements = CASE["elements"]
        self.e = CASE["eEffective"] * 1000.0
        self.sections = {int(k): v for k, v in CASE["sections"].items()}

    def dof_map(self, hinges):
        index = {}
        free = sorted(n for n in self.nodes if n not in self.fixed)
        k = 0
        for n in free:
            for d in range(2):
                index[(n, d)] = k
                k += 1
        ends = {}
        for el in self.elements:
            for end, n in (("start", el["nodeI"]), ("end", el["nodeJ"])):
                if (el["id"], end) in hinges:
                    ends[(el["id"], end)] = ("own", k)
                    k += 1
                elif n in self.fixed:
                    ends[(el["id"], end)] = ("fixed", None)
                else:
                    ends[(el["id"], end)] = ("node", n)
        node_rot = {}
        for el in self.elements:
            for end in ("start", "end"):
                kind, n = ends[(el["id"], end)]
                if kind == "node" and n not in node_rot:
                    node_rot[n] = k
                    k += 1
        for key, (kind, n) in list(ends.items()):
            if kind == "node":
                ends[key] = ("dof", node_rot[n])
            elif kind == "own":
                ends[key] = ("dof", n)
        return index, ends, node_rot, k

    def local(self, el):
        (xi, zi), (xj, zj) = self.nodes[el["nodeI"]], self.nodes[el["nodeJ"]]
        dx, dz = xj - xi, zj - zi
        length = math.sqrt(dx * dx + dz * dz)
        s = self.sections[el["sectionId"]]
        return dx / length, dz / length, length, self.e * s["a"], self.e * s["i"]

    def element_dofs(self, el, index, ends):
        out = []
        for end, n in (("start", el["nodeI"]), ("end", el["nodeJ"])):
            out += [index.get((n, 0)), index.get((n, 1)), ends[(el["id"], end)][1]]
        return out

    def element_matrix(self, el):
        c, s, length, ea, ei = self.local(el)
        a = ea / length
        b = 12.0 * ei / length ** 3
        d = 6.0 * ei / length ** 2
        f = 4.0 * ei / length
        h = 2.0 * ei / length
        kl = [
            [a, 0, 0, -a, 0, 0],
            [0, b, d, 0, -b, d],
            [0, d, f, 0, -d, h],
            [-a, 0, 0, a, 0, 0],
            [0, -b, -d, 0, b, -d],
            [0, d, h, 0, -d, f],
        ]
        t = [[0.0] * 6 for _ in range(6)]
        for o in (0, 3):
            t[o][o], t[o][o + 1] = c, s
            t[o + 1][o], t[o + 1][o + 1] = -s, c
            t[o + 2][o + 2] = 1.0
        return kl, t

    def assemble(self, hinges):
        index, ends, node_rot, n = self.dof_map(hinges)
        k = [[0.0] * n for _ in range(n)]
        for el in self.elements:
            kl, t = self.element_matrix(el)
            kg = [[math.fsum(t[p][i] * kl[p][q] * t[q][j] for p in range(6) for q in range(6)) for j in range(6)] for i in range(6)]
            dofs = self.element_dofs(el, index, ends)
            for i in range(6):
                if dofs[i] is None:
                    continue
                for j in range(6):
                    if dofs[j] is not None:
                        k[dofs[i]][dofs[j]] += kg[i][j]
        return k, index, ends, node_rot

    def end_moments(self, el, u, index, ends):
        kl, t = self.element_matrix(el)
        dofs = self.element_dofs(el, index, ends)
        ug = [u[d] if d is not None else 0.0 for d in dofs]
        ul = [math.fsum(t[i][j] * ug[j] for j in range(6)) for i in range(6)]
        return [math.fsum(kl[2][j] * ul[j] for j in range(6)), math.fsum(kl[5][j] * ul[j] for j in range(6))]


def solve(k, rhs):
    n = len(k)
    a = [row[:] + [rhs[i]] for i, row in enumerate(k)]
    scale = max(abs(k[i][i]) for i in range(n))
    for col in range(n):
        piv = max(range(col, n), key=lambda r: abs(a[r][col]))
        if abs(a[piv][col]) <= 1e-9 * scale:
            return None
        a[col], a[piv] = a[piv], a[col]
        for r in range(col + 1, n):
            f = a[r][col] / a[col][col]
            if f != 0.0:
                for c in range(col, n + 1):
                    a[r][c] -= f * a[col][c]
    x = [0.0] * n
    for r in range(n - 1, -1, -1):
        x[r] = (a[r][n] - math.fsum(a[r][c] * x[c] for c in range(r + 1, n))) / a[r][r]
    return x


def jacobi_lowest(a):
    n = len(a)
    a = [row[:] for row in a]
    v = [[1.0 if i == j else 0.0 for j in range(n)] for i in range(n)]
    for _ in range(100):
        off = math.fsum(a[p][q] * a[p][q] for p in range(n) for q in range(p + 1, n))
        diag = math.fsum(a[p][p] * a[p][p] for p in range(n))
        if off <= 1e-30 * diag:
            break
        for p in range(n):
            for q in range(p + 1, n):
                if a[p][q] == 0.0:
                    continue
                th = (a[q][q] - a[p][p]) / (2.0 * a[p][q])
                t = (1.0 if th >= 0 else -1.0) / (abs(th) + math.sqrt(th * th + 1.0))
                c = 1.0 / math.sqrt(t * t + 1.0)
                s = t * c
                for r in range(n):
                    rp, rq = a[r][p], a[r][q]
                    a[r][p], a[r][q] = c * rp - s * rq, s * rp + c * rq
                for r in range(n):
                    pr, qr = a[p][r], a[q][r]
                    a[p][r], a[q][r] = c * pr - s * qr, s * pr + c * qr
                for r in range(n):
                    rp, rq = v[r][p], v[r][q]
                    v[r][p], v[r][q] = c * rp - s * rq, s * rp + c * rq
    j = min(range(n), key=lambda i: a[i][i])
    return a[j][j], [v[r][j] for r in range(n)]


def floor_node(floor):
    return 1 + 3 * floor


def first_mode(frame):
    k, index, ends, _ = frame.assemble(set())
    n = len(k)
    masters = [index[(nd, 0)] for nd in sorted(frame.nodes) if nd not in frame.fixed]
    slaves = [i for i in range(n) if i not in masters]
    shares = CASE["shares"]
    mass = {}
    for f in range(1, 5):
        for c in range(3):
            mass[index[(1 + 3 * f + c, 0)]] = CASE["masses"][f - 1] * shares[c]
    cond = []
    for i in masters:
        rhs = [-k[s][i] for s in slaves]
        kss = [[k[a][b] for b in slaves] for a in slaves]
        y = solve(kss, rhs)
        col = [k[m][i] + math.fsum(k[m][slaves[q]] * y[q] for q in range(len(slaves))) for m in masters]
        cond.append(col)
    kc = [[cond[j][i] for j in range(len(masters))] for i in range(len(masters))]
    root = [math.sqrt(mass[m]) for m in masters]
    a = [[0.5 * (kc[i][j] + kc[j][i]) / (root[i] * root[j]) for j in range(len(masters))] for i in range(len(masters))]
    w2, vec = jacobi_lowest(a)
    shape = {m: vec[q] / root[q] for q, m in enumerate(masters)}
    roof = shape[index[(floor_node(4), 0)]]
    phi = [shape[index[(floor_node(f), 0)]] / roof for f in range(1, 5)]
    return TWO_PI / math.sqrt(w2), phi


def pushover(frame, phi):
    shares = CASE["shares"]
    masses = CASE["masses"]
    top = masses[3] * phi[3]
    loads = {}
    for f in range(1, 5):
        p = masses[f - 1] * phi[f - 1] / top
        for c in range(3):
            loads[1 + 3 * f + c] = p * shares[c]
    sum_p = math.fsum(loads.values())
    mp = {el["id"]: CASE["sections"][str(el["sectionId"])]["mp"] for el in frame.elements}
    hinges = {}
    lam = 0.0
    disp = {nd: [0.0, 0.0] for nd in frame.nodes}
    moments = {el["id"]: [0.0, 0.0] for el in frame.elements}
    events = []
    while True:
        k, index, ends, node_rot = frame.assemble(set(hinges))
        rhs = [0.0] * len(k)
        for nd, p in loads.items():
            rhs[index[(nd, 0)]] = p
        u = solve(k, rhs)
        if u is None:
            raise RuntimeError("the structure became a mechanism before an event")
        dm = {el["id"]: frame.end_moments(el, u, index, ends) for el in frame.elements}
        for (eid, end), sign in hinges.items():
            el = next(e for e in frame.elements if e["id"] == eid)
            n = el["nodeI"] if end == "start" else el["nodeJ"]
            own = ends[(eid, end)][1]
            joint = node_rot.get(n)
            rate = (u[joint] if joint is not None else 0.0) - u[own]
            assert rate * sign >= -1e-12 * abs(rate) - 1e-15, "a hinge would unload"
        best = math.inf
        cand = []
        for el in frame.elements:
            for j, end in enumerate(("start", "end")):
                if (el["id"], end) in hinges:
                    continue
                m, d = moments[el["id"]][j], dm[el["id"]][j]
                if abs(d) < 1e-12:
                    continue
                step = (math.copysign(mp[el["id"]], d) - m) / d
                cand.append((step, el["id"], end, d))
                best = min(best, step)
        formed = [(eid, end, d) for step, eid, end, d in cand if step <= best * (1.0 + TIE)]
        lam += best
        for nd in frame.nodes:
            if nd in frame.fixed:
                continue
            disp[nd][0] += best * u[index[(nd, 0)]]
            disp[nd][1] += best * u[index[(nd, 1)]]
        for eid in moments:
            moments[eid][0] += best * dm[eid][0]
            moments[eid][1] += best * dm[eid][1]
        for eid, end, d in formed:
            hinges[(eid, end)] = 1.0 if d > 0 else -1.0
        events.append({
            "lambda": lam, "baseShear": lam * sum_p,
            "ux": [disp[nd][0] for nd in sorted(frame.nodes)], "uz": [disp[nd][1] for nd in sorted(frame.nodes)],
            "absMoments": [[abs(moments[el["id"]][0]), abs(moments[el["id"]][1])] for el in frame.elements],
            "formed": sorted([[eid, end] for eid, end, _ in formed]),
        })
        kh, index, ends, node_rot = frame.assemble(set(hinges))
        if solve(kh, [0.0] * len(kh)) is None:
            break
        if len(hinges) > 60:
            raise RuntimeError("no mechanism after 60 hinges")
    return events, mechanism(frame, set(hinges)), sum_p


def mechanism(frame, hinges):
    k, index, ends, _ = frame.assemble(hinges)
    roof = index[(floor_node(4), 0)]
    keep = [i for i in range(len(k)) if i != roof]
    kk = [[k[a][b] for b in keep] for a in keep]
    rhs = [-k[a][roof] for a in keep]
    y = solve(kk, rhs)
    if y is None:
        raise RuntimeError("the mechanism has more than one degree of freedom")
    u = [0.0] * len(k)
    u[roof] = 1.0
    for q, a in enumerate(keep):
        u[a] = y[q]
    return {"ux": [u[index[(nd, 0)]] if nd not in frame.fixed else 0.0 for nd in sorted(frame.nodes)],
            "uz": [u[index[(nd, 1)]] if nd not in frame.fixed else 0.0 for nd in sorted(frame.nodes)]}


def idealise(events, m_star, gamma):
    d = [0.0] + [e["ux"][floor_node(4) - 1] / gamma for e in events]
    f = [0.0] + [e["baseShear"] / gamma for e in events]
    fy, dm = f[-1], d[-1]
    em = math.fsum(0.5 * (d[i] - d[i - 1]) * (f[i] + f[i - 1]) for i in range(1, len(d)))
    dy = 2.0 * (dm - em / fy)
    return {"FyStar": fy, "DmStar": dm, "EmStar": em, "DyStar": dy, "TStar": TWO_PI * math.sqrt(m_star * dy / fy), "Say": fy / m_star}


def state_at(events, mode, dt):
    roofs = [0.0] + [e["ux"][floor_node(4) - 1] for e in events]
    prev = [0.0] * len(events[0]["ux"])
    for i, e in enumerate(events):
        if dt <= roofs[i + 1]:
            w = (dt - roofs[i]) / (roofs[i + 1] - roofs[i])
            return [prev[q] + w * (e["ux"][q] - prev[q]) for q in range(len(prev))]
        prev = e["ux"]
    extra = dt - roofs[-1]
    return [prev[q] + extra * mode["ux"][q] for q in range(len(prev))]


def n2_on(events, mode, phi, ag, tc):
    m_star, gamma = transformation(phi)
    ideal = idealise(events, m_star, gamma)
    d = demand(ideal["TStar"], ideal["FyStar"], ideal["DyStar"], m_star, ag, tc)
    dt = gamma * d["sd"]
    ux = state_at(events, mode, dt)
    floors = [ux[floor_node(f) - 1] for f in range(5)]
    drifts = [floors[f + 1] - floors[f] for f in range(4)]
    return {"ag": ag, "tc": tc, "mStar": m_star, "gamma": gamma, **ideal, "Sae": d["sae"], "Sde": d["sde"], "R": d["r"], "Sd": d["sd"],
            "mu": d["mu"], "Dt": dt, "floors": floors, "drifts": drifts}


def rounded(v):
    if isinstance(v, float):
        return r10(v)
    if isinstance(v, list):
        return [rounded(x) for x in v]
    if isinstance(v, dict):
        return {k: rounded(x) for k, x in v.items()}
    return v


def main():
    frame = Frame()
    period, mode_phi = first_mode(frame)
    phis = {"paper": CASE["phi"]["paper"], "uniform": CASE["phi"]["uniform"], "mode": mode_phi}
    patterns = {}
    for key, phi in phis.items():
        events, mode, sum_p = pushover(frame, phi)
        cases = [n2_on(events, mode, phi, ag, CASE["spectrum"]["tc"]) for ag in CASE["page"]["levels"]]
        cases.append(n2_on(events, mode, phi, 1.0, CASE["spectrum"]["tc"]))
        cases.append(n2_on(events, mode, phi, 0.6, 1.0))
        patterns[key] = {"phi": phi, "sumP": sum_p, "events": events, "mechanism": mode, "n2": cases}
    grid = [0.02 * i for i in range(1, 151)]
    spectra = {
        "periods": grid,
        "elastic": [spectrum(t, 1.0, 0.6) / G for t in grid],
        "ductility4": [[(4.0 - 1.0) * t / 0.6 + 1.0 if t < 0.6 else 4.0, spectrum(t, 1.0, 0.6) / G] for t in grid],
    }
    out = {"paper": paper_chain(), "firstMode": {"period": period, "phi": mode_phi}, "patterns": patterns, "spectra": spectra}
    OUT.write_text(json.dumps(rounded(out), indent=1, sort_keys=True) + "\n")


if __name__ == "__main__":
    main()
