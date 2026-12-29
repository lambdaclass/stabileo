/** Slabs on a composite steel deck by NBR 8800:2024 Annex N: the deck as formwork, then the simply supported composite slab per metre of width. */
import { statusOfRatio, type CheckInput, type CheckRow } from '../../../../design-contract';
import { concreteModulus } from '../../../../data/non-metal-grades';
import type { DeckProfile, FloorLoads } from '../../../design/slabs/precast-floors';
import { E_STEEL, etaC, GAMMA_C } from './composite-column';
import { LONG_TERM_RATIO } from './composite-service';
import { GAMMA_A1 } from './section';

const CONCRETE = 25, WORK = 1, WORK_LINE = 2.2, GAMMA_BOND = 1.25, LASTING_LIVE = 0.6;
const BUILD = { permanent: 1.25, variable: 1.3 }, FINAL = { permanent: 1.35, variable: 1.5 };

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const inp = (symbol: string, value: number, unit?: string): CheckInput => ({ symbol, value: r3(value), ...(unit ? { unit } : {}) });
const base = (key: string, title: string, clause: string, formula: string) => ({ code: 'nbr-8800', edition: '2024', clause, title, titleKey: `check.deck.${key}`, formula });
const row = (key: string, title: string, clause: string, formula: string, demand: number, capacity: number, unit: string, inputs: CheckInput[], derivation: string[] = []): CheckRow => {
  const ratio = capacity > 0 ? demand / capacity : Infinity;
  return { ...base(key, title, clause, formula), inputs, demand: r3(demand), capacity: r3(capacity), unit, ratio: r3(ratio), status: statusOfRatio(ratio), ...(derivation.length ? { derivation } : {}) };
};
const open = (key: string, title: string, clause: string, formula: string): CheckRow => ({ ...base(key, title, clause, formula), inputs: [], ratio: null, status: 'notVerified' });

/** MRd of N.3.1.1.2 with the plastic axis above the deck, kN·m/m; null when it falls inside the deck. */
export function deckSlabMoment(d: DeckProfile, h: number, fck: number): { Mrd: number; a: number; dF: number } | null {
  const Npa = d.as * d.fy * 1e3 / GAMMA_A1, dF = h - d.ycg, a = Npa / (0.85 * etaC(fck) * fck * 1e3 / GAMMA_C);
  return a <= h - d.hr ? { Mrd: Npa * (dF - a / 2), a, dF } : null;
}

/** Vℓ,Rd of N.3.1.2.1 for a uniform load, kN/m; m and k in MPa. */
export const bondStrength = (d: DeckProfile, bond: { m: number; k: number }, dF: number, span: number): number =>
  1e3 * dF * (bond.m * d.as / (span / 4) + bond.k) / GAMMA_BOND;

/** Vv,Rd of N.3.1.3 without bars and leaving the deck's own share out, kN/m. */
export function ribShear(d: DeckProfile, dF: number, fck: number): number {
  const av = d.ribWidth * dF / d.ribSpacing, fctd = 0.21 * fck ** (2 / 3) / GAMMA_C;
  return 1e3 * av * Math.min(0.25 * fctd * 1.2, 0.285 * Math.sqrt(fck));
}

/** The cracked homogenised inertia per metre, in m⁴/m of steel. */
export function crackedInertia(d: DeckProfile, dF: number, n: number): number {
  const x = n * d.as * (Math.sqrt(1 + 2 * dF / (n * d.as)) - 1);
  return x ** 3 / (3 * n) + d.as * (dF - x) ** 2 + (d.i ?? 0);
}

export function nbrDeckSlabRows(d: DeckProfile, h: number, fck: number, span: number, loads: FloorLoads): CheckRow[] {
  const tc = h - d.hr, wet = (tc + d.hr * d.ribWidth / d.ribSpacing) * CONCRETE, sag = d.i ? 5 * span ** 4 / (384 * E_STEEL * 1e3 * d.i) : null;
  const first = sag === null ? 0 : sag * (wet + d.weight), pond = first > span / 250 ? CONCRETE * 0.7 * first : 0, poured = wet + pond;
  const rows: CheckRow[] = [row('cover', 'Concrete above the deck', 'N.5-a', 'tc ≥ 50 mm', 50, tc * 1e3, 'mm', [])];

  const carried = BUILD.permanent * d.weight + BUILD.variable * poured, work = Math.max(WORK * span ** 2 / 8, WORK_LINE * span / 4);
  rows.push(row('construction', 'Deck as formwork', 'N.2.1, N.4.1', 'MSd ≤ MRd (NBR 14762)', carried * span ** 2 / 8 + BUILD.variable * work, d.phiMnDeck, 'kN·m/m',
    [inp('g', wet + d.weight, 'kN/m²'), inp('LF', span, 'm')], ['1,25·gF + 1,30·(gc + q); q: 1,0 kN/m², 2,2 kN/m', ...(pond ? [`N.4.1.4: +${pond.toFixed(2)} kN/m²`] : [])]));
  rows.push(sag === null ? open('formDeflection', 'Deflection of the deck as formwork', 'N.2.2', 'δ ≤ min(LF/180; 20 mm)')
    : row('formDeflection', 'Deflection of the deck as formwork', 'N.2.2', 'δ ≤ min(LF/180; 20 mm)', 1e3 * sag * (poured + d.weight), Math.min(span / 0.18, 20), 'mm', [inp('IF', d.i! * 1e8, 'cm⁴/m')]));

  const w = FINAL.permanent * (wet + d.weight + loads.superDead) + FINAL.variable * loads.live, V = w * span / 2, m = deckSlabMoment(d, h, fck), dF = h - d.ycg;
  rows.push(m ? row('flexure', 'Composite flexure', 'N.3.1.1.2', 'MSd ≤ Npa·(dF − 0,5·a)', w * span ** 2 / 8, m.Mrd, 'kN·m/m', [inp('AF,ef', d.as * 1e4, 'cm²/m'), inp('dF', dF * 1e3, 'mm'), inp('a', m.a * 1e3, 'mm')], ['1,35·g + 1,50·q'])
    : open('flexure', 'Composite flexure', 'N.3.1.1.2', 'a > tc'));
  rows.push(d.bond ? row('bond', 'Shear bond', 'N.3.1.2.1', 'VSd ≤ b·dF·[m·AF,ef/(b·Ls) + k]/γsl', V, bondStrength(d, d.bond, dF, span), 'kN/m', [inp('m', d.bond.m, 'MPa'), inp('k', d.bond.k, 'MPa'), inp('Ls', span / 4, 'm'), inp('γsl', GAMMA_BOND)])
    : open('bond', 'Shear bond', 'N.3.1.2.1', 'm, k'));
  rows.push(row('shear', 'Shear in the ribs', 'N.3.1.3', 'VSd ≤ Vv,c,Rd ≤ Vmax', V, ribShear(d, dF, fck), 'kN/m', [inp('Av', d.ribWidth * dF / d.ribSpacing * 1e4, 'cm²/m')]));

  const n = E_STEEL / concreteModulus('BR', fck), long = crackedInertia(d, dF, LONG_TERM_RATIO * n), short = crackedInertia(d, dF, n);
  const delta = 5 * loads.live * span ** 4 / (384 * E_STEEL * 1e3) * (LASTING_LIVE / long + (1 - LASTING_LIVE) / short);
  rows.push(row('deflection', 'Live load deflection', 'N.3.2.2', 'δq ≤ LF/350', delta * 1e3, span / 0.35, 'mm', [inp('αE', n), inp('Icr', short * 1e8, 'cm⁴/m')]));
  rows.push(d.mesh === undefined ? open('mesh', 'Shrinkage mesh above the deck', 'N.3.2.1.2', 'As ≥ 0,1 %·tc')
    : row('mesh', 'Shrinkage mesh above the deck', 'N.3.2.1.2', 'As ≥ 0,1 %·tc', 0.001 * tc * 1e4, d.mesh * 1e4, 'cm²/m', []));
  return rows;
}
