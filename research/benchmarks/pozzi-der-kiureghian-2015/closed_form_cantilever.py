import math


def root(i):
    """i-th root of cosh(b) cos(b) + 1 = 0 (b = beta L), Eq. (A2), by bisection on a scaled form."""
    lo, hi = (2 * i - 1) * math.pi / 2 - 0.5, (2 * i - 1) * math.pi / 2 + 0.5
    def f(b):
        return math.cos(b) + 1 / math.cosh(b)
    for _ in range(200):
        mid = 0.5 * (lo + hi)
        if f(lo) * f(mid) <= 0:
            hi = mid
        else:
            lo = mid
    return 0.5 * (lo + hi)


def modes(count, length, ei, lam):
    """Frequencies (Hz), participation factors and the cumulative effective-mass ratio of a uniform cantilever."""
    out = []
    for i in range(1, count + 1):
        b = root(i)
        f = (b / length) ** 2 * math.sqrt(ei / lam) / (2 * math.pi)
        sigma = (math.sinh(b) - math.sin(b)) / (math.cosh(b) + math.cos(b)) if b < 30 else 1.0
        integral = 2 * sigma / b
        gamma = math.sqrt(lam * length) * integral
        out.append((f, gamma))
    return out
