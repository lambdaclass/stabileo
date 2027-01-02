"""Composite beams under positive moment by ABNT NBR 8800:2024, Annex L, and AISC 360, I3.2a. Units: mm, N, MPa in; kN and kN·m out.

Nothing here reads the product. The stress blocks are written as in L.2.3.1.1.1: the force of the
slab, then the neutral axis in the slab, in the upper flange or in the web, with the centroid of
each part of the section measured from its own face.
"""
import math

GAMMA_A1, GAMMA_C, GAMMA_CS, E_STEEL = 1.10, 1.40, 1.25, 200000.0
CLAUSE = dict(flexure='L.2.3.1.1.1', degree='L.2.3.1.1.2', flange='L.2.7-b', stud_top='L.2.7-b', thickness='L.2.7-a')
FORM_MAX = 75.0
AISC_CLAUSE = dict(flexure='I3.2a', degree='I3.2d')


def secant_modulus(fck):
    """4.6.3.1-a and b: Eci = 5600·√fck for granite or gneiss, and Ec = 0,85·Eci."""
    return 0.85 * 5600 * math.sqrt(fck)


def stud(diameter, fu, fck):
    """L.4.2.1.1 for a headed stud welded straight on the flange: Rg = 1,00 and Rp = 0,75."""
    area = math.pi * diameter ** 2 / 4
    return min(area * math.sqrt(fck * secant_modulus(fck)) / 2, 1.00 * 0.75 * area * fu) / GAMMA_CS


def aisc_stud(diameter, fu, fc):
    """I8-1 for a headed stud welded straight on the flange, with Ec = 0,043·wc^1,5·√f'c and wc = 2320 kg/m³."""
    area = math.pi * diameter ** 2 / 4
    return min(0.5 * area * math.sqrt(fc * 0.043 * 2320 ** 1.5 * math.sqrt(fc)), 1.00 * 0.75 * area * fu)


def plastic_moment(s, fy, crushing, width, tc, studs, form=0.0):
    """The couple of the stress blocks of a slab at `crushing` and a steel section at `fy`; `studs` is the force they pass, N, and `form` the height left between them."""
    steel, slab = s['A'] * fy, crushing * width * tc
    force = min(slab, studs)
    h, b, tf, tw = s['h'], s['b'], s['tf'], s['tw']
    eta = min(1.0, studs / min(steel, slab))
    if force >= steel:
        a = steel / (crushing * width)
        return dict(M=steel * (h / 2 + form + tc - a / 2) / 1e6, a=a, eta=eta, axis='slab')
    a = force / (crushing * width)
    pressed = (steel - force) / 2
    flange = b * tf * fy
    if pressed <= flange:
        centroid = tf * pressed / flange / 2
    else:
        y = tf + (pressed - flange) / (tw * fy)
        centroid = (flange * tf / 2 + (pressed - flange) * (tf + y) / 2) / pressed
    pulled = steel - pressed
    depth = (steel * h / 2 - pressed * centroid) / pulled
    return dict(M=(pressed * (depth - centroid) + force * (depth + form + tc - a / 2)) / 1e6, a=a, eta=eta, axis='flange' if pressed <= flange else 'web')


def least_flange(form, diameter):
    """L.2.7-b: 20 mm of concrete cast on site on each side of the stud, and 140 mm at the least."""
    return max(form + diameter + 40, 140.0)


def positive_moment(s, fy, fck, width, tc, studs, form=0.0):
    """MRd of NBR 8800; `studs` is the sum of QRd from the largest moment to the support, N."""
    return plastic_moment(s, fy / GAMMA_A1, 0.85 * min(1.0, (40 / fck) ** (1 / 3)) * fck / GAMMA_C, width, tc, studs, form)


def aisc_positive_moment(s, fy, fc, width, tc, studs):
    """φb·Mn of AISC 360, φb = 0,90."""
    m = plastic_moment(s, fy, 0.85 * fc, width, tc, studs)
    return dict(m, M=0.9 * m['M'])


def least_degree(fy, length_m, use):
    """L.2.3.1.1.2 for equal flanges (ρ = 0) and shored construction (cp = 1)."""
    cr = max(0.7, use)
    basic = 1 - E_STEEL / (580 * fy) * (0.75 - 0.030 * length_m)
    return min(1.0, max(cr ** 2 * basic, 0.4 * cr))
