import type { BeamDemand, SectionEnv } from '../../rc-sheets/beam-row';
import type { ColumnDemand } from '../../rc-sheets/column-row';
import type { SlabDemand } from '../../rc-sheets/slab-row';
import { beamDemands } from '../../rc-sheets/demands';
import { rulesFor } from '../../rc-sheets/codes';
import { makeFmt } from '../../rc-sheets/format';
import type { BeamAdopted, ColumnAdopted, SheetCode } from '../../rc-sheets/types';
import { runInpres103 } from './inpres103';
import { verdictOf, type BankCase, type Observed } from '../compare';

const fmt = makeFmt('.');
const leading = (text: unknown): number | null => {
  const n = typeof text === 'string' ? Number.parseFloat(text) : typeof text === 'number' ? text : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const passes = (ok: unknown): string | null => (ok === true ? 'ok' : ok === false ? 'fail' : null);

interface Bars { count: number; dia_mm: number }
interface BeamInputs { b_mm: number; h_mm: number; bottom?: Bars[]; top?: Bars[]; stirrup: { dia_mm: number; legs?: number; spacing_mm?: number }; clear_cover_mm: number; fck_MPa: number; fyk_MPa: number; span_m: number }
interface ColumnInputs { b_mm: number; h_mm: number; corner_dia_mm: number; face_x: Bars; face_y: Bars; tie: { dia_mm: number; spacing_mm: number }; clear_cover_mm: number; fck_MPa: number; fyk_MPa: number; clear_height_m: number }
interface SlabInputs { h_mm: number; clear_cover_mm: number; mesh: { dia_mm: number; spacing_mm: number }; fck_MPa: number; fyk_MPa: number; lx_m: number; ly_m: number }

const beamContextOf = (i: BeamInputs) => ({ mat: { fc: i.fck_MPa, fy: i.fyk_MPa }, cover: i.clear_cover_mm / 1000, stirrupDia: i.stirrup.dia_mm, tieDia: i.stirrup.dia_mm, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const });
const adoptedOf = (i: BeamInputs): BeamAdopted | undefined => (i.bottom && i.top ? {
  bottom: i.bottom.map((b) => ({ count: b.count, dia: b.dia_mm })), top: i.top.map((b) => ({ count: b.count, dia: b.dia_mm })),
  stirrups: { dia: i.stirrup.dia_mm, legs: i.stirrup.legs ?? 2, spacing: (i.stirrup.spacing_mm ?? 150) / 1000 },
} : undefined);

function beam(code: SheetCode, c: BankCase): Observed {
  const i = c.inputs as unknown as BeamInputs;
  const pos = c.load.M_pos_kNm ?? 0, neg = c.load.M_neg_kNm ?? 0, vu = c.load.V_kN ?? 0, nu = c.load.N_kN ?? 0, L = i.span_m;
  const sec = (at: number, p: number, n: number): SectionEnv => ({ x: at, pos: { value: p }, neg: { value: n }, nPos: nu, nNeg: nu });
  const combos = [{ combo: 'U', mStart: -neg, mSpan: pos, mEnd: -neg, mPos: pos, mNeg: neg, xPos: L / 2, xNeg: 0, nStart: nu, nSpan: nu, nEnd: nu, v: vu, nV: nu, t: 0 }];
  const demand = { key: 'beam:1:0', name: 'V1', length: L, b: i.b_mm / 1000, h: i.h_mm / 1000, start: sec(0, 0, neg), span: sec(L / 2, pos, 0), end: sec(L, 0, neg), negAny: { value: neg }, nNegAny: nu, vu: { value: vu }, nAtV: nu, tu: { value: 0 }, combos } as BeamDemand;
  const ctx = beamContextOf(i), adopted = adoptedOf(i);
  const r = rulesFor(code).beamRow(demand, ctx as never, adopted as never, fmt) as unknown as {
    status: string; isAdopted?: boolean;
    flexure?: Array<{ section: string; sign: string; phiMn: number; d: number; ok: boolean }>;
    verifications?: Array<{ label: string; ok?: boolean; capacity?: string }>;
  };
  const span = r.flexure?.find((f) => f.section === 'span' && f.sign === 'pos');
  const shear = r.verifications?.find((v) => v.label === 'rcSheets.v.shear');
  const flex = r.verifications?.find((v) => v.label === 'rcSheets.v.flexPos.span');
  return {
    'flexure.capacity': span?.phiMn ?? null, 'flexure.depth': span ? span.d * 1000 : null,
    'flexure.verdict': passes(flex?.ok ?? span?.ok),
    'shear.capacity': leading(shear?.capacity), 'shear.verdict': passes(shear?.ok),
    'member.verdict': verdictOf('concreteRow', r.status),
    'member.adopted': adopted ? String(r.isAdopted ?? null) : 'proposed',
  };
}

function twistedBeam(code: SheetCode, c: BankCase): Observed {
  const i = c.inputs as unknown as BeamInputs, L = i.span_m, w = c.load.w_kN_m ?? 0, pull = -(c.load.N_kN ?? 0), torsion = (c.load.T_kNm ?? 0) + (c.load.rounding_kNm ?? 0);
  const ef = { elementId: 1, length: L, nStart: pull, nEnd: pull, vyStart: w * L / 2, vyEnd: -w * L / 2, vzStart: 0, vzEnd: 0, mxStart: torsion, mxEnd: torsion, myStart: 0, myEnd: 0, mzStart: 0, mzEnd: 0, hingeStart: false, hingeEnd: false,
    qYI: -w, qYJ: -w, distributedLoadsY: [{ qI: -w, qJ: -w, a: 0, b: L }], pointLoadsY: [], qZI: 0, qZJ: 0, distributedLoadsZ: [], pointLoadsZ: [] };
  const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 3 }], [2, { id: 2, x: L, y: 0, z: 3 }]]);
  const demand = beamDemands({
    nodes, elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1 }]]), sections: new Map([[1, { id: 1, b: i.b_mm / 1000, h: i.h_mm / 1000 }]]), supportNodes: new Set([1, 2]), shells: { nodes },
    groups: [{ id: 1, name: 'V1', kind: 'beam', elements: [1], quads: [], plates: [] }], sets: [{ name: 'U', result: { elementForces: [ef] } }],
  } as never)[0]!;
  const r = rulesFor(code).beamRow(demand, beamContextOf(i) as never, adoptedOf(i) as never, fmt) as unknown as { req: { al: number }; verifications: Array<{ label: string; ok: boolean }> };
  const neglected = r.verifications.some((v) => v.label === 'rcSheets.v.torsionNeglect'), asked = r.verifications.some((v) => v.label === 'rcSheets.v.al');
  return { 'torsion.neglect-verdict': neglected === asked ? null : passes(neglected), 'torsion.longitudinal': r.req.al * 100 };
}

function column(code: SheetCode, c: BankCase): Observed {
  const i = c.inputs as unknown as ColumnInputs;
  const pu = c.load.N_kN ?? 0, mx = c.load.Mx_kNm ?? 0, my = c.load.My_kNm ?? 0;
  const demand = { key: 'column:1:0', name: 'C1', b: i.b_mm / 1000, h: i.h_mm / 1000, length: i.clear_height_m + 0.5, lu: i.clear_height_m, psiTop: 1, psiBot: 1, cases: [{ combo: 'U', pu, puMin: pu, puD: 0.6 * pu, mxTop: mx, mxBot: -mx, myTop: my, myBot: -my, vx: 0, vy: 0 }] } as ColumnDemand;
  const ctx = { mat: { fc: i.fck_MPa, fy: i.fyk_MPa }, cover: i.clear_cover_mm / 1000, stirrupDia: i.tie.dia_mm, tieDia: i.tie.dia_mm, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
  const adopted: ColumnAdopted = { corner: i.corner_dia_mm, nx: i.face_x.count, dx: i.face_x.dia_mm, ny: i.face_y.count, dy: i.face_y.dia_mm, tieDia: i.tie.dia_mm, tieSpacing: i.tie.spacing_mm / 1000 };
  const r = rulesFor(code).columnRow(demand, ctx as never, adopted as never, fmt) as unknown as { status: string; checks?: { ratio: number; ok: boolean } };
  const ratio = r.checks?.ratio;
  return {
    'pm.moment-capacity': typeof ratio === 'number' && ratio > 0 ? mx / ratio : null,
    'pm.biaxial-capacity': typeof ratio === 'number' && ratio > 0 ? Math.hypot(mx, my) / ratio : null,
    'pm.ratio': ratio ?? null,
    'pm.verdict': typeof ratio === 'number' && Number.isFinite(ratio) ? (ratio <= 1 ? 'ok' : 'fail') : r.checks?.ok === false ? 'fail' : null,
    'pm.detailing': passes(r.checks?.ok),
    'member.verdict': verdictOf('concreteRow', r.status),
  };
}

function slab(code: SheetCode, c: BankCase): Observed {
  const i = c.inputs as unknown as SlabInputs;
  const m = c.load.M_kNm_m ?? 0;
  const demand = { key: 'slab:1', name: 'L1', lx: i.lx_m, ly: i.ly_m, h: i.h_mm / 1000, m: { bottomX: { value: m }, bottomY: { value: m / 2 }, topX: { value: m / 2 }, topY: { value: m / 2 } } } as SlabDemand;
  const g = { dia: i.mesh.dia_mm, spacing: i.mesh.spacing_mm / 1000 };
  const r = rulesFor(code).slabRow(demand, { mat: { fc: i.fck_MPa, fy: i.fyk_MPa }, cover: i.clear_cover_mm / 1000, diameters: [8, 10, 12, 16, 20] } as never, { bottomX: g, bottomY: g, topX: g, topY: g } as never, fmt) as unknown as {
    status: string; verifications?: Array<{ label: string; ok?: boolean; capacity?: string }>; faces?: Record<string, { ok?: boolean } | undefined>;
  };
  const v = r.verifications?.find((x) => x.label.endsWith('slab.bottomX'));
  return {
    'slab.capacity': leading(v?.capacity), 'slab.verdict': passes(v?.ok), 'slab.face-verdict': passes(r.faces?.bottomX?.ok),
    'member.verdict': verdictOf('concreteRow', r.status),
  };
}

export function runConcrete(code: string, c: BankCase): Observed | { error: string } {
  try {
    if (c.group === 'seismic.provisions') return runInpres103(c);
    if (c.group === 'beam.torsion') return twistedBeam(code as SheetCode, c);
    if (c.group.startsWith('column')) return column(code as SheetCode, c);
    if (c.group.startsWith('slab')) return slab(code as SheetCode, c);
    return beam(code as SheetCode, c);
  } catch (err) {
    return { error: (err as Error).message };
  }
}
