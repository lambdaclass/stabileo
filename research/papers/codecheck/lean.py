"""Turn each witness into a Lean theorem `lhs < rhs` at exact inputs and prove it by interval bounds.

At a witness every expression is closed. Each irrational atom (π, √ of a rational) gets proved rational bounds.
The generator then builds an upper bound of `lhs` and a lower bound of `rhs` by replacing every occurrence of an
atom with the bound in the direction that occurrence pushes, so that:

    lhs ≤ U   by gcongr   (same shape, atom by atom)
    U < L     by norm_num (both rational)
    L ≤ rhs   by gcongr
"""
from __future__ import annotations

import re
import subprocess
from fractions import Fraction
from pathlib import Path

import mpmath as mp

from .expr import Fn, Num, Op, Pi, Scale, Sym, ev, lean, transcendental


class Unsupported(Exception):
    pass


def ident(s):
    s = s.replace("λ", "lam").replace("≤", "le").replace("<", "lt").replace("√", "sqrt").replace("₂", "2")
    s = re.sub(r"[^A-Za-z0-9_]+", "_", s).strip("_")
    return "c" + s if s[0].isdigit() else s


def is_atom(e):
    if isinstance(e, Pi):
        return True
    return isinstance(e, Fn) and e.name == "sqrt" and not has_irrational(e.args[0])


def has_irrational(e):
    if isinstance(e, Pi):
        return True
    if isinstance(e, Op):
        return has_irrational(e.a) or has_irrational(e.b)
    if isinstance(e, Fn):
        return e.name in ("sqrt", "rpow") or any(has_irrational(a) for a in e.args)
    return False


def rational_bounds(v, digits=14):
    s = mp.mpf(10) ** (digits - 1 - int(mp.floor(mp.log10(abs(v))))) if v else mp.mpf(1)
    lo, hi = mp.floor(v * s), mp.ceil(v * s)
    den = Fraction(int(s)) if s >= 1 else 1 / Fraction(int(1 / s))
    return Fraction(int(lo)) / den, Fraction(int(hi)) / den


def bound(e, env, up, atoms):
    """`e` with each atom replaced by the bound that makes the result ≥ e (up) or ≤ e (down)."""
    if isinstance(e, Pi):  # the bounds Mathlib proves: Real.pi_gt_d6, Real.pi_lt_d6
        atoms["π"] = (Fraction("3.141592"), Fraction("3.141593"), e)
        return Num(Fraction("3.141593") if up else Fraction("3.141592"))
    if is_atom(e):
        lo, hi = rational_bounds(ev(e, env))
        atoms[lean(e, env)] = (lo, hi, e)
        return Num(hi if up else lo)
    if isinstance(e, (Num, Scale, Sym)):
        return e
    if isinstance(e, Op):
        a, b = ev(e.a, env), ev(e.b, env)
        if e.op == "+":
            return Op("+", bound(e.a, env, up, atoms), bound(e.b, env, up, atoms))
        if e.op == "-":
            return Op("-", bound(e.a, env, up, atoms), bound(e.b, env, not up, atoms))
        if e.op == "*":
            if a < 0 or b < 0:
                raise Unsupported("product of a negative factor")
            return Op("*", bound(e.a, env, up, atoms), bound(e.b, env, up, atoms))
        if e.op == "/":
            if a < 0 or b <= 0:
                raise Unsupported("division with a non-positive part")
            return Op("/", bound(e.a, env, up, atoms), bound(e.b, env, not up, atoms))
        if e.op == "^":
            if a < 0:
                raise Unsupported("power of a negative base")
            return Op("^", bound(e.a, env, up, atoms), e.b)
    if isinstance(e, Fn) and e.name in ("min", "max"):
        return Fn(e.name, *(bound(x, env, up, atoms) for x in e.args))
    if isinstance(e, Fn) and e.name == "sqrt":
        raise Unsupported("nested square root")
    raise Unsupported("real power" if isinstance(e, Fn) and e.name == "rpow" else type(e).__name__)


def proof(lhs, rhs, env):
    if transcendental(lhs) or transcendental(rhs):
        raise Unsupported("real power (rpow) needs bounds Lean cannot compute yet")
    atoms = {}
    u = bound(lhs, env, True, atoms)
    l = bound(rhs, env, False, atoms)
    if not ev(u, env) < ev(l, env):
        raise Unsupported("bounds too loose")
    haves = []
    for i, (txt, (lo, hi, e)) in enumerate(atoms.items()):
        if isinstance(e, Pi):
            haves += ["have := Real.pi_gt_d6.le", "have := Real.pi_lt_d6.le"]
            continue
        haves += [f"have : {lean(Num(lo))} ≤ {txt} := (Real.le_sqrt (by norm_num) (by norm_num)).2 (by norm_num)",
                  f"have : {txt} ≤ {lean(Num(hi))} := (Real.sqrt_le_left (by norm_num)).2 (by norm_num)"]
    close = "first | assumption | positivity | linarith | nlinarith [Real.pi_pos] | (norm_num; done)"
    steps = "\n".join(f"  {h}" for h in haves)
    return (f"{steps}\n  calc {lean(lhs, env)}\n"
            f"      ≤ {lean(u, env)} := by gcongr <;> {close}\n"
            f"    _ < {lean(l, env)} := by norm_num [min_def, max_def]\n"
            f"    _ ≤ {lean(rhs, env)} := by gcongr <;> {close}\n")


def theorem(f):
    lhs, rhs, env = f.lean
    w = ", ".join(f"{k} = {float(v):g}" for k, v in sorted(env.items()))
    a, va, b, vb = f.values
    doc = (f"/-- **{f.title}.** {', '.join(f.sources)}.\n"
           f"At {w}: {a} = {va:.6g}, {b} = {vb:.6g}"
           + (f" (gap {100 * f.gap:.3g} %)" if f.gap is not None else "") + ". -/")
    body = proof(lhs, rhs, env)
    return ident(f.id), f"{doc}\ntheorem {ident(f.id)} :\n    {lean(lhs, env)} < {lean(rhs, env)} := by\n{body}"


def build(root, module, findings, header):
    """Write the module, compile, drop the theorems Lean rejects, compile again. Sets `lean_status` on each finding."""
    thms, skipped = [], []
    for f in findings:
        if not (f.lean and f.status == "contradiction"):
            continue
        try:
            thms.append((f, *theorem(f)))
        except Unsupported as e:
            f.lean_status = f"not attempted: {e}"
            skipped.append(f)
    path = Path(root) / (module.replace(".", "/") + ".lean")
    path.parent.mkdir(parents=True, exist_ok=True)

    def write(keep):
        body = "".join(t + "\n" for f, n, t in thms if n in keep)
        tail = "".join(f"-- not proved: {f.id}: {f.lean_status or 'Lean rejected the generated proof'}\n"
                       for f in skipped + [f for f, n, _ in thms if n not in keep])
        path.write_text(f"import Mathlib\n\n{header}\nnamespace {module}\n\nopen Real\n\n{body}{tail}\nend {module}\n")

    def compile_():
        r = subprocess.run(["lake", "env", "lean", str(path)], cwd=root, capture_output=True, text=True)
        return r.returncode, r.stdout + r.stderr

    keep = {n for _, n, _ in thms}
    write(keep)
    code, log = compile_()
    first_log = log
    if code != 0:
        text = path.read_text().splitlines()
        starts = {i + 1: n for i, line in enumerate(text) for n in keep if line.startswith(f"theorem {n} ")}
        bad = set()
        for m in re.finditer(r":(\d+):\d+: error", log):
            owner = max((s for s in starts if s <= int(m.group(1))), default=None)
            if owner:
                bad.add(starts[owner])
        keep -= bad
        write(keep)
        code, log = compile_()
    for f, n, _ in thms:
        f.lean_status = f"proved: {module}.{n}" if n in keep and code == 0 else "Lean rejected the generated proof"
    return code == 0, first_log
