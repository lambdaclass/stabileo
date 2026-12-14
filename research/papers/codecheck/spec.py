"""The spec format: one entry per clause, written once and read by every check."""
from __future__ import annotations

from dataclasses import dataclass, field
from fractions import Fraction

from .expr import Cond, Sym, X, ev, subst, lift


@dataclass
class Var:
    name: str
    unit: object
    lo: Fraction | None = None
    hi: Fraction | None = None
    choices: tuple = ()
    desc: str = ""

    def __post_init__(self):
        self.lo = None if self.lo is None else Fraction(str(self.lo))
        self.hi = None if self.hi is None else Fraction(str(self.hi))
        self.choices = tuple(Fraction(str(c)) for c in self.choices)


@dataclass
class Source:
    clause: str
    page: int | None = None  # page of the official PDF
    note: str = ""


@dataclass
class Piecewise:
    """A quantity given by branches over one driver variable: branch i applies for bp[i-1] < driver ≤ bp[i]."""
    id: str
    title: str
    source: Source
    out: str
    out_unit: object
    driver: str
    breakpoints: list  # [(label, expr)]
    branches: list  # [(label, expr)]
    monotone: str | None = None  # "decreasing" | "increasing"
    reference: bool = False  # not the code's text (e.g. a proposed fix), reported separately

    def branch_index(self, env):
        d = ev(Sym(self.driver), env)
        for i, (_, bp) in enumerate(self.breakpoints):
            if d <= ev(bp, env):
                return i
        return len(self.breakpoints)

    def eval(self, env):
        return ev(self.branches[self.branch_index(env)][1], env)


@dataclass
class Agreement:
    """Two rules that must give the same value: two forms of one formula, or one symbol defined twice."""
    id: str
    title: str
    a: object  # expr or Piecewise
    a_source: Source
    b: object
    b_source: Source
    a_subst: dict = field(default_factory=dict)  # express a's inputs through the shared inputs
    b_subst: dict = field(default_factory=dict)
    b_scale: object = 1  # multiply b (a unit conversion for a parent code)
    unit_check: bool = True


@dataclass
class Example:
    """An official worked example: the spec must reproduce its printed result."""
    target: object  # Piecewise or expr
    inputs: dict
    expected: float
    tol: float
    source: str


@dataclass
class Declaration:
    """A symbol and the unit a clause says it has (from the clause's 'siendo:' list)."""
    symbol: str
    unit: object
    where: str
    expr: object = None  # the clause's formula for the symbol, if it gives one


@dataclass
class Spec:
    name: str
    code: str
    vars: dict
    constraints: list = field(default_factory=list)  # Conds over the vars
    derived: dict = field(default_factory=dict)  # name -> expr, expanded before any check
    items: list = field(default_factory=list)
    examples: list = field(default_factory=list)
    declarations: list = field(default_factory=list)
    notes: list = field(default_factory=list)  # (title, clauses, detail): found by reading, not computed

    def expand(self, e):
        if isinstance(e, Piecewise):
            return Piecewise(e.id, e.title, e.source, e.out, e.out_unit, e.driver,
                             [(l, self.expand(b)) for l, b in e.breakpoints],
                             [(l, self.expand(b)) for l, b in e.branches], e.monotone, e.reference)
        for _ in range(8):
            e = subst(e, self.derived)
        return e

    def units(self):
        return {n: v.unit for n, v in self.vars.items()}


def vars_(*vs):
    return {v.name: v for v in vs}


def num(v):
    return lift(v)
