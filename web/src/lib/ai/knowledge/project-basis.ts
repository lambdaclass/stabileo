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
import { bindingLabel, type RoleBinding } from '../../codes/roles';
import { tp } from '../../i18n';

const LOAD: Record<string, KnowledgeCode> = { 'cirsoc101-2025-basis': 'cirsoc-101-2025' };
const STEEL: Record<string, KnowledgeCode> = { 'cirsoc301-2018': 'cirsoc-301-2018', 'en1993-1-1': 'en-1993-1-1' };
const CONCRETE: Record<string, KnowledgeCode> = { cirsoc: 'cirsoc-201-2025', 'cirsoc-2005': 'cirsoc-201-2005', eurocode: 'en-1992-1-1', 'aci-aisc': 'aci-318-19' };

export type BasisFor<T> = { ok: true; value: T } | { ok: false; refusal: EngineMessage };

/** Which codes a role binds, as given to the knowledge rules (the steel role read as the steel sheet reads it). */
export interface ProjectCodes { load: string | null; steel: string; concrete: string | null }

/**
 * The project's codes as the app can use them: a load basis or a concrete code only when its role is
 * usable (bound, supported, configured; `regulationsStore.usable`, `concreteDesignCode`), the steel
 * as the steel sheet reads it. A role not usable reads as none, so it is refused, not replaced.
 */
export function projectCodes(): ProjectCodes & { concreteProblem?: EngineMessage } {
  const roles = regulationsStore.roles as Record<string, { adapterId?: string | null } | undefined>;
  const concrete = regulationsStore.concreteDesignCode();
  const problem = concrete ? null : regulationsStore.concreteDesignProblem();
  return {
    load: regulationsStore.usable('basis') ? roles.basis?.adapterId ?? null : null,
    steel: steelSheetCode(),
    concrete: concrete ?? null,
    ...(problem ? { concreteProblem: problem } : {}),
  };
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

const nameOf = (binding: RoleBinding): string => { const m = bindingLabel(binding); return tp(m.key, m.params as never); };

/** What the panel says when the library has no options under the project's codes, each code by the name Regulations shows. */
export function refusalText(refusal: EngineMessage): string {
  const role = refusal.key === 'knowledge.basis.noLoadCode' ? 'basis' : refusal.key === 'knowledge.basis.noSteelCode' ? 'steel' : null;
  const binding = role && regulationsStore.roles[role];
  const named = binding && binding.adapterId === refusal.params?.code ? { ...refusal.params, code: nameOf(binding) } : refusal.params;
  return tp(refusal.key, named as never);
}

/** Why a shed's wind and earthquake cannot be computed for a site under the codes bound, or null: they are computed by CIRSOC 102-2025 and INPRES-CIRSOC 103-2018, which an unbound seismic role takes. */
export function siteProblem(): { wind: string; seismic: string } | null {
  const { wind, seismic } = regulationsStore.roles;
  if (wind.adapterId === 'cirsoc102-2025' && (seismic.adapterId === null || seismic.adapterId === 'inpres103-2018')) return null;
  return { wind: nameOf(wind), seismic: nameOf(seismic) };
}

/** What the AI can be offered on this project: the studied options and the loads of a site, each only under the codes it is computed by. */
export interface ProjectAids { library: boolean; site: true | { wind: string; seismic: string } }
export const EVERY_AID: ProjectAids = { library: true, site: true };
export function projectAids(): ProjectAids {
  return { library: steelBasis().ok, site: siteProblem() ?? true };
}

/** The concrete code the rules size and review a building by. */
export function concreteCode(codes: ProjectCodes & { concreteProblem?: EngineMessage } = projectCodes()): BasisFor<KnowledgeCode> {
  // The project's own reason first (unbound, unsupported, incomplete), else the rules not covering it.
  if (!codes.concrete && codes.concreteProblem) return { ok: false, refusal: codes.concreteProblem };
  const code = codes.concrete ? CONCRETE[codes.concrete] : undefined;
  return code ? { ok: true, value: code } : { ok: false, refusal: { key: 'knowledge.basis.noConcreteCode', params: { code: codes.concrete ?? '—' } } };
}
