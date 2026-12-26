/**
 * Where a model this server solves differs from the project it came from. The server runs the
 * app's Basic 3D solve; a project made in Stabileo PRO can hold what that solve leaves out or
 * reads differently. Each difference is one of:
 *   refused     the result would be for another structure: no analysis here, accepted or not;
 *   simplified  an assumption changes: analysed only after the import accepts it, and every
 *               answer, report, view and bundle says so;
 *   kept        honoured, but not what an answer would otherwise suggest: said in every answer.
 */
import { modelStore } from '../store/model.svelte';
import { uiStore } from '../store/ui.svelte';
import { selfWeightPlan } from './answers';
import { ToolRefusal, type StoredModel } from './workspace';

export type DifferenceKind = 'refused' | 'simplified' | 'kept';
export interface Difference { feature: string; kind: DifferenceKind; detail: string }

const RESTRAINTS = ['tx', 'ty', 'tz', 'rx', 'ry', 'rz'] as const;

const rule = (w: { caseId: number; direction?: string; factor?: number; groupId?: number; elements?: number[]; exceptGroupId?: number }) =>
  JSON.stringify([w.caseId, w.direction ?? 'Z', w.factor ?? -1, w.groupId ?? null, w.elements ? [...w.elements].sort((a, b) => a - b) : null, w.exceptGroupId ?? null]);

/** The differences of the model in the stores, as it is now. */
export function differencesOf(selfWeight: boolean): Difference[] {
  const m = modelStore.model;
  const out: Difference[] = [];
  const shells = (m.plates?.size ?? 0) + (m.quads?.size ?? 0);
  if (shells) out.push({ feature: 'shells', kind: 'refused', detail: `${shells} plate or shell element(s): this server analyses members only, and the app's Basic solve it runs does not take shells. Open the project in Stabileo PRO.` });
  const local = [...modelStore.supports.values()].filter((s) => (s as { dofFrame?: string }).dofFrame === 'local' && RESTRAINTS.some((k) => (s as { dofRestraints?: Record<string, boolean> }).dofRestraints?.[k]));
  if (local.length) out.push({ feature: 'local_axis_supports', kind: 'refused', detail: `Support(s) at node(s) ${local.map((s) => s.nodeId).join(', ')} restrain in a member's local axes, which the engine solves today as global restraints (issue #2949): the result would be for other supports.` });
  const constraints = m.constraints?.length ?? 0;
  if (constraints) out.push({ feature: 'constraints', kind: 'simplified', detail: `${constraints} constraint(s) (rigid diaphragms, equal or tied degrees of freedom) are left out: the app's Basic solve does not take them.` });
  const connectors = m.connectors?.size ?? 0;
  if (connectors) out.push({ feature: 'connectors', kind: 'simplified', detail: `${connectors} connector element(s) are left out: the app's Basic solve does not take them.` });
  const stated = m.analysis?.selfWeight ?? [];
  if (stated.length) {
    const basic = selfWeightPlan(selfWeight).analysis?.selfWeight ?? [];
    const a = stated.map(rule).sort().join('|');
    const b = basic.map(rule).sort().join('|');
    if (a !== b) out.push({ feature: 'self_weight_rule', kind: 'simplified', detail: `The project states its own self-weight (in case(s) ${[...new Set(stated.map((w) => w.caseId))].join(', ')}); this server applies the Basic rule instead (${basic.length ? `case ${[...new Set(basic.map((w) => w.caseId))].join(', ')}` : 'none'}).` });
  }
  const spectral = m.loadCases.filter((c) => !!c.spectral);
  if (spectral.length) out.push({ feature: 'spectral_cases', kind: 'simplified', detail: `Response-spectrum case(s) ${spectral.map((c) => `${c.id} "${c.name}"`).join(', ')} are not computed here; combinations that use them leave them out.` });
  const s = m.analysis ?? {};
  if (s.perCombination === 'pdelta') out.push({ feature: 'combinations_pdelta', kind: 'kept', detail: 'The project solves each combination with P-Delta (second order) on its own factored loads; combination results here are those, not linear superpositions.' });
  if (s.combinationMethod === 'superpose') out.push({ feature: 'combination_method', kind: 'kept', detail: 'The project superposes case results for combinations even with one-way members or lifting supports.' });
  if (s.shearDeformation === 'none') out.push({ feature: 'shear_deformation', kind: 'kept', detail: 'The project leaves shear deformation out: members deform in bending only.' });
  if (typeof s.beamTorsion === 'number') out.push({ feature: 'beam_torsion', kind: 'kept', detail: `The project multiplies the torsion constant of concrete beams by ${s.beamTorsion}.` });
  if (uiStore.axisConvention3D === 'leftHand') out.push({ feature: 'left_hand_axes', kind: 'kept', detail: 'The project uses left-hand global axes; every result is in them.' });
  return out;
}

/** What answers carry about the model: every difference, and whether its simplifications were accepted. */
export function differencesField(m: StoredModel): Record<string, unknown> {
  const d = m.differences ?? [];
  if (!d.length) return {};
  return {
    differs_from_project: {
      accepted: d.filter((x) => x.kind === 'simplified').every((x) => (m.acceptedSimplifications ?? []).includes(x.feature)),
      accepted_features: m.acceptedSimplifications ?? [],
      differences: d,
      reading: d.some((x) => x.kind === 'simplified')
        ? 'These results are of the model with the simplifications listed, not of the project as Stabileo PRO solves it.'
        : 'Settings of the project that the results follow.',
    },
  };
}

/** Refuses an analysis of a model whose results would not be of the project, unless the import accepted its simplifications. */
export function requireAnalysable(m: StoredModel): void {
  const d = m.differences ?? [];
  const refused = d.filter((x) => x.kind === 'refused');
  if (refused.length) throw new ToolRefusal(`This model cannot be analysed here: ${refused.map((x) => x.detail).join(' ')}`, 'Open the project in the Stabileo app.');
  const accepted = m.acceptedSimplifications ?? [];
  const pending = d.filter((x) => x.kind === 'simplified' && !accepted.includes(x.feature));
  if (pending.length) {
    const later = accepted.length > 0;
    throw new ToolRefusal(`Analysing this model here changes assumptions of the project${later ? ' beyond the simplifications accepted on import' : ''}: ${pending.map((x) => x.detail).join(' ')} Its results would not be those of the project.`, later ? 'The acceptance given on import covers only what it listed. Undo the change that brought this in, or import the project again with accept_simplifications: true.' : 'If that is acceptable, import it again with accept_simplifications: true; every answer will then say what was simplified. Otherwise open it in the Stabileo app.');
  }
}

/** For the analyses that run on the model already loaded: its differences brought up to date, then the same refusal. */
export function requireLoadedAnalysable(m: StoredModel): void {
  m.differences = differencesOf(m.selfWeight);
  requireAnalysable(m);
}
