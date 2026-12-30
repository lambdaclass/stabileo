/**
 * The codes and steel a project designs to, as the knowledge rules read them. The library's
 * configurations and proportions were studied under Argentina's codes: under any other they are
 * where the sizing starts from, with the project's own load and resistance factors, and every
 * member is then checked by the project's own sheet. What stands only as a start says so.
 */
import { regulationsStore } from '../../store/regulations.svelte';
import { steelSheetCode } from '../../store/steel-sheets.svelte';
import { STEEL_SHEET_CODES, type SteelSheetCode } from '../../steel-sheets/codes';
import { gradeById } from '../../data/structural-grades';
import { loadCodeFor } from '../../codes/families';
import type { CombinationCode } from '../../codes/families/load-codes';
import type { CombinationInputs } from '../../codes/cirsoc101/combinations';
import type { LoadPlanInput } from '../../engine/loads/load-plan';
import { bindingLabel, type ProjectRegulations, type RoleBinding } from '../../codes/roles';
import { msg, type EngineMessage } from '../../codes/message';
import { tp } from '../../i18n';
import { projectAids } from '../project-aids';
import { steelBasisInput } from '../site/project-codes';
import type { KnowledgeCode } from './rules';
import type { DesignBasis } from './predimension';

const nameOf = (binding: RoleBinding): string => { const m = bindingLabel(binding); return tp(m.key, m.params as never); };

const CIRSOC_LOADS = 'cirsoc101-2025-basis';

/** Resistance factor of yielding in tension and in bending: AISC 360-22 D2 and F1, NSR-10 F.2.4.2 and F.2.6.1, γM0 of EN 1993-1-1 6.1, 1.05 of Código Estructural A22 6.1 and NTC 2018 Tab. 4.2.VII, γm0 of IS 800 Table 5, γa1 of NBR 8800 Tabela 3, E.090 4.1.1 and 6.1.1, NCh 427/1 D.2 and F.1. */
const YIELDING: Record<Exclude<SteelSheetCode, 'cirsoc301-2018'>, number> = {
  'aisc360-22': 0.9, 'nsr10-f2': 0.9, 'en1993-1-1': 1, 'is800-2007': 1 / 1.1, 'nbr8800-2024': 1 / 1.1, 'nbr8800-2008': 1 / 1.1, 'e090-2006': 0.9, 'nch427-2016': 0.9, 'ntc-acero-2023': 0.9, 'bnbc2020-steel': 0.9, 'nec15-steel': 0.9, 'cythye-2018': 0.9, 'sni1729-2020': 0.9, 'ce2021-steel': 1 / 1.05, 'ntc2018-steel': 1 / 1.05,
};

const EN_1993: ReadonlySet<SteelSheetCode> = new Set<SteelSheetCode>(['en1993-1-1', 'ce2021-steel', 'ntc2018-steel']);

/** The factors a roof's dead and maintenance loads take together, the live one leading, in the project's own combinations for steel. */
export function roofFactors(reg: ProjectRegulations): { dead: number; live: number } | null {
  const basis = loadCodeFor(reg.basis.adapterId) as CombinationCode | undefined;
  if (basis?.role !== 'basis') return null;
  const present: CombinationInputs['present'] = { L: false, Lr: true, S: false, R: false, W: false, E: false, F: false, H: false };
  const own = steelBasisInput(reg, undefined);
  const input = { regulations: reg, codeInputs: own ? { [basis.adapterId]: own } : {}, model: { loadCases: [] }, roof: { use: 'maintenance', dead: 0 } } as unknown as LoadPlanInput;
  const sums = basis.strength({ present, earthPressurePermanent: true }, input).combinations.map((c) => ({
    dead: c.terms.find((x) => x.symbol === 'D')?.factor ?? 0, live: c.terms.find((x) => x.symbol === 'Lr')?.factor ?? 0,
  }));
  return sums.filter((f) => f.live > 0).sort((a, b) => b.live - a.live || b.dead - a.dead)[0] ?? null;
}

/** What the steel options are sized on, or null when the project binds no code ready to combine loads: nothing can be sized then. */
export function steelBasis(reg: ProjectRegulations = regulationsStore.roles, sheet: SteelSheetCode = steelSheetCode(), gradeId = projectAids().steelGrade): DesignBasis | null {
  const usable = regulationsStore.usable('basis') || reg !== regulationsStore.roles;
  const uls = usable ? roofFactors(reg) : null;
  if (!uls) return null;
  const fy = gradeById(gradeId)?.fy;
  const steel = fy ? { steelFyMPa: fy, steelGradeId: gradeId } : {};
  if (reg.basis.adapterId === CIRSOC_LOADS && sheet === 'cirsoc301-2018') return { loadCode: 'cirsoc-101-2025', steelCode: 'cirsoc-301-2018', ...steel };
  return {
    steelCode: sheet === 'cirsoc301-2018' ? 'cirsoc-301-2018' : EN_1993.has(sheet) ? 'en-1993-1-1' : 'aisc-360-10',
    uls, ...(sheet === 'cirsoc301-2018' ? {} : { phi: YIELDING[sheet] }), ...steel,
    startingPoint: { loads: nameOf(reg.basis), steel: STEEL_SHEET_CODES[sheet].name },
  };
}

const CONCRETE: Record<string, KnowledgeCode> = { cirsoc: 'cirsoc-201-2025', eurocode: 'en-1992-1-1', 'bs-en1992-1-1': 'en-1992-1-1', 'ce2021-concrete': 'en-1992-1-1', 'ntc2018-concrete': 'en-1992-1-1' };

/** The proportions a concrete building is sized and reviewed by, and what to say of them when the project's code is not the one they were studied under. */
export function concreteRules(concrete = regulationsStore.roles.concrete): { code: KnowledgeCode; note: EngineMessage | null } {
  const id = concrete.adapterId;
  if (id === 'cirsoc') return { code: 'cirsoc-201-2025', note: null };
  const note = id ? msg('knowledge.basis.startingSizes', { code: nameOf(concrete) }) : msg('knowledge.basis.noConcreteBound');
  return { code: (id && CONCRETE[id]) || 'aci-318-19', note };
}
