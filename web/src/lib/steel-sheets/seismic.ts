/**
 * INPRES-CIRSOC 103 Parte IV on the CIRSOC 301 sheet: the rows each member of the declared steel
 * seismic system adds to its own, read with its section or with a candidate profile's.
 */
import { caseNameShown } from '../axes/case-names';
import type { CheckRow } from '../design-contract';
import type { EngineMessage } from '../codes/message';
import type { AnalysisResults3D } from '../engine/types-3d';
import type { SteelVerification } from '../engine/codes/argentina/cirsoc301';
import type { OptimiseMember } from '../engine/steel/profile-optimise';
import type { SteelSeismicSystem } from '../model/steel-seismic';
import { modelStore, type LoadCombination, type Section } from '../store/model.svelte';
import { resultsStore } from '../store/results.svelte';
import { designData } from '../store/design-data';
import { lateralResolver } from '../store/lateral-system';
import { membersFor } from '../store/steel-optimise.svelte';
import { steelSectionConstants } from '../engine/steel/section-constants';
import { superposed } from '../engine/combination-methods';
import { checkSteelMember, heldOnFirstOrder } from '../engine/verification-service';
import { steelCheckRows } from '../engine/design/check-rows';
import {
  beamBracing, braceSlenderness, columnAxialRows, msg, n, openRow, overstrength, panelZone, PART_IV, steelRow, strongColumn, widthRows,
  type JointBeam, type JointColumn, type SeismicSection,
} from '../engine/design/seismic-steel/rules';
import { columnOf } from './columns';
import { steelFunctions, type SteelFunction } from './functions';
import { steelMemberIds } from './members';
import { alongAxis, seismicFrame, type SeismicFrame } from './seismic-frame';

type Material = { fy?: number; fu?: number; e?: number };
export interface SeismicTrial { verification: SteelVerification; section: Section; material: Material; amplified: boolean; screen?: boolean }
export interface SeismicReading { rows: CheckRow[]; reasons: EngineMessage[] }

/** Cosine under which a beam does not bend the column about the axis read. */
const ACROSS = 0.1;
const IN_WEB_PLANE = 0.9;
/** 9.4.2: above this ratio of 9.5 a column's flanges read CIRSOC 301's λp instead of Tabla 9.1. */
const STRONG_ENOUGH = 1.25;

interface AxialRange { compression: number; tension: number; combo: { compression: string; tension: string } }

interface Context {
  system: SteelSeismicSystem;
  frame: SeismicFrame;
  fns: Map<number, SteelFunction>;
  outside: (id: number) => boolean;
  /** Axial forces of the special combinations of 5.4, kN; null when the seismic cases are not solved on their own. */
  axial: Map<number, AxialRange> | null;
  gravityShear: Map<string, number>;
  special: () => ReadonlyMap<number, OptimiseMember> | null;
}

let cache: { key: unknown[]; context: Context | null } | null = null;

const inputs = (): unknown[] => [designData().steelSheets?.seismic, designData().lateralSystem, resultsStore.perCase3D, resultsStore.perCombo3D, resultsStore.results3D, modelStore.elements, modelStore.nodes,
  modelStore.sections, modelStore.materials, modelStore.supports, modelStore.loadCases, modelStore.combinations, modelStore.model.groups];

function context(): Context | null {
  const key = inputs();
  if (!cache || !cache.key.every((k, i) => k === key[i])) cache = { key, context: build() };
  return cache.context;
}

const moves = (r: AnalysisResults3D | undefined): r is AnalysisResults3D => !!r?.elementForces.some((f) => Math.abs(f.nStart) + Math.abs(f.myStart) + Math.abs(f.mzStart) + Math.abs(f.myEnd) + Math.abs(f.mzEnd) > 1e-9);

/** 1.2D + 0.5L + 0.2S ± Ω0·EH and 0.9D ± Ω0·EH (5-3, 5-4), one pair per seismic case. */
function specialCombinations(omega: number): Array<{ name: string; parts: Array<{ r: AnalysisResults3D; f: number }> }> {
  const solved = modelStore.loadCases.flatMap((c) => { const r = resultsStore.perCase3D.get(c.id); return moves(r) ? [{ type: c.type, name: caseNameShown(c), r }] : []; });
  const part = (type: string, f: number) => solved.filter((c) => c.type === type).map((c) => ({ r: c.r, f }));
  return solved.filter((c) => c.type === 'E').flatMap((e) => [1, -1].flatMap((sign) => {
    const quake = { r: e.r, f: sign * omega }, tag = `${sign > 0 ? '+' : '−'} ${omega}·${e.name}`;
    return [
      { name: `1.2D + 0.5L + 0.2S ${tag}`, parts: [...part('D', 1.2), ...part('L', 0.5), ...part('S', 0.2), quake] },
      { name: `0.9D ${tag}`, parts: [...part('D', 0.9), quake] },
    ];
  }));
}

function build(): Context | null {
  const system = designData().steelSheets?.seismic;
  if (!system || !resultsStore.results3D) return null;
  const ids = steelMemberIds(), steel = new Set(ids);
  const fns = steelFunctions(modelStore.model as never, ids);
  const forces = new Map(resultsStore.results3D.elementForces.map((f) => [f.elementId, f]));
  const pinned = (id: number, node: number) => {
    const f = forces.get(id);
    return !f || (modelStore.elements.get(id)!.nodeI === node ? f.releaseMyStart : f.releaseMyEnd);
  };
  const frame = seismicFrame(modelStore.model as never, fns, pinned);
  const role = lateralResolver();
  const outside = (id: number) => fns.get(id) !== 'bracing' && role(id, fns.get(id) === 'column' ? 'column' : 'beam').role === 'gravity';

  const only = (r: AnalysisResults3D): AnalysisResults3D => ({ ...r, elementForces: r.elementForces.filter((f) => steel.has(f.elementId)), plateStresses: undefined, quadStresses: undefined } as AnalysisResults3D);
  const combos = specialCombinations(overstrength(system));
  const cases = new Map([...new Set(combos.flatMap((c) => c.parts.map((p) => p.r)))].map((r) => [r, new Map(r.elementForces.map((f) => [f.elementId, f]))]));
  let axial: Map<number, AxialRange> | null = null;
  if (combos.length) {
    axial = new Map();
    for (const id of ids) {
      const range: AxialRange = { compression: 0, tension: 0, combo: { compression: '', tension: '' } };
      for (const c of combos) for (const end of ['nStart', 'nEnd'] as const) {
        const N = c.parts.reduce((s, p) => s + p.f * (cases.get(p.r)!.get(id)?.[end] ?? 0), 0);
        if (-N > range.compression) { range.compression = -N; range.combo.compression = c.name; }
        if (N > range.tension) { range.tension = N; range.combo.tension = c.name; }
      }
      axial.set(id, range);
    }
  }

  const gravityShear = new Map<string, number>();
  for (const c of modelStore.loadCases) {
    const f = c.type === 'D' ? 1.2 : c.type === 'L' ? 0.5 : c.type === 'S' ? 0.2 : 0;
    if (f) for (const ef of resultsStore.perCase3D.get(c.id)?.elementForces ?? []) {
      const e = modelStore.elements.get(ef.elementId);
      if (!e || !steel.has(ef.elementId)) continue;
      for (const [node, v] of [[e.nodeI, ef.vzStart], [e.nodeJ, ef.vzEnd]] as const) gravityShear.set(`${ef.elementId}|${node}`, (gravityShear.get(`${ef.elementId}|${node}`) ?? 0) + f * v);
    }
  }

  let special: ReadonlyMap<number, OptimiseMember> | null | undefined;
  return {
    system, frame, fns, outside, axial, gravityShear,
    special() {
      if (special !== undefined) return special;
      if (!combos.length) return (special = null);
      const combinations = combos.map((c, i) => ({ id: i + 1, name: c.name, factors: [] })) as LoadCombination[];
      const perCombo = new Map(combos.map((c, i) => [i + 1, superposed(c.parts.map((p) => ({ r: only(p.r), f: p.f })))]));
      return (special = new Map(membersFor(ids, { perCombo, combinations, withheld: null }).members.map((m) => [m.elementId, m])));
    },
  };
}

function seismicSection(s: Section): SeismicSection {
  const c = steelSectionConstants(s), wall = s.t ?? 0;
  return {
    shape: s.shape ?? '', h: s.h ?? 0, b: s.b ?? 0, tw: s.tw ?? wall, tf: s.tf ?? wall, A: s.a, rStrong: Math.sqrt((s.iy ?? 0) / s.a), rWeak: Math.sqrt((s.iz ?? 0) / s.a),
    Zstrong: c.Zx ?? 0, Zweak: c.Zy ?? 0, builtUp: s.fabrication === 'welded',
  };
}

const sectionOf = (id: number) => modelStore.sections.get(modelStore.elements.get(id)!.sectionId)!;
const fyOf = (id: number) => modelStore.materials.get(modelStore.elements.get(id)!.materialId)?.fy ?? 0;

interface Joints { rows: CheckRow[]; strongEnough: boolean }

/** 9.5 and 9.3 at the two ends of a column, with `section` on it and on the columns of its own section it meets there. */
function columnJoints(ctx: Context, id: number, own: SeismicSection, fy: number, Pu: number): Joints {
  const { frame } = ctx, e = modelStore.elements.get(id)!, axes = frame.axes(id);
  let worst: { row: CheckRow; ratio: number } | null = null;
  const panel: CheckRow[] = [];
  for (const node of [e.nodeI, e.nodeJ]) {
    const beams = frame.beamsAt.get(node);
    if (!beams) continue;
    const joint = String(node);
    const at = beams.map((b) => ({ b, joint: { id: b.id, section: seismicSection(sectionOf(b.id)), fy: fyOf(b.id), span: b.run.total, farEndRigid: b.farEndRigid, gravityShear: Math.abs(ctx.gravityShear.get(`${b.id}|${node}`) ?? 0) } }));
    const columns = (frame.columnsAt.get(node) ?? []).map((c): { s: SeismicSection; fy: number; Puc: number; A: number } => {
      const s = c === id || modelStore.elements.get(c)!.sectionId === e.sectionId ? own : seismicSection(sectionOf(c));
      return { s, fy: c === id ? fy : fyOf(c), Puc: Math.max(c === id ? Pu : 0, ctx.axial?.get(c)?.compression ?? 0), A: s.A };
    });
    const exempt = !frame.above(node) && Pu < 0.3 * fy * own.A * 1000;
    for (const [axis, depth, Z] of [[axes.depth, own.h, 'Zstrong'], [axes.width, own.b, 'Zweak']] as const) {
      const list: JointBeam[] = at.map(({ b, joint: j }) => ({ ...j, cos: alongAxis(b, axis) })).filter((b) => b.cos > ACROSS && b.section.Zstrong > 0);
      if (!list.length || exempt) continue;
      const read = strongColumn(columns.map((c): JointColumn => ({ Z: c.s[Z], A: c.A, fy: c.fy, Puc: c.Puc })), list, depth, joint);
      if (!worst || read.ratio < worst.ratio) worst = read;
    }
    const inPlane = at.map(({ b, joint: j }) => ({ ...j, cos: alongAxis(b, axes.depth) })).filter((b) => b.cos > IN_WEB_PLANE && b.section.tf > 0 && b.section.Zstrong > 0);
    if (inPlane.length && (own.shape === 'I' || own.shape === 'H')) panel.push(...panelZone(own, fy, Pu, inPlane, joint));
  }
  const byTitle = new Map<string, CheckRow>();
  for (const r of panel) {
    const had = byTitle.get(r.title);
    if (!had || r.status === 'notVerified' || (had.status !== 'notVerified' && (r.ratio ?? 0) > (had.ratio ?? 0))) byTitle.set(r.title, r);
  }
  return { rows: [...(worst ? [worst.row] : []), ...byTitle.values()], strongEnough: !!worst && worst.ratio > STRONG_ENOUGH };
}

/** 14.2: the member under the special combinations, by the check that governs it there. */
function specialRow(ctx: Context, id: number, t: SeismicTrial): CheckRow {
  const m = ctx.special()?.get(id);
  const v = m && checkSteelMember(id, m.demand, t.section as never, t.material as never, m.lengths as never, m.segment, { spec: 'cirsoc301-2018', ...(t.screen ? { screen: true } : {}) });
  if (!v) return openRow('special', '14.2', msg(ctx.axial ? 'reason.special' : 'reason.noCases'));
  const rows = steelCheckRows(heldOnFirstOrder(v, t.amplified), 'cirsoc301-2018').filter((r) => columnOf(r) !== 'slenderness');
  const open = rows.find((r) => r.status === 'unsupported' || r.status === 'notVerified');
  const worst = rows.reduce((a, r) => ((r.ratio ?? 0) > (a.ratio ?? 0) ? r : a), rows[0]!);
  const steps = [msg('special', { omega: n(overstrength(ctx.system)), check: { key: worst.titleKey ?? worst.title }, clause: `CIRSOC 301 ${worst.clause ?? ''}` }), ...(worst.derivationMessages ?? [])];
  if (open && worst.status !== 'fail') return { ...openRow('special', '14.2', msg('reason.specialHeld'), [...steps, ...(open.derivationMessages ?? [])]) };
  return { ...worst, ...PART_IV, clause: '14.2', title: 'Seismic: special', titleKey: 'ic103iv.check.special', derivationMessages: steps };
}

/** 13.4.a: what the braces ask of the beam once one of them yields, with nothing taken off for the one in compression. */
function beamAtBraces(ctx: Context, node: number): CheckRow {
  const sines = [...ctx.frame.chevron].filter(([, nodes]) => nodes.includes(node)).map(([id]) => {
    const e = modelStore.elements.get(id)!, a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
    const dz = Math.abs((b.z ?? 0) - (a.z ?? 0)), L = Math.hypot(b.x - a.x, b.y - a.y, dz);
    return (fyOf(id) * sectionOf(id).a * 1000 * dz) / L;
  });
  return openRow('beamAtBraces', '13.4.a', msg('reason.beamAtBraces', { Q: n(Math.max(0, ...sines)) }));
}

function checksOf(ctx: Context, id: number, t: SeismicTrial): CheckRow[] {
  const { system, frame } = ctx, fn = ctx.fns.get(id), fy = t.material.fy ?? 0, fu = t.material.fu ?? 0;
  const s = seismicSection(t.section), params = t.verification.inputs?.[0];
  if (!(fy > 0) || !params) return [];
  const Pu = Math.abs(t.verification.compression?.Pu ?? 0);
  const ductile = system.moment === 'special' || system.moment === 'intermediate';
  const e = modelStore.elements.get(id)!;
  const ordinaryBraced = system.braced === 'ordinary';
  const rows: CheckRow[] = [];

  if (fn === 'bracing') {
    if (!system.braced || !frame.braces.has(id)) return [];
    const klr = Math.max(((params.Kx ?? 1) * (params.Lx ?? params.L)) / s.rStrong, ((params.Ky ?? 1) * (params.Ly ?? params.L)) / s.rWeak, t.verification.compression?.KLr || 0);
    const chevron = frame.chevron.has(id);
    rows.push(steelRow(fy, fu));
    if (ordinaryBraced) {
      if (chevron) rows.push(braceSlenderness(klr, fy, true));
      rows.push(specialRow(ctx, id, t));
    } else {
      rows.push(braceSlenderness(klr, fy, false), ...widthRows(s, fy, { member: 'brace', strict: true, Pu, clause: '13.2.d' }));
      if (frame.kBraces.has(id)) rows.push({ ...openRow('kBracing', '13.4.b', msg('reason.kBracing')), status: 'fail' });
    }
    return rows;
  }
  if (ctx.outside(id)) return [];

  if (fn === 'beam') {
    if (ductile && frame.momentBeams.has(id)) {
      const special = system.moment === 'special';
      rows.push(steelRow(fy, fu), ...widthRows(s, fy, { member: 'beam', strict: false, Pu, clause: special ? '9.4.2' : '10.4.2' }), beamBracing(Math.max(params.Lb, params.LbNeg ?? 0), s.rWeak, fy, special));
    }
    if (ordinaryBraced && [e.nodeI, e.nodeJ].some((node) => [...frame.braces].some((b) => { const x = modelStore.elements.get(b)!; return x.nodeI === node || x.nodeJ === node; }))) rows.push(specialRow(ctx, id, t));
    const node = frame.chevronBeams.get(id);
    if (system.braced === 'special' && node !== undefined && storeyAbove(ctx, id)) rows.push(beamAtBraces(ctx, node));
    return rows;
  }
  if (fn !== 'column') return [];

  const inMoment = !!system.moment && frame.momentColumns.has(id), inBraced = !!system.braced && frame.bracedColumns.has(id);
  if (!inMoment && !inBraced) return [];
  if (inMoment && ductile) {
    const joints = columnJoints(ctx, id, s, fy, Pu);
    rows.push(...joints.rows);
    if (!inBraced || system.braced !== 'special') rows.push(...widthRows(s, fy, { member: 'column', strict: !joints.strongEnough, Pu, clause: system.moment === 'special' ? '9.4.2' : '10.4.2' }));
  }
  if (inBraced && system.braced === 'special') rows.push(...widthRows(s, fy, { member: 'column', strict: true, Pu, clause: '13.5.a' }));
  if (inBraced && ordinaryBraced) { rows.push(specialRow(ctx, id, t)); return rows; }
  const range = ctx.axial?.get(id);
  if (!ctx.axial) rows.push(openRow('columnCompression', '8.2', msg('reason.noCases')));
  else if (range && t.verification.compression) rows.push(...columnAxialRows({ Pu, phiPn: t.verification.compression.phiPn, fy, A: s.A, ...range, omega: overstrength(system) }));
  return rows;
}

/** Whether the frame goes on above the beam: 13.4.a leaves out the top storey and single-storey buildings. */
function storeyAbove(ctx: Context, beam: number): boolean {
  const e = modelStore.elements.get(beam)!;
  const top = Math.max(modelStore.nodes.get(e.nodeI)!.z ?? 0, modelStore.nodes.get(e.nodeJ)!.z ?? 0);
  return [...ctx.frame.bracedColumns].some((id) => {
    const c = modelStore.elements.get(id)!;
    return Math.max(modelStore.nodes.get(c.nodeI)!.z ?? 0, modelStore.nodes.get(c.nodeJ)!.z ?? 0) > top + 1e-3;
  });
}

/** The Parte IV rows of a member, or null when no steel seismic system is declared or it is not part of it. */
export function seismicReading(id: number, trial: SeismicTrial): SeismicReading | null {
  const ctx = context();
  const rows = ctx ? checksOf(ctx, id, trial) : [];
  if (!rows.length) return null;
  const reasons = rows.filter((r) => r.status === 'notVerified').map((r) => r.derivationMessages![r.derivationMessages!.length - 1]!);
  return { rows, reasons };
}
