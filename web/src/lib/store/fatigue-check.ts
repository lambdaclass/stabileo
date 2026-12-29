/** The fatigue of the steel members by NBR 8800 Annex H: the range of normal stress the repeating load cases give at the corners of the section, against the one of the detail. */
import { admissibleRange, FEWEST_CYCLES, type FatigueCategory } from '../engine/codes/brazil/nbr8800/fatigue';
import { evaluateDiagramAt } from '../engine/diagrams-3d';
import { isCompositeCase } from '../engine/loads/combination-cases';
import { crossWelded, fatigueOf, memberDetail, onNetArea, type FatigueSettings, type MemberFatigue } from '../model/fatigue';
import type { SheetPiece } from '../steel-sheets/sheet';
import { designData, patchOwnDesignData } from './design-data';
import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { shapeKind } from './steel-shape';

export const DEFAULT_CYCLES = 2e6;
const STATIONS = 20;
/** H.2.4, over fy. */
const NORMAL_LIMIT = 0.66, SHEAR_LIMIT = 0.4;

export type FatigueGap = 'cases' | 'results' | 'section' | 'net' | 'weld';
export type FatigueReason = 'range' | 'peak' | 'shear' | 'few' | 'compression';

export interface FatigueRow {
  key: string; piece: SheetPiece; detail: string; category: FatigueCategory;
  verdict: 'ok' | 'fail' | 'missing'; missing?: FatigueGap;
  /** MPa: the range, the one admitted, the greatest normal and shear stress. */
  range?: number; admissible?: number; peak?: number; shear?: number; ratio?: number; reason?: FatigueReason;
}

export type FatigueState = Required<Omit<FatigueSettings, 'members'>> & { members: Record<string, MemberFatigue> };

export function fatigueSettings(): FatigueState {
  const s = designData().steelSheets?.fatigue, known = new Set(modelStore.loadCases.map((c) => c.id));
  return { cycles: s?.cycles ?? DEFAULT_CYCLES, cases: (s?.cases ?? []).filter((c) => known.has(c)), exclusive: s?.exclusive ?? false, members: s?.members ?? {} };
}

export function setFatigue(patch: Partial<FatigueSettings>): void {
  const d = designData().steelSheets, next = fatigueOf({ ...d?.fatigue, ...patch }) ?? {};
  patchOwnDesignData({ steelSheets: { ...d, fatigue: next } });
}

/** Gives a detail to members, or takes it away. */
export function setFatigueDetail(ids: readonly number[], detail: MemberFatigue | undefined): void {
  const members = { ...fatigueSettings().members };
  for (const id of ids) { if (detail) members[id] = detail; else delete members[id]; }
  setFatigue({ members });
}

type Section = { a: number; b?: number; h?: number; tw?: number; t?: number; iy?: number; iz?: number; shape?: string };

/** 1/Wy and 1/Wz at the farthest fibre; for a channel or a tee, over the whole width or depth, which is never less. */
function bendingOf(s: Section): readonly [number, number] | null {
  const k = shapeKind(s), { b, h, iy, iz } = s;
  if (!h || !iy || !iz) return null;
  if (k === 'CHS') return [h / 2 / iy, h / 2 / iz];
  if (!b) return null;
  if (['I', 'H', 'RHS', 'SHS'].includes(k)) return [h / 2 / iy, b / 2 / iz];
  if (['U', 'C', 'UPN'].includes(k)) return [h / 2 / iy, b / iz];
  return k === 'T' ? [h / iy, b / 2 / iz] : null;
}

const webOf = (s: Section): number | null => { const k = shapeKind(s); return !s.h ? null : s.tw && ['I', 'H', 'U', 'C', 'UPN', 'T'].includes(k) ? s.h * s.tw : s.t && ['RHS', 'SHS'].includes(k) ? 2 * s.h * s.t : null; };

const CORNERS = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
interface Stresses { range: number; peak: number; shear: number }

function stressesOf(piece: SheetPiece, state: FatigueState, net: number): Stresses | FatigueGap {
  const dead = modelStore.loadCases.filter((c) => (c.type ?? '').toUpperCase() === 'D' && !isCompositeCase(c) && !state.cases.includes(c.id)).map((c) => c.id);
  const out: Stresses = { range: 0, peak: 0, shear: 0 };
  for (const id of piece.elementIds) {
    const section = modelStore.sections.get(modelStore.elements.get(id)!.sectionId) as unknown as Section | undefined;
    if (!section?.a) return 'section';
    const bend = bendingOf(section), web = webOf(section);
    const forces = [...dead, ...state.cases].map((c) => resultsStore.perCase3D.get(c)?.elementForces.find((f) => f.elementId === id));
    if (forces.some((f) => !f)) return 'results';
    for (let k = 0; k <= STATIONS; k++) {
      const at = forces.map((f) => ({ n: evaluateDiagramAt(f!, 'axial', k / STATIONS), my: evaluateDiagramAt(f!, 'momentY', k / STATIONS), mz: evaluateDiagramAt(f!, 'momentZ', k / STATIONS), v: evaluateDiagramAt(f!, 'shearZ', k / STATIONS) }));
      if (!bend && at.some((q) => Math.abs(q.my) + Math.abs(q.mz) > 1e-6)) return 'section';
      const [wy, wz] = bend ?? [0, 0];
      const swing = (values: readonly number[]) => {
        const still = values.slice(0, dead.length).reduce((a, b) => a + b, 0), moving = values.slice(dead.length);
        const up = moving.map((v) => Math.max(0, v)), down = moving.map((v) => Math.min(0, v)), sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
        return state.exclusive ? [still + Math.min(0, ...down), still + Math.max(0, ...up)] as const : [still + sum(down), still + sum(up)] as const;
      };
      for (const [sy, sz] of CORNERS) {
        const [low, high] = swing(at.map((q) => (q.n / section.a + sy * q.my * wy + sz * q.mz * wz) / 1e3 / net));
        out.peak = Math.max(out.peak, Math.abs(low), Math.abs(high));
        if (high > 1e-9) out.range = Math.max(out.range, high - low);
      }
      if (web) { const [low, high] = swing(at.map((q) => q.v / web / 1e3)); out.shear = Math.max(out.shear, Math.abs(low), Math.abs(high)); }
    }
  }
  return out;
}

function check(piece: SheetPiece, m: MemberFatigue, state: FatigueState): FatigueRow {
  const d = memberDetail(m.detail)!, row = { key: piece.key, piece, detail: m.detail, category: d.category }, gap = (missing: FatigueGap): FatigueRow => ({ ...row, verdict: 'missing', missing });
  if (!state.cases.length) return gap('cases');
  if (onNetArea(d) && m.net === undefined) return gap('net');
  if (crossWelded(d) && (!m.weld || (d.category === "C'" && m.weld.root === undefined))) return gap('weld');
  const s = stressesOf(piece, state, onNetArea(d) ? m.net! : 1);
  if (typeof s === 'string') return gap(s);
  const fy = modelStore.materials.get(piece.materialId)?.fy;
  if (!fy) return gap('section');
  const weld = m.weld && (d.category === "C''" ? { tp: m.weld.tp, w: m.weld.w } : m.weld);
  const admissible = admissibleRange(d.category, Math.max(state.cycles, FEWEST_CYCLES), weld), few = state.cycles < FEWEST_CYCLES;
  const ratios: [FatigueReason, number][] = [['range', few ? 0 : s.range / admissible], ['peak', s.peak / (NORMAL_LIMIT * fy)], ['shear', s.shear / (SHEAR_LIMIT * fy)]];
  const [governs, ratio] = few ? (['few', 0] as const) : ratios.reduce((a, b) => (b[1] > a[1] ? b : a));
  const reason: FatigueReason = !few && ratio <= 1 && s.range === 0 ? 'compression' : governs;
  return { ...row, ...s, admissible, ratio, reason, verdict: ratio <= 1 ? 'ok' : 'fail' };
}

/** A row per piece with a detail, the worst first. */
export function fatigueRows(pieces: readonly SheetPiece[]): FatigueRow[] {
  const state = fatigueSettings(), rank = { missing: 2, fail: 1, ok: 0 };
  return pieces.flatMap((p) => { const id = p.elementIds.find((e) => state.members[e]); return id === undefined ? [] : [check(p, state.members[id]!, state)]; })
    .sort((a, b) => rank[b.verdict] - rank[a.verdict] || (b.ratio ?? 0) - (a.ratio ?? 0));
}
