import type { BeamDemand, SectionEnv } from '../../rc-sheets/beam-row';
import type { ColumnDemand } from '../../rc-sheets/column-row';
import type { SlabDemand } from '../../rc-sheets/slab-row';
import { rulesFor } from '../../rc-sheets/codes';
import { beamDemands, punchingDemands } from '../../rc-sheets/demands';
import { pressureField } from '../../engine/foundation/pressure-field';
import { punchingReading } from '../../rc-sheets/footing-punching';
import { punchingRowOf } from '../../rc-sheets/punching-openings';
import { makeFmt } from '../../rc-sheets/format';
import type { BeamAdopted, ColumnAdopted, SheetCode } from '../../rc-sheets/types';
import { verdictOf, type BankCase, type Observed } from '../compare';

const fmt = makeFmt('.');
const leading = (text: unknown): number | null => {
  const n = typeof text === 'string' ? Number.parseFloat(text) : typeof text === 'number' ? text : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const passes = (ok: unknown): string | null => (ok === true ? 'ok' : ok === false ? 'fail' : null);

interface Bars { count: number; dia_mm: number }
interface ShapeInputs { shape: string; b_mm: number; h_mm: number; web_mm: number; flange_mm: number }
interface BeamInputs { section?: ShapeInputs; b_mm: number; h_mm: number; bottom?: Bars[]; top?: Bars[]; stirrup: { dia_mm: number; legs?: number; spacing_mm?: number }; clear_cover_mm: number; fck_MPa: number; fyk_MPa: number; span_m: number }
interface ColumnInputs { b_mm: number; h_mm: number; corner_dia_mm: number; face_x: Bars; face_y: Bars; tie: { dia_mm: number; spacing_mm: number }; clear_cover_mm: number; fck_MPa: number; fyk_MPa: number; clear_height_m: number }
interface SlabInputs { h_mm: number; clear_cover_mm: number; mesh: { dia_mm: number; spacing_mm: number }; fck_MPa: number; fyk_MPa: number; lx_m: number; ly_m: number }

/** The demand of a beam with a flange, read from the forces of its bar: a T, an inverted L, or a rectangle with slabs beside it. */
function flangedDemand(c: BankCase): BeamDemand {
  const i = c.inputs as unknown as BeamInputs & { form: 'tee' | 'invL' | 'slab'; flange_width_mm: number; flange_depth_mm: number };
  const n = -(c.load.N_kN ?? 0), m = (c.load.M_pos_kNm ?? 0) - (c.load.M_neg_kNm ?? 0), L = i.span_m;
  const b = i.b_mm / 1000, h = i.h_mm / 1000, bf = i.flange_width_mm / 1000, hf = i.flange_depth_mm / 1000;
  const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 3 }], [2, { id: 2, x: L, y: 0, z: 3 }]]);
  const forces = {
    elementId: 1, length: L, nStart: n, nEnd: n, myStart: m, myEnd: m, mzStart: 0, mzEnd: 0, mxStart: 0, mxEnd: 0, vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, hingeStart: false, hingeEnd: false,
    qYI: 0, qYJ: 0, qZI: 0, qZJ: 0, distributedLoadsY: [], distributedLoadsZ: [], pointLoadsY: [], pointLoadsZ: [],
  };
  const side = { hf, clear: bf - b };
  return beamDemands({
    nodes, elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1 }]]), supportNodes: new Set([1, 2]), shells: { nodes },
    sections: new Map([[1, i.form !== 'slab' ? { id: 1, shape: i.form === 'tee' ? 'T' : 'invL', b: bf, h, tw: b, tf: hf } : { id: 1, shape: 'rect', b, h }]]),
    flangeSides: () => (i.form === 'slab' ? [side, side] : []),
    groups: [{ id: 1, name: 'V1', kind: 'beam', elements: [1], quads: [], plates: [] }], sets: [{ name: 'U', result: { elementForces: [forces] } }],
  } as unknown as Parameters<typeof beamDemands>[0])[0]!;
}

const UNLOADED = { vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, mxStart: 0, mxEnd: 0, myStart: 0, myEnd: 0, mzStart: 0, mzEnd: 0, releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false };

/** The width and the depth the sheets give a beam of a section, both zero where they design none. */
function sizeInTheSheets(s: ShapeInputs, L: number): { b: number; h: number } {
  const [d] = beamDemands({
    nodes: new Map([[1, { id: 1, x: 0, y: 0, z: 3 }], [2, { id: 2, x: L, y: 0, z: 3 }]]), elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1 }]]),
    sections: new Map([[1, { id: 1, shape: s.shape, b: s.b_mm / 1000, h: s.h_mm / 1000, tw: s.web_mm / 1000, tf: s.flange_mm / 1000 }]]), supportNodes: new Set([1, 2]), shells: { nodes: new Map(), quads: new Map() },
    groups: [{ id: 1, name: 'V1', kind: 'beam', elements: [1], quads: [], plates: [] }], sets: [{ name: 'U', result: { elementForces: [{ elementId: 1, length: L, nStart: 0, nEnd: 0, ...UNLOADED }] } }],
  } as never);
  return d ? { b: d.b, h: d.h } : { b: 0, h: 0 };
}

function beam(code: SheetCode, c: BankCase): Observed {
  const i = c.inputs as unknown as BeamInputs;
  const pos = c.load.M_pos_kNm ?? 0, neg = c.load.M_neg_kNm ?? 0, vu = c.load.V_kN ?? 0, nu = c.load.N_kN ?? 0, L = i.span_m;
  const sec = (at: number, p: number, n: number): SectionEnv => ({ x: at, pos: { value: p }, neg: { value: n }, nPos: nu, nNeg: nu });
  const ends = c.group === 'beam.pulled-through' ? pos : -neg;
  const combos = [{ combo: 'U', mStart: ends, mSpan: pos, mEnd: ends, mPos: pos, mNeg: neg, xPos: L / 2, xNeg: 0, nStart: nu, nSpan: nu, nEnd: nu, v: vu, nV: nu, t: 0 }];
  const demand = c.group === 'beam.flanged' ? flangedDemand(c) : { key: 'beam:1:0', name: 'V1', length: L, ...(i.section ? sizeInTheSheets(i.section, L) : { b: i.b_mm / 1000, h: i.h_mm / 1000 }), start: sec(0, 0, neg), span: sec(L / 2, pos, 0), end: sec(L, 0, neg), negAny: { value: neg }, nNegAny: nu, vu: { value: vu }, nAtV: nu, tu: { value: 0 }, combos } as BeamDemand;
  const ctx = { mat: { fc: i.fck_MPa, fy: i.fyk_MPa }, cover: i.clear_cover_mm / 1000, stirrupDia: i.stirrup.dia_mm, tieDia: i.stirrup.dia_mm, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
  const adopted: BeamAdopted | undefined = i.bottom && i.top ? {
    bottom: i.bottom.map((b) => ({ count: b.count, dia: b.dia_mm })), top: i.top.map((b) => ({ count: b.count, dia: b.dia_mm })),
    stirrups: { dia: i.stirrup.dia_mm, legs: i.stirrup.legs ?? 2, spacing: (i.stirrup.spacing_mm ?? 150) / 1000 },
  } : undefined;
  const r = rulesFor(code).beamRow(demand, ctx as never, adopted as never, fmt) as unknown as {
    status: string; isAdopted?: boolean;
    flexure?: Array<{ section: string; sign: string; phiMn: number; d: number; ok: boolean }>;
    verifications?: Array<{ label: string; ok?: boolean; capacity?: string }>;
  };
  const sign = c.group === 'beam.flanged' && neg > 0 ? 'neg' : 'pos';
  const span = r.flexure?.find((f) => f.section === 'span' && f.sign === sign);
  const shear = r.verifications?.find((v) => v.label === 'rcSheets.v.shear');
  const flex = r.verifications?.find((v) => v.label === `rcSheets.v.flex${sign === 'pos' ? 'Pos' : 'Neg'}.span`);
  return {
    'flexure.capacity': span?.phiMn ?? null, 'flexure.depth': span ? span.d * 1000 : null,
    'flexure.verdict': passes(flex?.ok ?? span?.ok),
    'flexure.faces-verdict': passes(r.verifications?.find((v) => v.label === 'rcSheets.v.everyCombo')?.ok),
    'shear.capacity': leading(shear?.capacity), 'shear.verdict': passes(shear?.ok),
    'member.verdict': verdictOf('concreteRow', r.status),
    'member.adopted': adopted ? String(r.isAdopted ?? null) : 'proposed',
  };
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

interface PunchingInputs { openings_m?: Array<[number, number, number, number]>; column_turn_deg?: number; column_shape?: { shape: string; web_m: number; flange_m: number }; column_x_m: number; column_y_m: number; slab_m: [number, number, number, number]; h_mm: number; clear_cover_mm: number; top_bar_dia_mm: number; fck_MPa: number; fyk_MPa: number }

/** A column under a slab meshed through its head, its section's depth along X as the app stands it with no roll. */
function punching(code: SheetCode, c: BankCase): Observed {
  const i = c.inputs as unknown as PunchingInputs, v = c.load.V_kN ?? 0, Z = 3;
  const holes = i.openings_m ?? [], lines = (k: 0 | 1) => [...new Set([i.slab_m[k], 0, i.slab_m[k + 2]!, ...holes.flatMap((o) => [o[k], o[k + 2]!])])].sort((a, b) => a - b), xs = lines(0), ys = lines(1);
  const nodes = new Map<number, { id: number; x: number; y: number; z: number }>([[1, { id: 1, x: 0, y: 0, z: 0 }]]), idAt = (ix: number, iy: number) => 10 + ix * 10 + iy;
  xs.forEach((x, ix) => ys.forEach((y, iy) => nodes.set(idAt(ix, iy), { id: idAt(ix, iy), x, y, z: Z })));
  const quads = new Map<number, { id: number; nodes: number[]; thickness: number }>();
  for (let ix = 0; ix + 1 < xs.length; ix++) for (let iy = 0; iy + 1 < ys.length; iy++) {
    const x = (xs[ix]! + xs[ix + 1]!) / 2, y = (ys[iy]! + ys[iy + 1]!) / 2;
    if (!holes.some((o) => x > o[0] && x < o[2] && y > o[1] && y < o[3])) quads.set(100 + quads.size, { id: 100 + quads.size, nodes: [idAt(ix, iy), idAt(ix + 1, iy), idAt(ix + 1, iy + 1), idAt(ix, iy + 1)], thickness: i.h_mm / 1000 });
  }
  const head = idAt(xs.indexOf(0), ys.indexOf(0)), turn = ((i.column_turn_deg ?? 0) * Math.PI) / 180, ex = c.load.ex_m ?? 0, ey = c.load.ey_m ?? 0;
  const my = v * (ex * Math.cos(turn) + ey * Math.sin(turn)), mx = v * (ey * Math.cos(turn) - ex * Math.sin(turn));
  const [d] = punchingDemands({
    nodes, elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: head, sectionId: 1, ...(turn && { rollAngle: i.column_turn_deg }) }]]), sections: new Map([[1, { id: 1, b: i.column_y_m, h: i.column_x_m, ...(i.column_shape && { shape: i.column_shape.shape, tw: i.column_shape.web_m, tf: i.column_shape.flange_m }) }]]), supportNodes: new Set([1]), shells: { nodes, quads },
    groups: [{ id: 1, name: 'C1', kind: 'column', elements: [1], quads: [], plates: [] }],
    sets: [{ name: 'U', result: { elementForces: [{ elementId: 1, length: Z, nStart: -v, nEnd: -v, ...UNLOADED, mzEnd: mx, myEnd: my }] } }],
  } as never);
  const r = punchingRowOf(rulesFor(code), code, d!, { fc: i.fck_MPa, fy: i.fyk_MPa, cover: i.clear_cover_mm / 1000, topBarDia: i.top_bar_dia_mm }, fmt);
  return { 'punching.perimeter': r.figure ? r.figure.bo * (1 - (r.figure.opening?.share ?? 0)) : null, 'punching.capacity': r.utilization > 0 ? v / r.utilization : null, 'punching.verdict': r.status === 'none' ? 'withheld' : r.utilization <= 1 + 1e-9 ? 'ok' : 'fail' };
}

interface FootingInputs { B_m: number; L_m: number; h_mm: number; clear_cover_mm: number; bar_dia_mm: number; column_x_m: number; column_y_m: number; column_at_m: [number, number]; resultant_at_m: [number, number]; fck_MPa: number; fyk_MPa: number; tied?: string; storey_m?: number; stirrups?: { dia_mm: number; lines: number; legs: number; first_mm: number; spacing_mm: number }; columns?: Array<{ x_m: number; y_m: number; at_m: [number, number]; share: number }> }

function pairFooting(i: FootingInputs & { columns: NonNullable<FootingInputs['columns']> }, N: number): Observed {
  const [rx, ry] = i.resultant_at_m, f = pressureField(i.B_m, i.L_m, N, N * rx, N * ry), h = i.h_mm / 1000, cover = i.clear_cover_mm / 1000;
  const moved = [0, 1].map((k) => i.resultant_at_m[k]! - i.columns.reduce((t, c) => t + c.share * c.at_m[k]!, 0));
  const loads = i.columns.map((c) => ({ area: { x0: c.at_m[0] - c.x_m / 2, x1: c.at_m[0] + c.x_m / 2, y0: c.at_m[1] - c.y_m / 2, y1: c.at_m[1] + c.y_m / 2 }, a: { combo: 'U', N: c.share * N, Mx: -c.share * N * moved[1]!, My: c.share * N * moved[0]!, Vx: 0, Vy: 0 } }));
  const read = i.columns.map((c, k) => punchingReading([{ f, a: loads[k]!.a, combo: 'U', others: loads.filter((_, j) => j !== k) }], { plan: { B: i.B_m, L: i.L_m, xc: c.at_m[0], yc: c.at_m[1], b: c.x_m, h: c.y_m }, d: h - cover - i.bar_dia_mm / 1000, stub: 0, fc: i.fck_MPa, fy: i.fyk_MPa, h, cover, reach: 0 })!);
  const worst = read.reduce((a, b) => (b.utilization > a.utilization ? b : a));
  return { 'footing.punching.perimeter': worst.bo, 'footing.punching.capacity': N / worst.utilization, 'footing.punching.verdict': worst.sectionChecked ? passes(worst.utilization <= 1 + 1e-9) : 'withheld' };
}

interface CapInputs { side_m: number; other_side_m?: number; other_pile_spacing_m?: number; h_mm: number; clear_cover_mm: number; bar_dia_mm: number; bars_each_way: number; column_m: number; pile_dia_m: number; pile_spacing_m: number; fck_MPa: number; fyk_MPa: number }

/** A cap on four piles, its bars read at the height the piles' heads leave them. */
function pileCap(code: SheetCode, c: BankCase): Observed {
  const i = c.inputs as unknown as CapInputs, N = c.load.N_kN!, act = { combo: 'U', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, k = i.pile_spacing_m / 2, k2 = (i.other_pile_spacing_m ?? i.pile_spacing_m) / 2, other = i.other_side_m ?? i.side_m, cover = Math.max(i.clear_cover_mm / 1000, 0.125);
  const bars = (over: number) => ({ dia: i.bar_dia_mm, spacing: (over - 2 * cover - i.bar_dia_mm / 1000) / (i.bars_each_way - 1) + 1e-9 });
  const r = rulesFor(code).footingRow(
    { key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: i.column_m, h: i.column_m }, service: { ...act, combo: 'D + L' }, lateralLeftOut: 0, combos: [act], soil: { name: '', allowable: 300, presumed: true }, piles: { diameter: i.pile_dia_m, length: 12, capacity: N, source: 'presumed', efficiency: 1 } },
    { fc: i.fck_MPa, fy: i.fyk_MPa, cover: i.clear_cover_mm / 1000, sizing: 'full', diameters: [16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } },
    { B: i.side_m, L: other, h: i.h_mm / 1000, ex: 0, ey: 0, x: bars(other), y: bars(i.side_m), piles: { diameter: i.pile_dia_m, length: 12, at: [[-k, -k2], [k, -k2], [k, k2], [-k, k2]], bars: { count: 8, dia: 16 }, hoop: { dia: 8, spacing: 0.2 } } }, fmt,
  );
  const column = r.cap?.punching.find((p) => p.at === 'C1'), line = r.verifications.find((v) => v.label === 'rcSheets.v.footPunching');
  return { 'cap.punching.capacity': column ? (N * column.phiVc) / column.vu : null, 'cap.punching.verdict': line ? passes(line.ok) : 'withheld', 'cap.shear.capacity': r.cap?.shear.length ? Math.min(...r.cap.shear.map((s) => s.phiVc)) : null };
}

function footing(code: SheetCode, c: BankCase): Observed {
  const i = c.inputs as unknown as FootingInputs, N = c.load.N_kN!;
  if (i.columns) return pairFooting({ ...i, columns: i.columns }, N);
  const [x, y] = i.column_at_m, [rx, ry] = i.resultant_at_m;
  const act = { combo: 'U', N, Mx: -N * (ry - y), My: N * (rx - x), Vx: 0, Vy: 0 };
  if (i.stirrups) {
    const { dia_mm: dia, lines, legs, first_mm, spacing_mm } = i.stirrups, h = i.h_mm / 1000, cover = i.clear_cover_mm / 1000;
    const site = { plan: { B: i.B_m, L: i.L_m, xc: x, yc: y, b: i.column_x_m, h: i.column_y_m }, d: h - cover - i.bar_dia_mm / 1000, stub: 0, fc: i.fck_MPa, fy: i.fyk_MPa, h, cover, reach: 0 };
    const p = punchingReading([{ f: pressureField(i.B_m, i.L_m, N, N * rx, N * ry), a: act, combo: 'U' }], site, { cage: { dia, lines, legs, first: first_mm / 1000, spacing: spacing_mm / 1000 } });
    return { 'footing.punching.capacity': p ? N / p.utilization : null, 'footing.punching.verdict': p?.sectionChecked ? passes(p.utilization <= 1 + 1e-9) : 'withheld' };
  }
  const bars = { dia: i.bar_dia_mm, spacing: 0.15 };
  const r = rulesFor(code).footingRow(
    { key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: i.column_x_m, h: i.column_y_m, ...(i.storey_m ? { storey: i.storey_m } : {}) }, service: { ...act, combo: 'D + L' }, lateralLeftOut: 0, combos: [act], soil: { name: '', allowable: 300, presumed: true },
      ...(i.tied ? { edge: { anchor: [i.tied.includes('x') ? Math.sign(x) : 0, i.tied.includes('y') ? Math.sign(y) : 0], source: 'row', balance: 'tie', partners: [] } } : {}) },
    { fc: i.fck_MPa, fy: i.fyk_MPa, cover: i.clear_cover_mm / 1000, sizing: 'full', diameters: [10, 12, 16, 20, 25], preferred: { x: i.bar_dia_mm, y: i.bar_dia_mm }, columnBars: { count: 4, dia: 16, tension: false } },
    { B: i.B_m, L: i.L_m, h: i.h_mm / 1000, ex: -x, ey: -y, x: bars, y: bars }, fmt,
  );
  const unread = r.verifications.some((v) => v.label === 'rcSheets.u.footPunchSection' && !v.ok);
  return { 'footing.punching.perimeter': r.punching?.bo ?? null, 'footing.punching.capacity': r.punching ? N / r.punching.utilization : null, 'footing.punching.verdict': !r.punching || unread ? 'withheld' : passes(r.verifications.find((v) => v.label === 'rcSheets.v.footPunching')?.ok) };
}

export function runConcrete(code: string, c: BankCase): Observed | { error: string } {
  try {
    if (c.group.startsWith('column')) return column(code as SheetCode, c);
    if (c.group.startsWith('slab')) return slab(code as SheetCode, c);
    if (c.group === 'punching') return punching(code as SheetCode, c);
    if (c.group === 'footing') return 'pile_spacing_m' in c.inputs ? pileCap(code as SheetCode, c) : footing(code as SheetCode, c);
    return beam(code as SheetCode, c);
  } catch (err) {
    return { error: (err as Error).message };
  }
}
