"""Independent member resistances for the steel codes. Units: mm, N, MPa in; kN and kN·m out.

Nothing here reads the product. Each rule names its clause in the rows it returns; the source
register (sources.json) says which clauses were read against the text and which are quoted from
the general knowledge of the standard.
"""
import math

AISC_FAMILY = {
    'aisc360-22': dict(source='aisc-360-22', phi_c=0.90, phi_b=0.90, phi_v_rolled=1.00, phi_t=0.90),
    'nsr10-f2': dict(source='nsr-10-f', phi_c=0.90, phi_b=0.90, phi_v_rolled=1.00, phi_t=0.90),
    'nch427-2016': dict(source='nch-427-1-2016', phi_c=0.90, phi_b=0.90, phi_v_rolled=1.00, phi_t=0.90),
    'bnbc2020-steel': dict(source='bnbc-2020-steel', phi_c=0.90, phi_b=0.90, phi_v_rolled=1.00, phi_t=0.90),
    'nec15-steel': dict(source='nec-se-ac', phi_c=0.90, phi_b=0.90, phi_v_rolled=1.00, phi_t=0.90),
    'cythye-2018': dict(source='cythye-2018', phi_c=0.90, phi_b=0.90, phi_v_rolled=1.00, phi_t=0.90),
    'sni1729-2020': dict(source='sni-1729-2020', phi_c=0.90, phi_b=0.90, phi_v_rolled=1.00, phi_t=0.90),
    'cirsoc301-2018': dict(source='cirsoc-301-2018', phi_c=0.85, phi_b=0.90, phi_v_rolled=0.90, phi_t=0.90, lrfd99=True),
    'e090-2006': dict(source='e-090-2006', phi_c=0.85, phi_b=0.90, phi_v_rolled=0.90, phi_t=0.90, lrfd99=True),
}
EC3_FAMILY = {
    'en1993-1-1': dict(source='en-1993-1-1-2005', g0=1.00, g1=1.00),
    'ce2021-steel': dict(source='ce-2021-a22', g0=1.05, g1=1.05),
    'ntc2018-steel': dict(source='ntc-2018-steel', g0=1.05, g1=1.05),
    'is800-2007': dict(source='is-800-2007', g0=1.10, g1=1.10, is800=True),
}
NBR_FAMILY = {
    'nbr8800-2024': dict(source='nbr-8800-2024', ga1=1.10),
    'nbr8800-2008': dict(source='nbr-8800-2008', ga1=1.10),
}
NTC_MX = {'ntc-acero-2023': dict(source='ntc-acero-2023', fr=0.90)}

ALL_CODES = [*AISC_FAMILY, *EC3_FAMILY, *NBR_FAMILY, *NTC_MX]
ALPHA = {'a0': 0.13, 'a': 0.21, 'b': 0.34, 'c': 0.49, 'd': 0.76}

CLAUSE = {
    'aisc360-22': dict(compression='E3', flexure='F2', weak='F6', shear='G2.1', tension='D2', interaction='H1.1'),
    'cirsoc301-2018': dict(compression='E.3', flexure='F.2', weak='F.6', shear='G.2', tension='D.2', interaction='H.1.1'),
    'e090-2006': dict(compression='5.2.1', flexure='6.1', weak='6.1', shear='6.2', tension='4.1', interaction='8.1'),
    'nsr10-f2': dict(compression='F.2.5.3', flexure='F.2.6.2', weak='F.2.6.6', shear='F.2.7.2', tension='F.2.4.2', interaction='F.2.8.1'),
    'en1993-1-1': dict(compression='6.3.1', flexure='6.3.2', weak='6.2.5', shear='6.2.6', tension='6.2.3', interaction='6.3.3'),
    'ce2021-steel': dict(compression='A22 6.3.1', flexure='A22 6.3.2', weak='A22 6.2.5', shear='A22 6.2.6', tension='A22 6.2.3', interaction='A22 6.3.3'),
    'ntc2018-steel': dict(compression='4.2.4.1.3.1', flexure='4.2.4.1.3.2', weak='4.2.4.1.2.3', shear='4.2.4.1.2.4', tension='4.2.4.1.2.1', interaction='4.2.4.1.3.3'),
    'is800-2007': dict(compression='7.1.2', flexure='8.2.2', weak='8.2.1.2', shear='8.4.1', tension='6.2', interaction='9.3.2'),
    'nbr8800-2024': dict(compression='5.3.2', flexure='5.4.2', weak='5.4.2', shear='5.4.3', tension='5.2.2', interaction='5.5.1.2'),
    'nbr8800-2008': dict(compression='5.3.2', flexure='5.4.2', weak='5.4.2', shear='5.4.3', tension='5.2.2', interaction='5.5.1.2'),
    'ntc-acero-2023': dict(compression='6.3.1', flexure='7.3', weak='7.4', shear='8.2', tension='5.2', interaction='9.1.6.2', box='7.7.3.1'),
}
for _code in ('nch427-2016', 'bnbc2020-steel', 'nec15-steel', 'cythye-2018', 'sni1729-2020'):
    CLAUSE[_code] = CLAUSE['aisc360-22']


def clause(code, check):
    return CLAUSE[code][check]


def source(code):
    for family in (AISC_FAMILY, EC3_FAMILY, NBR_FAMILY, NTC_MX):
        if code in family:
            return family[code]['source']
    raise KeyError(code)


def cb_factor(m_max, m_a, m_b, m_c):
    return 12.5 * m_max / (2.5 * m_max + 3 * m_a + 4 * m_b + 3 * m_c)


CB_UNIFORM = cb_factor(1.0, 0.75, 1.0, 0.75)


def aisc_fcr(fy, e, slenderness):
    fe = math.pi ** 2 * e / slenderness ** 2
    return 0.658 ** (fy / fe) * fy if fy / fe <= 2.25 else 0.877 * fe


def aisc_flange_compact(s, fy, e):
    if s['kind'] != 'I':
        return True
    return s['b'] / (2 * s['tf']) <= 0.38 * math.sqrt(e / fy)


def aisc_ltb(s, fy, e, lb, cb):
    """AISC 360 F2 doubly symmetric compact I, strong axis. Returns Mn in N·mm."""
    mp = fy * s['Wply']
    sx, ho = s['Wely'], s['h'] - s['tf']
    rts = math.sqrt(math.sqrt(s['Iz'] * s['Iw']) / sx)
    jc = s['It'] / (sx * ho)
    lp = 1.76 * s['iz'] * math.sqrt(e / fy)
    lr = 1.95 * rts * e / (0.7 * fy) * math.sqrt(jc + math.sqrt(jc ** 2 + 6.76 * (0.7 * fy / e) ** 2))
    if lb <= lp:
        return mp, lp, lr
    if lb <= lr:
        return min(mp, cb * (mp - (mp - 0.7 * fy * sx) * (lb - lp) / (lr - lp))), lp, lr
    fcr = cb * math.pi ** 2 * e / (lb / rts) ** 2 * math.sqrt(1 + 0.078 * jc * (lb / rts) ** 2)
    return min(mp, fcr * sx), lp, lr


def lrfd99_ltb(s, fy, e, g, lb, cb, residual=69.0):
    """CIRSOC 301-2018 F.2.2 and E.090 6.1: X1, X2 and FL = Fyf − Fr, Fr = 69 MPa for rolled shapes. Mn in N·mm."""
    mp = fy * s['Wply']
    sx = s['Wely']
    fl = fy - residual
    x1 = math.pi / sx * math.sqrt(e * g * s['It'] * s['A'] / 2)
    x2 = 4 * s['Iw'] / s['Iz'] * (sx / (g * s['It'])) ** 2
    lp = 1.76 * s['iz'] * math.sqrt(e / fy)
    lr = s['iz'] * x1 / fl * math.sqrt(1 + math.sqrt(1 + x2 * fl ** 2))
    if lb <= lp:
        return mp
    if lb <= lr:
        return min(mp, cb * (mp - (mp - fl * sx) * (lb - lp) / (lr - lp)))
    return min(mp, cb * math.pi / lb * math.sqrt(e * s['Iz'] * g * s['It'] + (math.pi * e / lb) ** 2 * s['Iz'] * s['Iw']))


def ec3_curves(s, fy, hollow_finish='hot'):
    """EN 1993-1-1 Table 6.2 (IS 800 Table 10 has the same selection for these shapes)."""
    if s['kind'] == 'I':
        high = fy >= 460
        if s['h'] / s['b'] > 1.2:
            if s['tf'] <= 40:
                return ('a0', 'a0') if high else ('a', 'b')
            return ('a', 'a') if high else ('b', 'c')
        if s['tf'] <= 100:
            return ('a', 'a') if high else ('b', 'c')
        return ('c', 'c') if high else ('d', 'd')
    if hollow_finish == 'hot':
        return ('a0', 'a0') if fy >= 460 else ('a', 'a')
    return ('c', 'c')


def ec3_chi(lam, alpha, plateau=0.2):
    if lam <= plateau:
        return 1.0
    phi = 0.5 * (1 + alpha * (lam - plateau) + lam * lam)
    return min(1.0, 1 / (phi + math.sqrt(phi * phi - lam * lam)))


def ec3_mcr(s, e, g, length, c1):
    return c1 * math.pi ** 2 * e * s['Iz'] / length ** 2 * math.sqrt(s['Iw'] / s['Iz'] + length ** 2 * g * s['It'] / (math.pi ** 2 * e * s['Iz']))


def ec3_class(s, fy, compression):
    """EN 1993-1-1 Table 5.2 for rolled I sections: 1 to 4 (pure compression or pure bending)."""
    if s['kind'] != 'I':
        return 1
    eps = math.sqrt(235 / fy)
    c_f = (s['b'] - s['tw'] - 2 * s['r']) / 2 / s['tf'] / eps
    c_w = (s['h'] - 2 * s['tf'] - 2 * s['r']) / s['tw'] / eps
    flange = 1 if c_f <= 9 else 2 if c_f <= 10 else 3 if c_f <= 14 else 4
    limits = (33, 38, 42) if compression else (72, 83, 124)
    web = 1 if c_w <= limits[0] else 2 if c_w <= limits[1] else 3 if c_w <= limits[2] else 4
    return max(flange, web)


def member(code, s, fy, e=200000.0, nu=0.3, length=4000.0, c1=1.0, cb=1.0, hollow_finish='hot', length_z=None):
    """Design resistances of one pin-ended member with K = 1 and Lb = L. kN, kN·m."""
    g = e / (2 * (1 + nu))
    out = {}
    lam_y = length / s['iy']
    lam_z = (length_z or length) / s['iz']
    fe_t = None
    if s['kind'] == 'I':
        fe_t = (math.pi ** 2 * e * s['Iw'] / length ** 2 + g * s['It']) / (s['Iy'] + s['Iz'])
    if code in AISC_FAMILY:
        f = AISC_FAMILY[code]
        out['compression.y'] = f['phi_c'] * aisc_fcr(fy, e, lam_y) * s['A'] / 1e3
        out['compression.z'] = f['phi_c'] * aisc_fcr(fy, e, lam_z) * s['A'] / 1e3
        if fe_t:
            out['compression.t'] = f['phi_c'] * aisc_fcr(fy, e, math.pi * math.sqrt(e / fe_t)) * s['A'] / 1e3
        out['tension.yield'] = f['phi_t'] * fy * s['A'] / 1e3
        if s['kind'] == 'SHS' and (s['b'] - 3 * s['t']) / s['t'] <= 1.12 * math.sqrt(e / fy):
            out['flexure.strong'] = out['flexure.strong.braced'] = f['phi_b'] * fy * s['Wply'] / 1e6
        if s['kind'] == 'I' and aisc_flange_compact(s, fy, e):
            mn, lp, lr = aisc_ltb(s, fy, e, length, cb)
            if f.get('lrfd99'):
                mn = lrfd99_ltb(s, fy, e, g, length, cb)
            out['flexure.strong'] = f['phi_b'] * mn / 1e6
            out['flexure.strong.braced'] = f['phi_b'] * fy * s['Wply'] / 1e6
            out['flexure.weak'] = f['phi_b'] * min(fy * s['Wplz'], (1.5 if f.get('lrfd99') else 1.6) * fy * s['Welz']) / 1e6
            out['_lp'], out['_lr'] = lp, lr
            h_clear = s['h'] - 2 * s['tf'] - 2 * s['r']
            rolled_stocky = h_clear / s['tw'] <= 2.24 * math.sqrt(e / fy)
            phi_v = f['phi_v_rolled'] if rolled_stocky else 0.90
            out['shear.strong'] = phi_v * 0.6 * fy * s['h'] * s['tw'] / 1e3
            out['shear.strong.floor'] = 0.90 * 0.6 * fy * (s['h'] - 2 * s['tf']) * s['tw'] / 1e3
    elif code in EC3_FAMILY:
        f = EC3_FAMILY[code]
        cy, cz = ec3_curves(s, fy, hollow_finish)
        lam1 = math.pi * math.sqrt(e / fy)
        out['compression.y'] = ec3_chi(lam_y / lam1, ALPHA[cy]) * s['A'] * fy / f['g1'] / 1e3
        out['compression.z'] = ec3_chi(lam_z / lam1, ALPHA[cz]) * s['A'] * fy / f['g1'] / 1e3
        out['_curve.y'], out['_curve.z'] = cy, cz
        if fe_t:
            out['compression.t'] = ec3_chi(math.sqrt(fy / fe_t), ALPHA[cz]) * s['A'] * fy / f['g1'] / 1e3
        out['_class4'] = ec3_class(s, fy, True) == 4 or (s['kind'] == 'I' and (s['h'] - 2 * s['tf']) / s['tw'] > 42 * math.sqrt(235 / fy))
        out['tension.yield'] = s['A'] * fy / f['g0'] / 1e3
        if s['kind'] == 'I' and ec3_class(s, fy, False) <= 2:
            out['flexure.strong.braced'] = s['Wply'] * fy / f['g0'] / 1e6
            out['flexure.weak'] = s['Wplz'] * fy / f['g0'] / 1e6
            if f.get('is800'):
                out['flexure.strong.braced'] = min(s['Wply'], 1.2 * s['Wely']) * fy / f['g0'] / 1e6
                out['flexure.weak'] = min(s['Wplz'], 1.2 * s['Welz']) * fy / f['g0'] / 1e6
            mcr = ec3_mcr(s, e, g, length, c1)
            lam_lt = math.sqrt(s['Wply'] * fy / mcr)
            alpha_lt = 0.21 if f.get('is800') else (0.21 if s['h'] / s['b'] <= 2 else 0.34)
            chi_lt = ec3_chi(lam_lt, alpha_lt, 0.2)
            if not f.get('is800') and lam_lt <= 0.4:
                chi_lt = 1.0
            out['flexure.strong'] = chi_lt * s['Wply'] * fy / f['g1'] / 1e6
            out['_lam_lt'] = lam_lt
            av = s['A'] - 2 * s['b'] * s['tf'] + (s['tw'] + 2 * s['r']) * s['tf']
            av = max(av, (s['h'] - 2 * s['tf']) * s['tw'])
            if f.get('is800'):
                av = s['h'] * s['tw']
            out['shear.strong'] = av * fy / math.sqrt(3) / f['g0'] / 1e3
            out['shear.strong.floor'] = (s['h'] - 2 * s['tf']) * s['tw'] * fy / math.sqrt(3) / f['g0'] / 1e3
    elif code in NBR_FAMILY:
        f = NBR_FAMILY[code]
        out['compression.y'] = aisc_fcr(fy, e, lam_y) * s['A'] / f['ga1'] / 1e3
        out['compression.z'] = aisc_fcr(fy, e, lam_z) * s['A'] / f['ga1'] / 1e3
        if fe_t:
            out['compression.t'] = aisc_fcr(fy, e, math.pi * math.sqrt(e / fe_t)) * s['A'] / f['ga1'] / 1e3
        out['tension.yield'] = s['A'] * fy / f['ga1'] / 1e3
        if s['kind'] == 'SHS' and (s['b'] - 3 * s['t']) / s['t'] <= 1.12 * math.sqrt(e / fy):
            out['flexure.strong'] = out['flexure.strong.braced'] = fy * s['Wply'] / f['ga1'] / 1e6
        if s['kind'] == 'I' and aisc_flange_compact(s, fy, e):
            out['flexure.strong.braced'] = s['Wply'] * fy / f['ga1'] / 1e6
            out['flexure.weak'] = min(s['Wplz'] * fy, 1.5 * s['Welz'] * fy) / f['ga1'] / 1e6
            out['shear.strong'] = 0.6 * s['h'] * s['tw'] * fy / f['ga1'] / 1e3
            out['shear.strong.floor'] = 0.6 * (s['h'] - 2 * s['tf']) * s['tw'] * fy / f['ga1'] / 1e3
            sigma_r = 0.3 * fy
            w, mpl = s['Wely'], s['Wply'] * fy
            beta1 = (fy - sigma_r) * w / (e * s['It'])
            lam, lam_p = length / s['iz'], 1.76 * math.sqrt(e / fy)
            lam_r = 1.38 * math.sqrt(s['Iz'] * s['It']) / (s['iz'] * s['It'] * beta1) * math.sqrt(1 + math.sqrt(1 + 27 * s['Iw'] * beta1 ** 2 / s['Iz']))
            mr = (fy - sigma_r) * w
            if lam <= lam_p:
                mrk = mpl
            elif lam <= lam_r:
                mrk = min(mpl, cb * (mpl - (mpl - mr) * (lam - lam_p) / (lam_r - lam_p)))
            else:
                mrk = min(mpl, cb * math.pi ** 2 * e * s['Iz'] / length ** 2 * math.sqrt(s['Iw'] / s['Iz'] * (1 + 0.039 * s['It'] * length ** 2 / s['Iw'])))
            out['flexure.strong'] = mrk / f['ga1'] / 1e6
    elif code in NTC_MX:
        f = NTC_MX[code]
        band = sum(1 for limit in (249.0, 345.0, 346.0, 621.0) if fy >= limit)
        if s['kind'] == 'I':
            heavy = s['tf'] >= 51
            n_axis = dict(y=([1.0, 1.4, 1.4, 1.4, 1.4] if heavy else [1.4, 1.4, 2.0, 2.0, 2.0])[band],
                          z=([1.0, 1.0, 1.4, 1.4, 1.4] if heavy else [1.4, 1.4, 1.4, 2.0, 2.0])[band])
        else:
            n_axis = dict(y=2.0, z=2.0) if hollow_finish == 'hot' else dict(y=1.4, z=1.4)
        for axis, lam in (('y', lam_y), ('z', lam_z)):
            n = n_axis[axis]
            lc = math.sqrt(fy / (math.pi ** 2 * e / lam ** 2))
            out['compression.' + axis] = f['fr'] * fy * s['A'] / (1 + lc ** (2 * n)) ** (1 / n) / 1e3
        if fe_t:
            out['compression.t'] = f['fr'] * fy * s['A'] / (1 + (fy / fe_t) ** 1.4) ** (1 / 1.4) / 1e3
        n = n_axis
        if s['kind'] == 'SHS' and (s['b'] - 3 * s['t']) / s['t'] <= 1.12 * math.sqrt(e / fy):
            out['flexure.strong'] = out['flexure.strong.braced'] = f['fr'] * fy * s['Wply'] / 1e6
        out['_class4'] = s['kind'] == 'I' and (s['h'] - 2 * s['tf']) / s['tw'] > 1.49 * math.sqrt(e / fy)
        out['_n'] = n
        out['tension.yield'] = f['fr'] * fy * s['A'] / 1e3
    else:
        raise KeyError(code)
    if '_class4' not in out:
        out['_class4'] = s['kind'] == 'I' and (s['h'] - 2 * s['tf'] - 2 * s['r']) / s['tw'] > 1.49 * math.sqrt(e / fy)
    modes = {k[-1]: out[k] for k in ('compression.y', 'compression.z', 'compression.t') if k in out}
    out['_governing_axis'] = min(modes, key=modes.get)
    out['compression'] = modes[out['_governing_axis']]
    return out


def aisc_interaction(pr, pc, mrx, mcx, mry=0.0, mcy=1.0):
    bending = mrx / mcx + mry / mcy
    return pr / pc + 8 / 9 * bending if pr / pc >= 0.2 else pr / (2 * pc) + bending


def amplified_moment(m0, axial, euler):
    """Largest moment of a pin-ended strut under uniform transverse load and axial compression (Timoshenko)."""
    u = math.pi / 2 * math.sqrt(axial / euler)
    return m0 * 2 * (1 / math.cos(u) - 1) / u ** 2


def amplified_end_moment(m_end, axial, euler):
    """Largest moment of a pin-ended strut bent in single curvature by equal end moments, under axial compression."""
    return m_end / math.cos(math.pi / 2 * math.sqrt(axial / euler))


def ntc_box_beam_column(pu, m_star, m_end, rc, euler, mm, squash, slenderness):
    """NTC-Acero 2023, 9.1.6, a box of type 1 or 2 bent about one axis. Returns the governing sum and its two parts.

    The whole column, 9.1.6.2.a: (M*uo / Muc)^beta with Muc = Mm (1 - Pu/Rc)(1 - Pu/Pe) and, from
    Table 9.1.6.2.1, beta = 1,3 + 1000 p / (L/r)^2, not below 1,4. The end sections, 9.1.6.1:
    (Muo / Mpc)^alpha with Mpc = 1,18 FR Mp (1 - p), not above FR Mp, and alpha = 1,70 - p / ln p
    (Table 9.1.6.1.4). p = Pu / (FR Py); mm is FR Mp and squash is FR Py.
    """
    p = pu / squash
    beta = max(1.4, 1.3 + 1000 * p / slenderness ** 2)
    column = (m_star / (mm * (1 - pu / rc) * (1 - pu / euler))) ** beta
    alpha = 1.7 - p / math.log(p)
    section = (m_end / min(mm, 1.18 * mm * (1 - p))) ** alpha
    return max(column, section), column, section, beta


def cantilever_moments(push, axial, stiffness, height, line=0.0):
    """A cantilever column with a push and a compression at its free top and a uniform load along it:
    the moment at the base and at mid-height, from M'' + k² M = w with M = 0 at the top and no
    rotation at the base. kN, m, kN·m²."""
    k = math.sqrt(axial / stiffness)
    a = (push + line * height - line / k * math.sin(k * height)) / (k * math.cos(k * height))
    at = lambda s: a * math.sin(k * s) + line / k ** 2 * (1 - math.cos(k * s))
    return at(height), at(height / 2)


def strut_moment(end_moment, axial, stiffness, length):
    """A pin-ended strut bent in single curvature by equal end moments: the moment at mid-length."""
    return end_moment / math.cos(math.sqrt(axial / stiffness) * length / 2)


def plastic_shape_with_force(h, b, tf, tw, fyd, force_kn, z):
    """Plastic moment, kN·m, of a doubly symmetric I of three plates (mm, MPa) that balances a horizontal
    force acting at the height `z` over its underside: a pull (positive) or a push (negative). The neutral
    axis comes from the balance of forces, searched by bisection over the depth."""
    plates = ((0.0, tf, b), (tf, h - tf, tw), (h - tf, h, b))
    top = 1.0 if force_kn > 0 else -1.0

    def resultants(y):
        n = m = 0.0
        for lo, hi, w in plates:
            cut = min(max(y, lo), hi)
            for a, c, sign in ((lo, cut, -top), (cut, hi, top)):
                f = sign * w * (c - a) * fyd
                n += f
                m += f * (a + c) / 2
        return n, m

    lo, hi, target = 0.0, h, -force_kn * 1e3
    for _ in range(200):
        y = (lo + hi) / 2
        if (resultants(y)[0] - target) * top > 0:
            lo = y
        else:
            hi = y
    return abs(resultants((lo + hi) / 2)[1] + force_kn * 1e3 * z) / 1e6


def nbr8800_composite_beam(h, b, tf, tw, fy, fck, width, slab, studs, stud_d, stud_fu):
    """NBR 8800:2024 L.2.3.1.1 and L.4.2.1, solid slab, fck up to 40 MPa: design sagging moment and degree of interaction."""
    fyd, fcd = fy / 1.1, fck / 1.4
    ec = (0.8 + 0.2 * fck / 80) * 5600 * math.sqrt(fck)
    shank = math.pi * stud_d ** 2 / 4
    stud = min(0.5 * shank * math.sqrt(fck * ec), 0.75 * shank * stud_fu) / 1.25 / 1e3
    whole = min((2 * b * tf + (h - 2 * tf) * tw) * fyd, 0.85 * fcd * width * slab) / 1e3
    push = min(whole, studs * stud)
    depth = push * 1e3 / (0.85 * fcd * width)
    return plastic_shape_with_force(h, b, tf, tw, fyd, -push, h + slab - depth / 2), push / whole


def nbr8800_hogging_beam(h, b, tf, tw, fy, bars, bars_height, fys=500.0):
    """NBR 8800:2024 L.2.4.1: design hogging moment of the shape with the bars of the slab (mm², mm over the shape)."""
    fyd = fy / 1.1
    pull = min(bars * fys / 1.15, (2 * b * tf + (h - 2 * tf) * tw) * fyd) / 1e3
    return plastic_shape_with_force(h, b, tf, tw, fyd, pull, h + bars_height)
