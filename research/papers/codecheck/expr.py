"""A small expression language for code clauses.

One expression is written once and read four ways: evaluated to 50 digits (mpmath), translated to Z3,
printed as Lean, and checked for units.
"""
from __future__ import annotations

from fractions import Fraction
import math

import mpmath as mp

mp.mp.dps = 50


# ---------------------------------------------------------------- units (base: N, mm)

class Unit:
    """Dimensions (force, length) and the scale of one unit in N and mm."""

    def __init__(self, name, force=0, length=0, scale=1.0):
        self.name, self.dims, self.scale = name, (Fraction(force), Fraction(length)), float(scale)

    def __mul__(self, o):
        return Unit(f"{self.name}·{o.name}", *(a + b for a, b in zip(self.dims, o.dims)), self.scale * o.scale)

    def __truediv__(self, o):
        return Unit(f"{self.name}/{o.name}", *(a - b for a, b in zip(self.dims, o.dims)), self.scale / o.scale)

    def pow(self, k):
        k = Fraction(k)
        return Unit(f"({self.name})^{k}", *(d * k for d in self.dims), self.scale ** float(k))

    def same(self, o):
        return self.dims == o.dims and math.isclose(self.scale, o.scale, rel_tol=1e-9)

    def __repr__(self):
        for u in KNOWN:
            if self.same(u):
                return u.name
        return self.name


ONE = Unit("1")
N, KN = Unit("N", 1), Unit("kN", 1, 0, 1e3)
MM, CM = Unit("mm", 0, 1), Unit("cm", 0, 1, 10)
MM2, CM2, CM3, CM4, CM6 = Unit("mm²", 0, 2), Unit("cm²", 0, 2, 1e2), Unit("cm³", 0, 3, 1e3), Unit("cm⁴", 0, 4, 1e4), Unit("cm⁶", 0, 6, 1e6)
MPA = Unit("MPa", 1, -2)
KNM = Unit("kNm", 1, 1, 1e6)
SQRT_MPA = MPA.pow(Fraction(1, 2))
KNOWN = [ONE, N, KN, MM, CM, MM2, CM2, CM3, CM4, CM6, MPA, KNM]


class UnitError(Exception):
    pass


# ---------------------------------------------------------------- nodes

def lift(x):
    if isinstance(x, X):
        return x
    if isinstance(x, (int, Fraction)):
        return Num(x)
    if isinstance(x, float):
        return Num(Fraction(str(x)))
    if isinstance(x, str):
        return Num(Fraction(x))
    raise TypeError(x)


class X:
    def __add__(s, o): return Op("+", s, lift(o))
    def __radd__(s, o): return Op("+", lift(o), s)
    def __sub__(s, o): return Op("-", s, lift(o))
    def __rsub__(s, o): return Op("-", lift(o), s)
    def __mul__(s, o): return Op("*", s, lift(o))
    def __rmul__(s, o): return Op("*", lift(o), s)
    def __truediv__(s, o): return Op("/", s, lift(o))
    def __rtruediv__(s, o): return Op("/", lift(o), s)
    def __neg__(s): return Op("-", Num(0), s)

    def __pow__(s, n):
        assert isinstance(n, int), "use rpow for a real exponent"
        return Op("^", s, Num(n))

    def __le__(s, o): return Cond(s, "<=", lift(o))
    def __lt__(s, o): return Cond(s, "<", lift(o))
    def __ge__(s, o): return Cond(lift(o), "<=", s)
    def __gt__(s, o): return Cond(lift(o), "<", s)


class Num(X):
    def __init__(self, v, unit=ONE):
        self.v, self.unit = Fraction(v), unit


class Scale(X):
    """A power of ten that converts units, such as the code's `(10)^-3`. It changes the unit, not the quantity."""

    def __init__(self, v):
        self.v = Fraction(v)


class Sym(X):
    def __init__(self, name):
        self.name = name


class Pi(X):
    pass


class Op(X):
    def __init__(self, op, a, b):
        self.op, self.a, self.b = op, a, b


class Fn(X):
    def __init__(self, name, *args):
        self.name, self.args = name, [lift(a) for a in args]


class Cond:
    def __init__(self, a, op, b):
        self.a, self.op, self.b = a, op, b


def sqrt(a): return Fn("sqrt", a)
def rpow(a, b): return Fn("rpow", a, b)
def min_(a, b): return Fn("min", a, b)
def max_(a, b): return Fn("max", a, b)


PI = Pi()


# ---------------------------------------------------------------- substitution

def subst(e, m):
    if isinstance(e, Sym):
        return m.get(e.name, e)
    if isinstance(e, Op):
        return Op(e.op, subst(e.a, m), subst(e.b, m))
    if isinstance(e, Fn):
        return Fn(e.name, *(subst(a, m) for a in e.args))
    if isinstance(e, Cond):
        return Cond(subst(e.a, m), e.op, subst(e.b, m))
    return e


def free(e, acc=None):
    acc = set() if acc is None else acc
    if isinstance(e, Sym):
        acc.add(e.name)
    elif isinstance(e, Op):
        free(e.a, acc); free(e.b, acc)
    elif isinstance(e, Fn):
        for a in e.args:
            free(a, acc)
    elif isinstance(e, Cond):
        free(e.a, acc); free(e.b, acc)
    return acc


def transcendental(e):
    if isinstance(e, Fn) and e.name == "rpow":
        return True
    if isinstance(e, Op):
        return transcendental(e.a) or transcendental(e.b)
    if isinstance(e, Fn):
        return any(transcendental(a) for a in e.args)
    return False


# ---------------------------------------------------------------- evaluation

def mpf(q):
    q = Fraction(q)
    return mp.mpf(q.numerator) / q.denominator


def ev(e, env):
    """Evaluate to 50 digits. `env` maps names to Fractions or mpf."""
    if isinstance(e, (Num, Scale)):
        return mpf(e.v)
    if isinstance(e, Sym):
        v = env[e.name]
        return mpf(v) if isinstance(v, (int, Fraction)) else mp.mpf(v)
    if isinstance(e, Pi):
        return +mp.pi
    if isinstance(e, Op):
        a, b = ev(e.a, env), ev(e.b, env)
        return {"+": lambda: a + b, "-": lambda: a - b, "*": lambda: a * b,
                "/": lambda: a / b, "^": lambda: a ** int(b)}[e.op]()
    if isinstance(e, Fn):
        v = [ev(a, env) for a in e.args]
        if e.name == "sqrt":
            if v[0] < 0:
                raise ValueError("sqrt of a negative number")
            return mp.sqrt(v[0])
        return {"rpow": lambda: v[0] ** v[1], "min": lambda: min(v), "max": lambda: max(v)}[e.name]()
    if isinstance(e, Cond):
        a, b = ev(e.a, env), ev(e.b, env)
        return a <= b if e.op == "<=" else a < b
    raise TypeError(e)


# ---------------------------------------------------------------- units

def unit(e, units):
    """Infer the unit of `e`; raise UnitError on an inconsistent sum, comparison or root."""
    if isinstance(e, Num):
        return e.unit
    if isinstance(e, Scale):
        return Unit(f"×{e.v}", 0, 0, 1 / float(e.v))
    if isinstance(e, Sym):
        return units[e.name]
    if isinstance(e, Pi):
        return ONE
    if isinstance(e, Op):
        a, b = unit(e.a, units), unit(e.b, units)
        if e.op in "+-":
            zero = isinstance(e.a, Num) and e.a.v == 0
            if not zero and not a.same(b):
                raise UnitError(f"{a} {e.op} {b}")
            return b if zero else a
        if e.op == "*":
            return a * b
        if e.op == "/":
            return a / b
        return a.pow(int(e.b.v))
    if isinstance(e, Fn):
        us = [unit(a, units) for a in e.args]
        if e.name == "sqrt":
            return us[0].pow(Fraction(1, 2))
        if e.name == "rpow":
            if not (us[0].same(ONE) and us[1].same(ONE)):
                raise UnitError(f"power with units: {us[0]} ^ {us[1]}")
            return ONE
        if not us[0].same(us[1]):
            raise UnitError(f"{e.name}({us[0]}, {us[1]})")
        return us[0]
    if isinstance(e, Cond):
        a, b = unit(e.a, units), unit(e.b, units)
        if not a.same(b):
            raise UnitError(f"comparison {a} {e.op} {b}")
        return ONE
    raise TypeError(e)


# ---------------------------------------------------------------- Lean

def lean_num(q):
    q = Fraction(q)
    d = q.denominator
    while d % 2 == 0:
        d //= 2
    while d % 5 == 0:
        d //= 5
    if d == 1:  # a finite decimal: print it exactly
        from decimal import Decimal, getcontext
        getcontext().prec = 60
        s = format(Decimal(q.numerator) / Decimal(q.denominator), "f")
        s = s.rstrip("0").rstrip(".") if "." in s else s
        return f"({s} : ℝ)"
    return f"(({q.numerator} : ℝ) / {q.denominator})"


def lean(e, env=None):
    env = env or {}
    if isinstance(e, (Num, Scale)):
        return lean_num(e.v)
    if isinstance(e, Sym):
        return lean_num(env[e.name]) if e.name in env else e.name
    if isinstance(e, Pi):
        return "π"
    if isinstance(e, Op):
        if e.op == "^":
            return f"({lean(e.a, env)}) ^ ({int(e.b.v)} : ℕ)"
        return f"({lean(e.a, env)} {e.op} {lean(e.b, env)})"
    if isinstance(e, Fn):
        a = [lean(x, env) for x in e.args]
        if e.name == "sqrt":
            return f"√{a[0]}"
        if e.name == "rpow":
            return f"({a[0]} ^ {a[1]})"
        return f"({e.name} {a[0]} {a[1]})"
    raise TypeError(e)


# ---------------------------------------------------------------- Z3

def to_z3(e, zenv, side, counter=[0]):
    """Translate to Z3. Square roots become fresh variables with s² = x, s ≥ 0; π becomes a bounded variable."""
    import z3
    if isinstance(e, (Num, Scale)):
        return z3.RealVal(f"{e.v.numerator}/{e.v.denominator}")
    if isinstance(e, Sym):
        return zenv[e.name]
    if isinstance(e, Pi):
        if "π" not in zenv:
            p = zenv["π"] = z3.Real("pi")
            side += [p > z3.RealVal("3.14159265"), p < z3.RealVal("3.14159266")]
        return zenv["π"]
    if isinstance(e, Op):
        a, b = to_z3(e.a, zenv, side), to_z3(e.b, zenv, side)
        if e.op == "^":
            r = a
            for _ in range(int(e.b.v) - 1):
                r = r * a
            return r
        if e.op == "/":
            side.append(b != 0)
        return {"+": a + b, "-": a - b, "*": a * b, "/": a / b}[e.op] if e.op != "/" else a / b
    if isinstance(e, Fn):
        a = [to_z3(x, zenv, side) for x in e.args]
        if e.name == "sqrt":
            counter[0] += 1
            s = z3.Real(f"sqrt_{counter[0]}")
            side += [s >= 0, s * s == a[0]]
            return s
        if e.name == "min":
            return z3.If(a[0] <= a[1], a[0], a[1])
        if e.name == "max":
            return z3.If(a[0] >= a[1], a[0], a[1])
        raise ValueError("transcendental")
    if isinstance(e, Cond):
        a, b = to_z3(e.a, zenv, side), to_z3(e.b, zenv, side)
        return a <= b if e.op == "<=" else a < b
    raise TypeError(e)
