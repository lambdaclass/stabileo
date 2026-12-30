import type { BeamContext, BeamRow } from '../../../../lib/rc-sheets/beam-row';
import type { MemberRules } from '../../../../lib/rc-sheets/codes/members';
import { makeFmt } from '../../../../lib/rc-sheets/format';
import { sideBarsPlaced } from '../../../../lib/rc-sheets/side-bars';
import type { BarGroup, BeamAdopted, Stirrups } from '../../../../lib/rc-sheets/types';
import { DEFAULT_MIN_TIE_SPACING } from '../../../../lib/rc-sheets/types';
import { gather, headline, type Check } from './checks';
import { RC, type RcCode } from './codes';
import { barMass, tieMass, type Bill } from './cost';
import { beamDemand, sectionDemand, type Loads, type Responses } from './forces';

const fmt = makeFmt('.');

export type Materials = { fc: number; fy: number; cover: number };

/** Bars the reader chose; the design keeps choosing what is left out. */
export type ChosenBars = { bottom?: BarGroup; top?: BarGroup; stirrups?: Pick<Stirrups, 'dia' | 'spacing'> };

export type BeamDesign = {
  b: number; h: number; row: BeamRow; bars: BeamAdopted; checks: Check[]; ok: boolean;
  worst: Check;
  /** The bars along each side that the code asks for at this depth. */
  sides: { perSide: number; dia: number } | null;
  /** Whether the bars the code asks for hold, when the reader chose others. */
  usual: boolean;
  /** Design moments the section resists with tension below and above, kN·m, where a load asks for them. */
  capacity: { sagging: number; hogging: number };
};

export const beamContext = (code: RcCode, m: Materials): BeamContext => ({
  mat: { fc: m.fc, fy: m.fy }, cover: m.cover, stirrupDia: RC[code].ties.find((t) => t >= 8) ?? 8, torsion: 'equilibrium',
  diameters: RC[code].bars.filter((d) => d >= 10 && d <= 25), tieDiameters: RC[code].ties,
});

function withChosen(proposed: BeamAdopted, chosen: ChosenBars): BeamAdopted {
  return {
    bottom: chosen.bottom ? [chosen.bottom] : proposed.bottom, top: chosen.top ? [chosen.top] : proposed.top,
    stirrups: chosen.stirrups ? { ...proposed.stirrups, ...chosen.stirrups } : proposed.stirrups,
    ...(proposed.torsionLong ? { torsionLong: proposed.torsionLong } : {}),
  };
}

const picks = (c: ChosenBars) => !!(c.bottom || c.top || c.stirrups);

function summary(row: BeamRow, spans: boolean): Pick<BeamDesign, 'checks' | 'ok' | 'capacity'> {
  const active = row.flexure.filter((f) => f.mu > 1e-6);
  const checks = gather(row.verifications, [
    ...active.map((f): Check => ({ topic: 'bending', ratio: f.phiMn > 0 ? f.mu / f.phiMn : Infinity, ok: f.phiMn >= f.mu - 1e-6 })),
    ...active.filter((f) => !f.ductile).map((): Check => ({ topic: 'brittle', ratio: Infinity, ok: false })),
    { topic: 'stirrups', ratio: 0, ok: row.adopted.stirrups.spacing >= DEFAULT_MIN_TIE_SPACING - 1e-9 },
  ]).filter((c) => spans || (c.topic !== 'sag' && c.topic !== 'cracks'));
  const least = (sign: 'pos' | 'neg') => active.filter((f) => f.sign === sign).reduce((v, f) => Math.min(v, f.phiMn), Infinity);
  return { checks, ok: checks.every((c) => c.ok), capacity: { sagging: least('pos'), hogging: least('neg') } };
}

function read(design: MemberRules['beamRow'], demand: Parameters<MemberRules['beamRow']>[0], context: BeamContext, chosen: ChosenBars, spans: boolean): BeamDesign {
  const auto = design(demand, context, undefined, fmt);
  const row = picks(chosen) ? design(demand, context, withChosen(auto.proposed, chosen), fmt) : auto;
  const own = summary(row, spans);
  return {
    b: demand.b, h: demand.h, row, bars: row.adopted, ...own, worst: headline(own.checks), sides: ((s) => (s.perSide ? { perSide: s.perSide, dia: s.dia } : null))(sideBarsPlaced(row.adopted)),
    usual: row === auto ? own.ok : summary(auto, spans).ok,
  };
}

export const designSpan = (rules: MemberRules, code: RcCode, r: Responses, b: number, h: number, loads: Loads, m: Materials, chosen: ChosenBars = {}): BeamDesign =>
  read(rules.beamRow, beamDemand(r, b, h, loads, RC[code].factors), beamContext(code, m), chosen, true);

export const designSection = (rules: MemberRules, code: RcCode, b: number, h: number, moment: number, shear: number, m: Materials, chosen: ChosenBars = {}): BeamDesign =>
  read(rules.sectionRow, sectionDemand(b, h, moment, shear), beamContext(code, m), chosen, false);

/** How far the top bars reach from each held end, m: past where the largest hogging moment ends, by the depth or twelve diameters; the whole of a cantilever. */
export function topReach(d: BeamDesign, r: Responses): { start: number; end: number } {
  if (r.ends === 'cantilever') return { start: r.length, end: 0 };
  const env = d.row.demand.env ?? [], dia = Math.max(0, ...d.bars.top.map((g) => g.dia));
  const past = Math.max(d.h, 12 * dia / 1000), hogs = (k: number) => env[k]!.neg > 1e-6;
  let first = 0, last = env.length - 1;
  while (first < env.length && hogs(first)) first++;
  while (last >= 0 && hogs(last)) last--;
  const start = first > 0 ? Math.min(r.length, env[Math.min(first, env.length - 1)]!.x + past) : 0;
  const end = last < env.length - 1 ? Math.min(r.length, r.length - env[Math.max(last, 0)]!.x + past) : 0;
  return { start, end };
}

/** The concrete, forms and bars of the span: the bottom bars and two of the top ones run the whole length, the rest of the top only where it hogs. */
export function beamBill(d: BeamDesign, r: Responses, cover: number): Bill {
  const reach = topReach(d, r);
  return bill(d, r.length, Math.min(r.length, reach.start + reach.end), cover);
}

/** The bill of a metre of beam with the bars of one section. */
export const sectionBill = (d: BeamDesign, cover: number): Bill => bill(d, 1, 1, cover);

function bill(d: BeamDesign, L: number, over: number, cover: number): Bill {
  const { bottom, top, stirrups } = d.bars, sides = d.sides ? 2 * d.sides.perSide * barMass(d.sides.dia, L) : 0;
  const run = bottom.reduce((s, g) => s + g.count * barMass(g.dia, L), 0);
  const above = top.reduce((s, g, k) => { const through = k === 0 ? Math.min(2, g.count) : 0; return s + through * barMass(g.dia, L) + (g.count - through) * barMass(g.dia, over); }, 0);
  const ties = stirrups.spacing > 0 ? (L / stirrups.spacing) * tieMass(d.b, d.h, cover, stirrups.dia, { along: Math.max(0, stirrups.legs - 2), across: 0 }) : 0;
  return { concrete: d.b * d.h * L, formwork: (d.b + 2 * d.h) * L, steel: run + above + sides + ties };
}
