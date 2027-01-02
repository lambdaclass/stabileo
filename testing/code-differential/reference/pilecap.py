"""Independent shear of a square cap on four piles under a centred column. Units: m, kN, MPa.

What a section takes is worked from the piles past it. Nothing here reads the product.
"""
import math

import punching

EMBEDDED = 0.10
ABOVE_THE_HEADS = 0.025


def depths(h, cover, dia_mm):
    """The effective depths of the lower and the upper layer: the bars lie over the heads of the piles, which stand in the cap."""
    under, db = max(cover, EMBEDDED + ABOVE_THE_HEADS), dia_mm / 1000
    return h - under - db / 2, h - under - 1.5 * db


def size_effect(d):
    return min(1.0, math.sqrt(2 / (1 + 0.004 * d * 1000)))


def close(code, spacing, diameter):
    """CIRSOC 201-2025 13.4.6.8, whose text ACI 318-19 does not have."""
    return code == 'cirsoc201-2025' and spacing <= 4 * diameter + 1e-9


def two_way(code, column, h, cover, dia_mm, spacing, diameter, fck):
    """The force a column may bring the cap before it punches it, kN, every pile standing past the section d/2 from its faces."""
    d = sum(depths(h, cover, dia_mm)) / 2
    if (spacing - diameter) / 2 < column / 2 + d / 2:
        raise ValueError('a pile reaches into the section')
    bo = 4 * (column + d)
    return punching.allowed('aci19', column, column, d, bo, 0, fck, on_ground=close(code, spacing, diameter)) * bo * d * 1000


def one_way(code, side, h, cover, dia_mm, bars, spacing, diameter, fck):
    """The shear the cap's whole width takes without stirrups, kN, in its weaker direction."""
    def strength(d):
        if close(code, spacing, diameter):
            return 0.17 * math.sqrt(fck) * side * d
        share = bars * math.pi * (dia_mm / 1000) ** 2 / 4 / (side * d)
        return min(0.66 * size_effect(d) * share ** (1 / 3), 0.42) * math.sqrt(fck) * side * d
    return 0.75 * 1000 * min(strength(d) for d in depths(h, cover, dia_mm))
