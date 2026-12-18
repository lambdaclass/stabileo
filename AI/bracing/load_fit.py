"""Fit nuisance load multipliers for a linear static response in sensor space."""

import torch

METHODS = ("fixed", "uniform", "separate")


def project(measured, expected):
    denom = expected.square().sum(-1, keepdim=True).clamp_min(1e-12)
    factor = ((measured * expected).sum(-1, keepdim=True) / denom).clamp_min(0)
    return measured - factor * expected


def residual(measured, expected, method="uniform", horizontal=None):
    """Remove a shared multiplier or separate horizontal and vertical factors.

    Every hypothesis gets its own fit. Response components use the same sensor
    order and units. For two nonnegative unknowns the optimum lies either at
    the unconstrained least-squares solution or on one of the two rays.
    """
    if method == "fixed":
        return measured - expected
    if method == "uniform":
        return project(measured, expected)
    if method != "separate" or horizontal is None:
        raise ValueError("Separate fitting requires a horizontal-only response")
    m = measured.double()
    h = horizontal.double()
    v = expected.double() - h

    def dot(a, b):
        return (a * b).sum(-1, keepdim=True)

    hh, hv, vv = dot(h, h), dot(h, v), dot(v, v)
    mh, mv = dot(m, h), dot(m, v)
    determinant = hh * vv - hv.square()
    independent = determinant > 1e-12 * hh * vv
    safe = torch.where(independent, determinant, 1.0)
    a = (mh * vv - mv * hv) / safe
    b = (mv * hh - mh * hv) / safe
    rh, rv = project(m, h), project(m, v)
    edge = torch.where(dot(rh, rh) < dot(rv, rv), rh, rv)
    return torch.where(independent & (a >= 0) & (b >= 0), m - a * h - b * v, edge).to(
        measured.dtype
    )
