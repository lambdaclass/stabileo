"""What each country designs to, written from the standards in force and not from the product's tables.

`own` names the national standard the sheet implements; `inherited` says whose standard stands in
when the national one is not implemented, which the matrix shows as inherited and not as covered.
"""

COUNTRIES = {
    'AR': dict(loads='cirsoc', concrete='cirsoc201-2025', steel='cirsoc301-2018'),
    'US': dict(loads='us', concrete='aci318-19', steel='aisc360-22'),
    'EU': dict(loads='eurocode', concrete='en1992-1-1', steel='en1993-1-1'),
    'GB': dict(loads='uk', concrete='bs-en1992-1-1', steel='en1993-1-1', inherited=dict(steel='EN 1993-1-1 with recommended values stands in for BS EN 1993-1-1 and its National Annex')),
    'ES': dict(loads='eurocode', concrete='ce2021-concrete', steel='ce2021-steel', inherited=dict(loads='Eurocodes with recommended values stand in for CTE DB-SE and DB-SE-AE')),
    'IT': dict(loads='eurocode', concrete='ntc2018-concrete', steel='ntc2018-steel', inherited=dict(loads='Eurocodes with recommended values stand in for the actions of NTC 2018')),
    'TR': dict(loads='turkey', concrete='ts500-2000', steel='cythye-2018'),
    'BR': dict(loads='brazil', concrete='nbr6118-2023', steel='nbr8800-2024'),
    'IN': dict(loads='india', concrete='is456-2000', steel='is800-2007'),
    'CO': dict(loads='colombia', concrete='nsr10-c-2010', steel='nsr10-f2'),
    'PE': dict(loads='peru', concrete='e060-2009', steel='e090-2006'),
    'BD': dict(loads='bangladesh', concrete='bnbc2020-concrete', steel='bnbc2020-steel'),
    'PK': dict(loads='pakistan', concrete='aci318-19', steel='aisc360-22', inherited=dict(concrete='ACI 318-19 stands in for BCP 2021', steel='AISC 360-22 stands in for BCP 2021')),
    'CL': dict(loads='chile', concrete='ds60-2011', steel='nch427-2016'),
    'BO': dict(loads='bolivia', concrete='aci318-19', steel='aisc360-22', inherited=dict(concrete='ACI 318-19 stands in for NB 1225001', steel='AISC 360-22 stands in for the Bolivian steel standard')),
    'VN': dict(loads='vietnam', concrete='en1992-1-1', steel='en1993-1-1', inherited=dict(concrete='EN 1992-1-1 stands in for TCVN 5574:2018', steel='EN 1993-1-1 stands in for TCVN 5575')),
    'ID': dict(loads='indonesia', concrete='sni2847-2019', steel='sni1729-2020'),
    'MX': dict(loads='mexico', concrete='ntc-concreto-2023', steel='ntc-acero-2023'),
    'EC': dict(loads='ecuador', concrete='aci318-19', steel='nec15-steel', inherited=dict(concrete='ACI 318-19 stands in for NEC-SE-HM')),
    'DE': dict(loads='eurocode', concrete='en1992-1-1', steel='en1993-1-1', inherited=dict(loads='no German National Annex', concrete='no German National Annex', steel='no German National Annex')),
    'FR': dict(loads='eurocode', concrete='en1992-1-1', steel='en1993-1-1', inherited=dict(loads='no French National Annex', concrete='no French National Annex', steel='no French National Annex')),
    'UY': dict(loads='us', concrete='aci318-19', steel='aisc360-22', inherited=dict(loads='ASCE 7-22 stands in for the UNIT standards', concrete='ACI 318-19 stands in for UNIT 1050', steel='AISC 360-22 stands in')),
    'CA': dict(loads='us', concrete='aci318-19', steel='aisc360-22', inherited=dict(loads='ASCE 7-22 stands in for NBCC', concrete='ACI 318-19 stands in for CSA A23.3', steel='AISC 360-22 stands in for CSA S16')),
    'JP': dict(loads='us', concrete='aci318-19', steel='aisc360-22', inherited=dict(loads='ASCE 7-22 stands in for the Building Standard Law', concrete='ACI 318-19 stands in for the AIJ standards', steel='AISC 360-22 stands in for the AIJ standards')),
}

STEEL_OPTIONS = {
    'cirsoc301-2018': 'cirsoc301-2018', 'aisc360-22': 'aisc360-22', 'eurocode3': 'en1993-1-1', 'nsr10-f2': 'nsr10-f2', 'is800-2007': 'is800-2007',
    'nbr8800-2024': 'nbr8800-2024', 'nbr8800-2008': 'nbr8800-2008', 'e090-2006': 'e090-2006', 'nch427-2016': 'nch427-2016', 'ntc-acero-2023': 'ntc-acero-2023',
    'bnbc2020-steel': 'bnbc2020-steel', 'nec15-steel': 'nec15-steel', 'cythye-2018': 'cythye-2018', 'sni1729-2020': 'sni1729-2020', 'ce2021-steel': 'ce2021-steel', 'ntc2018-steel': 'ntc2018-steel',
}
CONCRETE_OPTIONS = {
    'cirsoc': 'cirsoc201-2025', 'aci-aisc': 'aci318-19', 'eurocode': 'en1992-1-1', 'bs-en1992-1-1': 'bs-en1992-1-1', 'ts500-2000': 'ts500-2000', 'is456-2000': 'is456-2000',
    'nbr6118-2023': 'nbr6118-2023', 'nsr10-c-2010': 'nsr10-c-2010', 'ds60-2011': 'ds60-2011', 'e060-2009': 'e060-2009', 'ntc-concreto-2023': 'ntc-concreto-2023',
    'bnbc2020-concrete': 'bnbc2020-concrete', 'sni2847-2019': 'sni2847-2019', 'ce2021-concrete': 'ce2021-concrete', 'ntc2018-concrete': 'ntc2018-concrete',
}


# shape, what becomes of a column of it, and of a beam
MEMBER_SHAPES = (('rect', 'designed', 'designed'), ('CHS', 'left-out', 'left-out'), ('RHS', 'left-out', 'left-out'), ('L', 'left-out', 'left-out'), ('T', 'left-out', 'designed'), ('invL', 'left-out', 'designed'))


def presence(quantity, value, note=None, source='national-practice'):
    out = dict(quantity=quantity, kind='presence', value=value, clause='-', source=source)
    if note:
        out['note'] = note
    return out


def c_of(country):
    return COUNTRIES[country]['concrete']


def cases():
    out = []
    for country, c in COUNTRIES.items():
        inherited = c.get('inherited', {})
        out.append(dict(area='selection', code=country, tier='fast', seed=None, id='selection/country-default/%s' % country, group='country',
                        inputs=dict(country=country, inherited=inherited), hypotheses=['a new project of the country, nothing chosen by hand'], load={},
                        expect=[presence('loads.family', c['loads'], inherited.get('loads')), presence('concrete.sheet', c['concrete'], inherited.get('concrete')),
                                presence('steel.sheet', c['steel'], inherited.get('steel'))], required=['selection']))
        out.append(dict(area='selection', code=country, tier='fast', seed=None, id='selection/steel-role-absent/%s' % country, group='absent-role',
                        inputs=dict(country=country, unset=['steel']), hypotheses=['the project of the country with its steel role left unbound, as an older or imported project may be'], load={},
                        expect=[presence('steel.sheet', c['steel'], 'the steel code a new project of the country designs to, never another country\'s')], required=['selection']))
        out.append(dict(area='selection', code=country, tier='fast', seed=None, id='selection/concrete-role-absent/%s' % country, group='absent-role',
                        inputs=dict(country=country, unset=['concrete']), hypotheses=['the project of the country with its concrete role left unbound, as an older or imported project may be'], load={},
                        expect=[presence('concrete.sheet', c['concrete'], 'the concrete code a new project of the country designs to, never another country\'s')], required=['selection']))
    for country in ('AR', 'US', 'EU', 'BR', 'IN', 'TR', 'MX', 'PE'):
        for shape, column, beam in MEMBER_SHAPES:
            out.append(dict(area='selection', code=country, tier='fast', seed=None, id='selection/member-shape/%s/%s' % (shape, country), group='member-shape',
                            inputs=dict(country=country, portal=dict(shape=shape, b_mm=500, h_mm=500, web_mm=0 if shape in ('rect', 'CHS') else 100 if shape == 'RHS' else 200, flange_mm=0 if shape in ('rect', 'CHS') else 100 if shape == 'RHS' else 150)),
                            hypotheses=['a portal of concrete whose two columns and beam have this section, solved and taken to the sheets of the project\'s code',
                                        'a section has the strength of its own concrete: the sheets reckon a rectangle, so they design a rectangle, and a beam whose web is one by its web, and say of any other that they do not'], load={},
                            expect=[presence('column.sheet', column, source='statics'), presence('beam.sheet', beam, source='statics')], required=['selection']))
        out.append(dict(area='selection', code=country, tier='fast', seed=None, id='selection/slab-opening/%s' % country, group='slab-opening',
                        inputs=dict(country=country, floor=dict(side_m=8.0, shell_m=0.5, slab_mm=250, column_mm=500, opening_m=[4.5, 4.0, 5.0, 4.5])),
                        hypotheses=['a slab on nine columns meshed in shells, with one shell left out beside the middle column, solved and taken to the sheets of the project\'s code',
                                    'no stress crosses an opening: the two-way shear of the column beside it has less section for it, and that of a corner column a bay away keeps its own'], load={},
                        expect=[presence('beside.punching', 'reduced', source='statics'), presence('corner.punching', 'not-reduced', source='statics')], required=['selection']))
        out.append(dict(area='selection', code=country, tier='fast', seed=None, id='selection/beam-torsion/%s' % country, group='beam-torsion',
                        inputs=dict(country=country, twisted=dict(side_mm=500, span_m=5.0, height_m=3.0, load_kNm=5.0, torque_kNm=100.0)),
                        hypotheses=['a portal of concrete with a light load on its beam and a torque at midspan, which each half carries to its column, solved and taken to the sheets of the project\'s code',
                                    'bending pulls the bottom face at midspan and not the top one; IS 456 holds torsion with the bending bars and designs the top one too, for Mt - Mu (41.4.2.1), where Mt = Tu (1 + D/b) / 1.7 is the larger: 82 against less than 22 kN m',
                                    'the other standards give torsion longitudinal bars of its own, apart from the ones of bending'], load={},
                        expect=[presence('midspan.top-bending', 'from-torsion' if c_of(country) == 'is456-2000' else 'none', source='statics')], required=['selection']))
    for role, table in (('steel', STEEL_OPTIONS), ('concrete', CONCRETE_OPTIONS)):
        for option, sheet in table.items():
            for country in ('US', 'AR', 'EU'):
                if COUNTRIES[country][role] == sheet:
                    continue
                out.append(dict(area='selection', code=option, tier='fast', seed=None, id='selection/manual-%s/%s-on-%s' % (role, option, country), group='manual-role',
                                inputs=dict(country=country, bind={role: option}), hypotheses=['a project of %s whose %s role is bound by hand to another code' % (country, role)], load={},
                                expect=[presence('%s.sheet' % role, sheet, 'the sheet designs to the code the project binds')], required=['selection']))
    for role, option, why in (('concrete', 'cirsoc-2005', 'a reserved edition with no source'), ('wind', 'cirsoc102-2005', 'a reserved edition with no source'),
                              ('timber', 'nds', 'an option that is not implemented'), ('masonry', 'masonry', 'an option that is not implemented'),
                              ('steel', 'no-such-code', 'an adapter the catalogue does not have'), ('steel', 'cirsoc', 'the option of another role')):
        out.append(dict(area='selection', code=option, tier='fast', seed=None, id='selection/invalid-binding/%s-as-%s' % (option, role), group='invalid-binding',
                        inputs=dict(country='AR', bind={role: option}, validate=True), hypotheses=['a project of Argentina whose %s role names %s' % (role, why)], load={},
                        expect=[presence('stack.validation', 'refused', 'the stack is refused with an error, not designed under another code in silence')], required=['selection']))
    return out
