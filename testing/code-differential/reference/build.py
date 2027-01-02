"""Builds the case banks: inputs that owe nothing to the product, and the expected values of the
independent reference. `python3 build.py` rewrites bank/*.json; `--check` compares them with what
is committed; `--seed N --count M` adds M seeded cases per group to the nightly tier.
"""
import argparse
import hashlib
import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import concrete
import journeys
import loads
import punching
import sections
import selection
import steel

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BANK = os.path.join(ROOT, 'bank')
SCHEMA = 1

TOL = {
    'steel.section': (0.010, 'section properties from nominal dimensions against a rolled-shape table'),
    'steel.buckling': (0.010, 'same, through the slenderness'),
    'steel.ltb': (0.025, 'torsion and warping constants are approximations in every table'),
    'rc.flexure': (0.015, 'bar centroid and block depth to full precision; no rounding of d'),
    'rc.shear': (0.015, 'same effective depth, closed formulas'),
    'rc.pm': (0.030, 'interaction curve sampled at 6000 neutral-axis depths and interpolated'),
    'rc.is456': (0.035, 'steel of IS 456 Figure 23 taken as bilinear at 0,87 fy: up to 3 % near the limiting depth'),
    'rc.punching': (0.005, 'closed geometry of the control section and closed formulas of the stress'),
    'load.pressure': (0.005, 'closed formulas of the velocity pressure'),
    'load.resultant': (0.005, 'statics of the building'),
    'load.table': (0.002, 'a tabulated value times an area'),
    'analysis.second-order': (0.010, 'one element with the consistent geometric stiffness against the differential equation of the column: under 1 % below a third of the critical load'),
}
VERDICT_BAND = 4.0

PULLED_CODES = ('aci318-19', 'cirsoc201-2025')
PULLED_BEAMS = ((300, 500, (4, 20), (4, 20), 30, 300.0), (250, 600, (5, 16), (3, 16), 25, 120.0))

CHECKS = {
    'steel': ['compression.weak-axis', 'compression.strong-axis', 'compression.torsional', 'compression.hollow', 'compression.slender-elements', 'flexure.strong-axis', 'flexure.weak-axis', 'shear',
              'tension', 'interaction', 'tapered-members', 'torsion', 'slenderness-limits', 'deflection', 'connections', 'seismic-provisions', 'cold-formed'],
    'concrete': ['beam.flexure', 'beam.effective-depth', 'beam.shear', 'beam.torsion', 'column.axial-flexure', 'column.axial-cap', 'column.biaxial', 'column.slenderness',
                 'slab.flexure', 'punching', 'walls', 'footings', 'footings.punching', 'cracking', 'deflection', 'minimum-steel', 'detailing', 'seismic-provisions'],
    'loads': ['dead', 'live.table', 'live.reduction', 'live.patterns', 'roof-live', 'wind.velocity-pressure', 'wind.distribution', 'wind.senses',
              'seismic.weight', 'seismic.base-shear', 'seismic.distribution', 'seismic.vertical', 'snow-or-hail', 'thermal', 'combinations.strength', 'combinations.service', 'refusal-without-site-data'],
    'selection': ['country-default', 'absent-role', 'manual-role', 'invalid-binding', 'member-shape', 'slab-opening'],
    'journeys': ['whole-route', 'after-a-refusal', 'after-the-plan', 'second-order-members'],
}
QUANTITY_CHECK = {
    'flexure.strong.capacity': 'flexure.strong-axis', 'flexure.weak.capacity': 'flexure.weak-axis', 'interaction.ratio': 'interaction', 'shear.strong.capacity': 'shear', 'flexure.capacity': 'beam.flexure', 'flexure.verdict': 'beam.flexure', 'flexure.every-station': 'beam.flexure', 'line.capacity': 'beam.flexure', 'flexure.faces-verdict': 'beam.flexure',
    'flexure.depth': 'beam.effective-depth', 'shear.capacity': 'beam.shear', 'shear.verdict': 'beam.shear', 'pm.moment-capacity': 'column.axial-flexure', 'pm.biaxial-capacity': 'column.biaxial',
    'slab.capacity': 'slab.flexure', 'slab.verdict': 'slab.flexure', 'slab.face-verdict': 'slab.flexure', 'punching.capacity': 'punching', 'punching.perimeter': 'punching', 'punching.verdict': 'punching', 'footing.punching.capacity': 'footings.punching', 'footing.punching.perimeter': 'footings.punching', 'footing.punching.verdict': 'footings.punching', 'dead.total': 'dead', 'live.offices': 'live.table', 'live.total': 'live.table',
    'wind.velocity-pressure': 'wind.velocity-pressure', 'wind.resultant-x': 'wind.distribution', 'wind.senses': 'wind.senses', 'seismic.weight': 'seismic.weight', 'seismic.base-shear': 'seismic.base-shear',
    'seismic.coefficient': 'seismic.base-shear', 'seismic.top-level-share': 'seismic.distribution', 'snow.roof-total': 'snow-or-hail', 'combinations.strength': 'combinations.strength', 'loads.family': 'country-default',
}
GROUP_CHECK = {
    'compression': 'compression.weak-axis', 'compression.strong': 'compression.strong-axis', 'slenderness': 'slenderness-limits', 'interaction': 'interaction', 'tapered': 'tapered-members', 'flange-bracing': 'flexure.strong-axis', 'missing-data': None, 'invalid': None, 'shear.verdict': 'shear',
    'column.cap': 'column.axial-cap', 'column.pm': 'column.axial-flexure', 'column.biaxial': 'column.biaxial', 'country': 'country-default', 'absent-role': 'absent-role', 'manual-role': 'manual-role', 'invalid-binding': 'invalid-binding', 'member-shape': 'member-shape', 'slab-opening': 'slab-opening',
    'whole-route': 'whole-route', 'after-a-refusal': 'after-a-refusal', 'after-the-plan': 'after-the-plan', 'second-order': 'second-order-members',
}


def annotate(case):
    area, group = case['area'], case['group']
    checks = set()
    for e in case['expect']:
        check = GROUP_CHECK.get(group) if area == 'journeys' else QUANTITY_CHECK.get(e['quantity']) or GROUP_CHECK.get(group)
        if area == 'steel' and group == 'compression':
            check = 'compression.hollow' if case['inputs']['profile'].startswith('HF') else 'compression.weak-axis'
        if area == 'steel' and group == 'compression.strong' and 'mode t' in ''.join(x.get('note', '') for x in case['expect']):
            check = 'compression.torsional'
        if area == 'steel' and group == 'missing-data':
            check = 'tension'
        if area == 'loads' and group == 'missing-data':
            check = 'refusal-without-site-data'
        if group == 'invalid':
            check = 'compression.weak-axis' if area == 'steel' else 'beam.flexure'
        if check:
            checks.add(check)
            e['check'] = check
    label = case['id'].split('/')[-2] if area in ('steel', 'concrete') else ''
    if group in ('invalid',):
        evidence = 'invalid'
    elif group == 'missing-data' or label.startswith('on-stays'):
        evidence = 'missing-data'
    elif label in ('below', 'above'):
        evidence = 'boundary'
    elif area == 'selection':
        evidence = 'selection'
    elif area == 'journeys':
        evidence = 'journey'
    else:
        evidence = 'numeric'
    case['checks'] = sorted(checks)
    case['evidence'] = evidence
    case.pop('required', None)
    unknown = [c for c in case['checks'] if c not in CHECKS[area]]
    if unknown:
        raise SystemExit('%s: checks outside the catalogue: %s' % (case['id'], unknown))
    return case


def row(quantity, kind, unit, value, tol, clause, source, **extra):
    out = dict(quantity=quantity, kind=kind, unit=unit, value=value, tolRel=TOL[tol][0], tolerance=tol, clause=clause, source=source)
    out.update(extra)
    return out


VERDICTS = ('ok', 'fail', 'withheld', 'refused')


def verdict(quantity, value, clause, source):
    if value not in VERDICTS:
        raise SystemExit('%s: %r is not a verdict' % (quantity, value))
    return dict(quantity=quantity, kind='verdict', value=value, clause=clause, source=source)


def steel_cases(seed=None, count=0):
    cases = []
    base = [
        ('IPE 300', 4.0, 275), ('HEB 200', 6.0, 275), ('HEB 200', 3.0, 355), ('IPE 500', 5.0, 355),
        ('HF CHS 168.3x8', 5.0, 355), ('HF SHS 200x200x10', 5.0, 355), ('HEB 300', 4.5, 275),
    ]
    beams = [('IPE 300', 6.0, 275), ('HEB 200', 5.0, 275), ('IPE 300', 2.0, 275), ('HEB 300', 3.05, 235)]
    tier = {i: 'fast' for i in range(len(base))}
    if seed is not None:
        rng = random.Random(seed)
        names = sorted(sections.I_DIMS)
        for _ in range(count):
            name = rng.choice(names)
            reach = math.floor(14.5 * min(sections.section(name)[k] for k in ('iy', 'iz'))) / 100
            base.append((name, min(round(rng.uniform(2.0, 8.0), 2), reach), rng.choice([235, 275, 355, 420])))
            beams.append((rng.choice(names), round(rng.uniform(2.0, 9.0), 2), rng.choice([235, 275, 355])))
    for code in steel.ALL_CODES:
        src = steel.source(code)
        for i, (name, length, fy) in enumerate(base):
            s = sections.section(name)
            m = steel.member(code, s, float(fy), length=length * 1000)
            cap = m['compression']
            if m.get('_class4'):
                continue
            slender = length * 1000 / min(s['iy'], s['iz'])
            tag = '%s-L%g-fy%d' % (name.replace(' ', ''), length, fy)
            common = dict(area='steel', code=code, tier=tier.get(i, 'nightly'), seed=None if i in tier else seed,
                          inputs=dict(profile=name, dimensions_mm=s_dims(name), length_m=length, fy_MPa=fy, fu_MPa=round(fy * 1.4), E_MPa=200000, nu=0.3,
                                      supports='pinned both axes, torsion held at one end', K=1.0, fabrication='rolled'),
                          hypotheses=['K = 1 about both axes, no intermediate bracing', 'axial load only, applied at the free end',
                                      'second-order analysis requested; a pin-ended strut has no sway'])
            for label, factor in (('half', 0.5), ('below', 1 - VERDICT_BAND * TOL['steel.buckling'][0]), ('above', 1 + VERDICT_BAND * TOL['steel.buckling'][0])):
                expect = []
                if label == 'half':
                    expect.append(row('compression.capacity', 'resistance', 'kN', cap, 'steel.buckling', steel.clause(code, 'compression'), src,
                                      note='governing axis %s, slenderness %.1f' % (m['_governing_axis'], slender)))
                expect.append(verdict('compression.verdict', 'ok' if factor < 1 else 'fail', steel.clause(code, 'compression'), src))
                cases.append(dict(common, id='steel/compression/%s/%s/%s' % (tag, label, code), group='compression',
                                  load=dict(N_kN=-round(factor * cap, 4)), expect=expect, required=['compression']))
        for name, length, fy, weak in (('HEB 200', 3.0, 275, 0.75), ('HEB 300', 4.0, 275, 1.0)):
            s = sections.section(name)
            m = steel.member(code, s, float(fy), length=length * 1000, length_z=weak * 1000)
            cap = m['compression']
            if m['_governing_axis'] == 'z':
                raise SystemExit('the braced strut is governed by its weak axis')
            tag = '%s-L%g-Lz%g-fy%d' % (name.replace(' ', ''), length, weak, fy)
            for label, factor in (('half', 0.5), ('below', 1 - VERDICT_BAND * TOL['steel.buckling'][0]), ('above', 1 + VERDICT_BAND * TOL['steel.buckling'][0])):
                expect = []
                if label == 'half':
                    expect.append(row('compression.capacity', 'resistance', 'kN', cap, 'steel.buckling', steel.clause(code, 'compression'), src,
                                      note='mode %s governs (y strong axis, t torsional over the whole length): y %.1f, z %.1f, t %.1f kN' % (m['_governing_axis'], m['compression.y'], m['compression.z'], m.get('compression.t', float('nan')))))
                expect.append(verdict('compression.verdict', 'ok' if factor < 1 else 'fail', steel.clause(code, 'compression'), src))
                cases.append(dict(area='steel', code=code, tier='fast', seed=None, id='steel/compression-strong-axis/%s/%s/%s' % (tag, label, code), group='compression.strong',
                                  inputs=dict(profile=name, dimensions_mm=s_dims(name), length_m=length, weak_axis_unbraced_m=weak, fy_MPa=fy, fu_MPa=round(fy * 1.4), E_MPa=200000, nu=0.3,
                                              supports='pinned both axes, torsion held at one end', K=1.0, fabrication='rolled'),
                                  hypotheses=['weak axis braced at the quarter points by declaration; the strong axis buckles over the whole length', 'the braces hold the weak axis only: twist is free over the whole length', 'axial load only', 'stocky enough for the unbraced analysis model to stay below its own weak-axis Euler load'],
                                  load=dict(N_kN=-round(factor * cap, 4)), expect=expect, required=['compression']))
        for name, length, fy in (('IPE 300', 4.0, 275), ('HEB 200', 4.0, 275)):
            s = sections.section(name)
            m = steel.member(code, s, float(fy), length=length * 1000)
            if 'flexure.weak' not in m:
                continue
            q = 0.5 * m['flexure.weak'] * 8 / length ** 2
            cases.append(dict(area='steel', code=code, tier='fast', seed=None, id='steel/beam-weak-axis/%s-L%g-fy%d/%s' % (name.replace(' ', ''), length, fy, code), group='beam.weak',
                              inputs=dict(profile=name, dimensions_mm=s_dims(name), length_m=length, fy_MPa=fy, fu_MPa=round(fy * 1.4), E_MPa=200000, nu=0.3,
                                          supports='simply supported about both axes, fork ends', K=1.0, fabrication='rolled'),
                              hypotheses=['uniform load across the web: bending about the weak axis, which does not buckle laterally'],
                              load=dict(qy_kN_m=round(q, 6)),
                              expect=[row('flexure.weak.capacity', 'resistance', 'kN·m', m['flexure.weak'], 'steel.section', steel.clause(code, 'weak'), src),
                                      row('flexure.weak.demand', 'demand', 'kN·m', q * length ** 2 / 8, 'load.resultant', 'statics', 'statics')], required=['flexure.weak']))
        if code in steel.AISC_FAMILY or code in steel.NBR_FAMILY:
            name, length, fy, axial, q = 'HEB 200', 5.0, 275, 400.0, 12.0
            s = sections.section(name)
            m = steel.member(code, s, float(fy), length=length * 1000, cb=steel.CB_UNIFORM)
            euler = math.pi ** 2 * 200000 * s['Iy'] / (length * 1000) ** 2 / 1e3
            m2 = steel.amplified_moment(q * length ** 2 / 8, axial, euler)
            ratio = steel.aisc_interaction(axial, m['compression'], m2, m['flexure.strong'])
            cases.append(dict(area='steel', code=code, tier='fast', seed=None, id='steel/beam-column/%s-L%g-fy%d/%s' % (name.replace(' ', ''), length, fy, code), group='interaction',
                              inputs=dict(profile=name, dimensions_mm=s_dims(name), length_m=length, fy_MPa=fy, fu_MPa=round(fy * 1.4), E_MPa=200000, nu=0.3,
                                          supports='pinned both axes, torsion held at one end', K=1.0, fabrication='rolled'),
                              hypotheses=['axial compression with a uniform load in the plane of the web, applied at the shear centre', 'no intermediate bracing: K = 1 and Lb = L',
                                          'second-order moment of the member itself: %.2f kN·m against %.2f first order' % (m2, q * length ** 2 / 8)],
                              load=dict(N_kN=-axial, qz_kN_m=q),
                              expect=[row('interaction.ratio', 'demand', '-', ratio, 'steel.ltb', steel.clause(code, 'interaction'), src,
                                          note='N/Nc + 8/9·M/Mc with Nc = %.1f kN and Mc = %.1f kN·m' % (m['compression'], m['flexure.strong'])),
                                      verdict('member.verdict', 'ok', steel.clause(code, 'interaction'), src)], required=['interaction']))
        if code in steel.AISC_FAMILY or code in steel.NBR_FAMILY:
            name, length, fy, axial = 'HF SHS 200x200x10', 8.0, 355, 450.0
            s = sections.section(name)
            m = steel.member(code, s, float(fy), length=length * 1000)
            euler = math.pi ** 2 * 200000 * s['Iy'] / (length * 1000) ** 2 / 1e3
            m1 = (0.92 - axial / m['compression']) * 9 / 8 * m['flexure.strong']
            q = m1 * 8 / length ** 2
            for loading, m2 in (('span-load', steel.amplified_moment(m1, axial, euler)), ('end-moments', steel.amplified_end_moment(m1, axial, euler))):
                ratio = steel.aisc_interaction(axial, m['compression'], m2, m['flexure.strong'])
                for elements in (1, 4):
                    tag = 'beam-column-second-order' if elements == 1 else 'beam-column-second-order-split'
                    cases.append(dict(area='steel', code=code, tier='fast', seed=None, id='steel/%s/HFSHS200x200x10-L8-fy355-%s/%s' % (tag, loading, code), group='interaction',
                                      inputs=dict(profile=name, dimensions_mm=s_dims(name), length_m=length, fy_MPa=fy, fu_MPa=round(fy * 1.4), E_MPa=200000, nu=0.3,
                                                  supports='pinned both axes, torsion held at one end', K=1.0, fabrication='rolled', elements=elements),
                                      hypotheses=['a hot-finished square tube: no lateral-torsional buckling, the same buckling load about both axes',
                                                  'axial compression of %.0f %% of the Euler load, with %s' % (100 * axial / euler, 'a uniform transverse load' if loading == 'span-load' else 'equal end moments in single curvature'),
                                                  'the first-order moment, %.1f kN·m, gives 0,92; the moment of the deflected member is %.1f kN·m' % (m1, m2),
                                                  'the member drawn as one element' if elements == 1 else 'the same member drawn as four elements in line, nothing framing in between'],
                                      load=dict(N_kN=-axial, **(dict(qz_kN_m=round(q, 6)) if loading == 'span-load' else dict(M_end_kNm=round(m1, 6)))),
                                      expect=[row('interaction.ratio', 'demand', '-', ratio, 'steel.ltb', steel.clause(code, 'interaction'), src,
                                                  note='N/Nc + 8/9·M/Mc with the second-order moment of the member; Nc = %.1f kN, Mc = %.1f kN·m' % (m['compression'], m['flexure.strong'])),
                                              verdict('member.verdict', 'fail', steel.clause(code, 'interaction'), src)], required=['interaction']))
        if code in steel.NTC_MX:
            name, length, fy = 'HF SHS 200x200x10', 8.0, 355
            s = sections.section(name)
            m = steel.member(code, s, float(fy), length=length * 1000)
            euler = math.pi ** 2 * 200000 * s['Iy'] / (length * 1000) ** 2 / 1e3
            mm, squash, slender = m['flexure.strong'], steel.NTC_MX[code]['fr'] * fy * s['A'] / 1e3, length * 1000 / s['iy']
            runs = [('beam-column-second-order', 'span-load', 450.0, 0.92, 1, 'fail'), ('beam-column-second-order-split', 'span-load', 450.0, 0.92, 4, 'fail'),
                    ('beam-column-second-order', 'end-moments', 450.0, 0.92, 1, 'fail'), ('beam-column-second-order-split', 'end-moments', 450.0, 0.92, 4, 'fail'),
                    ('beam-column', 'span-load', 200.0, 0.30, 1, 'ok')]
            for tag, loading, axial, straight, elements, outcome in runs:
                beta = steel.ntc_box_beam_column(axial, 1.0, 0.0, m['compression'], euler, mm, squash, slender)[3]
                m1 = straight ** (1 / beta) * mm * (1 - axial / m['compression']) * (1 - axial / euler)
                m2 = steel.amplified_moment(m1, axial, euler) if loading == 'span-load' else steel.amplified_end_moment(m1, axial, euler)
                ratio, column, section, _ = steel.ntc_box_beam_column(axial, m2, 0.0 if loading == 'span-load' else m1, m['compression'], euler, mm, squash, slender)
                cases.append(dict(area='steel', code=code, tier='fast', seed=None, id='steel/%s/HFSHS200x200x10-L8-fy355-%s/%s' % (tag, loading, code), group='interaction',
                                  inputs=dict(profile=name, dimensions_mm=s_dims(name), length_m=length, fy_MPa=fy, fu_MPa=round(fy * 1.4), E_MPa=200000, nu=0.3,
                                              supports='pinned both axes, torsion held at one end', K=1.0, fabrication='rolled', elements=elements),
                                  hypotheses=['a hot-finished square tube of type 1: n = 2,0 in Table 6.3.1, no lateral-torsional buckling (7.7.2)',
                                              'axial compression of %.0f %% of the Euler load, with %s' % (100 * axial / euler, 'a uniform transverse load' if loading == 'span-load' else 'equal end moments in single curvature'),
                                              'M*uo is the moment of the deflected member, %.1f kN·m; read with the straight moment, %.1f kN·m, the whole column gives %.2f' % (m2, m1, straight),
                                              'the member drawn as one element' if elements == 1 else 'the same member drawn as four elements in line, nothing framing in between'],
                                  load=dict(N_kN=-axial, **(dict(qz_kN_m=round(m1 * 8 / length ** 2, 6)) if loading == 'span-load' else dict(M_end_kNm=round(m1, 6)))),
                                  expect=[row('interaction.ratio', 'demand', '-', ratio, 'steel.ltb', steel.clause(code, 'interaction'), src,
                                              note='(M*uo/Muc)^%.2f with Muc = Mm (1 − Pu/Rc)(1 − Pu/Pe): Mm = %.1f kN·m, Rc = %.1f kN, Pe = %.1f kN; the end sections give %.2f' % (beta, mm, m['compression'], euler, section)),
                                          verdict('member.verdict', outcome, steel.clause(code, 'interaction'), src)], required=['interaction']))
        small, large, span, fy = 'IPE 300', 'IPE 400', 6.0, 275
        lo = steel.member(code, sections.section(small), float(fy), length=span * 1000, c1=1.127, cb=steel.CB_UNIFORM)
        hi = steel.member(code, sections.section(large), float(fy), length=span * 1000, c1=1.127, cb=steel.CB_UNIFORM)
        plastic = sections.section(large)['Wply'] * fy / 1e6
        band = VERDICT_BAND * TOL['steel.ltb'][0]
        loads_ = [('beyond-the-plastic-moment', 1.15 * plastic, 'fail', 'midspan moment 15 %% above Z·Fy of the deeper profile, %.1f kN·m, with no resistance factor' % plastic)]
        if 'flexure.strong' in hi:
            loads_.append(('above-the-deeper-profile', (1 + band) * hi['flexure.strong'], 'fail', 'midspan moment %.0f %% above what a uniform %s of the same span resists, %.1f kN·m' % (100 * band, large, hi['flexure.strong'])))
            loads_.append(('half-the-shallower-profile', 0.5 * lo['flexure.strong'], 'ok', 'midspan moment at half of what a uniform %s of the same span resists, %.1f kN·m' % (small, lo['flexure.strong'])))
        for label, moment, outcome, why in loads_:
            for first, last in ((small, large), (large, small)):
                cases.append(dict(area='steel', code=code, tier='fast', seed=None, id='steel/tapered/%s-to-%s-L%g-fy%d/%s/%s' % (first.replace(' ', ''), last.replace(' ', ''), span, fy, label, code), group='tapered',
                                  inputs=dict(profile=first, profile_end=last, dimensions_mm=s_dims(first), dimensions_end_mm=s_dims(last), length_m=span, fy_MPa=fy, fu_MPa=round(fy * 1.4), E_MPa=200000, nu=0.3,
                                              supports='simply supported, fork ends', K=1.0, fabrication='rolled'),
                                  hypotheses=['one member whose section goes from %s at its first end to %s at its last' % (first, last),
                                              'uniform load in the plane of the web, applied at the shear centre: no moment at either end, the largest at midspan', why,
                                              'no section of the member is larger than the deeper profile nor smaller than the shallower one: its resistance lies between those of the two uniform members'],
                                  load=dict(qz_kN_m=round(moment * 8 / span ** 2, 6)),
                                  expect=[verdict('member.verdict', outcome, steel.clause(code, 'flexure'), src)], required=['flexure.strong']))
        s = sections.section('IPE 300')
        m = steel.member(code, s, 275.0, length=4000.0)
        if not m.get('_class4'):
            cases.append(dict(area='steel', code=code, tier='fast', seed=None, id='steel/tapered-same-ends/IPE300-L4-fy275/%s' % code, group='tapered',
                              inputs=dict(profile='IPE 300', profile_end='IPE 300', dimensions_mm=s_dims('IPE 300'), dimensions_end_mm=s_dims('IPE 300'), length_m=4.0, fy_MPa=275, fu_MPa=385, E_MPa=200000, nu=0.3,
                                          supports='pinned both axes, torsion held at one end', K=1.0, fabrication='rolled'),
                              hypotheses=['a member declared of variable section between two copies of the same profile: it is the uniform member, and owes the resistance this code gives it',
                                          'K = 1 about both axes, no intermediate bracing', 'axial load only, at half the resistance'],
                              load=dict(N_kN=-round(0.5 * m['compression'], 4)),
                              expect=[row('compression.capacity', 'resistance', 'kN', m['compression'], 'steel.buckling', steel.clause(code, 'compression'), src, note='governing axis %s' % m['_governing_axis']),
                                      verdict('member.verdict', 'ok', steel.clause(code, 'compression'), src)], required=['compression']))
        if code == 'cirsoc301-2018':
            s = sections.section('IPE 160')
            for label, length in (('below', 3.5), ('above', 4.0)):
                cases.append(dict(area='steel', code=code, tier='fast', seed=None, id='steel/slenderness-limit/IPE160-L%g/%s/%s' % (length, label, code), group='slenderness',
                                  inputs=dict(profile='IPE 160', dimensions_mm=s_dims('IPE 160'), length_m=length, fy_MPa=275, fu_MPa=385, E_MPa=200000, nu=0.3,
                                              supports='pinned both axes, torsion held at one end', K=1.0, fabrication='rolled'),
                                  hypotheses=['a light axial load on a strut of kL/r = %.0f about its weak axis' % (length * 1000 / s['iz'])],
                                  load=dict(N_kN=-5.0), expect=[verdict('member.verdict', 'ok' if label == 'below' else 'fail', 'E.2 (kL/r ≤ 200)', src)], required=['slenderness']))
        s = sections.section('IPE 300')
        m = steel.member(code, s, 355.0, length=2500.0)
        if not m.get('_class4') and m['compression'] > 1000.0:
            for label, n in (('at-900', 900.0), ('at-960', 960.0)):
                cases.append(dict(area='steel', code=code, tier='fast', seed=None, id='steel/second-order-strut/IPE300-L2.5-fy355/%s/%s' % (label, code), group='compression',
                                  inputs=dict(profile='IPE 300', dimensions_mm=s_dims('IPE 300'), length_m=2.5, fy_MPa=355, fu_MPa=497, E_MPa=200000, nu=0.3,
                                              supports='pinned both axes, torsion held at one end', K=1.0, fabrication='rolled'),
                                  hypotheses=['axial load only, below the resistance of every mode: weak axis %.0f kN, torsional %.0f kN' % (m['compression.z'], m.get('compression.t', float('nan'))),
                                              'GJ/r0² of the section is 929 kN: a second-order analysis with no warping stiffness loses its torsional stiffness there'],
                                  load=dict(N_kN=-n), expect=[verdict('compression.verdict', 'ok', steel.clause(code, 'compression'), src)], required=['compression']))
        s = sections.section('IPE 300')
        m = steel.member(code, s, 275.0, length=1000.0)
        if 'shear.strong' in m:
            v = 1.3 * max(m['shear.strong'], 407.8)
            cases.append(dict(area='steel', code=code, tier='fast', seed=None, id='steel/shear-overload/IPE300-L1-fy275/%s' % code, group='shear.verdict',
                              inputs=dict(profile='IPE 300', dimensions_mm=s_dims('IPE 300'), length_m=1.0, fy_MPa=275, fu_MPa=385, E_MPa=200000, nu=0.3,
                                          supports='simply supported, fork ends', K=1.0, fabrication='rolled'),
                              hypotheses=['end shear 30 % above the largest web resistance any of the codes gives', 'midspan moment below the plastic moment'],
                              load=dict(qz_kN_m=round(2 * v / 1.0, 4)),
                              expect=[verdict('member.verdict', 'fail', steel.clause(code, 'shear'), src),
                                      row('shear.strong.demand', 'demand', 'kN', v, 'load.resultant', 'statics', 'statics')], required=['shear.strong']))
        for i, (name, length, fy) in enumerate(beams):
            s = sections.section(name)
            m = steel.member(code, s, float(fy), length=length * 1000, c1=1.127, cb=steel.CB_UNIFORM)
            tag = '%s-L%g-fy%d' % (name.replace(' ', ''), length, fy)
            expect = []
            if 'flexure.strong.braced' in m:
                q = 0.5 * m.get('flexure.strong', m['flexure.strong.braced']) * 8 / length ** 2
                if 'flexure.strong' in m:
                    expect.append(row('flexure.strong.capacity', 'resistance', 'kN·m', m['flexure.strong'], 'steel.ltb', steel.clause(code, 'flexure'), src,
                                      ceiling=m['flexure.strong.braced'], note='Lb = L, uniform load at the shear centre, C1 = 1,127 / Cb = 1,136'))
                if 'shear.strong' in m:
                    expect.append(row('shear.strong.capacity', 'resistance', 'kN', m['shear.strong'], 'steel.section', steel.clause(code, 'shear'), src))
                expect.append(row('flexure.strong.demand', 'demand', 'kN·m', q * length ** 2 / 8, 'load.resultant', 'statics', 'statics'))
                expect.append(row('shear.strong.demand', 'demand', 'kN', q * length / 2, 'load.resultant', 'statics', 'statics'))
            else:
                q = 5.0
            if not expect:
                continue
            cases.append(dict(area='steel', code=code, tier='fast' if i < 4 else 'nightly', seed=None if i < 4 else seed,
                              id='steel/beam/%s/%s' % (tag, code), group='beam',
                              inputs=dict(profile=name, dimensions_mm=s_dims(name), length_m=length, fy_MPa=fy, fu_MPa=round(fy * 1.4), E_MPa=200000, nu=0.3,
                                          supports='simply supported, fork ends', K=1.0, fabrication='rolled'),
                              hypotheses=['Lb = L: no intermediate lateral restraint', 'uniform load in the plane of the web, applied at the shear centre (not on the top flange)'],
                              load=dict(qz_kN_m=round(q, 6)), expect=expect, required=['flexure.strong', 'shear.strong']))
        name, fy = 'IPE 300', 275
        s = sections.section(name)
        for length, parts, labels in (
                (6.0, 2, (('unheld', 'none', 'fail', 'IPE 160'), ('held-at-midspan', 'midspan', 'ok', 'IPE 160'), ('unheld-heavy-purlin', 'none', 'fail', 'HEB 200'),
                          ('on-stays', 'stays', 'withheld', 'IPE 160'), ('on-stays-heavy-purlin', 'stays', 'withheld', 'HEB 200'))),
                (10.0, 4, (('rests-on-heavy-frame', 'quarters', 'ok', 'HEB 200'),))):
            free = steel.member(code, s, float(fy), length=length * 2000 / parts).get('flexure.strong')
            held = steel.member(code, s, float(fy), length=length * 1000 / parts).get('flexure.strong')
            if not (free and held):
                continue
            moment, band = math.sqrt(free * held), VERDICT_BAND * TOL['steel.ltb'][0]
            if not (1 + band) * free < moment < (1 - band) * held:
                raise SystemExit('%s: no moment tells the two unbraced lengths apart' % code)
            for label, hold, outcome, crossing in labels:
                why = {'none': 'nothing holds the compression flange between the supports: Lb = L, and it resists %.1f kN·m' % free,
                       'midspan': 'the engineer states that the compression flange is held at midspan: Lb = L/2, and it resists %.1f kN·m' % held,
                       'stays': 'the compression flange is taken as held at midspan by a stay that is not in the model and nobody has designed: whether Lb is L or L/2 is not known, so there is no verdict',
                       'quarters': 'the engineer states that the compression flange is held midway between the frame and each support: Lb = L/4, and it resists %.1f kN·m' % held}[hold]
                across = ('the beam rests at midspan on a frame heavier than itself, which holds the lower flange there' if hold == 'quarters'
                          else 'a purlin, %s than the beam, frames in at midspan on the upper flange: it does not hold the lower one%s' % ('smaller' if crossing == 'IPE 160' else 'heavier', ' by itself' if hold == 'stays' else ''))
                cases.append(dict(area='steel', code=code, tier='fast', seed=None, id='steel/flange-bracing/IPE300-L%d-fy275/%s/%s' % (length, label, code), group='flange-bracing',
                                  inputs=dict(profile=name, dimensions_mm=s_dims(name), length_m=length, fy_MPa=fy, fu_MPa=round(fy * 1.4), E_MPa=200000, nu=0.3,
                                              supports='simply supported, fork ends', K=1.0, fabrication='rolled', elements=parts, compression_flange_held=hold, **({} if crossing == 'IPE 160' else {'crossing': crossing})),
                                  hypotheses=['equal end moments that put the lower flange in compression, and no load along the span: C1 = Cb = 1 and no load height to assume', across, why,
                                              'moment %.1f kN·m, more than %.0f %% away from either resistance' % (moment, 100 * band)]
                                  + (['the buckling curve NTC 2018 gives this section in bending was not read: only the verdict is compared'] if code == 'ntc2018-steel' else []),
                                  load=dict(M_end_kNm=-round(moment, 6)),
                                  expect=([row('flexure.strong.capacity', 'resistance', 'kN·m', held, 'steel.ltb', steel.clause(code, 'flexure'), src, note='Lb = L/%d, uniform moment' % parts)] if hold in ('midspan', 'quarters') and code != 'ntc2018-steel' else [])
                                  + [verdict('member.verdict', outcome, steel.clause(code, 'flexure'), src)], required=['flexure.strong']))
        s = sections.section('IPE 300')
        m = steel.member(code, s, 275.0, length=4000.0)
        cases.append(dict(area='steel', code=code, tier='fast', seed=None, id='steel/tension-without-ends/IPE300-L4-fy275/%s' % code, group='missing-data',
                          inputs=dict(profile='IPE 300', dimensions_mm=s_dims('IPE 300'), length_m=4.0, fy_MPa=275, fu_MPa=385, E_MPa=200000, nu=0.3,
                                      supports='pinned both axes, torsion held at one end', K=1.0, fabrication='rolled'),
                          hypotheses=['the end connections are not described: the net section cannot be checked'],
                          load=dict(N_kN=round(0.5 * m['tension.yield'], 4)),
                          expect=[verdict('member.verdict', 'withheld', steel.clause(code, 'tension'), steel.source(code))], required=['tension']))
        cases.append(dict(area='steel', code=code, tier='fast', seed=None, id='steel/overload/IPE300-L4-fy275/%s' % code, group='invalid',
                          inputs=dict(profile='IPE 300', dimensions_mm=s_dims('IPE 300'), length_m=4.0, fy_MPa=275, fu_MPa=385, E_MPa=200000, nu=0.3,
                                      supports='pinned both axes, torsion held at one end', K=1.0, fabrication='rolled'),
                          hypotheses=['axial compression above the squash load of the section'],
                          load=dict(N_kN=-round(1.2 * s['A'] * 275 / 1e3, 4)),
                          expect=[verdict('member.verdict', 'fail', steel.clause(code, 'compression'), steel.source(code))], required=['compression']))
    return cases


def s_dims(name):
    if name in sections.I_DIMS:
        return dict(zip(('h', 'b', 'tw', 'tf', 'r'), sections.I_DIMS[name]))
    if name in sections.CHS_DIMS:
        return dict(zip(('d', 't'), sections.CHS_DIMS[name]))
    return dict(zip(('b', 't'), sections.SHS_DIMS[name]))


def concrete_cases(seed=None, count=0):
    cases = []
    beams = [(300, 600, [(4, 20)], [(2, 16)], 30), (300, 600, [(8, 20)], [(2, 16)], 30), (250, 500, [(3, 16)], [(2, 12)], 25), (400, 450, [(3, 16)], [(2, 16)], 35),
             (300, 500, [(4, 25)], [(2, 12)], 25), (300, 450, [(4, 25)], [(2, 12)], 25)]
    columns = [(400, 400, 20, 1, 20, 1, 20, 30, 1500.0), (400, 400, 20, 1, 20, 1, 20, 30, 300.0)]
    n_fast_beams, n_fast_cols = len(beams), len(columns)
    if seed is not None:
        rng = random.Random(seed)
        for _ in range(count):
            b, h = rng.choice([250, 300, 350, 400]), rng.choice([450, 500, 600, 700])
            n, dia, top, fck = rng.choice([3, 4]), rng.choice([16, 20, 25]), [(2, rng.choice([12, 16]))], rng.choice([25, 30, 35])
            while dia > 16 and n * concrete.bar_area(dia) * 500 > 0.18 * b * (h - 38 - dia / 2) * fck:
                dia = {25: 20, 20: 16}[dia]
            beams.append((b, h, [(n, dia)], top, fck))
            side = rng.choice([400, 450, 500])
            columns.append((side, side, rng.choice([20, 25]), 1, 20, 1, 20, rng.choice([25, 30, 35]), float(rng.choice([400, 900, 1500, 2200]))))
    cover, stirrup = 30, 8
    for code in concrete.ALL_CODES:
        src, fy = concrete.source(code), concrete.steel_grade(code)
        law = concrete.LAW[code]['law']
        for i, (b, h, bottom, top, fck) in enumerate(beams):
            layers = []
            for count_, dia in top:
                layers.append((cover + stirrup + dia / 2, count_ * concrete.bar_area(dia)))
            count_, dia = bottom[0]
            packed = concrete.bottom_rows(b, cover, stirrup, count_, dia)
            for k, in_row in enumerate(packed):
                layers.append((h - cover - stirrup - dia / 2 - k * (dia + max(25.0, dia)), in_row * concrete.bar_area(dia)))
            bottom_area = sum(a for dd, a in layers[len(top):])
            centroid = sum(dd * a for dd, a in layers[len(top):]) / bottom_area
            m = concrete.beam_moment(code, b, h, layers, fck, fy)
            d = centroid
            d_top = h - cover - stirrup - top[0][1] / 2
            v, _ = concrete.shear(code, b, d_top, fck, fy, 2, stirrup, 150.0)
            v_span, _ = concrete.shear(code, b, d, fck, fy, 2, stirrup, 150.0)
            tag = 'b%dx%d-%s-fc%d' % (b, h, '+'.join('%dd%d' % r for r in bottom), fck)
            inputs = dict(b_mm=b, h_mm=h, bottom=[dict(count=c, dia_mm=dd) for c, dd in bottom], top=[dict(count=c, dia_mm=dd) for c, dd in top],
                          stirrup=dict(dia_mm=stirrup, legs=2, spacing_mm=150), clear_cover_mm=cover, fck_MPa=fck, fyk_MPa=fy, span_m=6.0)
            tol = 'rc.is456' if law == 'is456' else 'rc.flexure'
            band = VERDICT_BAND * TOL[tol][0]
            tier = 'fast' if i < n_fast_beams else 'nightly'
            for label, factor in (('half', 0.6), ('below', 1 - band), ('above', 1 + band)):
                expect = []
                if label == 'half':
                    expect.append(row('flexure.capacity', 'resistance', 'kN·m', m, tol, concrete.clause(code, 'flexure'), src,
                                      note='rows %s, centroid at d = %.1f mm, compression bars included%s' % ('+'.join(str(n) for n in packed), d, '; neutral axis held at xu,max (38.1)' if law == 'is456' else '')))
                    expect.append(row('flexure.depth', 'geometry', 'mm', d, 'rc.flexure', 'clear cover + stirrup + half the bar; rows 25 mm clear', 'statics'))
                expect.append(verdict('flexure.verdict', 'ok' if factor < 1 else 'fail', concrete.clause(code, 'flexure'), src))
                cases.append(dict(area='concrete', code=code, tier=tier, seed=None if tier == 'fast' else seed, id='concrete/beam-flexure/%s/%s/%s' % (tag, label, code), group='beam.flexure',
                                  inputs=inputs, hypotheses=['sagging moment at midspan, no axial force', 'bars as adopted, packed from the bottom with 25 mm (or one diameter) clear, rows 25 mm apart'],
                                  load=dict(M_pos_kNm=round(factor * m, 4), M_neg_kNm=20.0, V_kN=60.0), expect=expect, required=['flexure']))
            if v is not None:
                band = VERDICT_BAND * TOL['rc.shear'][0]
                for label, factor in (('half', 0.6), ('below', 1 - band), ('above', 1 + band)):
                    expect = []
                    if label == 'half':
                        expect.append(row('shear.capacity', 'resistance', 'kN', v, 'rc.shear', concrete.clause(code, 'shear'), src, note='hogging at the support: the top bars are in tension, d = %.1f mm; two legs of %d mm at 150 mm' % (d_top, stirrup)))
                    expect.append(verdict('shear.verdict', 'ok' if factor < 1 else 'fail', concrete.clause(code, 'shear'), src))
                    cases.append(dict(area='concrete', code=code, tier=tier, seed=None if tier == 'fast' else seed, id='concrete/beam-shear/%s/%s/%s' % (tag, label, code), group='beam.shear',
                                      inputs=inputs, hypotheses=['shear at the face of the support, no axial force', 'vertical links as adopted'],
                                      load=dict(M_pos_kNm=round(0.3 * m, 4), M_neg_kNm=20.0, V_kN=round(factor * v, 4)), expect=expect, required=['shear']))
            if v_span is not None and i < n_fast_beams:
                cases.append(dict(area='concrete', code=code, tier='fast', seed=None, id='concrete/beam-shear-sagging-end/%s/%s' % (tag, code), group='beam.shear',
                                  inputs=inputs, hypotheses=['simply supported: no hogging moment anywhere, the bottom bars are in tension at the support', 'vertical links as adopted'],
                                  load=dict(M_pos_kNm=round(0.3 * m, 4), M_neg_kNm=0.0, V_kN=round(0.6 * v_span, 4)),
                                  expect=[row('shear.capacity', 'resistance', 'kN', v_span, 'rc.shear', concrete.clause(code, 'shear'), src, note='d of the bottom bars, %.1f mm' % d)], required=['shear']))
        for b, h, (bn, bd), (tn, td), fck, pull in PULLED_BEAMS if code in PULLED_CODES else ():
            rows = concrete.bottom_rows(b, cover, stirrup, bn, bd)
            layers = [(cover + stirrup + td / 2, tn * concrete.bar_area(td))]
            layers += [(h - cover - stirrup - bd / 2 - k * (bd + max(25.0, bd)), in_row * concrete.bar_area(bd)) for k, in_row in enumerate(rows)]
            m = concrete.pulled_moment(code, b, h, layers, fck, fy, pull)
            tol = 'rc.is456' if law == 'is456' else 'rc.flexure'
            band = VERDICT_BAND * TOL[tol][0]
            tag = 'b%dx%d-%dd%d-%dd%d-fc%d-T%g' % (b, h, bn, bd, tn, td, fck, pull)
            for label, factor in (('half', 0.6), ('below', 1 - band), ('above', 1 + band)):
                expect = []
                if label == 'half':
                    expect.append(row('flexure.capacity', 'resistance', 'kN·m', m, tol, concrete.clause(code, 'pm'), src, note='design moment about mid-depth at a constant design tension of %g kN, all the bars in it' % pull))
                expect.append(verdict('flexure.verdict', 'ok' if factor < 1 else 'fail', concrete.clause(code, 'pm'), src))
                cases.append(dict(area='concrete', code=code, tier='fast', seed=None, id='concrete/beam-pulled/%s/%s/%s' % (tag, label, code), group='beam.pulled',
                                  inputs=dict(b_mm=b, h_mm=h, bottom=[dict(count=bn, dia_mm=bd)], top=[dict(count=tn, dia_mm=td)], stirrup=dict(dia_mm=stirrup, legs=2, spacing_mm=150),
                                              clear_cover_mm=cover, fck_MPa=fck, fyk_MPa=fy, span_m=6.0),
                                  hypotheses=['sagging moment at midspan with the member pulled along its axis by the same force all along', 'moments taken about mid-depth', 'bars as adopted, packed from the bottom with 25 mm (or one diameter) clear'],
                                  load=dict(N_kN=-pull, M_pos_kNm=round(factor * m, 4), M_neg_kNm=10.0, V_kN=30.0), expect=expect, required=['flexure']))
        b, h, fck, pull = 250, 550, 25, 200.0
        for (bn, bd), (tn, td), loads in (((4, 16), (2, 10), ('short', 'enough', 'none')), ((4, 16), (4, 16), ('none',))):
            layers = [(cover + stirrup + td / 2, tn * concrete.bar_area(td)), (h - cover - stirrup - bd / 2, bn * concrete.bar_area(bd))]
            (least, cracked), most = concrete.least_moment(code, b, h, layers, fck, fy, pull), concrete.pulled_moment(code, b, h, layers, fck, fy, pull)
            for label in loads:
                m = {'short': 0.9 * min(least, cracked), 'enough': 1.1 * max(least, cracked), 'none': 0.0}[label]
                cases.append(dict(area='concrete', code=code, tier='fast', seed=None, id='concrete/beam-pulled-through/b%dx%d-%dd%d-%dd%d-fc%d-T%g/%s/%s' % (b, h, bn, bd, tn, td, fck, pull, label, code), group='beam.pulled-through',
                                  inputs=dict(b_mm=b, h_mm=h, bottom=[dict(count=bn, dia_mm=bd)], top=[dict(count=tn, dia_mm=td)], stirrup=dict(dia_mm=stirrup, legs=2, spacing_mm=100),
                                              clear_cover_mm=cover, fck_MPa=fck, fyk_MPa=fy, span_m=6.0),
                                  hypotheses=['the same sagging moment about mid-depth and the same pull at every section', 'the top bars hold the pull with %.1f kN·m or more where the concrete beyond the pulled bars works in compression, and with %.1f or more where the section cracks through; the bottom ones, up to %.1f' % (least, cracked, most),
                                              'the cases stand 10 % outside the two readings, or without moment; between them the standard leaves the choice to the designer'],
                                  load=dict(N_kN=-pull, M_pos_kNm=round(m, 4), M_neg_kNm=0.0, V_kN=10.0),
                                  expect=[verdict('flexure.faces-verdict', 'ok' if max(least, cracked) <= m <= most else 'fail', concrete.clause(code, 'pm'), src)], required=['flexure']))
        if law == 'ec2':
            b, h, fck, bar, tie, start = 250, 550, 25, 16, 10, 1000.0
            length = concrete.anchorage_length(fck, fy, bar)
            for x in (1200.0, 1400.0, 1800.0):
                share = min(1.0, (x - start) / length)
                layers = [(cover + stirrup + tie / 2, 2 * concrete.bar_area(tie)), (h - cover - stirrup - bar / 2, (2 + 2 * share) * concrete.bar_area(bar))]
                cases.append(dict(area='concrete', code=code, tier='fast', seed=None, id='concrete/beam-anchored/b%dx%d-%dd%d-fc%d-x%d/%s' % (b, h, 4, bar, fck, x, code), group='beam.anchored',
                                  inputs=dict(b_mm=b, h_mm=h, bottom=[dict(count=2, dia_mm=bar)], extra_bottom=dict(count=2, dia_mm=bar, starts_mm=start), top=[dict(count=2, dia_mm=tie)], stirrup=dict(dia_mm=stirrup, legs=2, spacing_mm=150),
                                              clear_cover_mm=cover, fck_MPa=fck, fyk_MPa=fy, span_m=6.4, station_mm=x),
                                  hypotheses=['simply supported under a uniform load, no axial force', 'two of the four bottom bars start straight 1 m from the support',
                                              'lbd = %.0f mm, from fbd = 2.25·fctd with good bond: %.2f m past their end the two bars develop %.3f of their strength' % (length, (x - start) / 1e3, share)],
                                  load=dict(w_kN_m=10.0),
                                  expect=[row('line.capacity', 'resistance', 'kN·m', concrete.pulled_moment(code, b, h, layers, fck, fy, 0.0), 'rc.flexure', '8.4.2(2), 8.4.3(2), 8.4.4(1), 9.2.1.3(3), 6.1', src,
                                              note='the force of a bar varies linearly over its anchorage length; the clauses read in Annex 19 of the Spanish Código Estructural, which carries them with the same numbers')], required=['flexure']))
        b, h, fck, bar, cut, tie = 250, 550, 25, 16, 3, 10
        layers = [(cover + stirrup + tie / 2, 2 * concrete.bar_area(tie)), (h - cover - stirrup - bar / 2, cut * concrete.bar_area(bar))]
        tol = 'rc.is456' if law == 'is456' else 'rc.flexure'
        band = VERDICT_BAND * TOL[tol][0]
        for label, n_largest, n_lesser, share in (('pulled/below', -80.0, -180.0, 1 - band), ('pulled/above', -80.0, -180.0, 1 + band), ('pressed/below', 0.0, 150.0, 1 - band), ('pressed/above', 0.0, 150.0, 1 + band), ('no-axial/below', 0.0, 0.0, 1 - band)):
            loads = concrete.station_pairs(code, b, h, layers, fck, fy, ((0.8, n_largest), (share, n_lesser)))
            worst = concrete.worst_pair(code, b, h, layers, fck, fy, loads)
            cases.append(dict(area='concrete', code=code, tier='fast', seed=None, id='concrete/beam-stations/b%dx%d-%dd%d-fc%d/%s/%s' % (b, h, cut, bar, fck, label, code), group='beam.stations',
                              inputs=dict(b_mm=b, h_mm=h, bottom=[dict(count=5, dia_mm=bar)], bottom_past_the_cut=[dict(count=cut, dia_mm=bar)], top=[dict(count=2, dia_mm=tie)], stirrup=dict(dia_mm=stirrup, legs=2, spacing_mm=100),
                                          clear_cover_mm=cover, fck_MPa=fck, fyk_MPa=fy, span_m=6.0),
                              hypotheses=['two combinations, each with one sagging moment about mid-depth and one axial force along the middle of the span', 'two of the five bottom bars are cut between midspan and the station read, at 4.5 m',
                                          'the reference reads both pairs at that station; the worst asks %.3f of its strength' % worst],
                              load=dict(pairs=[dict(M_kNm=round(m, 4), N_kN=n) for m, n in loads]),
                              expect=[verdict('flexure.every-station', 'ok' if worst <= 1 else 'fail', concrete.clause(code, 'pm'), src)], required=['flexure']))
        bw, h, bf, hf, fck, bar = 250, 550, 900, 120, 25, 16
        for form in ('tee', 'slab', 'invL'):
            for n in (-200.0, 200.0):
                for sense in ('sagging', 'hogging') if form != 'invL' else ('hogging',):
                    layers = [(cover + stirrup + 10 / 2, 2 * concrete.bar_area(10)), (h - cover - stirrup - bar / 2, 4 * concrete.bar_area(bar))]
                    pulled, pressed = [dict(count=4, dia_mm=bar)], [dict(count=2, dia_mm=10)]
                    middle, rise = concrete.flanged_moment(code, bw, h, bf, hf, layers, fck, fy, n, sense == 'sagging')
                    sign = 1 if sense == 'sagging' else -1
                    arm = rise / 1e3 if form != 'slab' else 0.0
                    tol = 'rc.is456' if law == 'is456' else 'rc.flexure'
                    band = VERDICT_BAND * TOL[tol][0]
                    for label, factor in (('below', 1 - band), ('above', 1 + band)):
                        m = factor * middle - sign * n * arm
                        expect = [row('flexure.capacity', 'resistance', 'kN·m', middle, tol, concrete.clause(code, 'pm'), src, note='about mid-depth, at a constant design axial force of %g kN' % n)] if label == 'below' and sense == 'hogging' and n < 0 else []
                        expect += [verdict(q, 'ok' if factor < 1 else 'fail', concrete.clause(code, 'pm'), src) for q in ('flexure.verdict', 'flexure.faces-verdict')]
                        cases.append(dict(area='concrete', code=code, tier='fast', seed=None, id='concrete/beam-flanged/%s-b%dx%d-f%dx%d-fc%d-N%g/%s-%s/%s' % (form, bw, h, bf, hf, fck, n, sense, label, code), group='beam.flanged',
                                          inputs=dict(form=form, b_mm=bw, h_mm=h, flange_width_mm=bf, flange_depth_mm=hf, bottom=pulled if sense == 'sagging' else pressed, top=pressed if sense == 'sagging' else pulled,
                                                      stirrup=dict(dia_mm=stirrup, legs=2, spacing_mm=100), clear_cover_mm=cover, fck_MPa=fck, fyk_MPa=fy, span_m=6.0),
                                          hypotheses=['the bar is the %s itself: the analysis gives its moments about the centroid, %.1f mm over mid-depth' % ('T' if form == 'tee' else 'inverted L', rise) if form != 'slab'
                                                      else 'the bar is the web, its axis at mid-depth, and the slab between webs 900 mm apart is its flange',
                                                      'the same moment and the same axial force at every section', 'the flange is narrower than every limit of the standard on its effective width'],
                                          load=dict(N_kN=n, M_pos_kNm=round(m, 4) if sign > 0 else 0.0, M_neg_kNm=round(m, 4) if sign < 0 else 0.0, V_kN=0.0), expect=expect, required=['flexure']))
        if law != 'ntcmx':
            for i, (b, h, corner, nx, dx, ny, dy, fck, n) in enumerate(columns):
                tie = 10
                layers = concrete.column_layers(b, h, cover, tie, corner, nx, dx, ny, dy)
                points = concrete.curve(code, b, h, layers, fck, fy)
                cap = concrete.axial_cap(code, b, h, layers, fck, fy)
                m = concrete.moment_at(points, n)
                if m is None or (cap is not None and n > cap):
                    continue
                m -= concrete.imperfection_moment(code, n, 2500.0)
                tag = 'c%dx%d-8d%d-fc%d-N%g' % (b, h, corner, fck, n)
                inputs = dict(b_mm=b, h_mm=h, corner_dia_mm=corner, face_x=dict(count=nx, dia_mm=dx), face_y=dict(count=ny, dia_mm=dy),
                              tie=dict(dia_mm=tie, spacing_mm=150), clear_cover_mm=cover, fck_MPa=fck, fyk_MPa=fy, clear_height_m=2.5)
                band = VERDICT_BAND * TOL['rc.pm'][0]
                tier = 'fast' if i < n_fast_cols else 'nightly'
                for label, factor in (('half', 0.6), ('below', 1 - band), ('above', 1 + band)):
                    expect = []
                    if label == 'below':
                        expect.append(row('pm.moment-capacity', 'resistance', 'kN·m', m, 'rc.pm', concrete.clause(code, 'pm'), src, note='first-order end moment the column takes at constant N = %g kN, uniaxial%s' % (n, '; less N·l0/400 of 5.2(7)' if law == 'ec2' else '')))
                    expect.append(verdict('pm.verdict', 'ok' if factor < 1 else 'fail', concrete.clause(code, 'pm'), src))
                    cases.append(dict(area='concrete', code=code, tier=tier, seed=None if tier == 'fast' else seed, id='concrete/column-pm/%s/%s/%s' % (tag, label, code), group='column.pm',
                                      inputs=inputs, hypotheses=['uniaxial bending, equal and opposite end moments', 'short column: 2,5 m clear, braced, effective length = clear height'],
                                      load=dict(N_kN=n, Mx_kNm=round(factor * m, 4), My_kNm=0.0), expect=expect, required=['pm']))
                if i == 0:
                    bars = concrete.column_bars(b, h, cover, tie, corner, nx, dx, ny, dy)
                    for angle in (45.0, 30.0):
                        if law == 'is456':
                            mb = concrete.is456_biaxial(b, h, layers, bars, fck, fy, n, angle)
                        else:
                            mb = concrete.biaxial_capacity(code, b, h, bars, fck, fy, n, angle) - concrete.imperfection_moment(code, n, 2500.0)
                        for label, factor in (('below', 1 - band), ('above', 1 + band)):
                            expect = []
                            if label == 'below':
                                expect.append(row('pm.biaxial-capacity', 'resistance', 'kN·m', mb, 'rc.pm', concrete.clause(code, 'pm'), src,
                                                  note=('resultant moment at constant N = %g kN with My/Mx = tan %g°, ' % (n, angle)) + ('by the load contour of 39.6' if law == 'is456' else 'by strain compatibility with the neutral axis turned' + ('; less N·l0/400 along the resultant' if law == 'ec2' else ''))))
                            expect.append(verdict('pm.verdict', 'ok' if factor < 1 else 'fail', concrete.clause(code, 'pm'), src))
                            cases.append(dict(area='concrete', code=code, tier='fast', seed=None, id='concrete/column-biaxial/%s-a%g/%s/%s' % (tag, angle, label, code), group='column.biaxial',
                                              inputs=inputs, hypotheses=['biaxial bending, equal and opposite end moments about each axis', 'short column: 2,5 m clear, braced'],
                                              load=dict(N_kN=n, Mx_kNm=round(factor * mb * math.cos(math.radians(angle)), 4), My_kNm=round(factor * mb * math.sin(math.radians(angle)), 4)),
                                              expect=expect, required=['pm']))
                if cap is not None and i == 0:
                    for label, factor in (('below', 0.97), ('above', 1.03)):
                        cases.append(dict(area='concrete', code=code, tier='fast', seed=None, id='concrete/column-axial-cap/%s/%s/%s' % (tag, label, code), group='column.cap',
                                          inputs=inputs, hypotheses=['axial load with the minimum moment the sheet adds, if any'],
                                          load=dict(N_kN=round(factor * cap, 4), Mx_kNm=20.0, My_kNm=0.0),
                                          expect=[verdict('pm.verdict', 'ok' if factor < 1 else 'fail', concrete.clause(code, 'pmax'), src),
                                                  row('pm.axial-cap', 'reference-only', 'kN', cap, 'rc.pm', concrete.clause(code, 'pmax'), src)], required=['pm']))
        for h, dia, spacing, fck in ((180, 10, 150, 30), (220, 12, 125, 30), (150, 16, 100, 20)):
            m, d, area = concrete.slab_moment(code, float(h), 20.0, dia, float(spacing), fck, fy)
            past = concrete.tension_steel_past_limit(code, 1000.0, d, area, fck, fy)
            if (h, dia) == (150, 16) and not past:
                continue
            limit = concrete.STEEL_LIMIT[law] if past else None
            tol = 'rc.is456' if law == 'is456' else 'rc.flexure'
            band = VERDICT_BAND * TOL[tol][0]
            for label, factor in (('half', 0.6), ('below', 1 - band), ('above', 1 + band)):
                expect = []
                if label == 'half':
                    expect.append(row('slab.capacity', 'resistance', 'kN·m/m', m, tol, concrete.clause(code, 'slab'), src, note='d = %.0f mm, %.1f mm²/m' % (d, area)))
                expect.append(verdict('slab.verdict', 'ok' if factor < 1 else 'fail', concrete.clause(code, 'slab'), src))
                expect.append(verdict('slab.face-verdict', 'ok' if factor < 1 and not past else 'fail', limit or concrete.clause(code, 'slab'), src))
                if factor > 1 or past:
                    expect.append(verdict('member.verdict', 'fail', limit or concrete.clause(code, 'slab'), src))
                cases.append(dict(area='concrete', code=code, tier='fast', seed=None, id='concrete/slab-flexure/h%d-d%dc%d-fc%d/%s/%s' % (h, dia, spacing, fck, label, code), group='slab.flexure',
                                  inputs=dict(h_mm=h, clear_cover_mm=20, mesh=dict(dia_mm=dia, spacing_mm=spacing), fck_MPa=fck, fyk_MPa=fy, lx_m=4.0, ly_m=5.0),
                                  hypotheses=['outer layer in the checked direction', 'same mesh on both faces and both directions']
                                  + (['more tension steel than the standard admits: the slab does not verify under any moment'] if past else []),
                                  load=dict(M_kNm_m=round(factor * m, 4)), expect=expect, required=['slab']))
        cases.append(dict(area='concrete', code=code, tier='fast', seed=None, id='concrete/impossible-section/b200x300-fc20/%s' % code, group='invalid',
                          inputs=dict(b_mm=200, h_mm=300, clear_cover_mm=cover, stirrup=dict(dia_mm=stirrup), fck_MPa=20, fyk_MPa=fy, span_m=6.0),
                          hypotheses=['no bars adopted: the sheet proposes them', 'the section cannot carry the moment with any bars that fit'],
                          load=dict(M_pos_kNm=400.0, M_neg_kNm=400.0, V_kN=500.0),
                          expect=[verdict('member.verdict', 'fail', concrete.clause(code, 'flexure'), src)], required=['flexure', 'shear']))
    return cases


PUNCHING_CODES = ('aci318-19', 'cirsoc201-2025', 'nsr10-c-2010', 'ds60-2011', 'bnbc2020-concrete', 'sni2847-2019', 'e060-2009', 'is456-2000', 'ts500-2000')
PUNCHING_EC2 = ('en1992-1-1', 'bs-en1992-1-1', 'ce2021-concrete', 'ntc2018-concrete')
# tag, the column's size along x and y, where the slab ends past its centre on the -x and -y sides (None: a bay away)
PUNCHING_JOINTS = (('interior', 0.35, 0.35, None, None), ('edge-at-axis', 0.35, 0.35, 0.0, None), ('edge-at-face', 0.35, 0.35, 0.175, None), ('edge-past-face', 0.35, 0.35, 0.275, None),
                   ('edge-far-past', 0.35, 0.35, 0.70, None), ('edge-across-depth', 0.60, 0.30, 0.0, None), ('edge-along-depth', 0.30, 0.60, 0.0, None), ('corner-at-axis', 0.35, 0.35, 0.0, 0.0),
                   ('corner-at-faces', 0.35, 0.35, 0.175, 0.175), ('corner-mixed', 0.40, 0.25, 0.0, 0.125))


PUNCHING_OPENING_CLAUSE = {'aci318-19': '22.6.4.3', 'cirsoc201-2025': '22.6.4.3', 'nsr10-c-2010': 'C.11.11.6', 'ds60-2011': '11.11.6', 'bnbc2020-concrete': '11.11.6', 'sni2847-2019': '22.6.4.3', 'e060-2009': '11.12.5', 'is456-2000': '31.6.1.2'}
# tag, the column along x and y, how far it stands turned, degrees counterclockwise, where the slab ends past its centre on the -x side, the openings (x0, y0, x1, y1), m
PUNCHING_OPENINGS = (('beside', 0.35, 0.35, 0, None, ((0.325, -0.15, 0.725, 0.15),)), ('at-a-corner', 0.35, 0.35, 0, None, ((0.30, 0.30, 0.90, 0.60),)),
                     ('on-two-sides', 0.35, 0.35, 0, None, ((0.325, -0.15, 0.725, 0.15), (-0.70, 0.10, -0.40, 0.50))), ('takes-a-side', 0.35, 0.35, 0, None, ((0.325, -0.45, 0.925, 0.45),)),
                     ('oblong-column-turned', 0.30, 0.50, 30, None, ((0.40, -0.05, 0.90, 0.35),)), ('beside-an-edge-column', 0.35, 0.35, 0, 0.0, ((0.325, -0.15, 0.725, 0.15),)),
                     ('takes-a-side-of-a-large-column', 0.70, 1.25, 0, None, ((-0.47, 0.75, 0.47, 1.35),)),
                     ('a-metre-away', 0.35, 0.35, 0, None, ((1.275, -0.60, 1.875, 0.60),)),
                     ('long-towards-the-column', 0.40, 0.40, 0, None, ((0.35, -0.15, 1.55, 0.15),)), ('long-across', 0.40, 0.40, 0, None, ((0.80, -0.60, 1.10, 0.60),)),
                     ('long-in-a-diagonal', 0.40, 0.40, 0, None, ((0.35, 0.35, 1.55, 0.65),)))


def opening_cases():
    """Joints with openings near the column. A metre from its face is past four thicknesses of the slab and within ten: the codes part there."""
    cases, h, cover, dia, fck, bay = [], 0.22, 0.02, 12, 30, 6.0
    d = h - cover - dia / 1000
    for code, near in PUNCHING_OPENING_CLAUSE.items():
        law, src = concrete.LAW[code]['law'], concrete.source(code)
        clause, band = '%s, %s' % (punching.RULE[law]['clause'], near), VERDICT_BAND * TOL['rc.punching'][0]
        for tag, cx, cy, turn, past, holes in PUNCHING_OPENINGS:
            slab = (-(bay if past is None else past), -bay, bay, bay)
            seen = [punching.turned(punching.corners(k), turn) for k in holes]
            if tag == 'a-metre-away' and law == 'aci19':
                seen = []
            for moments, ex, ey in (('shear', 0.0, 0.0), ('towards', 0.20, 0.30), ('away', -0.20, 0.05)):
                (ox, oy), = punching.turned([(ex, ey)], turn)
                vn, bo = punching.capacity(law, cx, cy, d, slab, fck, ox, oy, seen)
                for label, factor in (('half', 0.5), ('below', 1 - band), ('above', 1 + band)):
                    expect = [row('punching.perimeter', 'resistance', 'm', bo, 'rc.punching', clause, src), verdict('punching.verdict', 'ok' if factor < 1 else 'fail', clause, src)]
                    if label == 'half':
                        expect.append(row('punching.capacity', 'resistance', 'kN', vn, 'rc.punching', clause, src, note='%.3f m of section are left' % bo))
                    cases.append(dict(area='concrete', code=code, tier='fast', seed=None, id='concrete/punching/opening-%s-%s/%s/%s' % (tag, moments, label, code), group='punching',
                                      inputs=dict(column_x_m=cx, column_y_m=cy, column_turn_deg=turn, slab_m=list(slab), openings_m=[list(k) for k in holes], h_mm=h * 1000, clear_cover_mm=cover * 1000, top_bar_dia_mm=dia,
                                                  fck_MPa=fck, fyk_MPa=concrete.steel_grade(code)),
                                      hypotheses=['no stirrups', 'load inside the perimeter not deducted', 'the slab alone brings the load, at (ex, ey) from the column: the moment about the centroid of what is left of the section is its statics',
                                                  'the part of the section between the lines from the column\'s centre tangent to an opening is ineffective', 'a section that loses a whole side is one of as many sides as are left, and the strength the lesser of the whole section\'s and of what is left',
                                                  'the share of the moment carried by shear goes by the length of the whole section along it and the width left across it'],
                                      load=dict(V_kN=round(factor * vn, 4), ex_m=ex, ey_m=ey), expect=expect, required=['punching']))
    return cases


def opening_cases_by_coefficient():
    """The same joints under the codes that set their stress by coefficients: each reads its own contour, and none says what they are where a side of it is gone."""
    cases, h, cover, dia, fck, bay = [], 0.22, 0.02, 12, 30, 6.0
    d = h - cover - dia / 1000
    for code, law, near in tuple((c, 'ec2', '6.4.2(3)') for c in PUNCHING_EC2) + (('nbr6118-2023', 'nbr', '19.5.2.6'), ('ts500-2000', 'ts500', '8.3.1')):
        src, clause, band = concrete.source(code), '%s, %s' % (punching.RULE[law]['clause'], near) if law != 'ts500' else near, VERDICT_BAND * TOL['rc.punching'][0]
        for tag, cx, cy, turn, past, holes in PUNCHING_OPENINGS:
            slab = (-(bay if past is None else past), -bay, bay, bay)
            seen = [punching.turned(punching.corners(k), turn) for k in holes]
            if law != 'ts500':
                seen = [punching.widened(k, cx, cy, 2 * d) for k in seen]
            common = dict(area='concrete', code=code, tier='fast', seed=None, group='punching', required=['punching'],
                          inputs=dict(column_x_m=cx, column_y_m=cy, column_turn_deg=turn, slab_m=list(slab), openings_m=[list(k) for k in holes], h_mm=h * 1000, clear_cover_mm=cover * 1000, top_bar_dia_mm=dia, fck_MPa=fck, fyk_MPa=concrete.steel_grade(code)))
            hidden = 'the part of the contour between the lines from the column\'s centre tangent to an opening is ineffective' + ('' if law == 'ts500' else '; an opening longer away from the column than wide is taken √(l1·l2) wide (EN 1992-1-1 Fig. 6.14)')
            if law == 'ts500':
                bo, edges, segments = punching.critical(cx, cy, d / 2, slab)
                left = [punching.beyond(s, [] if tag == 'a-metre-away' else seen) for s in segments]
                u = punching.length([p for s in left for p in s])
                joints = [('shear', 0.0, 0.0, None if any(not s for s in left) else punching.allowed(law, cx, cy, d, u, edges, fck) * u * d * 1000)]
            elif law == 'nbr' and past is not None:
                joints = [('shear', 0.0, 0.0, None)]
            else:
                moments = (('shear', 0.0, 0.0),) + ((('eccentric', 0.10, -0.05),) if law == 'nbr' else (('eccentric', 0.10, 0.0),) if cx == cy and past is None else ())
                joints = []
                for name, ex, ey in moments:
                    vn, u = punching.by_coefficient(law, cx, cy, d, slab, fck, ex, ey, seen)
                    joints.append((name, ex, ey, vn))
            for name, ex, ey, vn in joints:
                (px, py), = punching.turned([(ex, ey)], -turn)
                if vn is None:
                    cases.append(dict(common, id='concrete/punching/opening-%s-%s/withheld/%s' % (tag, name, code), load=dict(V_kN=100.0, ex_m=px, ey_m=py),
                                      hypotheses=[hidden, 'the contour loses a whole side, or runs out to an edge the sheets take no coefficients for: the standard gives none for what is left, and no verdict may be given'],
                                      expect=[verdict('punching.verdict', 'withheld', clause, src)]))
                    continue
                if law == 'ec2' and past is not None:
                    cases.append(dict(common, id='concrete/punching/opening-%s/perimeter/%s' % (tag, code), load=dict(V_kN=100.0, ex_m=0.0, ey_m=0.0), hypotheses=[hidden, 'basic control perimeter at 2d, carried to an edge where that is shorter'],
                                      expect=[row('punching.perimeter', 'resistance', 'm', u, 'rc.punching', clause, src)]))
                    continue
                for label, factor in (('half', 0.5), ('below', 1 - band), ('above', 1 + band)):
                    cases.append(dict(common, id='concrete/punching/opening-%s-%s/%s/%s' % (tag, name, label, code), load=dict(V_kN=round(factor * vn, 4), ex_m=px, ey_m=py),
                                      hypotheses=['no stirrups', 'load inside the contour not deducted', hidden] + (['TS 500 says nothing of openings: the sheets take ACI\'s, those within four thicknesses of the column']
                                                  if law == 'ts500' else ['the top steel is what the check asks for, up to the 2 % the clause counts', 'u and W are both of the contour that is left, and the moment is taken about the column\'s centre']),
                                      expect=[row('punching.perimeter', 'resistance', 'm', u, 'rc.punching', clause, src), verdict('punching.verdict', 'ok' if factor < 1 else 'fail', clause, src)]))
    return cases


def punching_cases():
    cases, h, cover, dia, fck, bay = [], 0.22, 0.02, 12, 30, 6.0
    d = h - cover - dia / 1000
    for code in PUNCHING_CODES + PUNCHING_EC2:
        law, src = concrete.LAW[code]['law'], concrete.source(code)
        clause, band = punching.RULE[law]['clause'], VERDICT_BAND * TOL['rc.punching'][0]
        for tag, cx, cy, past_x, past_y in PUNCHING_JOINTS:
            slab = (-(bay if past_x is None else past_x), -(bay if past_y is None else past_y), bay, bay)
            inputs = dict(column_x_m=cx, column_y_m=cy, slab_m=list(slab), h_mm=h * 1000, clear_cover_mm=cover * 1000, top_bar_dia_mm=dia, fck_MPa=fck, fyk_MPa=concrete.steel_grade(code))
            common = dict(area='concrete', code=code, tier='fast', seed=None, group='punching', inputs=inputs)
            if law == 'ec2':
                cases.append(dict(common, id='concrete/punching/%s/perimeter/%s' % (tag, code), hypotheses=['basic control perimeter at 2d, carried to an edge where that is shorter'], load=dict(V_kN=100.0, ex_m=0.0, ey_m=0.0),
                                  expect=[row('punching.perimeter', 'resistance', 'm', punching.rounded(cx, cy, 2 * d, slab), 'rc.punching', clause, src)], required=['punching']))
                continue
            for moments, ex, ey in ((('shear', 0.0, 0.0),) if law == 'ts500' else (('shear', 0.0, 0.0), ('inwards', 0.30, 0.10), ('outwards', -0.10, -0.05))):
                vn, bo = punching.capacity(law, cx, cy, d, slab, fck, ex, ey)
                for label, factor in (('half', 0.5), ('below', 1 - band), ('above', 1 + band)):
                    v = round(factor * vn, 4)
                    expect = [row('punching.perimeter', 'resistance', 'm', bo, 'rc.punching', clause, src), verdict('punching.verdict', 'ok' if factor < 1 else 'fail', clause, src)]
                    if label == 'half':
                        expect.append(row('punching.capacity', 'resistance', 'kN', vn, 'rc.punching', clause, src, note='bo = %.3f m, d = %.0f mm' % (bo, d * 1000)))
                    cases.append(dict(common, id='concrete/punching/%s-%s/%s/%s' % (tag, moments, label, code),
                                      hypotheses=['no stirrups', 'load inside the perimeter not deducted', 'the slab alone brings the load, at (ex, ey) from the column: the moment about the centroid of the section is its statics'],
                                      load=dict(V_kN=v, ex_m=ex, ey_m=ey), expect=expect, required=['punching']))
    code = 'nbr6118-2023'
    src, clause, band = concrete.source(code), punching.RULE['nbr']['clause'], VERDICT_BAND * TOL['rc.punching'][0]
    for tag, cx, cy, past_x, past_y in PUNCHING_JOINTS + (('interior-oblong', 0.60, 0.30, None, None), ('edge-clear-of-the-contour', 0.35, 0.35, 1.30, None)):
        slab = (-(bay if past_x is None else past_x), -(bay if past_y is None else past_y), bay, bay)
        common = dict(area='concrete', code=code, tier='fast', seed=None, group='punching', required=['punching'],
                      inputs=dict(column_x_m=cx, column_y_m=cy, slab_m=list(slab), h_mm=h * 1000, clear_cover_mm=cover * 1000, top_bar_dia_mm=dia, fck_MPa=fck, fyk_MPa=concrete.steel_grade(code)))
        vn, u = punching.nbr_interior(cx, cy, d, fck, 0.0, 0.0)
        if punching.rounded(cx, cy, 2 * d, slab) < u * (1 - 1e-6):
            cases.append(dict(common, id='concrete/punching/%s/edge-withheld/%s' % (tag, code), load=dict(V_kN=round(0.2 * vn, 4), ex_m=0.0, ey_m=0.0),
                              hypotheses=['the contour at 2d runs out to an edge, where the clause asks for the reduced contour u* and its own modulus: with neither offered, no verdict may be given'],
                              expect=[verdict('punching.verdict', 'withheld', '19.5.2.3, 19.5.2.4', src)]))
            continue
        for moments, ex, ey in (('shear', 0.0, 0.0), ('eccentric', 0.10, -0.05)):
            vn, u = punching.nbr_interior(cx, cy, d, fck, ex, ey)
            for label, factor in (('half', 0.5), ('below', 1 - band), ('above', 1 + band)):
                cases.append(dict(common, id='concrete/punching/%s-%s/%s/%s' % (tag, moments, label, code), load=dict(V_kN=round(factor * vn, 4), ex_m=ex, ey_m=ey),
                                  hypotheses=['no stirrups', 'load inside the contour not deducted', 'the top steel is what the check asks for, up to the 2 % the clause counts'],
                                  expect=[row('punching.perimeter', 'resistance', 'm', u, 'rc.punching', clause, src), verdict('punching.verdict', 'ok' if factor < 1 else 'fail', clause, src)]))
    return cases


# tag, the footing's size, the column's, where its centre stands from the footing's middle, and where the force and the moments it brings have their resultant, m
FOOTINGS = (('centred', (3.0, 2.8), (0.40, 0.40), (0.0, 0.0), ((0.0, 0.0), (0.15, -0.08))),
            ('edge', (2.0, 2.4), (0.40, 0.40), (-0.80, 0.0), ((0.0, 0.0), (0.12, 0.10), (-0.10, -0.14))),
            ('edge-across', (2.4, 1.8), (0.30, 0.50), (0.0, -0.65), ((0.0, 0.0), (0.15, 0.08))),
            ('corner', (2.0, 2.0), (0.40, 0.40), (-0.80, -0.80), ((0.0, 0.0), (0.12, 0.12), (0.10, -0.06), (-0.12, 0.15))),
            ('corner-oblong', (2.2, 1.8), (0.50, 0.30), (-0.85, -0.75), ((0.0, 0.0), (-0.10, 0.10))),
            ('near-edge', (3.0, 3.0), (0.40, 0.40), (-1.05, 0.0), ((0.0, 0.0), (-0.40, 0.05))),
            ('near-edge-half', (3.0, 3.0), (0.40, 0.40), (0.0, -0.90), ((0.0, 0.0), (0.05, -0.40))),
            ('near-edge-inside', (3.0, 3.0), (0.40, 0.40), (-1.20, 0.0), ((0.0, 0.0), (-0.40, 0.05))),
            ('near-corner', (3.0, 3.0), (0.40, 0.40), (-1.05, -0.75), ((0.0, 0.0), (-0.20, -0.20))),
            ('edge-near-corner', (3.0, 2.6), (0.50, 0.30), (-1.25, -0.85), ((0.0, 0.0), (-0.20, -0.15))),
            ('past-near', (3.0, 3.0), (0.40, 0.40), (-0.60, 0.0), ((0.0, 0.0), (-0.40, 0.05))),
            ('middle', (1.9, 1.9), (0.40, 0.40), (0.0, 0.0), ((0.0, 0.0), (0.04, 0.0))),
            ('middle-stocky', (1.4, 2.2), (0.40, 0.40), (0.0, 0.0), ((0.0, 0.0), (-0.08, 0.05))),
            ('edge-middle', (1.5, 1.7), (0.40, 0.40), (-0.55, 0.0), ((0.0, 0.0), (0.12, 0.05))),
            ('mat-corner', (3.6, 3.6), (0.40, 0.40), (-0.90, -0.90), ((0.0, 0.0), (-0.25, -0.20))))
FOOTING_CODES = ('aci318-19', 'cirsoc201-2025')
# tag, the footing's size, the column's, where its centre stands from the footing's middle, the axes a tie at the column's head holds, where the force and the frame's own moments have their resultant, m
TIED_FOOTINGS = (('tied-edge', (1.6, 3.0), (0.40, 0.40), (-0.60, 0.0), 'x', ((-0.60, 0.0), (-0.50, 0.12))),
                 ('tied-square', (2.5, 2.5), (0.40, 0.40), (0.0, -1.05), 'y', ((0.0, -1.05), (-0.10, -0.95))),
                 ('tied-corner', (1.8, 1.8), (0.40, 0.40), (-0.70, -0.70), 'xy', ((-0.70, -0.70), (-0.78, -0.60))))
TIE_STOREY = 3.0
# m the sheet keeps a leg inside the cover, within the meshes' outer bars
LEG_INSET = 0.05


# tag, the footing's size, where the column's centre stands from its middle, where the resultant does, and the stirrups: the lines, and the legs asked for round each
STIRRUP_FOOTINGS = (('stirrups-middle', (6.0, 6.0), (0.0, 0.0), ((0.0, 0.0), (0.30, -0.20)), dict(dia_mm=12, lines=5, legs=24)),
                    ('stirrups-near-edge', (4.0, 6.0), (-1.40, 0.0), ((0.0, 0.0), (-0.35, 0.10)), dict(dia_mm=12, lines=4, legs=24)),
                    ('stirrups-near-corner', (4.0, 4.4), (-1.35, 1.50), ((0.0, 0.0), (-0.30, 0.30)), dict(dia_mm=12, lines=5, legs=24)))


def stirrup_footing_cases():
    cases, h, cover, dia, fck, column = [], 0.60, 0.05, 16, 25, (0.40, 0.40)
    d, band = h - cover - dia / 1000, VERDICT_BAND * TOL['rc.punching'][0]
    for code in FOOTING_CODES:
        law, src, clause, fyk = concrete.LAW[code]['law'], concrete.source(code), '13.2.6.2, 22.6.4.1, 22.6.4.2, 22.6.6.1, 22.6.6.3, 22.6.7.2, 8.4.4.2', concrete.steel_grade(code)
        for tag, base, at, resultants, legs in STIRRUP_FOOTINGS:
            cage = dict(legs, first_mm=125, spacing_mm=250)
            for k, pressed in enumerate(resultants):
                n = punching.footing_with_stirrups(law, base, column, at, d, fck, fyk, cover + LEG_INSET, pressed, cage)
                inputs = dict(B_m=base[0], L_m=base[1], h_mm=h * 1000, clear_cover_mm=cover * 1000, bar_dia_mm=dia, column_x_m=column[0], column_y_m=column[1], column_at_m=list(at), resultant_at_m=list(pressed), fck_MPa=fck, fyk_MPa=fyk, stirrups=cage)
                for label, factor in (('half', 0.5), ('below', 1 - band), ('above', 1 + band)):
                    expect = [verdict('footing.punching.verdict', 'ok' if factor < 1 else 'fail', clause, src)]
                    if label == 'half':
                        expect.append(row('footing.punching.capacity', 'resistance', 'kN', n, 'rc.punching', clause, src, note='the force of the column with %d legs round each line' % cage['legs']))
                    cases.append(dict(area='concrete', code=code, tier='fast', seed=None, group='footing', id='concrete/footing/%s-%d/%s/%s' % (tag, k + 1, label, code), required=['footings.punching'],
                                      hypotheses=['rigid footing wholly in contact, its own weight left out', 'the soil inside the section deducted with its moment', 'closed stirrups spread evenly over each line, out to the cover where a section runs out to an edge'],
                                      inputs=inputs, load=dict(N_kN=round(factor * n, 4)), expect=expect))
    return cases


# tag, the footing's size, each column's size, where it stands from the middle and its share of the force, where the resultant of both does
PAIR_FOOTINGS = (('pair-corner', (4.0, 4.0), (((0.30, 0.30), (-1.00, -1.40), 0.6), ((0.30, 0.30), (-1.70, -1.40), 0.4)), ((0.0, 0.0), (-0.20, -0.20))),
                 ('pair-edge', (4.0, 4.0), (((0.40, 0.30), (-0.40, -1.50), 0.5), ((0.40, 0.30), (0.45, -1.50), 0.5)), ((0.0, 0.0), (0.10, -0.30))),
                 ('pair-middle', (4.0, 4.0), (((0.30, 0.30), (-0.35, 0.0), 0.5), ((0.30, 0.30), (0.35, 0.0), 0.5)), ((0.0, 0.0),)),
                 ('pair-uneven', (4.0, 3.0), (((0.40, 0.40), (-1.60, 0.0), 0.7), ((0.30, 0.30), (-0.85, 0.10), 0.3)), ((0.0, 0.0), (-0.30, 0.05))))


def pair_footing_cases():
    cases, h, cover, dia, fck = [], 0.60, 0.05, 16, 25
    d, band = h - cover - dia / 1000, VERDICT_BAND * TOL['rc.punching'][0]
    for code in FOOTING_CODES:
        law, src, clause = concrete.LAW[code]['law'], concrete.source(code), 'C 13.2.7.2, 13.2.6.2, 22.6.4.1, 22.6.5.2, 8.4.4.2'
        for tag, base, columns, resultants in PAIR_FOOTINGS:
            for k, pressed in enumerate(resultants):
                n, bo, both = punching.two_columns(law, base, columns, d, fck, pressed)
                inputs = dict(B_m=base[0], L_m=base[1], h_mm=h * 1000, clear_cover_mm=cover * 1000, bar_dia_mm=dia, columns=[dict(x_m=size[0], y_m=size[1], at_m=list(at), share=share) for size, at, share in columns], resultant_at_m=list(pressed), fck_MPa=fck, fyk_MPa=concrete.steel_grade(code))
                for label, factor in (('half', 0.5), ('below', 1 - band), ('above', 1 + band)):
                    expect = [row('footing.punching.perimeter', 'resistance', 'm', bo, 'rc.punching', clause, src), verdict('footing.punching.verdict', 'ok' if factor < 1 else 'fail', clause, src)]
                    if label == 'half':
                        expect.append(row('footing.punching.capacity', 'resistance', 'kN', n, 'rc.punching', clause, src, note='the force of the two columns, %s; bo = %.3f m, d = %.0f mm' % ('punching together' if both else 'one of them punching alone', bo, d * 1000)))
                    cases.append(dict(area='concrete', code=code, tier='fast', seed=None, group='footing', id='concrete/footing/%s-%d/%s/%s' % (tag, k + 1, label, code), required=['footings.punching'],
                                      hypotheses=['rigid footing wholly in contact, its own weight left out', 'the soil inside the section deducted with its moment', 'each column brings its share of the force with a moment in that share'],
                                      inputs=inputs, load=dict(N_kN=round(factor * n, 4)), expect=expect))
    return cases


def footing_cases():
    """A tie at the column's head turns the column until the soil pushes evenly along the axis it holds, so what the column brings has its resultant at the footing's middle there, whatever the frame's own moment."""
    loose = [(tag, base, column, at, '', k, pressed, pressed) for tag, base, column, at, resultants in FOOTINGS for k, pressed in enumerate(resultants)]
    tied = [(tag, base, column, at, axes, k, brought, tuple(0.0 if a in axes else v for a, v in zip('xy', brought))) for tag, base, column, at, axes, all_brought in TIED_FOOTINGS for k, brought in enumerate(all_brought)]
    cases, h, cover, dia, fck = [], 0.50, 0.05, 16, 25
    d, band = h - cover - dia / 1000, VERDICT_BAND * TOL['rc.punching'][0]
    for code in FOOTING_CODES:
        law, src, clause = concrete.LAW[code]['law'], concrete.source(code), '13.2.6.2, 13.2.6.3, 22.6.4.1, 22.6.5.2, 8.4.4.2'
        for tag, base, column, at, axes, k, brought, pressed in loose + tied:
            n, bo = punching.footing(law, base, column, at, d, fck, pressed)
            inputs = dict(B_m=base[0], L_m=base[1], h_mm=h * 1000, clear_cover_mm=cover * 1000, bar_dia_mm=dia, column_x_m=column[0], column_y_m=column[1], column_at_m=list(at), resultant_at_m=list(brought), fck_MPa=fck, fyk_MPa=concrete.steel_grade(code))
            if axes:
                inputs.update(tied=axes, storey_m=TIE_STOREY)
            for label, factor in (('half', 0.5), ('below', 1 - band), ('above', 1 + band)):
                expect = [row('footing.punching.perimeter', 'resistance', 'm', bo, 'rc.punching', clause, src), verdict('footing.punching.verdict', 'ok' if factor < 1 else 'fail', clause, src)]
                if label == 'half':
                    expect.append(row('footing.punching.capacity', 'resistance', 'kN', n, 'rc.punching', clause, src, note='the force of the column; bo = %.3f m, d = %.0f mm' % (bo, d * 1000)))
                cases.append(dict(area='concrete', code=code, tier='fast', seed=None, group='footing', id='concrete/footing/%s-%d/%s/%s' % (tag, k + 1, label, code), required=['footings.punching'],
                                  hypotheses=['rigid footing wholly in contact, its own weight left out', 'the soil inside the section deducted with its moment', 'even pressure along the axes a tie holds' if axes else 'no strap nor tie'],
                                  inputs=inputs, load=dict(N_kN=round(factor * n, 4)), expect=expect))
    return cases


# tag, shape, width, depth, web, flange, m
COLUMN_SHAPES = (('round', 'CHS', 0.35, 0.35, 0, 0), ('tee', 'T', 0.50, 0.50, 0.20, 0.20), ('angle', 'L', 0.50, 0.50, 0.20, 0.20))


def shape_cases():
    cases, cover, stirrup = [], 30, 8
    web, h, flange_width, flange, fck, (n, dia), (tn, td) = 250, 600, 800, 120, 30, (3, 16), (2, 12)
    d, d_top = h - cover - stirrup - dia / 2, h - cover - stirrup - td / 2
    for code in concrete.ALL_CODES:
        src, fy, law = concrete.source(code), concrete.steel_grade(code), concrete.LAW[code]['law']
        m = concrete.beam_moment(code, web, h, [(cover + stirrup + td / 2, tn * concrete.bar_area(td)), (d, n * concrete.bar_area(dia))], fck, fy)
        v, _ = concrete.shear(code, web, d_top, fck, fy, 2, stirrup, 150.0)
        tol = 'rc.is456' if law == 'is456' else 'rc.flexure'
        expect = [row('flexure.capacity', 'resistance', 'kN·m', m, tol, concrete.clause(code, 'flexure'), src, note='the flange is on the side in tension: the compression block is as wide as the web, %d mm' % web)]
        if v is not None:
            expect.append(row('shear.capacity', 'resistance', 'kN', v, 'rc.shear', concrete.clause(code, 'shear'), src, note='the web carries the shear; top bars in tension at the support, d = %.1f mm' % d_top))
        cases.append(dict(area='concrete', code=code, tier='fast', seed=None, id='concrete/beam-of-its-web/invL-%dx%d-w%d-%dd%d-fc%d/half/%s' % (flange_width, h, web, n, dia, fck, code), group='beam.of-its-web',
                          inputs=dict(section=dict(shape='invL', b_mm=flange_width, h_mm=h, web_mm=web, flange_mm=flange), b_mm=web, h_mm=h, bottom=[dict(count=n, dia_mm=dia)], top=[dict(count=tn, dia_mm=td)],
                                      stirrup=dict(dia_mm=stirrup, legs=2, spacing_mm=150), clear_cover_mm=cover, fck_MPa=fck, fyk_MPa=fy, span_m=6.0),
                          hypotheses=['an inverted L beam, its flange at the foot of the web', 'sagging at midspan and hogging at the supports, no axial force', 'bars and links in the web, as adopted'],
                          load=dict(M_pos_kNm=round(0.6 * m, 4), M_neg_kNm=20.0, V_kN=round(0.6 * v, 4) if v is not None else 40.0), expect=expect, required=['flexure']))
    slab_h, top, bar, bay = 0.22, 0.02, 12, 6.0
    off = (slab_h - top - bar / 1000) / 2
    for code in PUNCHING_CODES + PUNCHING_EC2 + ('nbr6118-2023',):
        law, src = concrete.LAW[code]['law'], concrete.source(code)
        for tag, shape, b, h_, tw, tf in COLUMN_SHAPES:
            own, box = (punching.round_it(punching.outline(s, b, h_, tw, tf), off) for s in (shape, 'rect'))
            if not own < box:
                raise SystemExit('%s: the contour of the section is not shorter than its box\'s' % tag)
            for place, past in (('interior', bay), ('edge', b / 2)):
                cases.append(dict(area='concrete', code=code, tier='fast', seed=None, id='concrete/punching/column-%s-%s/withheld/%s' % (tag, place, code), group='punching',
                                  inputs=dict(column_shape=dict(shape=shape, web_m=tw, flange_m=tf), column_x_m=h_, column_y_m=b, slab_m=[-past, -bay, bay, bay], h_mm=slab_h * 1000, clear_cover_mm=top * 1000, top_bar_dia_mm=bar,
                                              fck_MPa=fck, fyk_MPa=concrete.steel_grade(code)),
                                  hypotheses=['the contour half an effective depth from this column is %.3f m long where nothing cuts it, and %.3f m from the rectangle round it: with the rectangle alone on offer the verdict is not on the safe side, and none may be given' % (own, box)],
                                  load=dict(V_kN=50.0, ex_m=0.0, ey_m=0.0), expect=[verdict('punching.verdict', 'withheld', punching.RULE[law]['clause'], src)], required=['punching']))
    return cases


def load_cases():
    cases = []
    families = ['cirsoc', 'eurocode', 'uk', 'us', 'turkey', 'ecuador', 'brazil', 'mexico', 'india', 'colombia', 'peru', 'bangladesh', 'pakistan', 'chile', 'bolivia', 'vietnam', 'indonesia']
    for family in families:
        expect = [row('dead.total', 'action', 'kN', loads.DEAD_FLOORS, 'load.resultant', 'statics', 'statics', note='superimposed dead load on three floors; self weight is a separate switch')]
        lo = loads.live(family)
        if lo is not None:
            _, src, clause = loads.OFFICE_LIVE[family]
            expect.append(row('live.offices', 'action', 'kPa', lo, 'load.table', clause, src))
            expect.append(row('live.total', 'action', 'kN', lo * 3 * loads.FLOOR_AREA, 'load.table', clause, src))
        site = {}
        if family in loads.WIND:
            w = loads.WIND[family]
            site['wind'] = w['site']
            expect.append(row('wind.velocity-pressure', 'action', 'Pa', w['qh'](), 'load.pressure', w['clause'], w['source'], note='at the roof, 9 m'))
        if family in loads.SEISMIC:
            sm = loads.SEISMIC[family]
            c = sm['c']()
            if lo is not None or sm['live'] == 0:
                weight = loads.seismic_weight(family, lo or 0.0)
                expect.append(row('seismic.weight', 'neutral', 'kN', weight, 'load.resultant', sm['clause'], sm['source'], note='dead + self weight + %.0f %% of the live load' % (100 * sm['live'])))
                expect.append(row('seismic.base-shear', 'action', 'kN', c * weight, 'load.resultant', sm['clause'], sm['source'], note='coefficient %.5f' % c))
            expect.append(row('seismic.coefficient', 'action', '-', c, 'load.resultant', sm['clause'], sm['source']))
        if family in loads.WIND_RESULTANT:
            w = loads.WIND_RESULTANT[family]
            expect.append(row('wind.resultant-x', 'action', 'kN', w['value'](), 'load.resultant', w['clause'], w['source'], note='on the 6 m by 9 m face'))
        if family in loads.DISTRIBUTION and lo is not None:
            ds = loads.DISTRIBUTION[family]
            expect.append(row('seismic.top-level-share', 'neutral', '-', loads.top_share(ds['live'], lo, ds['exponent']), 'load.resultant', ds['clause'], ds['source'],
                              note='share of the base shear applied at the top level; every level an office floor'))
        if family in loads.SEISMIC_EXTRA and 'only' not in loads.SEISMIC_EXTRA[family]:
            sm = loads.SEISMIC_EXTRA[family]
            c = sm['c']()
            expect.append(row('seismic.coefficient', 'action', '-', c, 'load.resultant', sm['clause'], sm['source']))
            if sm['weight'] and lo is not None:
                expect.append(row('seismic.base-shear', 'action', 'kN', c * sm['weight'](lo), 'load.resultant', sm['clause'], sm['source']))
        if family in loads.COMBINATIONS:
            cb = loads.COMBINATIONS[family]
            entry = dict(quantity='combinations.strength', kind='combination-set', clause=cb['clause'], source=cb['source'],
                         required=[loads.admissible(c) for c in cb['required']])
            if 'alternative' in cb:
                entry['alternative'] = dict(clause=cb['alternative']['clause'], required=[loads.admissible(c) for c in cb['alternative']['required']])
            expect.append(entry)
        expect.append(dict(quantity='wind.senses', kind='presence', value='both senses of both axes', clause='statics', source='statics'))
        expect.append(dict(quantity='plan.outcome', kind='verdict', value='ok', clause='-', source='statics'))
        cases.append(dict(area='loads', code=family, tier='fast', seed=None, id='loads/building-3x6x3/%s' % family, group='building',
                          inputs=dict(building=loads.BUILDING, site=site, gravity='panels'), hypotheses=['rigid diaphragms', 'area loads through the tributary panels', 'wind and seismic in X and Y'],
                          load={}, expect=expect, required=['gravity', 'wind', 'seismic', 'combinations']))
        if family in ('cirsoc', 'us'):
            cases.append(dict(area='loads', code=family, tier='fast', seed=None, id='loads/building-3x6x3-by-width/%s' % family, group='building.after-refusal',
                              inputs=dict(building=loads.BUILDING, site=site, gravity='width', tributary_width_m=1.5),
                              hypotheses=['the same building with 1,5 m of tributary width on each of the four edge beams of a floor (4 × 6 m × 1,5 m = 36 m²): the stretch after the refusal of the panel plan, run on its own'],
                              load={}, expect=[e for e in expect if e['quantity'] in ('combinations.strength', 'live.total', 'dead.total', 'wind.senses')]
                              + [row('seismic.coefficient', 'action', '-', sm['c'](), 'load.resultant', sm['clause'], sm['source'])
                                 for fam, sm in loads.SEISMIC_EXTRA.items() if fam == family and sm.get('only')], required=['combinations']))
        if family in loads.SNOW:
            sn = loads.SNOW[family]
            pf = sn['pf'](sn['ground'])
            cases.append(dict(area='loads', code=family, tier='fast', seed=None, id='loads/snow-flat-roof/%s' % family, group='snow',
                              inputs=dict(building=loads.BUILDING, site=dict(site, snow=dict(ground_kPa=sn['ground'], terrain='C', exposure='partially exposed', thermal='heated', roof='flat')), gravity='width', tributary_width_m=1.5),
                              hypotheses=['flat roof of 36 m², heated building, ordinary importance', 'balanced snow only: drifts and partial loading are not compared'],
                              load={}, expect=[row('snow.roof-total', 'action', 'kN', pf * loads.FLOOR_AREA, 'load.resultant', sn['clause'], sn['source'], note='pf = %.3f kN/m²' % pf)], required=['snow']))
        cases.append(dict(area='loads', code=family, tier='fast', seed=None, id='loads/missing-site-data/%s' % family, group='missing-data',
                          inputs=dict(building=loads.BUILDING, site={}), hypotheses=['no site data given for wind or seismic'],
                          load={}, expect=[dict(quantity='plan.outcome', kind='verdict', value='refused', clause='-', source='statics')], required=['refusal']))
    return cases


def unique(cases):
    seen, out = set(), []
    for c in cases:
        if c['id'] not in seen:
            seen.add(c['id'])
            out.append(c)
    return out


def bundle(area, cases):
    cases = unique(cases)
    return dict(schema=SCHEMA, area=area, checks=CHECKS[area], tolerances={k: dict(rel=v[0], why=v[1]) for k, v in TOL.items()}, verdictBand=VERDICT_BAND,
                cases=[annotate(c) for c in cases])


def lines(data):
    """One case per line: a change to a case is one line of diff."""
    head = {k: v for k, v in data.items() if k != 'cases'}
    body = ',\n'.join(json.dumps(c, ensure_ascii=False, sort_keys=True) for c in data['cases'])
    return json.dumps(head, ensure_ascii=False, sort_keys=True)[:-1] + ', "cases": [\n' + body + '\n]}\n'


def digest(paths):
    h = hashlib.sha256()
    for path in sorted(paths):
        with open(path, 'rb') as f:
            h.update(os.path.basename(path).encode() + b'\0' + f.read() + b'\0')
    return h.hexdigest()


def reference_files():
    here = os.path.dirname(os.path.abspath(__file__))
    return [os.path.join(here, f) for f in os.listdir(here) if f.endswith('.py')]


def close(a, b, tol=1e-9):
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(close(a[k], b[k], tol) for k in a)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(close(x, y, tol) for x, y in zip(a, b))
    if isinstance(a, float) or isinstance(b, float):
        return isinstance(a, (int, float)) and isinstance(b, (int, float)) and abs(a - b) <= tol * max(1.0, abs(a), abs(b))
    return a == b


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--seed', type=int)
    ap.add_argument('--count', type=int, default=8)
    ap.add_argument('--out', default=BANK)
    args = ap.parse_args()
    sections.self_check()
    banks = dict(steel=bundle('steel', steel_cases(args.seed, args.count)), concrete=bundle('concrete', concrete_cases(args.seed, args.count) + punching_cases() + opening_cases() + opening_cases_by_coefficient() + footing_cases() + stirrup_footing_cases() + pair_footing_cases() + shape_cases()), loads=bundle('loads', load_cases()), selection=bundle('selection', selection.cases()), journeys=bundle('journeys', journeys.cases(row)))
    ids = [c['id'] for b in banks.values() for c in b['cases']]
    if len(ids) != len(set(ids)):
        raise SystemExit('duplicate case id')
    stale = []
    os.makedirs(args.out, exist_ok=True)
    for name, data in banks.items():
        path = os.path.join(args.out, name + '.json')
        if args.check:
            with open(path) as f:
                if not close(json.load(f), json.loads(json.dumps(data))):
                    stale.append(name)
        else:
            with open(path, 'w') as f:
                f.write(lines(data))
        print(name, len(data['cases']), 'cases', sum(len(c['expect']) for c in data['cases']), 'expected rows')
    manifest = dict(schema=SCHEMA, reference=digest(reference_files()), banks={name: digest([os.path.join(args.out, name + '.json')]) for name in banks})
    manifest_path = os.path.join(args.out, 'MANIFEST.json')
    if args.check:
        with open(manifest_path) as f:
            if json.load(f) != manifest:
                stale.append('MANIFEST')
    else:
        with open(manifest_path, 'w') as f:
            json.dump(manifest, f, indent=1, sort_keys=True)
            f.write('\n')
    if stale:
        raise SystemExit('bank out of date with the reference: %s. Run python3 testing/code-differential/reference/build.py' % ', '.join(stale))


if __name__ == '__main__':
    main()
