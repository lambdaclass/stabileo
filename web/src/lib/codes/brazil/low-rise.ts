import { lerp, slopeBeyond, tableAt, type LowRiseBuilding, type LowRiseCuts, type LowRiseWindResult, type RoofPlace } from '../families/low-rise-wind';
import { msg, round } from '../message';
import { BR_ADAPTER, WIND_DEFAULTS, type NbrWindInput } from './inputs';
import { S3, classOf, dynamicPressure, fundamentalPeriod, s2, wallCoefficients } from './nbr-wind';
import { NBR_6123 } from './refs';

type Row = readonly [number, ...number[]];
/** Tabela 7 by h/b: the windward slope, the leeward one, and along the ridge the first stretch and the next. */
const DUO: ReadonlyArray<{ hb: number; rows: readonly Row[] }> = [
  { hb: 0.5, rows: [[0, -0.8, -0.4, -0.8, -0.4], [5, -0.9, -0.4, -0.8, -0.4], [10, -1.2, -0.4, -0.8, -0.6], [15, -1.0, -0.4, -0.8, -0.6], [20, -0.4, -0.4, -0.7, -0.6], [30, 0, -0.4, -0.7, -0.6], [45, 0.3, -0.5, -0.7, -0.6], [60, 0.7, -0.6, -0.7, -0.6]] },
  { hb: 1.5, rows: [[0, -0.8, -0.6, -1.0, -0.6], [5, -0.9, -0.6, -0.9, -0.6], [10, -1.1, -0.6, -0.8, -0.6], [15, -1.0, -0.6, -0.8, -0.6], [20, -0.7, -0.5, -0.8, -0.6], [30, -0.2, -0.5, -0.8, -0.8], [45, 0.2, -0.5, -0.8, -0.8], [60, 0.6, -0.5, -0.8, -0.8]] },
  { hb: 6, rows: [[0, -0.8, -0.6, -0.9, -0.7], [5, -0.8, -0.6, -0.8, -0.8], [10, -0.8, -0.6, -0.8, -0.8], [15, -0.8, -0.6, -0.8, -0.8], [20, -0.8, -0.6, -0.8, -0.8], [30, -1.0, -0.5, -0.8, -0.7], [40, -0.2, -0.5, -0.8, -0.7], [50, 0.2, -0.5, -0.8, -0.7], [60, 0.5, -0.5, -0.8, -0.7]] },
];
/** Tabela 8, h/b below 2: wind on the high eave (its half, the other), on the low eave (its half, the other), and along (first b/2, next). */
const MONO: readonly Row[] = [
  [5, -1.0, -0.5, -1.0, -0.5, -1.0, -0.5], [10, -1.0, -0.5, -1.0, -0.4, -1.0, -0.5], [15, -0.9, -0.5, -1.0, -0.3, -1.0, -0.5],
  [20, -0.8, -0.5, -1.0, -0.2, -0.9, -0.5], [25, -0.7, -0.5, -0.9, -0.1, -0.8, -0.5], [30, -0.5, -0.5, -0.6, 0, -0.8, -0.5],
];
/** Tabela 6, the walls parallel to the wind: the first stretch and the next, by h/b and a/b, wind along the long side (α = 0°) and across it (α = 90°). */
const SIDE = [
  { hb: 0.5, along: [[-0.8, -0.5], [-0.8, -0.4]], across: [[-0.8, -0.4], [-0.9, -0.5]] },
  { hb: 1.5, along: [[-0.9, -0.5], [-0.9, -0.4]], across: [[-0.9, -0.5], [-0.9, -0.5]] },
  { hb: 6, along: [[-1.0, -0.6], [-1.0, -0.5]], across: [[-1.0, -0.6], [-1.0, -0.6]] },
] as const;
/** The far part of a side wall or of a roof the wind runs along, from a/b = 2 (Tabela 6 note 3, Tabela 7 note 3, Tabela 8 note 1). */
const FAR = -0.2;
/** 6.3.2.1: four faces equally permeable, and a dominant opening at its largest values. */
const INTERNAL = { enclosed: { positive: 0, negative: -0.3 }, partiallyEnclosed: { positive: 0.8, negative: -0.9 } } as const;
const DUO_LIMIT = 60, MONO_LIMIT = 30, MONO_MAX_HB = 2;
const MAX_PERIOD_S = 1;

const between = <T extends { hb: number }>(rows: readonly T[], hb: number): T => rows.find((r) => hb <= r.hb + 1e-9) ?? rows.at(-1)!;

function sideWall(h: number, b: LowRiseBuilding): { at: (x: number) => number; cuts: number[] } {
  const long = Math.max(b.alongM, b.acrossM), short = Math.min(b.alongM, b.acrossM);
  const row = between(SIDE, h / Math.max(short, 1e-9)), ab = long / Math.max(short, 1e-9);
  const t = Math.min(1, Math.max(0, (ab - 1.5) / 0.5));
  const mix = (pair: readonly (readonly [number, number])[], k: 0 | 1) => lerp(t, 0, 1, pair[0]![k], pair[1]![k]);
  if (b.alongM >= b.acrossM) {
    const first = Math.min(Math.max(short / 3, long / 4), 2 * h);
    const next = mix(row.along, 1), far = lerp(Math.min(Math.max(ab, 1), 2), 1, 2, next, FAR);
    return { at: (x) => (x < first ? mix(row.along, 0) : x < long / 2 ? next : far), cuts: [first, Math.max(first, long / 2)] };
  }
  const first = Math.min(2 * h, short / 2);
  return { at: (x) => (x < first ? mix(row.across, 0) : mix(row.across, 1)), cuts: [first] };
}

function roofOf(h: number, b: LowRiseBuilding): { at: (p: RoofPlace) => number; cuts: LowRiseCuts } {
  const width = b.wind === 'across' ? b.alongM : b.acrossM, length = b.wind === 'across' ? b.acrossM : b.alongM;
  const ab = length / Math.max(width, 1e-9);
  const farOf = (next: number) => lerp(Math.min(Math.max(ab, 1), 2), 1, 2, next, FAR);
  if (b.roof === 'mono') {
    const v = tableAt(MONO, b.slopeDeg);
    if (b.wind === 'across') return { at: (p) => (p.fromEdge < b.alongM / 2 ? v[b.ontoHighWall ? 0 : 2]! : v[b.ontoHighWall ? 1 : 3]!), cuts: { fromEdge: [b.alongM / 2] } };
    const first = width / 2, second = Math.max(length / 2, first);
    return { at: (p) => (p.fromEdge < first ? v[4]! : p.fromEdge < second ? v[5]! : farOf(v[5]!)), cuts: { fromEdge: [first, second] } };
  }
  const v = tableAt(between(DUO, h / Math.max(Math.min(width, length), 1e-9)).rows, b.slopeDeg);
  if (b.wind === 'across') return { at: (p) => (p.slope === 'leeward' ? v[1]! : v[0]!), cuts: {} };
  const first = Math.min(Math.max(width / 3, length / 4), 2 * h), second = Math.max(first, length / 2);
  return { at: (p) => (p.fromEdge < first ? v[2]! : p.fromEdge < second ? v[3]! : farOf(v[3]!)), cuts: { fromEdge: [first, second] } };
}

export function nbrLowRise(b: LowRiseBuilding, codeInputs: Readonly<Record<string, unknown>>): LowRiseWindResult {
  const wi = (codeInputs[BR_ADAPTER.wind] ?? {}) as NbrWindInput;
  const v0 = wi.v0 ?? WIND_DEFAULTS.v0, s1 = wi.s1 ?? WIND_DEFAULTS.s1;
  if (!(v0 > 0)) return { blocked: [msg('loads.nbr.wind.blocked.v0')] };
  if (!(s1 > 0)) return { blocked: [msg('loads.nbr.wind.blocked.s1')] };
  const limit = b.roof === 'mono' ? MONO_LIMIT : DUO_LIMIT;
  if (slopeBeyond(b.slopeDeg, limit)) return { blocked: [msg('ai.site.windSlope', { slope: round(b.slopeDeg, 1), limit })] };
  const h = b.eaveM, short = Math.min(b.alongM, b.acrossM);
  if (b.roof === 'mono' && h / Math.max(short, 1e-9) >= MONO_MAX_HB) return { blocked: [msg('ai.site.windMonoTall', { ratio: round(h / short, 2), limit: MONO_MAX_HB })] };
  const structure = msg('loads.nbr.wind.structure.steelWelded'), t1 = fundamentalPeriod('steelWelded', b.ridgeM);
  if (t1 > MAX_PERIOD_S) return { blocked: [msg('loads.nbr.wind.blocked.dynamic', { structure, h: round(b.ridgeM, 2), t: round(t1, 2) })] };
  const category = wi.category ?? WIND_DEFAULTS.category, group = wi.group ?? WIND_DEFAULTS.group;
  const cls = classOf(Math.max(b.acrossM, b.ridgeM));
  const q = (z: number) => dynamicPressure(v0 * s1 * S3[group] * s2(category, cls, Math.max(z, 0)));
  const top = q(b.ridgeM), wall = wallCoefficients(h, b.acrossM, b.alongM), side = sideWall(h, b), roof = roofOf(h, b), inside = INTERNAL[b.enclosure];
  const make = (nameKey: string, ci: number) => ({
    nameKey, nameParams: { cpi: ci === 0 ? '0' : `${ci > 0 ? '+' : '−'}${Math.abs(ci)}` },
    windward: (z: number) => wall.windward * q(z) - ci * top, leeward: () => (wall.leeward - ci) * top,
    side: (x: number) => (side.at(x) - ci) * top, roof: (p: RoofPlace) => (roof.at(p) - ci) * top,
  });
  return {
    cases: [make('autoLoad.windRoofUplift', inside.positive), make('autoLoad.windRoofDown', inside.negative)],
    cuts: { side: side.cuts, ...roof.cuts }, q: top, heightM: b.ridgeM,
    derivation: [msg('loads.nbr.wind.derivation.speed', { v0: round(v0, 2), s1: round(s1, 3), group, s3: S3[group], category }), msg('ai.site.windTop', { q: round(top, 3), h: round(b.ridgeM, 2) })],
    assumptions: [
      ...(wi.v0 === undefined ? [msg('loads.nbr.wind.assumption.v0', { v0 })] : []), ...(wi.category === undefined ? [msg('loads.nbr.wind.assumption.category', { category })] : []),
      ...(wall.outside ? [msg('ai.site.windOutsideWalls')] : []),
    ],
    notCovered: [msg('loads.nbr.wind.note.eccentricity')],
    refs: [
      NBR_6123('Tabela 1', 'parâmetros meteorológicos'), NBR_6123('Tabela 4', 'fator estatístico S3'), NBR_6123('Tabela 6', 'coeficientes de forma de paredes'),
      NBR_6123(b.roof === 'mono' ? 'Tabela 8' : 'Tabela 7', 'coeficientes de forma de telhados'), NBR_6123('6.3.2', 'pressões internas'),
    ],
  };
}
