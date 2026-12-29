/**
 * A steel sheet: every steel member of the model checked to one code, read by the pieces it is
 * fabricated in (`pieces.ts`) and by the design groups that share a profile, each read by its
 * worst member.
 */
import { pairOfSection } from './built-up';
import { modelStore } from '../store/model.svelte';
import { catalogueProfileOf } from '../store/steel-optimise.svelte';
import { isDesignedMember } from '../engine/design/behaviour-demands';
import { materialFamilyOf } from '../engine/steel/material-family';
import { catalogueGradeFamily } from '../engine/steel/grade-family';
import { isVariableMember } from '../section/variable';
import type { SteelProfile } from '../data/steel-profiles';
import { steelLengths, type Flange, type FlangeLength, type MemberFlanges } from '../engine/steel/flange-bracing';
import { steelFunctions, type SteelFunction } from './functions';
import { VERDICT_RANK, checkerFor, drain, withDeflection, type CheckProgress, type MemberVerdict, type SheetMember } from './checkers';
import { sheetDeflections } from './deflection';
import { steelGroups, type SteelGroup, type SteelRole } from './groups';
import { paintPerMetre, steelPieces, type SteelPiece } from './pieces';
import type { SteelSheetCode } from './codes';

export interface SheetGroup extends SteelGroup {
  members: SheetMember[];
  /** The worst member: the one the group's profile is chosen for. */
  governing?: SheetMember;
  ratio: number | null;
  verdict: MemberVerdict;
  sectionName: string;
  /** The catalogue profile the group has, when it is exactly one: only then can the sheet change it. */
  profile: SteelProfile | null;
  /** The group's members share one profile; a group that mixes them is changed as one. */
  mixed: boolean;
}

/** A piece of the sheet: its members' checks, read by the worst. */
export interface SheetPiece extends SteelPiece {
  members: SheetMember[];
  governing?: SheetMember;
  ratio: number | null;
  verdict: MemberVerdict;
  sectionName: string;
  gradeName: string;
  profile: SteelProfile | null;
  /** The catalogue's weight when the section is a catalogue profile, else its area by the grade's unit weight. */
  kgPerM: number;
  paintPerM: number | null;
  /** The longer lateral-torsional unbraced length of its two flanges, m. */
  Lb: number;
  /** What it does in the structure (`functions.ts`). */
  fn: SteelFunction;
  /** Each flange's longest unbraced length along the piece and where it comes from. */
  flanges: Record<Flange, { Lb: number; source: FlangeLength['source'] }>;
  kStrong?: number;
  kWeak?: number;
}

export interface SteelSheet {
  code: SteelSheetCode;
  groups: SheetGroup[];
  pieces: SheetPiece[];
  /** By member. */
  counts: Record<MemberVerdict, number>;
}

/** Pieces of a role and how many fail or are incomplete. */
export function roleCounts(pieces: readonly SheetPiece[], role: SteelRole): { n: number; fail: number; incomplete: number } {
  const of = pieces.filter((p) => p.role === role);
  return { n: of.length, fail: of.filter((p) => p.verdict === 'fail').length, incomplete: of.filter((p) => p.verdict === 'incomplete' || p.verdict === 'skipped').length };
}


/** Why a steel member is not on the sheet. */
export type SteelLeftOutReason = 'composite' | 'variable' | 'notDesigned';

/** Every hot-rolled steel member: on the sheet (`reason` null), or left out and why. */
function steelMembers(): Array<{ elementId: number; reason: SteelLeftOutReason | null }> {
  const out: Array<{ elementId: number; reason: SteelLeftOutReason | null }> = [];
  for (const e of modelStore.elements.values()) {
    const m = modelStore.materials.get(e.materialId);
    if (!m?.fy || m.fy <= 80) continue;
    if (materialFamilyOf(m as never, catalogueGradeFamily).family !== 'steel') continue;
    const reason = (e as { composite?: unknown }).composite ? 'composite'
      : isVariableMember(modelStore.sections, e) ? 'variable'
      : !isDesignedMember(e, modelStore.sections) ? 'notDesigned' : null;
    out.push({ elementId: e.id, reason });
  }
  return out.sort((a, b) => a.elementId - b.elementId);
}

/** The steel members a sheet checks: hot-rolled steel, designed, of one section along their length. */
export function steelMemberIds(): number[] {
  return steelMembers().filter((m) => m.reason === null).map((m) => m.elementId);
}

/** The steel members the sheet leaves out, each with why. */
export function steelLeftOut(): Array<{ elementId: number; reason: SteelLeftOutReason }> {
  return steelMembers().filter((m): m is { elementId: number; reason: SteelLeftOutReason } => m.reason !== null);
}

/** A group read by its members: the worst verdict, the largest ratio. */
export function groupOf(g: SteelGroup, members: SheetMember[]): SheetGroup {
  const governing = worst(members);
  const sections = new Set(g.elementIds.map((id) => modelStore.elements.get(id)?.sectionId));
  const section = modelStore.sections.get(g.sectionId);
  return {
    ...g, members, ...(governing ? { governing } : {}),
    ratio: members.reduce<number | null>((r, m) => (m.ratio === null ? r : Math.max(r ?? 0, m.ratio)), null),
    verdict: governing?.verdict ?? 'skipped',
    sectionName: section?.name ?? '—',
    profile: catalogueProfileOf(section) ?? pairOfSection(section),
    mixed: sections.size > 1,
  };
}

const worst = (members: readonly SheetMember[]) => members.reduce<SheetMember | undefined>((w, m) =>
  (!w || VERDICT_RANK[m.verdict] > VERDICT_RANK[w.verdict] || (m.verdict === w.verdict && (m.ratio ?? -1) > (w.ratio ?? -1)) ? m : w), undefined);

/** kg/m of a section in a grade: the catalogue's figure when it is a catalogue profile. */
export function kgPerMetre(sectionId: number, materialId: number): number {
  const s = modelStore.sections.get(sectionId);
  const p = catalogueProfileOf(s) ?? pairOfSection(s);
  if (p) return p.weight;
  const rho = (modelStore.materials.get(materialId) as { rho?: number } | undefined)?.rho ?? 77;
  return ((s?.a ?? 0) * rho * 1000) / 9.80665;
}

function flangeOf(p: SteelPiece, f: Flange, lengths: ReadonlyMap<number, { flanges: MemberFlanges }>): { Lb: number; source: FlangeLength['source'] } {
  const each = p.elementIds.map((id) => lengths.get(id)?.flanges[f]).filter((x): x is FlangeLength => !!x);
  const source = each.some((x) => x.source === 'assumed') ? 'assumed' : each.some((x) => x.source === 'declared') ? 'declared' : each.length && each.every((x) => x.source === 'continuous') ? 'continuous' : each.some((x) => x.source === 'continuous') ? 'declared' : 'deduced';
  return { Lb: Math.max(0, ...each.map((x) => x.Lb)), source };
}

function pieceOf(p: SteelPiece, verdicts: ReadonlyMap<number, SheetMember>, lengths: ReadonlyMap<number, { flanges: MemberFlanges }>, functions: ReadonlyMap<number, SteelFunction>): SheetPiece {
  const members = p.elementIds.map((id) => verdicts.get(id)!).filter(Boolean);
  const governing = worst(members);
  const section = modelStore.sections.get(p.sectionId);
  const e = modelStore.elements.get(p.elementIds[0]!) as { kStrong?: number; kWeak?: number } | undefined;
  return {
    ...p, members, ...(governing ? { governing } : {}), fn: functions.get(p.elementIds[0]!) ?? 'beam',
    ratio: members.reduce<number | null>((r, m) => (m.ratio === null ? r : Math.max(r ?? 0, m.ratio)), null),
    verdict: governing?.verdict ?? 'skipped',
    sectionName: section?.name ?? '—',
    gradeName: modelStore.materials.get(p.materialId)?.name ?? '—',
    profile: catalogueProfileOf(section) ?? pairOfSection(section),
    kgPerM: kgPerMetre(p.sectionId, p.materialId),
    paintPerM: section ? paintPerMetre(section) : null,
    ...(() => {
      const flanges = { top: flangeOf(p, 'top', lengths), bottom: flangeOf(p, 'bottom', lengths) };
      return { flanges, Lb: Math.max(flanges.top.Lb, flanges.bottom.Lb) };
    })(),
    ...(e?.kStrong !== undefined ? { kStrong: e.kStrong } : {}),
    ...(e?.kWeak !== undefined ? { kWeak: e.kWeak } : {}),
  };
}

/** Check every steel member to `code` against the analysis on hand. */
export function buildSheet(code: SteelSheetCode): SteelSheet {
  return drain(buildSheetSteps(code));
}

/** The same a few members at a time, yielding how many are checked, so a caller can let the page draw between them. */
export function* buildSheetSteps(code: SteelSheetCode): Generator<CheckProgress, SteelSheet> {
  const ids = steelMemberIds();
  const deflections = sheetDeflections(ids);
  const checked = yield* checkerFor(code).checkSteps(ids);
  const verdicts = new Map([...checked].map(([id, m]) => [id, withDeflection(m, deflections.get(id))]));
  const named = [...modelStore.model.groups.values()].filter((g) => g.kind === 'selection' && g.origin === 'user');
  const model = modelStore.model;
  const functions = steelFunctions(model as never, ids);
  const groups = steelGroups(ids, modelStore.elements, modelStore.nodes, named, (id) => functions.get(id))
    .map((g) => groupOf(g, g.elementIds.map((id) => verdicts.get(id)!).filter(Boolean)));
  const groupKey = new Map<number, string>();
  for (const g of groups) for (const id of g.elementIds) groupKey.set(id, g.key);
  const lengths = steelLengths(model as never);
  const pieces = steelPieces(model as never, ids, (id) => groupKey.get(id) ?? '', model.grid?.levels ?? [])
    .map((p) => pieceOf(p, verdicts, lengths, functions));
  const counts: Record<MemberVerdict, number> = { ok: 0, fail: 0, incomplete: 0, skipped: 0 };
  for (const g of groups) for (const m of g.members) counts[m.verdict]++;
  return { code, groups, pieces, counts };
}
