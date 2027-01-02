"""Independent actions and combinations for the load families. kN, m, Pa.

One building for every family: 3 storeys of a 6 m square bay, 3 m apart, four columns and four
edge beams per storey, every member 0.09 m² of 25 kN/m³, 2 kN/m² of superimposed dead load on
each of the three 36 m² floors, offices. Nothing here reads the product.
"""
import math

BUILDING = dict(storeys=3, bay_m=6.0, storey_height_m=3.0, member_area_m2=0.09, unit_weight_kN_m3=25.0,
                dead_kPa=2.0, occupancy='offices')
FLOOR_AREA = 36.0
HEIGHT = 9.0
DEAD_FLOORS = 3 * FLOOR_AREA * BUILDING['dead_kPa']
SELF_WEIGHT = (12 * 3 - 4 * 1.5 + 12 * 6) * 0.09 * 25

OFFICE_LIVE = {
    'us': (2.394, 'asce-7-22', 'Table 4.3-1 (offices, 50 psf)'),
    'cirsoc': (2.5, 'cirsoc-101-2025', 'Tabla 4.1 (oficinas)'),
    'eurocode': (3.0, 'en-1991-1-1', 'Table 6.2, category B (2,0 to 3,0; recommended 3,0)'),
    'uk': (2.5, 'bs-en-1991-1-1-na', 'NA Table NA.3, B1'),
    'india': (2.5, 'is-875-2', 'Table 1 (office rooms without separate storage)'),
    'peru': (2.5, 'e-020', 'Tabla 1 (oficinas)'),
    'brazil': (2.5, 'nbr-6120-2019', 'Tabela 10 (escritórios)'),
    'colombia': (2.0, 'nsr-10-b', 'Tabla B.4.2.1-1 (oficinas)'),
    'turkey': (2.0, 'ts-498', 'Çizelge 7 (büro)'),
    'vietnam': (2.0, 'tcvn-2737-2023', 'Table 4 (offices)'),
    'chile': (2.5, 'nch-1537', 'Tabla 4 (oficinas)'),
    'mexico': (2.5, 'ntc-criterios-2023', 'Tabla 6.1.1 (oficinas, Wm)'),
}

WIND = {
    'us': dict(source='asce-7-22', clause='26.10.2, Table 26.11-1', site=dict(V_mps=50, exposure='C'),
               qh=lambda: 0.613 * 2.41 * (9 / 750.0) ** (2 / 9.8) * 50 ** 2),
    'cirsoc': dict(source='cirsoc-102-2025', clause='5.10', site=dict(V_mps=45, exposure='C'),
                   qh=lambda: 0.613 * 2.41 * (9 / 750.0) ** (2 / 9.8) * 0.85 * 45 ** 2),
    'indonesia': dict(source='sni-1727-2020', clause='26.10.2', site=dict(V_mps=40, exposure='C'),
                      qh=lambda: 0.613 * 2.01 * (9 / 274.32) ** (2 / 9.5) * 0.85 * 40 ** 2),
    'bangladesh': dict(source='bnbc-2020-loads', clause='2.4.9', site=dict(V_mps=60, exposure='B (open terrain)'),
                       qh=lambda: 0.613 * 2.01 * (9 / 274.32) ** (2 / 9.5) * 0.85 * 60 ** 2),
    'eurocode': dict(source='en-1991-1-4', clause='4.3.2, 4.4, 4.5', site=dict(vb0_mps=27, terrain='II'),
                     qh=lambda: (1 + 7 / math.log(9 / 0.05)) * 0.5 * 1.25 * (0.19 * math.log(9 / 0.05) * 27) ** 2),
    'brazil': dict(source='nbr-6123', clause='4.2, 5.3', site=dict(V0_mps=40, category='II', klass='A'),
                   qh=lambda: 0.613 * (40 * 1.0 * 1.0 * (9 / 10.0) ** 0.085) ** 2),
    'india': dict(source='is-875-3-2015', clause='6.3, 7.2', site=dict(Vb_mps=44, category=2),
                  qh=lambda: 0.6 * 44 ** 2),
}

SEISMIC = {
    'us': dict(source='asce-7-22', clause='12.8.1.1', live=0.0,
               c=lambda: min(1.0 / 8, 0.6 / (0.0724 * 9 ** 0.8 * 8))),
    'india': dict(source='is-1893-1-2016', clause='6.4.2, 7.6.1, 7.3.1', live=0.25, c=lambda: 0.24 / 2 * 1 / 5 * 2.5),
    'peru': dict(source='e-030', clause='28.2, 26', live=0.25, c=lambda: 0.45 * 1 * 2.5 * 1 / 8),
    'colombia': dict(source='nsr-10-a', clause='A.2.6, A.4.3', live=0.0, c=lambda: 2.5 * 0.25 * 1.15 * 1 / 7),
    'pakistan': dict(source='bcp-2021', clause='ASCE 7-16 11.4, 12.8', live=0.0, c=lambda: (2 / 3 * 1.2 * 1.0) / 8),
    'indonesia': dict(source='sni-1726-2019', clause='6.2, 7.8.1.1', live=0.0, c=lambda: (2 / 3 * 1.1 * 1.0) / 8),
    'chile': dict(source='nch-433', clause='6.2.3', live=0.25, c=lambda: 0.35 * 1.05 * 0.3),
    'brazil': dict(source='nbr-15421', clause='6.3, 9.1', live=0.0, c=lambda: 2.5 * 0.1 * 1.2 / 3),
    'bangladesh': dict(source='bnbc-2020-loads', clause='2.5.4.3', live=0.25, c=lambda: 2 / 3 * 0.28 * 1 * (1.15 * 2.5) / 8),
    'ecuador': dict(source='nec-se-ds', clause='3.3.1, 6.3.2', live=0.0, c=lambda: 2.48 * 0.4 * 1.2 / 8),
    'turkey': dict(source='tbdy-2018', clause='2.3, 4.7', live=0.3, c=lambda: (0.3 * 1.5 / 0.4) / 8),
}

WIND_RESULTANT = {
    'peru': dict(source='e-020', clause='12.3, 12.4 (C = +0,8 and −0,6; Vh = V up to 10 m)', site=dict(V_kmh=100),
                 value=lambda: 0.005 * (0.8 + 0.6) * 100 ** 2 * 9.80665 / 1000 * 6.0 * HEIGHT),
    'turkey': dict(source='ts-498', clause='Çizelge 5 (0,5 kN/m² up to 8 m, 0,8 above), C = 0,8 + 0,4', site=dict(),
                   value=lambda: 6.0 * (8 * 0.5 + 1 * 0.8) * 1.2),
}

SEISMIC_EXTRA = {
    'eurocode': dict(source='en-1998-1', clause='3.2.2.5, 4.3.3.2.2, 4.2.4 (ψE = φ·ψ2, φ = 1,0 roof and 0,8 storeys)',
                     weight=lambda occ: DEAD_FLOORS + SELF_WEIGHT + 0.3 * (1.0 + 0.8 + 0.8) * occ * FLOOR_AREA, c=lambda: 0.25 * 1.2 * 2.5 / 3 * 0.85),
    'cirsoc': dict(source='inpres-cirsoc-103-2018', clause='3.5.1 (3.2), Tabla 3.1 (zona 3, sitio SC: Ca = 0,29·Na, Na = 1), 6.2 (6.3), Tabla 5.1 (R = 7)', weight=None, c=lambda: 2.5 * 0.29 * 1.0 / 7,
                   only='loads/building-3x6x3-by-width/cirsoc'),
    'vietnam': dict(source='tcvn-9386', clause='3.2.2.5, 4.3.3.2.2 (as EN 1998-1; ground C, S = 1,15, q = 3)', weight=None, c=lambda: 0.1 * 1.15 * 2.5 / 3 * 0.85),
}

SNOW = {
    'cirsoc': dict(source='cirsoc-104-2005', clause='3 (1): pf = 0,7·Ce·Ct·I·pg; Tablas 2, 3 y 4 (terreno C parcialmente expuesto, Ce = 1; Ct = 1; categoría II, I = 1)', ground=1.5, pf=lambda g: max(0.7 * g, 1.0)),
    'eurocode': dict(source='en-1991-1-3', clause='5.2 (5.1): s = μ1·Ce·Ct·sk; 5.3.2 (μ1 = 0,8 up to 30°)', ground=1.0, pf=lambda g: 0.8 * g),
    'us': dict(source='asce-7-22', clause='7.3 (7.3-1): pf = 0,7·Ce·Ct·pg; Ce = 1 (C, partially exposed), Ct = 1', ground=1.5, pf=lambda g: 0.7 * g),
}

LEVEL_DEAD = [FLOOR_AREA * BUILDING['dead_kPa'] + 4 * 6 * 0.09 * 25 + metres * 0.09 * 25 for metres in (12, 12, 6)]
LEVEL_HEIGHT = [3.0, 6.0, 9.0]


def top_share(live_fraction, occupancy_kpa, exponent):
    weights = [w + live_fraction * occupancy_kpa * FLOOR_AREA for w in LEVEL_DEAD]
    moments = [w * h ** exponent for w, h in zip(weights, LEVEL_HEIGHT)]
    return moments[-1] / sum(moments)


EDGE_BEAMS_OFF = dict(out_m=0.4, up_m=0.3)
TOP_LIVE = dict({family: s['live'] for family, s in SEISMIC.items() if family in OFFICE_LIVE or s['live'] == 0}, eurocode=0.3)


def top_lever(live_fraction, occupancy_kpa):
    weight = LEVEL_DEAD[-1] + live_fraction * (occupancy_kpa or 0.0) * FLOOR_AREA
    return -BUILDING['bay_m'] * BUILDING['member_area_m2'] * BUILDING['unit_weight_kN_m3'] * EDGE_BEAMS_OFF['out_m'] / weight


DISTRIBUTION = {
    'us': dict(source='asce-7-22', clause='12.8.3 (k = 1 for T ≤ 0,5 s)', live=0.0, exponent=1),
    'india': dict(source='is-1893-1-2016', clause='7.6.3 (Qi ∝ Wi·hi²)', live=0.25, exponent=2),
    'peru': dict(source='e-030', clause='28.3 (k = 1 for T ≤ 0,5 s)', live=0.25, exponent=1),
}

COMBINATIONS = {
    'us': dict(source='asce-7-22', clause='2.3.1, 2.3.6 (SDS = 1,0; L ≤ 4,79 kPa)', required=[
        {'D': 1.4}, {'D': 1.2, 'L': 1.6}, {'D': 1.2, 'W': 1.0, 'L': 0.5}, {'D': 0.9, 'W': 1.0},
        {'D': 1.4, 'E': 1.0, 'L': 0.5}, {'D': 0.7, 'E': 1.0}]),
    'peru': dict(source='e-060-2009', clause='9.2.1 a 9.2.3', required=[
        {'D': 1.4, 'L': 1.7}, {'D': 1.25, 'L': 1.25, 'W': 1.25}, {'D': 0.9, 'W': 1.25},
        {'D': 1.25, 'L': 1.25, 'E': 1.0}, {'D': 0.9, 'E': 1.0}]),
    'india': dict(source='is-456-2000', clause='Table 18; IS 1893 6.3.1', required=[
        {'D': 1.5, 'L': 1.5}, {'D': 1.5, 'W': 1.5}, {'D': 0.9, 'W': 1.5}, {'D': 1.2, 'L': 1.2, 'W': 1.2},
        {'D': 1.5, 'E': 1.5}, {'D': 0.9, 'E': 1.5}, {'D': 1.2, 'L': 1.2, 'E': 1.2}]),
    'eurocode': dict(source='en-1990', clause='6.4.3.2 (6.10), Table A1.2(B); 6.4.3.4 (6.12b)', required=[
        {'D': 1.35, 'L': 1.5}, {'D': 1.35, 'L': 1.5, 'W': 0.9}, {'D': 1.35, 'W': 1.5, 'L': 1.05}, {'D': 1.0, 'W': 1.5},
        {'D': 1.0, 'E': 1.0, 'L': 0.3}],
        alternative=dict(clause='6.4.3.2 (6.10a) and (6.10b), ξ = 0,85', required=[
            {'D': 1.35, 'L': 1.05}, {'D': 1.1475, 'L': 1.5}, {'D': 1.35, 'L': 1.05, 'W': 0.9}, {'D': 1.1475, 'L': 1.5, 'W': 0.9},
            {'D': 1.1475, 'W': 1.5, 'L': 1.05}, {'D': 1.0, 'W': 1.5}, {'D': 1.0, 'E': 1.0, 'L': 0.3}])),
    'uk': dict(source='bs-en-1990-na', clause='NA to BS EN 1990 Table NA.A1.2(B), expression 6.10; Table NA.A1.1 (ψ0 = 0,7 offices, 0,5 wind)', required=[
        {'D': 1.35, 'L': 1.5}, {'D': 1.35, 'L': 1.5, 'W': 0.75}, {'D': 1.35, 'W': 1.5, 'L': 1.05}, {'D': 1.0, 'W': 1.5}],
        alternative=dict(clause='expressions 6.10a and 6.10b with ξ = 0,925', required=[
            {'D': 1.35, 'L': 1.05}, {'D': 1.24875, 'L': 1.5}, {'D': 1.35, 'L': 1.05, 'W': 0.75}, {'D': 1.24875, 'L': 1.5, 'W': 0.75},
            {'D': 1.24875, 'W': 1.5, 'L': 1.05}, {'D': 1.0, 'W': 1.5}])),
    'cirsoc': dict(source='cirsoc-101-2025', clause='2.3.1 (combinaciones 1 a 7; L con 0,5 permitido en 3, 4 y 5); INPRES-CIRSOC 103 3.5.2 (Ev = Ca/2·γr·D = 0,145 D, opcional en este caso)', required=[
        {'D': 1.4}, {'D': 1.2, 'L': 1.6}, {'D': 1.2, 'W': 1.0, 'L': [1.0, 0.5]}, {'D': 0.9, 'W': 1.0},
        {'D': [1.2, 1.345], 'E': 1.0, 'L': [1.0, 0.5]}, {'D': [0.9, 0.755], 'E': 1.0}]),
    'colombia': dict(source='nsr-10-c', clause='C.9.2.1 (C.9-1 a C.9-7)', required=[
        {'D': 1.4}, {'D': 1.2, 'L': 1.6}, {'D': 1.2, 'W': [1.6, 1.3], 'L': [1.0, 0.5]}, {'D': 0.9, 'W': [1.6, 1.3]},
        {'D': 1.2, 'E': 1.0, 'L': [1.0, 0.5]}, {'D': 0.9, 'E': 1.0}]),
    'ecuador': dict(source='nec-se-cg', clause='3.4.3', required=[
        {'D': 1.4}, {'D': 1.2, 'L': 1.6}, {'D': 1.2, 'W': 1.0, 'L': [1.0, 0.5]}, {'D': 0.9, 'W': 1.0}, {'D': 1.2, 'E': 1.0, 'L': [1.0, 0.5]}, {'D': 0.9, 'E': 1.0}]),
    'bangladesh': dict(source='bnbc-2020-loads', clause='2.7.3.1; 2.5.13 (E = Eh ± Ev, Ev = 0,50·ah·D, ah = (2/3)·Z·S = 0,2147)', required=[
        {'D': 1.4}, {'D': 1.2, 'L': 1.6}, {'D': 1.2, 'W': 1.6, 'L': [1.0, 0.5]}, {'D': 0.9, 'W': 1.6},
        {'D': 1.2 + 0.5 * 2 / 3 * 0.28 * 1.15, 'E': 1.0, 'L': [1.0, 0.5]}, {'D': 0.9 - 0.5 * 2 / 3 * 0.28 * 1.15, 'E': 1.0}]),
    'pakistan': dict(source='bcp-2021', clause='ASCE 7-16 2.3.1, 2.3.6 (SDS = 0,8)', required=[
        {'D': 1.4}, {'D': 1.2, 'L': 1.6}, {'D': 1.2, 'W': 1.0, 'L': [1.0, 0.5]}, {'D': 0.9, 'W': 1.0}, {'D': 1.36, 'E': 1.0, 'L': [1.0, 0.5]}, {'D': 0.74, 'E': 1.0}]),
    'indonesia': dict(source='sni-1727-2020', clause='2.3.1, 2.3.6 (SDS = 0,7333)', required=[
        {'D': 1.4}, {'D': 1.2, 'L': 1.6}, {'D': 1.2, 'W': 1.0, 'L': [1.0, 0.5]}, {'D': 0.9, 'W': 1.0}, {'D': 1.2 + 0.2 * 2 / 3 * 1.1, 'E': 1.0, 'L': [1.0, 0.5]}, {'D': 0.9 - 0.2 * 2 / 3 * 1.1, 'E': 1.0}]),
    'brazil': dict(source='nbr-8681', clause='5.1.3, Tabelas 1, 4 e 6', required=[
        {'D': 1.4, 'L': 1.4, 'W': 0.84}, {'D': 1.4, 'W': 1.4, 'L': 0.98}, {'D': 1.0, 'W': 1.4}]),
    'mexico': dict(source='ntc-criterios-2023', clause='2.3, 3.4, Tabla 6.1.1 (oficinas: Wa/Wm = 0,72)', required=[
        {'D': 1.3, 'L': 1.5}, {'D': 1.1, 'L': 0.792, 'W': 1.1}, {'D': 0.9, 'W': 1.1}, {'D': 1.1, 'L': 0.792, 'E': 1.1}, {'D': 0.9, 'E': 1.1}]),
    'turkey': dict(source='ts-500-2000', clause='TS 500 6.2.6; TBDY 2018 4.4.4 (0,3·(2/3)·SDS·G with SDS = 1,2)', required=[
        {'D': 1.4, 'L': 1.6}, {'D': 1.0, 'L': 1.3, 'W': 1.3}, {'D': 0.9, 'W': 1.3}, {'D': 1.24, 'L': 1.0, 'E': 1.0}, {'D': 0.66, 'E': 1.0}]),
}


def live(family):
    return OFFICE_LIVE[family][0] if family in OFFICE_LIVE else None


def seismic_weight(family, occupancy_kpa):
    return DEAD_FLOORS + SELF_WEIGHT + SEISMIC[family]['live'] * occupancy_kpa * 3 * FLOOR_AREA


def admissible(combo):
    return {k: (v if isinstance(v, list) else [v]) for k, v in combo.items()}
