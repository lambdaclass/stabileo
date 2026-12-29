import { combinationLabel, type CombinationInputs, type CombinationTerm, type LoadCombinationSpec, type LoadSymbol } from '../cirsoc101/combinations';
import { EngineMessageError, msg, round, type EngineMessage } from '../message';
import type { ClauseRef } from '../regulation';
import type { LoadPlanInput } from '../../engine/loads/load-plan';
import { GROUPS, MX_ADAPTER, codeInput, groupOf, type NtcBasisInput } from './inputs';
import { invalidField } from '../families/code-input-guard';
import { ratiosOf, roofRow } from './ntc-loads';
import { NTC_CRITERIOS } from './refs';

export const ACCIDENTAL = 1.1;
export const FAVOURABLE = 0.9;
/** §3.4.1 a: Group B 1.3 permanent and 1.5 variable; Group A 1.5 and 1.7. Temporary buildings take Group B's. */
export function gravityFactors(group: ReturnType<typeof groupOf>): { d: number; q: number } {
  return group === 'A' ? { d: 1.5, q: 1.7 } : { d: 1.3, q: 1.5 };
}

const REF_GRAVITY = NTC_CRITERIOS('3.4.1 a', 'factores de carga, permanentes y variables');
const REF_ACCIDENTAL = NTC_CRITERIOS('3.4.1 b', 'factor de carga accidental');
const REF_FAVOURABLE = NTC_CRITERIOS('3.4.1 c', 'acciones favorables');
const REF_COMBINE = NTC_CRITERIOS('2.3.1', 'combinaciones de acciones');
const REF_SERVICE = NTC_CRITERIOS('3.4.1 d', 'estados límite de servicio');
const REF_HAIL = NTC_CRITERIOS('7.3.1.3', 'granizo sin carga viva en cubiertas');

type Variable = 'L' | 'Lr';
interface Ratios { L: { wa: number; w: number }; Lr: { wa: number; w: number } }

export function ratiosFor(input?: LoadPlanInput): Ratios {
  const floor = ratiosOf(input?.occupancyKey) ?? { wa: 1, w: 1 };
  const roofKey = input?.roof?.use === 'occupancy' ? input.roof.occupancyKey : roofRow(Math.tan(((input?.roof?.slopeDeg ?? 0) * Math.PI) / 180) * 100);
  return { L: floor, Lr: ratiosOf(roofKey) ?? { wa: 1, w: 1 } };
}

interface Builder { out: LoadCombinationSpec[]; seen: Set<string> }
function push(b: Builder, id: string, terms: CombinationTerm[], purpose: 'strength' | 'service', refs: ClauseRef[], notes: EngineMessage[] = []) {
  const t = terms.filter((x) => Math.abs(x.factor) > 1e-12).map((x) => ({ ...x, factor: Math.round(x.factor * 1000) / 1000 }));
  const label = combinationLabel(t);
  if (b.seen.has(`${purpose}:${label}`)) return;
  b.seen.add(`${purpose}:${label}`);
  b.out.push({ id, terms: t, label, refs, notes, purpose });
}

function validGroup(input?: LoadPlanInput): void {
  const invalid = input ? invalidField(codeInput<NtcBasisInput>(input, MX_ADAPTER.basis), { group: GROUPS }) : null;
  if (invalid) throw new EngineMessageError(invalid);
}

function variablesOf(ci: CombinationInputs): Variable[] {
  const unsupported = (['F', 'H', 'R', 'T'] as const).filter((s) => (s === 'T' ? !!ci.present.T : ci.present[s]));
  if (unsupported.length) throw new EngineMessageError(msg('loads.ntc.combo.notCombined', { symbols: unsupported.join(', ') }));
  return (['L', 'Lr'] as const).filter((v) => ci.present[v]);
}

const term = (symbol: LoadSymbol, factor: number): CombinationTerm => ({ symbol, factor });

/**
 * §2.3.1 a: the most unfavourable variable action at its maximum intensity, the rest at their
 * instantaneous one; §2.3.1 b: every variable action instantaneous with one accidental action.
 * The live load cases carry Wm, so an instantaneous term is the factor times Wa/Wm.
 */
export function ntcStrength(ci: CombinationInputs, input?: LoadPlanInput): { combinations: LoadCombinationSpec[]; refs: ClauseRef[]; notes: EngineMessage[] } {
  validGroup(input);
  const vars = variablesOf(ci);
  const group = groupOf(input);
  const fc = gravityFactors(group);
  const r = ratiosFor(input);
  const b: Builder = { out: [], seen: new Set() };
  const gravityRefs = [REF_COMBINE, REF_GRAVITY];
  if (!vars.length) push(b, 'G0', [term('D', fc.d)], 'strength', gravityRefs);
  for (const lead of vars) {
    const others = vars.filter((v) => v !== lead);
    push(b, `G-${lead}`, [term('D', fc.d), term(lead, fc.q), ...others.map((v) => term(v, fc.q * r[v].wa))], 'strength', gravityRefs);
  }
  const instantaneous = (skip: Variable[] = []) => vars.filter((v) => !skip.includes(v)).map((v) => term(v, ACCIDENTAL * r[v].wa));
  const accidentalRefs = [REF_COMBINE, REF_ACCIDENTAL];
  for (const a of ['W', 'E', 'S'] as const) {
    if (!ci.present[a]) continue;
    const live = instantaneous(a === 'S' ? ['Lr'] : []);
    push(b, `A-${a}`, [term('D', ACCIDENTAL), ...live, term(a, ACCIDENTAL)], 'strength', a === 'S' ? [...accidentalRefs, REF_HAIL] : accidentalRefs);
    if (a !== 'S') push(b, `A-${a}-fav`, [term('D', FAVOURABLE), term(a, ACCIDENTAL)], 'strength', [...accidentalRefs, REF_FAVOURABLE]);
  }
  const notes: EngineMessage[] = [msg(group === 'A' ? 'loads.ntc.combo.groupA' : group === 'temporary' ? 'loads.ntc.combo.temporary' : 'loads.ntc.combo.groupB', { d: fc.d, q: fc.q })];
  if (vars.length) notes.push(msg('loads.ntc.combo.intensities', { waL: round(r.L.wa, 3), waLr: round(r.Lr.wa, 3) }));
  if (ci.present.W || ci.present.E) notes.push(msg('loads.ntc.combo.favourable'));
  return { combinations: b.out, refs: [REF_COMBINE, REF_GRAVITY, REF_ACCIDENTAL], notes };
}

/** §3.4.1 d: factor 1; §2.3.1 a: the long-term effects at the mean intensity W. */
export function ntcService(ci: CombinationInputs, input?: LoadPlanInput): LoadCombinationSpec[] {
  validGroup(input);
  const vars = variablesOf(ci);
  const r = ratiosFor(input);
  const b: Builder = { out: [], seen: new Set() };
  push(b, 'S-max', [term('D', 1), ...vars.map((v) => term(v, 1))], 'service', [REF_SERVICE]);
  if (vars.length) push(b, 'S-mean', [term('D', 1), ...vars.map((v) => term(v, r[v].w))], 'service', [REF_SERVICE, REF_COMBINE], [msg('loads.ntc.combo.mean')]);
  for (const a of ['W', 'E'] as const) {
    if (ci.present[a]) push(b, `S-${a}`, [term('D', 1), ...vars.map((v) => term(v, r[v].wa)), term(a, 1)], 'service', [REF_SERVICE]);
  }
  return b.out;
}
