import { momentOn, type AxialMoment, type MemberRules } from '../../../../lib/rc-sheets/codes/members';
import { columnBars, type ColumnContext, type ColumnDemand, type ColumnRow } from '../../../../lib/rc-sheets/column-row';
import { barArea } from '../../../../lib/rc-sheets/bars';
import { makeFmt } from '../../../../lib/rc-sheets/format';
import type { ColumnAdopted } from '../../../../lib/rc-sheets/types';
import type { Materials } from './beam-design';
import { gather, headline, type Check } from './checks';
import { RC, type RcCode } from './codes';
import { barMass, tieMass, type Bill } from './cost';

const fmt = makeFmt('.');

/** Design forces, kN and kN·m, with the moment bending the depth `h`, and the free height, m. */
export type ColumnForces = { n: number; m: number; height: number };
/** Bars of one diameter: `nx` between the corners on each face along b, `ny` on each along h. */
export type ColumnBars = { dia: number; nx: number; ny: number };

export type ColumnDesign = {
  b: number; h: number; row: ColumnRow; bars: ColumnAdopted; checks: Check[]; ok: boolean; worst: Check;
  curve: AxialMoment[];
  /** The moment the section resists at the design axial force, and the one it has to, slenderness and least eccentricity included; null past the ends of the curve. */
  capacity: number | null; needed: number | null;
  /** Largest compression of the curve, kN. */
  crush: number;
  area: number; ratio: number;
  /** Whether the bars the code asks for hold, when the reader chose others. */
  usual: boolean;
};

export const columnContext = (code: RcCode, m: Materials): ColumnContext => ({
  mat: { fc: m.fc, fy: m.fy }, cover: m.cover, tieDia: RC[code].ties.find((t) => t >= 8) ?? 8,
  diameters: RC[code].bars.filter((d) => d >= 12), tieDiameters: RC[code].ties,
});

/** Held against sway, with the same moment at both ends and usual beams there. */
export const columnDemand = (b: number, h: number, f: ColumnForces): ColumnDemand => ({
  key: 'column', name: '', b, h, length: f.height, lu: f.height, psiTop: 1, psiBot: 1,
  cases: [{ combo: 'd', pu: f.n, puD: 0.6 * f.n, mxTop: f.m, mxBot: f.m, myTop: 0, myBot: 0, vx: 0, vy: 0 }],
});

function placed(auto: ColumnAdopted, pick: ColumnBars): ColumnAdopted {
  const { inner: _, ...rest } = auto;
  return { ...rest, corner: pick.dia, nx: pick.nx, dx: pick.dia, ny: pick.ny, dy: pick.dia };
}

const checksOf = (row: ColumnRow): Check[] => gather(row.verifications, [{ topic: 'bending', ratio: row.checks.ratio, ok: row.checks.ratio <= 1 + 1e-6 }]).filter((c) => c.topic !== 'shear');

export function designColumn(rules: MemberRules, code: RcCode, b: number, h: number, f: ColumnForces, m: Materials, pick?: ColumnBars): ColumnDesign {
  const demand = columnDemand(b, h, f), context = columnContext(code, m);
  const auto = rules.columnRow(demand, context, undefined, fmt);
  const row = pick ? rules.columnRow(demand, context, placed(auto.proposed, pick), fmt) : auto;
  const bars = row.adopted, steel = columnBars({ b, h }, bars, context);
  const curve = rules.interaction({ b, h }, steel, context.mat);
  const capacity = momentOn(curve, f.n), ratio = row.checks.ratio;
  const checks = checksOf(row), ok = checks.every((c) => c.ok);
  const crush = curve[curve.length - 1]?.n ?? 0;
  return {
    b, h, row, bars, checks, ok, worst: headline(checks), curve, capacity,
    needed: capacity === null || !Number.isFinite(ratio) ? null : ratio * capacity, crush,
    area: steel.reduce((s, bar) => s + bar.area, 0) * 1e4, ratio,
    usual: row === auto ? ok : checksOf(auto).every((c) => c.ok),
  };
}

export const barCount = (a: ColumnAdopted) => 4 + 2 * (a.nx + a.ny) + (a.inner ? 2 * Math.max(1, a.inner.rows ?? 1) * (a.inner.nx + a.inner.ny) : 0);

export function columnBill(d: ColumnDesign, height: number, cover: number): Bill {
  const { tieDia, tieSpacing } = d.bars, cross = d.row.checks.crossties;
  const long = (d.area / barArea(16)) * barMass(16, height);
  const ties = tieSpacing > 0 ? (height / tieSpacing) * tieMass(d.b, d.h, cover, tieDia, { along: cross.x, across: cross.y }) : 0;
  return { concrete: d.b * d.h * height, formwork: 2 * (d.b + d.h) * height, steel: long + ties };
}
