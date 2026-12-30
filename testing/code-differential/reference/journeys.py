"""Whole routes: project and country, generated loads, combinations, the engine, demand, resistance, sheet, verdict.

Expected values are statics and the same independent rules as the other banks. A journey runs with
no refusal skipped; where the product stops, the stop is the observation, and the stretch after it
runs as a journey of its own that says so.
"""
import concrete
import loads
import sections
import steel

BAY, AREA = 6.0, 36.0


def presence(quantity, value, clause='-', source='national-practice'):
    return dict(quantity=quantity, kind='presence', value=value, clause=clause, source=source)


def verdict(quantity, value, clause, source):
    return dict(quantity=quantity, kind='verdict', value=value, clause=clause, source=source)


def cases(row):
    out = []
    dead, live = 3.0, 2.5
    q = 1.4 * dead + 1.7 * live
    weight = AREA * dead + 0.25 * AREA * live
    shear = 0.45 * 1.0 * 2.5 * 1.0 / 8 * weight
    bottom, top, stirrup, cover, b, h, fck = (3, 16), (2, 16), 8, 30, 300, 600, 28
    d = h - cover - stirrup - bottom[1] / 2
    layers = [(cover + stirrup + top[1] / 2, top[0] * concrete.bar_area(top[1])), (d, bottom[0] * concrete.bar_area(bottom[1]))]
    m = concrete.beam_moment('e060-2009', b, h, layers, fck, 420)
    v, _ = concrete.shear('e060-2009', b, d, fck, 420, 2, stirrup, 200.0)
    out.append(dict(area='journeys', code='PE', tier='fast', seed=None, id='journeys/concrete-frame/PE', group='whole-route',
                    inputs=dict(country='PE', material='concrete', frame=dict(bay_m=BAY, height_m=3.5, columns_mm=[400, 400], beams_mm=[b, h]), fck_MPa=fck, fyk_MPa=420,
                                dead_kPa=dead, occupancy='offices', gravity='panels', site=dict(seismic=dict(zone=4, soil='S1')),
                                beam_bars=dict(bottom=dict(count=bottom[0], dia_mm=bottom[1]), top=dict(count=top[0], dia_mm=top[1]), stirrup=dict(dia_mm=stirrup, legs=2, spacing_mm=200)),
                                gravity_combination=dict(D=1.4, L=1.7), seismic_combination=dict(D=0.9, E=1.0)),
                    hypotheses=['one storey, one bay each way, fixed bases', 'area loads through the tributary panels: each edge beam carries a quarter of the floor',
                                'no self weight', 'the beam bars are adopted by hand; the columns keep what the sheet proposes'],
                    load={}, expect=[
                        presence('concrete.sheet', 'e060-2009'),
                        verdict('plan.outcome', 'ok', '-', 'statics'),
                        row('gravity.reactions', 'action', 'kN', q * AREA, 'load.resultant', '9.2.1; E.020 Tabla 1', 'e-060-2009', note='1,4 CM + 1,7 CV on 36 m²'),
                        row('beam.end-shear', 'demand', 'kN', q * AREA / 4 / 2, 'load.resultant', 'statics', 'statics'),
                        row('column.axial', 'demand', 'kN', q * AREA / 4, 'load.resultant', 'statics', 'statics'),
                        row('seismic.weight', 'neutral', 'kN', weight, 'load.resultant', '26', 'e-030'),
                        row('seismic.base-shear', 'action', 'kN', shear, 'load.resultant', '28.2 (Z4 = 0,45, U = 1, C = 2,5, S1 = 1, R = 8)', 'e-030'),
                        row('solver.base-shear', 'action', 'kN', shear, 'load.resultant', 'statics', 'statics', note='sum of the horizontal reactions in 0,9 CM + CS'),
                        row('beam.flexure.capacity', 'resistance', 'kN·m', m, 'rc.flexure', concrete.clause('e060-2009', 'flexure'), 'e-060-2009', note='3 bars of 16 mm, d = %.0f mm' % d),
                        row('beam.shear.capacity', 'resistance', 'kN', v, 'rc.shear', concrete.clause('e060-2009', 'shear'), 'e-060-2009'),
                        verdict('beam.flexure.verdict', 'ok', concrete.clause('e060-2009', 'flexure'), 'e-060-2009'),
                    ]))
    bottom2 = (8, 20)
    for country, code in (('AR', 'cirsoc201-2025'), ('US', 'aci318-19'), ('PE', 'e060-2009')):
        packed = concrete.bottom_rows(300, 30, 8, *bottom2)
        layers = [(30 + 8 + 8, 2 * concrete.bar_area(16))]
        for k, in_row in enumerate(packed):
            layers.append((600 - 30 - 8 - 10 - k * 45.0, in_row * concrete.bar_area(20)))
        area = sum(a for _, a in layers[1:])
        d2 = sum(dd * a for dd, a in layers[1:]) / area
        v2, _ = concrete.shear(code, 300, d2, 30, 420, 2, 8, 150.0)
        m2 = concrete.beam_moment(code, 300, 600, layers, 30, 420)
        w = 40.0
        out.append(dict(area='journeys', code=country, tier='fast', seed=None, id='journeys/concrete-beam-two-rows/%s' % country, group='after-the-plan',
                        inputs=dict(country=country, material='concrete', beam=dict(span_m=6.0, section_mm=[300, 600]), fck_MPa=30, fyk_MPa=420, line_load_kN_m=w,
                                    beam_bars=dict(bottom=dict(count=8, dia_mm=20), top=dict(count=2, dia_mm=16), stirrup=dict(dia_mm=8, legs=2, spacing_mm=150))),
                        hypotheses=['the stretch from the solved model to the sheet, on its own: one simply supported beam with a factored line load written by hand, no load plan',
                                    'sagging everywhere: the bottom bars are the tension steel at every section', 'eight 20 mm bars pack as 5 + 3'],
                        load={}, expect=[
                            presence('concrete.sheet', code),
                            row('beam.end-shear', 'demand', 'kN', w * 6 / 2, 'load.resultant', 'statics', 'statics'),
                            row('beam.span-moment', 'demand', 'kN·m', w * 36 / 8, 'load.resultant', 'statics', 'statics'),
                            row('beam.shear.capacity', 'resistance', 'kN', v2, 'rc.shear', concrete.clause(code, 'shear'), concrete.source(code), note='d of the two rows of bottom bars, %.1f mm' % d2),
                            row('beam.flexure.capacity', 'resistance', 'kN·m', m2, 'rc.flexure', concrete.clause(code, 'flexure'), concrete.source(code)),
                        ]))
    s = sections.section('IPE 300')
    for gravity in ('panels', 'width'):
        qs = 1.4 * 1.5 + 1.7 * live
        out.append(dict(area='journeys', code='PE', tier='fast', seed=None, id='journeys/steel-frame-%s/PE' % gravity, group='whole-route' if gravity == 'panels' else 'after-a-refusal',
                        inputs=dict(country='PE', material='steel', frame=dict(bay_m=BAY, height_m=4.0, columns='HEB 200', beams='IPE 300'), fy_MPa=250, fu_MPa=400,
                                    dead_kPa=1.5, occupancy='offices', gravity=gravity, tributary_width_m=1.5, second_order=True,
                                    gravity_combination=dict(D=1.4, L=1.7)),
                        hypotheses=['one storey, one bay each way, fixed bases, no self weight', 'each combination solved with P-Delta, as E.090 asks of the forces',
                                    'area loads through the tributary panels' if gravity == 'panels' else 'the same floor by 1,5 m of tributary width on each edge beam: the stretch after the sheet stops on the panel loads'],
                        load={}, expect=[
                            presence('steel.sheet', 'e090-2006'),
                            verdict('plan.outcome', 'ok', '-', 'statics'),
                            row('gravity.reactions', 'action', 'kN', qs * AREA, 'load.resultant', '9.2.1; E.020 Tabla 1', 'e-060-2009'),
                            row('beam.end-shear', 'demand', 'kN', qs * AREA / 4 / 2, 'load.resultant', 'statics', 'statics'),
                            verdict('sheet.reads', 'ok', '-', 'statics'),
                            row('beam.shear.capacity', 'resistance', 'kN', steel.member('e090-2006', s, 250.0, length=6000.0)['shear.strong'], 'steel.section', steel.clause('e090-2006', 'shear'), 'e-090-2006'),
                            verdict('beam.verdict', 'ok', steel.clause('e090-2006', 'flexure'), 'e-090-2006'),
                            presence('export.verdict', 'same as the sheet', '-', 'statics'),
                        ]))
    return out
