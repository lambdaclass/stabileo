"""Independent reinforced concrete resistances. Units: mm, N, MPa in; kN and kN·m out.

Strain compatibility over bar layers with each standard's stress block. Nothing here reads
the product.
"""
import math

ES = 200000.0

LAW = {
    'aci318-19': dict(law='aci19', source='aci-318-19', fy=420),
    'cirsoc201-2025': dict(law='aci19', source='cirsoc-201-2025', fy=420),
    'nsr10-c-2010': dict(law='aci08', source='nsr-10-c', fy=420, pmax=0.75),
    'ds60-2011': dict(law='aci08', source='ds-60-2011', fy=420),
    'bnbc2020-concrete': dict(law='aci08', source='bnbc-2020-concrete', fy=420),
    'sni2847-2019': dict(law='aci08', source='sni-2847-2019', fy=420),
    'e060-2009': dict(law='e060', source='e-060-2009', fy=420),
    'ntc-concreto-2023': dict(law='ntcmx', source='ntc-concreto-2023', fy=420),
    'en1992-1-1': dict(law='ec2', source='en-1992-1-1-2004', fy=500, acc=1.0, cot_max=2.5),
    'bs-en1992-1-1': dict(law='ec2', source='bs-en-1992-1-1-na', fy=500, acc=0.85, cot_max=2.5),
    'ce2021-concrete': dict(law='ec2', source='ce-2021-a19', fy=500, acc=1.0, cot_max=2.0),
    'ntc2018-concrete': dict(law='ec2', source='ntc-2018-concrete', fy=450, acc=0.85, cot_max=2.5, nu1=0.5, acc_shear=0.85),
    'nbr6118-2023': dict(law='nbr', source='nbr-6118-2023', fy=500),
    'ts500-2000': dict(law='ts500', source='ts-500-2000', fy=420),
    'is456-2000': dict(law='is456', source='is-456-2000', fy=415),
}
ALL_CODES = list(LAW)

CLAUSE = {
    'aci19': dict(flexure='22.2, 21.2.2', shear='22.5.5.1, 22.5.8.5', pm='22.4, 21.2.2', pmax='22.4.2.1', slab='22.2, 21.2.2'),
    'aci08': dict(flexure='10.2, 9.3.2', shear='11.2.1.1, 11.4.7.2', pm='10.3, 9.3.2', pmax='10.3.6.2', slab='10.2, 9.3.2'),
    'e060': dict(flexure='10.2, 9.3.2.1', shear='11.3.1.1, 11.5.7.2, 9.3.2.3', pm='10.3, 9.3.2.2', pmax='10.3.6.2', slab='10.2, 9.3.2.1'),
    'ntcmx': dict(flexure='5.1, 3.6', shear='5.3', pm='5.2, 3.6', pmax='5.2', slab='5.1, 3.6'),
    'ec2': dict(flexure='3.1.7(3), 6.1', shear='6.2.3', pm='6.1', pmax='6.1', slab='3.1.7(3), 6.1'),
    'nbr': dict(flexure='17.2.2', shear='17.4.2.2', pm='17.2.2', pmax='17.2.2', slab='17.2.2'),
    'ts500': dict(flexure='7.1', shear='8.1.3, 8.1.4', pm='7.1', pmax='7.4.1', slab='7.1'),
    'is456': dict(flexure='38.1, Annex G-1.1', shear='40', pm='39', pmax='39.3', slab='38.1, Annex G-1.1'),
}


def clause(code, check):
    return CLAUSE[LAW[code]['law']][check]


def source(code):
    return LAW[code]['source']


def steel_grade(code):
    return LAW[code]['fy']


def block(code, fck, fyk):
    p = LAW[code]
    law = p['law']
    if law in ('aci19', 'aci08', 'e060'):
        beta = max(0.65, min(0.85, 0.85 - 0.05 * (fck - 28) / 7))
        return dict(fc=0.85 * fck, beta=beta, ecu=0.003, fyd=fyk)
    if law == 'ntcmx':
        beta = 0.85 if fck <= 28 else max(0.65, 1.05 - fck / 140)
        return dict(fc=0.85 * fck, beta=beta, ecu=0.003, fyd=fyk)
    if law == 'ec2':
        return dict(fc=p['acc'] * fck / 1.5, beta=0.8, ecu=0.0035, fyd=fyk / 1.15)
    if law == 'nbr':
        return dict(fc=0.85 * fck / 1.4, beta=0.8, ecu=0.0035, fyd=fyk / 1.15)
    if law == 'ts500':
        k1 = 0.85 if fck <= 25 else max(0.70, 0.85 - 0.006 * (fck - 25))
        return dict(fc=0.85 * fck / 1.5, beta=k1, ecu=0.003, fyd=fyk / 1.15)
    if law == 'is456':
        return dict(fc=0.36 * fck / 0.84, beta=0.84, ecu=0.0035, fyd=0.87 * fyk)
    raise KeyError(law)


def phi_of(code, fck, fyk, et, pn, ag):
    law = LAW[code]['law']
    if law == 'aci19':
        ety = fyk / ES
        return max(0.65, min(0.90, 0.65 + 0.25 * (et - ety) / 0.003))
    if law == 'aci08':
        return max(0.65, min(0.90, 0.65 + 0.25 * (et - 0.002) / 0.003))
    if law == 'e060':
        lim = 0.1 * fck * ag
        phi_pn = 0.70 * pn
        return 0.70 if phi_pn >= lim else min(0.90, 0.90 - 0.20 * max(phi_pn, 0) / lim)
    if law == 'ntcmx':
        return max(0.65, min(0.90, 0.65 + 0.25 * (et - 0.002) / 0.003))
    return 1.0


def bar_area(dia):
    return math.pi * dia * dia / 4


def column_layers(b, h, cover, tie, corner, nx, dx, ny, dy):
    """Rectangular column bent about the axis parallel to b: corners, nx bars on each b face, ny on each h face."""
    c = cover + tie + corner / 2
    face = 2 * bar_area(corner) + nx * bar_area(dx)
    out = [(c, face), (h - c, face)]
    for i in range(ny):
        out.append((c + (h - 2 * c) * (i + 1) / (ny + 1), 2 * bar_area(dy)))
    return out


def curve(code, b, h, layers, fck, fyk, npts=6000):
    blk = block(code, fck, fyk)
    ag = b * h
    dt = max(d for d, _ in layers)
    pts = []
    for i in range(1, npts + 1):
        c = h * 3.0 * i / npts
        a = min(blk['beta'] * c, h)
        cc = blk['fc'] * a * b
        n, m = cc, cc * (h / 2 - a / 2)
        for d, area in layers:
            eps = blk['ecu'] * (c - d) / c
            fs = max(-blk['fyd'], min(blk['fyd'], eps * ES))
            if d < a and fs > 0:
                fs -= blk['fc']
            n += fs * area
            m += fs * area * (h / 2 - d)
        et = blk['ecu'] * (dt - c) / c
        pts.append((n, m, et))
    return [(phi_of(code, fck, fyk, et, n, ag) * n / 1e3, phi_of(code, fck, fyk, et, n, ag) * m / 1e6) for n, m, et in pts]


def axial_cap(code, b, h, layers, fck, fyk):
    p = LAW[code]
    ast = sum(a for _, a in layers)
    po = 0.85 * fck * (b * h - ast) + fyk * ast
    if p['law'] in ('aci19', 'aci08'):
        return p.get('pmax', 0.80) * 0.65 * po / 1e3
    if p['law'] == 'e060':
        return 0.80 * 0.70 * po / 1e3
    return None


def moment_at(points, n_target):
    best = None
    for (n1, m1), (n2, m2) in zip(points, points[1:]):
        if (n1 - n_target) * (n2 - n_target) <= 0 and n1 != n2:
            m = m1 + (m2 - m1) * (n_target - n1) / (n2 - n1)
            best = m if best is None else max(best, m)
    return best


def beam_moment(code, b, h, layers, fck, fyk):
    """Design sagging moment with no axial force, kN·m."""
    if LAW[code]['law'] == 'is456':
        tension = [(dd, a) for dd, a in layers if dd > h / 2]
        ast = sum(a for _, a in tension)
        d = sum(dd * a for dd, a in tension) / ast
        xu_max = {250: 0.53, 415: 0.48, 500: 0.46}[fyk] * d
        blk = block(code, fck, fyk)

        def compression(c):
            force = moment = 0.36 * fck * b * c
            moment = force * (d - 0.42 * c)
            for dd, a in layers:
                if dd < c:
                    fs = min(blk['fyd'], blk['ecu'] * (c - dd) / c * ES) - 0.446 * fck
                    force += fs * a
                    moment += fs * a * (d - dd)
            return force, moment

        lo, hi = 1.0, xu_max
        if compression(hi)[0] <= blk['fyd'] * ast:
            return compression(hi)[1] / 1e6
        for _ in range(80):
            mid = (lo + hi) / 2
            if compression(mid)[0] < blk['fyd'] * ast:
                lo = mid
            else:
                hi = mid
        return compression((lo + hi) / 2)[1] / 1e6
    return moment_at(curve(code, b, h, layers, fck, fyk), 0.0)


def pulled_moment(code, b, h, layers, fck, fyk, pull_kn):
    """Design sagging moment about mid-depth with the member pulled by a design force, kN·m."""
    return moment_at(curve(code, b, h, layers, fck, fyk, npts=24000), -pull_kn)


def anchorage_length(fck, fyk, dia):
    """
    Design anchorage length of a straight bottom bar in tension by 8.4.2(2), 8.4.3(2) and 8.4.4(1) of EN 1992-1-1, mm, with
    good bond, a bar of 32 mm or less, fck of 60 MPa or less and no reduction for cover, confinement or pressure.
    """
    fctd = 0.7 * 0.3 * fck ** (2 / 3) / 1.5
    required = dia / 4 * (fyk / 1.15) / (2.25 * fctd)
    return max(required, 0.3 * required, 10 * dia, 100.0)


def strength_with(code, b, h, layers, fck, fyk, n_kn):
    """Design sagging moment about mid-depth with a design axial force, compression positive, kN·m."""
    return beam_moment(code, b, h, layers, fck, fyk) if n_kn == 0 else moment_at(curve(code, b, h, layers, fck, fyk, npts=24000), n_kn)


def station_pairs(code, b, h, layers, fck, fyk, shares):
    """Pairs of moment and axial force, kN·m and kN, each moment a share of the strength with its own force."""
    return [(share * strength_with(code, b, h, layers, fck, fyk, n), n) for share, n in shares]


def worst_pair(code, b, h, layers, fck, fyk, pairs):
    """The largest share of its strength any pair at a section asks."""
    return max(m / strength_with(code, b, h, layers, fck, fyk, n) for m, n in pairs)


def is456_development(fck, fyk, dia):
    """Development length of a deformed bar in tension by 26.2.1 and 26.2.1.1 of IS 456, mm."""
    bond = {20: 1.2, 25: 1.4, 30: 1.5, 35: 1.7}[fck] * 1.6
    return dia * 0.87 * fyk / (4 * bond)


def is456_torsion_moment(tu, b, h):
    """What a design torsion adds to the bending moment by 41.4.2 of IS 456, in the units of `tu`."""
    return abs(tu) * (1 + h / b) / 1.7


def flanged_moment(code, bw, h, bf, hf, layers, fck, fyk, n_kn, sagging):
    """
    Design moment of a T of web `bw` and flange `bf` x `hf` on top, kN·m, with a design axial force at mid-depth, compression
    positive. `layers` are measured from the compressed face. Returns it about mid-depth, and the height of the T's centroid
    over mid-depth, mm.
    """
    strips = [(hf, bf), (h - hf, bw)] if sagging else [(h - hf, bw), (hf, bf)]
    blk = block(code, fck, fyk)
    ag = sum(t * w for t, w in strips)
    dt = max(d for d, _ in layers)
    points, npts = [], 24000
    for i in range(1, npts + 1):
        c = h * 3.0 * i / npts
        a = min(blk['beta'] * c, h)
        n = m = top = 0.0
        for t, w in strips:
            deep = max(0.0, min(a, top + t) - top)
            n += blk['fc'] * deep * w
            m += blk['fc'] * deep * w * (h / 2 - top - deep / 2)
            top += t
        for d, area in layers:
            fs = max(-blk['fyd'], min(blk['fyd'], blk['ecu'] * (c - d) / c * ES))
            if d < a and fs > 0:
                fs -= blk['fc']
            n += fs * area
            m += fs * area * (h / 2 - d)
        phi = phi_of(code, fck, fyk, blk['ecu'] * (dt - c) / c, n, ag)
        points.append((phi * n / 1e3, phi * m / 1e6))
    rise = (bf - bw) * hf * (h - hf) / 2 / ag
    return moment_at(points, n_kn), rise


def least_moment(code, b, h, layers, fck, fyk, pull_kn):
    """
    Least sagging moment that balances a design pull once the top bars reach their design strength, kN·m, read twice:
    with the concrete beyond the pulled bars in compression, as the strain diagram at failure allows, and with the
    section cracked through, where the two faces of bars hold the pull alone.
    """
    with_concrete = -pulled_moment(code, b, h, [(h - d, a) for d, a in layers], fck, fyk, pull_kn)
    strength = (0.90 if LAW[code]['law'] in ('aci19', 'aci08', 'e060', 'ntcmx') else 1.0) * block(code, fck, fyk)['fyd']
    (top, a_top), (bottom, _) = layers
    cracked = pull_kn * (bottom - h / 2) / 1e3 - a_top * strength * (bottom - top) / 1e6
    return with_concrete, cracked


def shear(code, bw, d, fck, fyk, legs, dia, spacing):
    """Design one-way shear resistance with vertical links, kN. Returns (value, ceiling)."""
    p = LAW[code]
    law = p['law']
    asw_s = legs * bar_area(dia) / spacing
    if law in ('aci19', 'aci08', 'e060'):
        phi = 0.85 if law == 'e060' else 0.75
        vc = 0.17 * math.sqrt(fck) * bw * d
        vs = min(asw_s * fyk * d, 0.66 * math.sqrt(fck) * bw * d)
        return phi * (vc + vs) / 1e3, None
    if law == 'ec2':
        z = 0.9 * d
        fywd = fyk / 1.15
        nu1 = p.get('nu1', 0.6 * (1 - fck / 250))
        fcd = p.get('acc_shear', 1.0) * fck / 1.5
        best = 0.0
        steps = 400
        for i in range(steps + 1):
            cot = 1.0 + (p['cot_max'] - 1.0) * i / steps
            vrds = asw_s * z * fywd * cot
            vmax = bw * z * nu1 * fcd / (cot + 1 / cot)
            best = max(best, min(vrds, vmax))
        return best / 1e3, None
    if law == 'nbr':
        fctd = 0.7 * 0.3 * fck ** (2 / 3) / 1.4
        vc = 0.6 * fctd * bw * d
        vsw = asw_s * 0.9 * d * min(fyk / 1.15, 435.0)
        vrd2 = 0.27 * (1 - fck / 250) * (fck / 1.4) * bw * d
        return min(vc + vsw, vrd2) / 1e3, None
    if law == 'ts500':
        fctd = 0.35 * math.sqrt(fck) / 1.5
        vcr = 0.65 * fctd * bw * d
        vw = asw_s * (fyk / 1.15) * d
        vmax = 0.22 * (fck / 1.5) * bw * d
        return min(0.8 * vcr + vw, vmax) / 1e3, None
    return None, None


def slab_moment(code, h, cover, dia, spacing, fck, fyk):
    d = h - cover - dia / 2
    area = bar_area(dia) * 1000 / spacing
    return beam_moment(code, 1000.0, h, [(d, area)], fck, fyk), d, area


STEEL_LIMIT = {'is456': '38.1 (f)', 'nbr': '14.6.4.3', 'ts500': '7.3'}


def tension_steel_past_limit(code, b, d, area, fck, fyk):
    """Whether a singly reinforced section holds more tension steel than the standard admits. None where no such limit was read."""
    law = LAW[code]['law']
    if law == 'is456':
        xu = 0.87 * fyk * area / (0.36 * fck * b)
        return 0.0035 * (d - xu) / xu < fyk / (1.15 * ES) + 0.002
    if law == 'nbr':
        x = area * (fyk / 1.15) / (0.85 * fck / 1.4 * 0.8 * b)
        return x / d > (0.45 if fck <= 50 else 0.35)
    if law == 'ts500':
        blk = block(code, fck, fyk)
        balanced = blk['fc'] * blk['beta'] / blk['fyd'] * blk['ecu'] * ES / (blk['ecu'] * ES + blk['fyd'])
        return area / (b * d) > 0.85 * balanced
    return None


def bottom_rows(b, cover, stirrup, count, dia, clear=25.0):
    """Bars packed from the bottom: as many per row as fit with the clear spacing, rows `clear` apart."""
    gap = max(clear, dia)
    per_row = int((b - 2 * (cover + stirrup) + gap) // (dia + gap))
    rows, left = [], count
    while left > 0:
        rows.append(min(per_row, left))
        left -= rows[-1]
    return rows


def imperfection_moment(code, n_kn, l0_mm):
    """EN 1992-1-1 5.2(7): e_i = l0/400 for an isolated braced member up to 4 m. kN·m."""
    return n_kn * l0_mm / 400 / 1000 if LAW[code]['law'] == 'ec2' else 0.0


def column_bars(b, h, cover, tie, corner, nx, dx, ny, dy):
    """Bars as (x, y, area) from the centroid: corners, nx along each face parallel to x, ny along each face parallel to y."""
    cx, cy = b / 2 - cover - tie - corner / 2, h / 2 - cover - tie - corner / 2
    bars = [(sx * cx, sy * cy, bar_area(corner)) for sx in (-1, 1) for sy in (-1, 1)]
    for i in range(nx):
        x = -cx + 2 * cx * (i + 1) / (nx + 1)
        bars += [(x, -cy, bar_area(dx)), (x, cy, bar_area(dx))]
    for i in range(ny):
        y = -cy + 2 * cy * (i + 1) / (ny + 1)
        bars += [(-cx, y, bar_area(dy)), (cx, y, bar_area(dy))]
    return bars


def _clip(polygon, ux, uy, t):
    out = []
    for (x1, y1), (x2, y2) in zip(polygon, polygon[1:] + polygon[:1]):
        s1, s2 = x1 * ux + y1 * uy - t, x2 * ux + y2 * uy - t
        if s1 >= 0:
            out.append((x1, y1))
        if (s1 >= 0) != (s2 >= 0):
            k = s1 / (s1 - s2)
            out.append((x1 + k * (x2 - x1), y1 + k * (y2 - y1)))
    return out


def _area_centroid(polygon):
    a = cx = cy = 0.0
    for (x1, y1), (x2, y2) in zip(polygon, polygon[1:] + polygon[:1]):
        cross = x1 * y2 - x2 * y1
        a += cross
        cx += (x1 + x2) * cross
        cy += (y1 + y2) * cross
    a /= 2
    if abs(a) < 1e-9:
        return 0.0, 0.0, 0.0
    return abs(a), cx / (6 * a), cy / (6 * a)


def biaxial_capacity(code, b, h, bars, fck, fyk, n_kn, angle_deg, steps=90, depths=700):
    """Resultant design moment at constant design axial force for a demand whose Mx:My is cos:sin of the angle.

    Mx bends the section over its depth h (compression at +y), My over its width b (compression at +x).
    """
    blk = block(code, fck, fyk)
    rect = [(-b / 2, -h / 2), (b / 2, -h / 2), (b / 2, h / 2), (-b / 2, h / 2)]
    ag = b * h
    contour = []
    for i in range(steps + 1):
        alpha = math.radians(90.0 * i / steps)
        ux, uy = math.sin(alpha), math.cos(alpha)
        smax = max(x * ux + y * uy for x, y in rect)
        smin = min(x * ux + y * uy for x, y in rect)
        extreme = min(x * ux + y * uy for x, y, _ in bars)
        previous = None
        for j in range(1, depths + 1):
            c = (smax - smin) * 3.0 * j / depths
            area, gx, gy = _area_centroid(_clip(rect, ux, uy, smax - min(blk['beta'] * c, smax - smin)))
            force = blk['fc'] * area
            n, mx, my = force, force * gy, force * gx
            for x, y, a in bars:
                s_bar = x * ux + y * uy
                fs = max(-blk['fyd'], min(blk['fyd'], blk['ecu'] * (s_bar - (smax - c)) / c * ES))
                if fs > 0 and s_bar >= smax - blk['beta'] * c:
                    fs -= blk['fc']
                n += fs * a
                mx += fs * a * y
                my += fs * a * x
            et = blk['ecu'] * ((smax - c) - extreme) / c
            phi = phi_of(code, fck, fyk, et, n, ag)
            point = (phi * n / 1e3, phi * mx / 1e6, phi * my / 1e6)
            if previous and (previous[0] - n_kn) * (point[0] - n_kn) <= 0 and previous[0] != point[0]:
                k = (n_kn - previous[0]) / (point[0] - previous[0])
                contour.append((previous[1] + k * (point[1] - previous[1]), previous[2] + k * (point[2] - previous[2])))
                break
            previous = point
    target = math.radians(angle_deg)
    best = None
    for (mx1, my1), (mx2, my2) in zip(contour, contour[1:]):
        a1, a2 = math.atan2(my1, mx1), math.atan2(my2, mx2)
        if (a1 - target) * (a2 - target) <= 0 and a1 != a2:
            k = (target - a1) / (a2 - a1)
            best = math.hypot(mx1 + k * (mx2 - mx1), my1 + k * (my2 - my1))
    return best


def is456_biaxial(b, h, layers, bars, fck, fyk, n_kn, angle_deg):
    """IS 456:2000 39.6: (Mux/Mux1)^an + (Muy/Muy1)^an = 1, an from Pu/Puz. Resultant moment, kN·m."""
    mux1 = moment_at(curve('is456-2000', b, h, layers, fck, fyk), n_kn)
    side = [(d, a) for d, a in layers]
    muy1 = moment_at(curve('is456-2000', h, b, side, fck, fyk), n_kn)
    asc = sum(a for _, _, a in bars)
    puz = (0.45 * fck * (b * h - asc) + 0.75 * fyk * asc) / 1e3
    ratio = n_kn / puz
    an = 1.0 if ratio <= 0.2 else 2.0 if ratio >= 0.8 else 1.0 + (ratio - 0.2) / 0.6
    cos, sin = math.cos(math.radians(angle_deg)), math.sin(math.radians(angle_deg))
    return ((cos / mux1) ** an + (sin / muy1) ** an) ** (-1 / an)
