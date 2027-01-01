"""INPRES-CIRSOC 103 Parte II, editions 2021 and 2005, full ductility. Written from the two texts; N, mm, MPa."""
import math

SOURCE = {'2021': 'inpres-cirsoc-103-ii-2021', '2005': 'inpres-cirsoc-103-ii-2005'}
LAMBDA_O = 1.40


def clause(edition, now, before):
    return now if edition == '2021' else before


def aggregate(edition, size):
    return 1.0 if edition == '2005' else max(0.85, min(1.0, 0.85 + 0.15 * (size - 10) / 10))


def basic_stress(edition, fc, rho):
    f = min(fc, 50.0) if edition == '2021' else fc
    return min(0.07 + 10 * rho, 0.20) * math.sqrt(f)


def beam_most_steel(fc, fy):
    return min((fc + 10) / (6 * fy), 0.025)


def beam_least_steel(edition, fc, fy, flange_pulled):
    if edition == '2005':
        return math.sqrt(fc) / (4 * fy)
    a, b = (0.40, 2.2) if flange_pulled else (0.25, 1.4)
    return max(a * math.sqrt(fc) / fy, b / fy)


def shear_most(fc, bw, d):
    f = min(fc, 50.0)
    return min(0.16 * f, 0.85 * math.sqrt(f)) * bw * d


def diagonal_from(fc, bw, d, r):
    return 0.25 * (2 + r) * math.sqrt(fc) * bw * d


def omega(frame, period):
    slope, base, least, most = (0.60, 0.85, 1.30, 1.80) if frame == 'plane' else (0.50, 1.10, 1.50, 1.90)
    return max(least, min(most, slope * period + base))


def column_axial_most(fc, fy, ag, ast):
    a1 = 0.85 if fc <= 55 else max(0.75, 0.85 - 0.004 * (fc - 55))
    return 0.70 * (a1 * fc * (ag - ast) + fy * ast)


def hoop_steel(fc, fy, fyt, ag, ac, ast, pu, s, core, share):
    m = fy / (0.85 * fc)
    whole = (1.30 - min(0.40, ast / ag * m)) * s * core / 3.30 * max(1.20, ag / ac) * (fc / fyt) * (pu / (fc * ag)) - 0.006 * s * core
    return share * whole


def column_overstrength(fc, ag, pu):
    n = pu / (fc * ag)
    return LAMBDA_O + (2 * (n - 0.10) ** 2 if n > 0.10 else 0.0)


def column_vc(edition, fc, rho_ef, size, n, zone):
    vb = aggregate(edition, size) * basic_stress(edition, fc, rho_ef)
    if zone == 'critical':
        capped = min(n, 0.30)
        if edition == '2021':
            return max(0.0, 3 * vb * (capped - 0.10))
        return 4 * vb * math.sqrt(n - 0.10) if n > 0.10 else 0.0
    if n >= 0:
        return vb * (1 + 3 * (min(n, 0.30) if edition == '2021' else n))
    return max(0.0, vb * (1 + 12 * n))


def joint_width(bc, hc, bw):
    return min(bc, bw + 0.5 * hc) if bc > bw else min(bw, bc + 0.5 * hc)


def joint_most(edition, fc, frame):
    if edition == '2021':
        return (0.25 if frame == 'plane' else 0.20) * min(fc, 50.0)
    return 0.16 * fc if fc <= 30 else min(0.13 * fc, 6.0)


def joint_shear(fy, steel, vcol):
    return LAMBDA_O * fy * steel - vcol


def wall_thickness(edition, fc, fy, lw, hw, ln, rho_end, mu):
    ar = hw / lw
    xi = max(0.10, 0.30 - rho_end * fy / (2.5 * fc))
    k = min(1.0, ln / ((0.25 + 0.055 * ar) * lw))
    return k * (7.0 if edition == '2021' else mu + 2) * (ar + 2) * lw / (1700 * math.sqrt(xi))


def wall_hinge(edition, lw, hw):
    h = max(lw, hw / 6)
    return min(h, 2 * lw) if edition == '2021' else h


def wall_critical_axis(edition, phi, lw, mu):
    return (0.05 if edition == '2021' else 0.30 / mu) * phi * lw


def wall_hoop_ratio(edition, fc, fyt, c, lw, core_ratio, mu):
    return (0.25 if edition == '2021' else mu / 40 + 0.10) * core_ratio * fc / fyt * (c / lw - 0.07)


def wall_dynamic(storeys):
    return 0.90 + storeys / 10 if storeys <= 6 else min(1.80, 1.30 + storeys / 30)


def wall_stress_most(fc, phi, r):
    return (phi / r + 0.15) * math.sqrt(fc)


def wall_vc(edition, fc, stress, lw, mu, vu, hinge):
    root = math.sqrt(fc)
    if hinge:
        if edition == '2021':
            return max(0.0, 0.067 * root + stress / 4)
        return 0.60 * math.sqrt(stress) if stress > 0 else 0.0
    first, arm = 0.27 * root + stress / 4, mu / vu - lw / 2
    return min(first, 0.05 * root + lw * (0.10 * root + 0.20 * stress) / arm) if arm > 0 else first


def coupling_diagonal(vu, fy, angle_deg):
    return vu / (2 * 0.90 * fy * math.sin(math.radians(angle_deg)))


def pile_least_steel(ag, fy):
    if ag <= 0.5e6:
        return 2.40 / fy
    return 1.20 / fy if ag >= 2.0e6 else 2400 / (fy * math.sqrt(2 * ag))


def _beams(e):
    for fc, fy, rho, b, d, r in ((25.0, 420.0, 0.006, 300.0, 540.0, -0.8), (40.0, 420.0, 0.015, 250.0, 450.0, -0.3), (22.0, 420.0, 0.009, 400.0, 640.0, -1.0)):
        q = dict(fc_MPa=fc, fy_MPa=fy, rho=rho, b_mm=b, d_mm=d, reverse=r, aggregate_mm=15.0)
        rows = [('beam.steel-most', 'resistance', '-', beam_most_steel(fc, fy), '2.2.5.(b)', '2.2.6.(c)'),
                ('beam.steel-least', 'demand', '-', beam_least_steel(e, fc, fy, False), '2.2.5.(d) [2.2-14]', '2.2.6.(d)'),
                ('beam.steel-least-flange', 'demand', '-', beam_least_steel(e, fc, fy, True), '2.2.5.(d) [2.2-15.a]', '2.2.6.(d)'),
                ('beam.vc', 'resistance', 'MPa', aggregate(e, 15.0) * basic_stress(e, fc, rho), '2.2.7.3.1 [2.2-22.b], [2.2-23]', '2.2.8.2 (2.2-11), (2.2-13)'),
                ('beam.shear-most', 'resistance', 'kN', shear_most(fc, b, d) / 1e3, '2.2.7.2 [2.2-18]', '2.2.8.3.2.(a)'),
                ('beam.diagonal-from', 'resistance', 'kN', diagonal_from(fc, b, d, r) / 1e3, '2.2.8.2 [2.2-25]', '2.2.8.3.2.(b)')]
        yield 'beam', 'fc%g-rho%g' % (fc, rho), q, rows, ['a beam of full ductility, straight bars', 'ratio of the web, shear of the opposite sense over the largest as given']


def _omega(e):
    for frame in ('plane', 'space'):
        for t in (0.4, 1.0, 2.5):
            yield 'omega', '%s-T%g' % (frame, t), dict(frame=frame, period_s=t), [('column.omega', 'demand', '-', omega(frame, t), '2.3.4.1.2 [2.3-9], [2.3-10]', '2.3.4.1 (2.3-8), (2.3-9)')], ['a level over 0,30 of the height']


def _columns(e):
    fc, fy, fyt, b, h, core, s = 30.0, 420.0, 420.0, 450.0, 450.0, 380.0, 100.0
    ag, ac, ast = b * h, core * core, 12 * math.pi * 100.0
    for n in (-0.05, 0.05, 0.20, 0.30, 0.40):
        pu, rho_ef = n * fc * ag, 0.006
        q = dict(fc_MPa=fc, fy_MPa=fy, fyt_MPa=fyt, b_mm=b, h_mm=h, core_mm=core, spacing_mm=s, steel_mm2=ast, force_kN=pu / 1e3, rho_effective=rho_ef, aggregate_mm=12.0)
        rows = [('column.vc-critical', 'resistance', 'MPa', column_vc(e, fc, rho_ef, 12.0, n, 'critical'), '2.3.8.3.1 [2.3-31.a], [2.3-32]', '2.3.11.1 (2.3-24)'),
                ('column.vc-normal', 'resistance', 'MPa', column_vc(e, fc, rho_ef, 12.0, n, 'normal'), '2.3.8.3.1 [2.3-31.b], [2.3-31.c]', '2.3.11.1 (2.3-25), (2.3-26)'),
                ('column.axial-most', 'resistance', 'kN', column_axial_most(fc, fy, ag, ast) / 1e3, '2.3.4.3.2 [2.3-15] to [2.3-17]', '2.3.6.3 (2.3-13) to (2.3-15)'),
                ('column.overstrength', 'demand', '-', column_overstrength(fc, ag, pu), '2.3.8.1.1 [2.3-25]', '2.3.10.1 (2.3-23)')]
        if n >= 0.20:
            rows += [('column.hoops-hinging', 'demand', 'cm²', hoop_steel(fc, fy, fyt, ag, ac, ast, pu, s, core, 1.0) / 100, '2.3.7.1.1 [2.3-18]', '2.3.9.1 (2.3-18)'),
                     ('column.hoops-elastic', 'demand', 'cm²', hoop_steel(fc, fy, fyt, ag, ac, ast, pu, s, core, 0.7) / 100, '2.3.7.1.2 [2.3-18]', '2.3.9.1 (2.3-18)')]
        yield 'column', 'n%g' % n, q, rows, ['square column of full ductility, axial force from capacity design', 'core between the axes of the outer hoop']


def _joints(e):
    for fc, bc, hc, bw, steel, vcol in ((25.0, 500.0, 500.0, 200.0, 1900.0, 180.0), (40.0, 300.0, 600.0, 400.0, 2400.0, 150.0), (30.0, 600.0, 300.0, 250.0, 1200.0, 90.0)):
        q = dict(fc_MPa=fc, fy_MPa=420.0, bc_mm=bc, hc_mm=hc, bw_mm=bw, steel_mm2=steel, column_shear_kN=vcol)
        rows = [('joint.width', 'resistance', 'mm', joint_width(bc, hc, bw), '2.4.1 [2.4-3] to [2.4-6]', '2.4.1'),
                ('joint.shear', 'demand', 'kN', joint_shear(420.0, steel, vcol * 1e3) / 1e3, '2.4.2.1 [2.4-8]', '2.4.2 (2.4-2)'),
                ('joint.stress-plane', 'resistance', 'MPa', joint_most(e, fc, 'plane'), '2.4.3 [2.4-13]', '2.4.2'),
                ('joint.stress-space', 'resistance', 'MPa', joint_most(e, fc, 'space'), '2.4.3 [2.4-14]', '2.4.2')]
        yield 'joint', 'fc%g-bw%g' % (fc, bw), q, rows, ['interior joint, the beams hinge at the faces, bars through it']


def _walls(e):
    for fc, lw, hw, ln, bw, rho, phi, r, stress, mu, vu, storeys in ((30.0, 4000.0, 21000.0, 2800.0, 250.0, 0.010, 1.6, 5.0, 2.0, 9000.0, 1100.0, 7), (25.0, 6000.0, 9000.0, 2600.0, 200.0, 0.004, 1.4, 4.0, 0.8, 5000.0, 1500.0, 3),
                                                                 (35.0, 2500.0, 36000.0, 3000.0, 300.0, 0.018, 1.9, 6.0, -0.5, 4000.0, 500.0, 20)):
        c = 0.22 * lw
        q = dict(fc_MPa=fc, fy_MPa=420.0, fyt_MPa=420.0, lw_mm=lw, hw_mm=hw, ln_mm=ln, bw_mm=bw, end_ratio=rho, overstrength=phi, reduction=r, stress_MPa=stress, moment_kNm=mu, shear_kN=vu,
                 axis_mm=c, core_ratio=1.25, storeys=storeys)
        rows = [('wall.thickness', 'demand', 'mm', wall_thickness(e, fc, 420.0, lw, hw, ln, rho, r), '3.3.1 [3-2] to [3-4]', '3.3.1 (3-3) to (3-5)'),
                ('wall.hinge', 'demand', 'mm', wall_hinge(e, lw, hw), '3.5.3', '3.5.6.2.(a)'),
                ('wall.critical-axis', 'resistance', 'mm', wall_critical_axis(e, phi, lw, r), '3.5.6.3 [3-13]', '3.5.6.3 (3-11)'),
                ('wall.hoops', 'demand', '-', wall_hoop_ratio(e, fc, 420.0, c, lw, 1.25, r), '3.5.6.3 [3-15]', '3.5.6.3 (3-14)'),
                ('wall.dynamic', 'demand', '-', wall_dynamic(storeys), '3.6.1.1 [3-18], [3-19]', '3.6.1.1 (3-16), (3-17)'),
                ('wall.stress-most', 'resistance', 'MPa', wall_stress_most(fc, phi, r), '3.6.2 [3-21]', '3.6.2.2 (3-20)'),
                ('wall.vc-hinge', 'resistance', 'MPa', wall_vc(e, fc, stress, lw, mu * 1e6, vu * 1e3, True), '3.6.3.1 [3-26]', '3.6.2.4 (3-21)'),
                ('wall.vc-elastic', 'resistance', 'MPa', wall_vc(e, fc, stress, lw, mu * 1e6, vu * 1e3, False), '3.6.3.1 [3-27], [3-28]', '3.6.2.4 (3-22), (3-23)')]
        yield 'wall', 'Lw%g-hw%g' % (lw, hw), q, rows, ['wall of full ductility with two curtains', 'R of the 2021 edition, global ductility of the 2005 edition, as given', 'compression positive']


def _others(e):
    for vu, angle in ((420.0, 28.0), (900.0, 41.0)):
        yield 'coupling', 'V%g-a%g' % (vu, angle), dict(shear_kN=vu, angle_deg=angle, fy_MPa=420.0), [('coupling.diagonal', 'demand', 'cm²', coupling_diagonal(vu * 1e3, 420.0, angle) / 100, '3.8.1.4 [3-34]', '3.8.1.4 (3-28)')], ['a coupling beam with diagonal bars both ways']
    for ag in (0.2827e6, 1.1310e6, 2.5447e6):
        yield 'pile', 'Ag%g' % ag, dict(area_mm2=ag, fy_MPa=420.0), [('pile.steel-least', 'demand', '-', pile_least_steel(ag, 420.0), '6.6.2.1', '6.6.2.1 (6-1)')], ['a pile without the exemption for spare strength']


def cases(row):
    out = []
    for e in ('2021', '2005'):
        for make in (_beams, _omega, _columns, _joints, _walls, _others):
            for rule, tag, q, rows, hypotheses in make(e):
                if e == '2005' and q.get('fc_MPa', 0) > 45:
                    continue
                expect = [row('seismic.' + name, kind, unit, value, 'rc.seismic', clause(e, now, before), SOURCE[e]) for name, kind, unit, value, now, before in rows]
                out.append(dict(area='concrete', code='cirsoc201-2025', tier='fast', seed=None, id='concrete/seismic-%s/%s/%s/cirsoc201-2025' % (rule, e, tag), group='seismic.provisions',
                                inputs=dict(rule=rule, edition=e, **q), hypotheses=hypotheses, load={}, expect=expect, required=['seismic']))
    return out
