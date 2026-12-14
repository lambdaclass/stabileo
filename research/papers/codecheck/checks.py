"""The fixed library of checks. Each runs on every spec with no per-clause code."""
from __future__ import annotations

from dataclasses import dataclass, field
from fractions import Fraction

import mpmath as mp

from . import search
from .expr import (Cond, Fn, Num, Op, Scale, Sym, UnitError, Pi, ev, free, lean, subst, to_z3,
                   transcendental, unit)
from .spec import Agreement, Piecewise, Var

TINY = 1e-9  # relative gap below which two values count as equal


@dataclass
class Finding:
    id: str
    kind: str
    title: str
    sources: list
    status: str  # "contradiction" | "consistent" | "pass" | "fail" | "skipped"
    gap: float | None = None
    witness: dict | None = None
    values: tuple | None = None  # (label_a, value_a, label_b, value_b)
    lean: tuple | None = None  # (lhs expr, rhs expr, env): lhs < rhs at env
    z3: str = "not run"
    reference: bool = False
    detail: str = ""
    lean_status: str = ""


# ---------------------------------------------------------------- simplification

def key(e):
    if isinstance(e, (Num, Scale)):
        return (type(e).__name__, e.v)
    if isinstance(e, Sym):
        return ("sym", e.name)
    if isinstance(e, Pi):
        return ("pi",)
    if isinstance(e, Op):
        return ("op", e.op, key(e.a), key(e.b))
    if isinstance(e, Fn):
        return ("fn", e.name, *map(key, e.args))
    return ("?", id(e))


def simp(e):
    """Cancel x/x and x - x, which appear when a branch is evaluated at its own breakpoint."""
    if isinstance(e, Op):
        a, b = simp(e.a), simp(e.b)
        if e.op == "/" and key(a) == key(b):
            return Num(1)
        if e.op == "-" and key(a) == key(b):
            return Num(0)
        if e.op == "*" and isinstance(b, Num) and b.v == 1 and b.unit.name == "1":
            return a
        if e.op == "*" and isinstance(a, Num) and a.v == 1 and a.unit.name == "1":
            return b
        if e.op == "-" and isinstance(b, Num) and b.v == 0:
            return a
        if e.op == "*" and ((isinstance(a, Num) and a.v == 0) or (isinstance(b, Num) and b.v == 0)):
            return Num(0)
        return Op(e.op, a, b)
    if isinstance(e, Fn):
        return Fn(e.name, *map(simp, e.args))
    return e


def rel(a, b):
    m = max(abs(a), abs(b))
    return abs(a - b) / m if m else mp.mpf(0)


def fmt(env):
    return {k: (float(v) if isinstance(v, Fraction) else v) for k, v in sorted(env.items())}


# ---------------------------------------------------------------- Z3

def z3_exists(spec, names, conds, a, b, tol):
    """Is there an input in the domain with |a - b| > tol·max(|a|,|b|)? sat means yes."""
    if any(transcendental(x) for x in [a, b, *conds]):
        return "skipped (transcendental)"
    import z3
    zenv, side = {}, []
    s = z3.Solver()
    s.set("timeout", 20000)
    for n in names:
        v = spec.vars[n]
        zenv[n] = z3.Real(n)
        if v.choices:
            s.add(z3.Or(*[zenv[n] == z3.RealVal(f"{c.numerator}/{c.denominator}") for c in v.choices]))
        else:
            s.add(zenv[n] >= z3.RealVal(str(v.lo)), zenv[n] <= z3.RealVal(str(v.hi)))
    try:
        for c in [*spec.constraints, *conds]:
            if free(c) <= set(names):
                s.add(to_z3(c, zenv, side))
        za, zb = to_z3(a, zenv, side), to_z3(b, zenv, side)
    except (ValueError, KeyError):
        return "skipped"
    s.add(*side)
    t = z3.RealVal(str(tol))
    m = z3.If(z3.If(za >= 0, za, -za) >= z3.If(zb >= 0, zb, -zb), z3.If(za >= 0, za, -za), z3.If(zb >= 0, zb, -zb))
    s.add(z3.Or(za - zb > t * m, zb - za > t * m))
    r = s.check()
    if r == z3.sat:
        return "sat: a gap exists"
    if r == z3.unsat:
        return f"unsat: no gap above {tol:g} anywhere in range"
    return "unknown (timeout)"


# ---------------------------------------------------------------- the checks

def examples(spec):
    out = []
    for i, ex in enumerate(spec.examples):
        t = spec.expand(ex.target)
        env = {k: Fraction(str(v)) for k, v in ex.inputs.items()}
        got = float(t.eval(env) if isinstance(t, Piecewise) else ev(t, env))
        ok = abs(got - ex.expected) <= ex.tol * abs(ex.expected)
        name = t.id if isinstance(t, Piecewise) else "expr"
        out.append(Finding(f"{spec.name}/example-{i + 1}", "worked example", f"{name} reproduces {ex.source}",
                           [ex.source], "pass" if ok else "fail",
                           detail=f"expected {ex.expected}, spec gives {got:.4g}"))
    return out


def units(spec):
    out, us = [], spec.units()
    for it in spec.items:
        if isinstance(it, Piecewise):
            p = spec.expand(it)
            errs = []
            for l, b in p.branches:
                try:
                    u = unit(b, us)
                    if not u.same(p.out_unit):
                        errs.append(f"branch {l} is in {u}, clause says {p.out_unit}")
                except UnitError as e:
                    errs.append(f"branch {l}: {e}")
            for l, b in p.breakpoints:
                try:
                    if not unit(b, us).same(us[p.driver]):
                        errs.append(f"breakpoint {l} is in {unit(b, us)}, {p.driver} is in {us[p.driver]}")
                except UnitError as e:
                    errs.append(f"breakpoint {l}: {e}")
            out.append(Finding(f"{p.id}/units", "units", f"{p.title}: units", [p.source.clause],
                               "contradiction" if errs else "consistent", detail="; ".join(errs),
                               reference=p.reference))
    by = {}
    for d in spec.declarations:
        by.setdefault(d.symbol, []).append(d)
    for sym, ds in by.items():
        errs = []
        for d in ds:
            if d.expr is not None:
                try:
                    u = unit(spec.expand(d.expr), us)
                    if not u.same(d.unit):
                        errs.append(f"{d.where} says {d.unit} but its formula gives {u}")
                except UnitError as e:
                    errs.append(f"{d.where}: {e}")
        names = {d.unit.name for d in ds}
        if len({(d.unit.dims, d.unit.scale) for d in ds}) > 1:
            errs.append("declared as " + ", ".join(f"{d.unit} in {d.where}" for d in ds))
        out.append(Finding(f"{spec.name}/symbol-{sym}", "symbol units", f"symbol {sym}: one unit across clauses",
                           [d.where for d in ds], "contradiction" if errs else "consistent", detail="; ".join(errs)))
    return out


def _gap_finding(spec, fid, kind, title, sources, a, b, labels, conds, reference=False, tol_z3=1e-9):
    names = sorted((free(a) | free(b) | set().union(*[free(c) for c in conds])) & set(spec.vars))

    def obj(env):
        if not all(ev(c, env) for c in conds):
            return None
        return rel(ev(a, env), ev(b, env))

    best, env = search.maximize(spec, names, obj)
    if best is None:
        return Finding(fid, kind, title, sources, "skipped", detail="no input satisfies the clause's conditions",
                       reference=reference)
    f = Finding(fid, kind, title, sources, "consistent", gap=best, reference=reference)
    if best > TINY:
        g, w = search.exact(spec, env, obj)
        if w is not None:
            va, vb = ev(a, w), ev(b, w)
            f.status, f.gap, f.witness = "contradiction", float(g), fmt(w)
            f.values = (labels[0], float(va), labels[1], float(vb))
            f.lean = (a, b, w) if va < vb else (b, a, w)
    f.z3 = z3_exists(spec, names, conds, a, b, tol_z3)
    if f.status == "consistent" and f.z3.startswith("sat"):
        f.detail = "Z3 finds a gap the search missed; look closer"
    return f


def continuity(spec):
    out = []
    for it in spec.items:
        if not isinstance(it, Piecewise):
            continue
        p = spec.expand(it)
        dv = spec.vars[p.driver]
        for i, (bl, bp) in enumerate(p.breakpoints):
            at = {p.driver: bp}
            a = simp(subst(p.branches[i][1], at))
            b = simp(subst(p.branches[i + 1][1], at))
            conds = [Cond(Num(dv.lo, dv.unit), "<=", bp), Cond(bp, "<=", Num(dv.hi, dv.unit))]
            if i > 0:
                conds.append(Cond(p.breakpoints[i - 1][1], "<", bp))
            if i + 1 < len(p.breakpoints):
                conds.append(Cond(bp, "<", p.breakpoints[i + 1][1]))
            out.append(_gap_finding(
                spec, f"{p.id}/continuity@{bl}", "continuity",
                f"{p.title}: {p.branches[i][0]} and {p.branches[i + 1][0]} meet at {p.driver} = {bl}",
                [p.source.clause], a, b, (p.branches[i][0], p.branches[i + 1][0]), conds, p.reference))
    return out


def ordering(spec):
    out = []
    for it in spec.items:
        if not isinstance(it, Piecewise) or len(it.breakpoints) < 2:
            continue
        p = spec.expand(it)
        for (l1, b1), (l2, b2) in zip(p.breakpoints, p.breakpoints[1:]):
            names = sorted((free(b1) | free(b2)) & set(spec.vars))

            def obj(env, b1=b1, b2=b2):
                x, y = ev(b1, env), ev(b2, env)
                return (x - y) / abs(y)  # > 0 means the order is broken

            best, env = search.maximize(spec, names, obj)
            f = Finding(f"{p.id}/order-{l1}<{l2}", "ordering", f"{p.title}: {l1} < {l2} for every input",
                        [p.source.clause], "consistent", gap=best, reference=p.reference)
            if best is not None and best >= 0:
                g, w = search.exact(spec, env, obj)
                if w is not None:
                    f.status, f.witness = "contradiction", fmt(w)
                    f.values = (l1, float(ev(b1, w)), l2, float(ev(b2, w)))
                    f.detail = f"{l1} ≥ {l2}: the middle branch never applies and the outer conditions overlap"
                    f.lean = (b2, b1, w)
            out.append(f)
    return out


def monotone(spec):
    out = []
    for it in spec.items:
        if not isinstance(it, Piecewise) or not it.monotone:
            continue
        p = spec.expand(it)
        names = set()
        for _, b in p.branches + p.breakpoints:
            names |= free(b)
        names = sorted((names | {p.driver}) & set(spec.vars))
        d2 = p.driver + "₂"
        v = spec.vars[p.driver]
        spec.vars[d2] = Var(d2, v.unit, v.lo, v.hi)
        sign = -1 if p.monotone == "decreasing" else 1

        def obj(env):
            if env[d2] <= env[p.driver]:
                return None
            f1 = p.eval(env)
            f2 = p.eval({**env, p.driver: env[d2]})
            return sign * (f1 - f2) / abs(f1)  # > 0: moves the wrong way

        try:
            best, env = search.maximize(spec, names + [d2], obj)
            f = Finding(f"{p.id}/monotone", "monotonicity",
                        f"{p.title}: {p.out} is {p.monotone} in {p.driver}", [p.source.clause], "consistent",
                        gap=best, reference=p.reference)
            if best is not None and best > TINY:
                g, w = search.exact(spec, env, obj)
                if w is not None:
                    w2 = {**w, p.driver: w[d2]}
                    i1, i2 = p.branch_index(w), p.branch_index(w2)
                    f.status, f.gap, f.witness = "contradiction", float(g), fmt(w)
                    f.values = (f"{p.out}({p.driver}={float(w[p.driver]):g})", float(p.eval(w)),
                                f"{p.out}({p.driver}={float(w[d2]):g})", float(p.eval(w2)))
                    b1 = subst(p.branches[i1][1], {})
                    b2 = subst(p.branches[i2][1], {p.driver: Sym(d2)})
                    f.lean = (b1, b2, w) if sign < 0 else (b2, b1, w)  # the smaller side first
                    f.detail = f"from branch {p.branches[i1][0]} to {p.branches[i2][0]}"
        finally:
            del spec.vars[d2]
        out.append(f)
    return out


def _side(x, sub, scale=1):
    if isinstance(x, Piecewise):
        return x, None
    return None, subst(x, sub) * scale if scale != 1 else subst(x, sub)


def agreements(spec):
    out, us = [], spec.units()
    for ag in spec.items:
        if not isinstance(ag, Agreement):
            continue
        a, b = spec.expand(ag.a), spec.expand(ag.b)
        sa = {k: spec.expand(v) for k, v in ag.a_subst.items()}
        sb = {k: spec.expand(v) for k, v in ag.b_subst.items()}
        scale = spec.expand(ag.b_scale) if not isinstance(ag.b_scale, int) else ag.b_scale

        def pick(x, sub, env):
            if isinstance(x, Piecewise):
                benv = {**env, **{k: ev(v, env) for k, v in sub.items()}}
                return x.branches[x.branch_index(benv)][1], benv
            return x, env

        def val(x, sub, env, sc=1):
            e, benv = pick(x, sub, env)
            v = ev(subst(e, sub), env)
            return v * (ev(sc, env) if sc != 1 else 1)

        names = set()
        for x, sub in ((a, sa), (b, sb)):
            exprs = [br for _, br in x.branches] + [bp for _, bp in x.breakpoints] if isinstance(x, Piecewise) else [x]
            for e in exprs:
                names |= free(subst(e, sub))
            if isinstance(x, Piecewise):
                names |= free(subst(Sym(x.driver), sub))
        names = sorted(names & set(spec.vars))

        def obj(env):
            return rel(val(a, sa, env), val(b, sb, env, scale))

        focus = None
        if isinstance(b, Piecewise) and b.driver in spec.vars:
            dv = spec.vars[b.driver]

            def focus(env, rng, b=b, dv=dv):
                bp = float(ev(rng.choice(b.breakpoints)[1], env))
                x = bp * (1 + rng.uniform(-2e-3, 2e-3))
                return {**env, b.driver: min(float(dv.hi), max(float(dv.lo), x))}

        best, env = search.maximize(spec, names, obj, focus=focus)
        f = Finding(ag.id, "agreement", ag.title, [ag.a_source.clause, ag.b_source.clause], "consistent", gap=best)
        if best is not None and best > TINY:
            g, w = search.exact(spec, env, obj)
            if w is not None:
                ea, _ = pick(a, sa, w)
                eb, _ = pick(b, sb, w)
                xa, xb = subst(ea, sa), subst(eb, sb)
                if scale != 1:
                    xb = xb * scale
                va, vb = ev(xa, w), ev(xb, w)
                f.status, f.gap, f.witness = "contradiction", float(g), fmt(w)
                f.values = (ag.a_source.clause, float(va), ag.b_source.clause, float(vb))
                f.lean = (xa, xb, w) if va < vb else (xb, xa, w)
        if not isinstance(a, Piecewise) and not isinstance(b, Piecewise):
            xa, xb = subst(a, sa), subst(b, sb) * scale if scale != 1 else subst(b, sb)
            f.z3 = z3_exists(spec, names, [], xa, xb, 1e-9)
            if ag.unit_check:
                try:
                    ua, ub = unit(xa, us), unit(xb, us)
                    if not ua.same(ub):
                        f.detail = f"units differ: {ua} vs {ub}"
                except UnitError as e:
                    f.detail = f"units: {e}"
        out.append(f)
    return out


def positive(spec):
    """A nominal strength must stay positive over the whole range of the clause."""
    out = []
    for it in spec.items:
        if not isinstance(it, Piecewise):
            continue
        p = spec.expand(it)
        names = set()
        for _, b in p.branches + p.breakpoints:
            names |= free(b)
        names = sorted((names | {p.driver}) & set(spec.vars))

        def obj(env):
            return -p.eval(env)  # > 0: the strength is negative

        best, env = search.maximize(spec, names, obj)
        f = Finding(f"{p.id}/positive", "positivity", f"{p.title}: {p.out} > 0", [p.source.clause], "consistent",
                    reference=p.reference)
        if best is not None and best >= 0:
            g, w = search.exact(spec, env, obj, keep=0.0)
            if w is not None:
                i = p.branch_index(w)
                f.status, f.witness = "contradiction", fmt(w)
                f.values = (f"{p.out} by {p.branches[i][0]}", float(p.eval(w)), "zero", 0.0)
                f.detail = f"{p.out} = {float(p.eval(w)):.4g} {p.out_unit} at {p.driver} = {float(w[p.driver]):g}"
                f.lean = (p.branches[i][1], Num(0), w)
        out.append(f)
    return out


def notes(spec):
    return [Finding(f"{spec.name}/note-{i + 1}", "reading", t, list(c), "contradiction", detail=d)
            for i, (t, c, d) in enumerate(spec.notes)]


ALL = [examples, units, continuity, ordering, monotone, positive, agreements, notes]
