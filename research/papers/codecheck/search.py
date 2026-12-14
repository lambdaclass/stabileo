"""Find the inputs that make a check fail worst, then make them exact."""
from __future__ import annotations

import math
import random
from fractions import Fraction

import mpmath as mp

from .expr import ev, free


def sample(var, rng):
    if var.choices:
        return rng.choice(var.choices)
    lo, hi = float(var.lo), float(var.hi)
    if lo > 0 and hi / lo > 30:
        return math.exp(rng.uniform(math.log(lo), math.log(hi)))
    return rng.uniform(lo, hi)


def feasible(spec, env):
    try:
        return all(ev(c, env) for c in spec.constraints if free(c) <= env.keys())
    except (ValueError, ZeroDivisionError):
        return False


def safe(obj, env):
    try:
        v = obj(env)
        return None if v is None or mp.isnan(v) else float(v)
    except (ValueError, ZeroDivisionError, OverflowError):
        return None


def maximize(spec, names, obj, seed=1, n=3000, rounds=250, focus=None):
    """Random restarts plus pattern search. `obj(env)` returns a float or None where the check does not apply.
    `focus(env, rng)`, if given, moves half the samples next to a breakpoint, where thin disagreements live."""
    rng = random.Random(seed)
    vs = [spec.vars[k] for k in names]
    old = mp.mp.dps
    mp.mp.dps = 20
    try:
        if not vs:  # closed expression: nothing to search
            f = safe(obj, {})
            return (f, {}) if f is not None else (None, None)
        pool = []
        for _ in range(n):
            env = {v.name: sample(v, rng) for v in vs}
            if focus and rng.random() < 0.5:
                try:
                    env = focus(env, rng)
                except (ValueError, ZeroDivisionError):
                    continue
            if feasible(spec, env):
                f = safe(obj, env)
                if f is not None:
                    pool.append((f, env))
        if not pool:
            return None, None
        pool.sort(key=lambda t: -t[0])
        best_f, best = pool[0]
        for f0, env in pool[:8]:
            f, env, step = f0, dict(env), 0.2
            for _ in range(rounds):
                v = rng.choice(vs)
                trial = dict(env)
                if v.choices:
                    trial[v.name] = rng.choice(v.choices)
                else:
                    span = float(v.hi - v.lo)
                    trial[v.name] = min(float(v.hi), max(float(v.lo), env[v.name] + rng.gauss(0, step * span)))
                if feasible(spec, trial):
                    g = safe(obj, trial)
                    if g is not None and g > f:
                        f, env = g, trial
                        continue
                step = max(step * 0.97, 1e-6)
            if f > best_f:
                best_f, best = f, env
        return best_f, best
    finally:
        mp.mp.dps = old


def exact(spec, env, obj, keep=0.5, digits=(3, 4, 5, 6)):
    """Round each input to few significant digits so the witness is short and exact; keep the gap."""
    target = safe(obj, env)
    for d in digits:
        w = {}
        for k, x in env.items():
            if isinstance(x, Fraction):
                w[k] = x
            else:
                w[k] = Fraction(f"{x:.{d}g}") if x != 0 else Fraction(0)
                v = spec.vars[k]
                w[k] = min(max(w[k], v.lo), v.hi)
        if feasible(spec, w):
            f = safe(obj, w)
            if f is not None and target is not None and f >= keep * target and (f > 0 or (keep == 0 and f >= 0)):
                return f, w
    return None, None
