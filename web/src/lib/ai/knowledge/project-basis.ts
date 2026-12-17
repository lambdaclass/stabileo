/**
 * The codes and steel a project designs to, as the knowledge rules name them. A code the rules do
 * not cover is no substitute for one they do: it is refused with what is missing, and the caller
 * says so instead of sizing under another code.
 */
import { regulationsStore } from '../../store/regulations.svelte';
import { steelSheetCode } from '../../store/steel-sheets.svelte';
import { gradeById } from '../../data/structural-grades';
import { DEFAULT_STEEL_GRADE } from '../capabilities/parametric';
import { RULE_CODES, type KnowledgeCode } from './rules';
import type { DesignBasis } from './predimension';
import type { EngineMessage } from '../../codes/message';

const LOAD: Record<string, KnowledgeCode> = { 'cirsoc101-2025-basis': 'cirsoc-101-2025' };
const STEEL: Record<string, KnowledgeCode> = { 'cirsoc301-2018': 'cirsoc-301-2018', 'en1993-1-1': 'en-1993-1-1' };
const CONCRETE: Record<string, KnowledgeCode> = { cirsoc: 'cirsoc-201-2025', 'cirsoc-2005': 'cirsoc-201-2005', eurocode: 'en-1992-1-1', 'aci-aisc': 'aci-318-19' };

export type BasisFor<T> = { ok: true; value: T } | { ok: false; refusal: EngineMessage };

/** Which codes a role binds, as given to the knowledge rules (the steel role read as the steel sheet reads it). */
export interface ProjectCodes { load: string | null; steel: string; concrete: string | null }

export function projectCodes(): ProjectCodes {
  const roles = regulationsStore.roles as Record<string, { adapterId?: string | null } | undefined>;
  return { load: roles.basis?.adapterId ?? null, steel: steelSheetCode(), concrete: roles.concrete?.adapterId ?? null };
}

/** The steel basis: load factors and resistance factors the rules have, fy from the grade the options are built in. */
export function steelBasis(codes: ProjectCodes = projectCodes(), gradeId = DEFAULT_STEEL_GRADE): BasisFor<DesignBasis> {
  const loadCode = codes.load ? LOAD[codes.load] : undefined;
  const steelCode = STEEL[codes.steel];
  if (!loadCode) return { ok: false, refusal: { key: 'knowledge.basis.noLoadCode', params: { code: codes.load ?? '—' } } };
  if (!steelCode) return { ok: false, refusal: { key: 'knowledge.basis.noSteelCode', params: { code: codes.steel } } };
  // The steel rules size by resistance factors the rules file keeps per code; a code without them cannot be sized.
  if (typeof RULE_CODES[steelCode]?.params.phiTension !== 'number') return { ok: false, refusal: { key: 'knowledge.basis.noSteelCode', params: { code: codes.steel } } };
  const fy = gradeById(gradeId)?.fy;
  return { ok: true, value: { loadCode, steelCode, ...(fy ? { steelFyMPa: fy } : {}) } };
}

/** The concrete code the rules size and review a building by. */
export function concreteCode(codes: ProjectCodes = projectCodes()): BasisFor<KnowledgeCode> {
  const code = codes.concrete ? CONCRETE[codes.concrete] : undefined;
  return code ? { ok: true, value: code } : { ok: false, refusal: { key: 'knowledge.basis.noConcreteCode', params: { code: codes.concrete ?? '—' } } };
}
