import { combinationLabel, type CombinationInputs, type CombinationTerm, type LoadCombinationSpec, type LoadSymbol } from '../cirsoc101/combinations';
import { EngineMessageError, msg, type EngineMessage } from '../message';
import { invalidField } from '../families/code-input-guard';
import type { ClauseRef } from '../regulation';
import type { LoadPlanInput } from '../../engine/loads/load-plan';
import { BASIS_DEFAULTS, BR_ADAPTER, codeInput, type FactorTable, type NbrBasisInput } from './inputs';
import { psiGroupOf, TYPE_ONE_LIMIT_KNM2, type PsiGroup } from './nbr-loads';
import { NBR_6118, NBR_8681, NBR_8800 } from './refs';
const TABLES: readonly FactorTable[] = ['nbr6118', 'nbr8800', 'nbr8681'];

export type Psi = readonly [number, number, number];
type Variable = 'L' | 'Lr' | 'W' | 'T';
const VARIABLES: readonly Variable[] = ['L', 'Lr', 'W', 'T'];

/** NBR 6118:2023 Tabela 11.2 and NBR 8800:2024 Tabela 2, the same values. */
export const PSI: Readonly<Record<PsiGroup | 'wind' | 'thermal', Psi>> = {
  restricted: [0.5, 0.4, 0.3], public: [0.7, 0.6, 0.4], storage: [0.8, 0.7, 0.6], wind: [0.6, 0.3, 0], thermal: [0.6, 0.5, 0.3],
};

export interface Factors {
  table: FactorTable; gSup: number; gInf: number; gExc: number; qExc: number; q: (v: Variable) => number;
  /** NBR 8681's grouped table only: the building type, by the largest live load. */
  type?: 1 | 2; refs: ClauseRef[];
}

export function factorsOf(table: FactorTable, maxLoKNm2: number | undefined): Factors {
  if (table === 'nbr8800') {
    const type = (maxLoKNm2 ?? 0) > TYPE_ONE_LIMIT_KNM2 ? 1 : 2;
    return {
      table, type, gSup: type === 1 ? 1.35 : 1.4, gInf: 1, gExc: type === 1 ? 1.15 : 1.2, qExc: 1, q: (v) => (v === 'W' ? 1.4 : v === 'T' ? 1.2 : 1.5),
      refs: [NBR_8800('Tabela 1', 'coeficientes de ponderação das ações'), NBR_8800('Tabela 2', 'fatores de combinação e de redução')],
    };
  }
  if (table === 'nbr8681') {
    const type = (maxLoKNm2 ?? 0) > TYPE_ONE_LIMIT_KNM2 ? 1 : 2;
    return {
      table, type, gSup: type === 1 ? 1.35 : 1.4, gInf: 1, gExc: type === 1 ? 1.15 : 1.2, qExc: 1, q: () => (type === 1 ? 1.5 : 1.4),
      refs: [NBR_8681('Tabela 2', 'ações permanentes diretas agrupadas'), NBR_8681('Tabela 5', 'ações variáveis consideradas conjuntamente')],
    };
  }
  return {
    table, gSup: 1.4, gInf: 1, gExc: 1.2, qExc: 1, q: (v) => (v === 'T' ? 1.2 : 1.4),
    refs: [NBR_6118('Tabela 11.1', 'coeficiente γf = γf1·γf3'), NBR_6118('Tabela 11.2', 'valores do coeficiente γf2')],
  };
}

export function psiSet(input?: LoadPlanInput): Record<Variable, Psi> & { group: PsiGroup } {
  const floor = input ? psiGroupOf(input.occupancyKey) : undefined;
  const roof = input?.roof?.use === 'occupancy' ? psiGroupOf(input.roof.occupancyKey) : undefined;
  const groups = [floor, roof].filter((g): g is PsiGroup => g !== undefined);
  const rank: PsiGroup[] = ['restricted', 'public', 'storage'];
  const group = groups.length ? rank[Math.max(...groups.map((g) => rank.indexOf(g)))]! : 'public';
  return { L: PSI[group], Lr: PSI.storage, W: PSI.wind, T: PSI.thermal, group };
}

const TABLE_NOTE: Readonly<Record<FactorTable, string>> = {
  nbr6118: 'loads.nbr.combo.table.nbr6118', nbr8800: 'loads.nbr.combo.table.nbr8800', nbr8681: 'loads.nbr.combo.table.nbr8681',
};
const PSI_NOTE: Readonly<Record<PsiGroup, string>> = {
  restricted: 'loads.nbr.combo.psi.restricted', public: 'loads.nbr.combo.psi.public', storage: 'loads.nbr.combo.psi.storage',
};

const REF_FORM = NBR_8681('5.1.3.1', 'combinações últimas normais');
const REF_EXC = NBR_6118('Tabela 11.3', 'combinações últimas excepcionais, nota b');
const REF_SERVICE = NBR_6118('Tabela 11.4', 'combinações de serviço');

function subsets<T>(xs: readonly T[]): T[][] {
  return xs.reduce<T[][]>((acc, x) => [...acc, ...acc.map((s) => [...s, x])], [[]]);
}

interface Builder { out: LoadCombinationSpec[]; seen: Set<string> }
function push(b: Builder, id: string, terms: CombinationTerm[], purpose: 'strength' | 'service', refs: ClauseRef[], notes: EngineMessage[] = []) {
  const t = terms.filter((x) => Math.abs(x.factor) > 1e-12).map((x) => ({ ...x, factor: Math.round(x.factor * 1e6) / 1e6 }));
  const label = combinationLabel(t);
  if (b.seen.has(`${purpose}:${label}`)) return;
  b.seen.add(`${purpose}:${label}`);
  b.out.push({ id, terms: t, label, refs, notes, purpose });
}

const permanent = (ci: CombinationInputs, g: number): CombinationTerm[] => [
  { symbol: 'D', factor: g },
  ...(ci.present.H ? [{ symbol: 'H' as LoadSymbol, factor: g }] : []),
  ...(ci.present.F ? [{ symbol: 'F' as LoadSymbol, factor: g }] : []),
];

function variablesOf(ci: CombinationInputs): Variable[] {
  const unsupported = (['S', 'R'] as const).filter((s) => ci.present[s]);
  if (unsupported.length) throw new EngineMessageError(msg('loads.nbr.combo.notCombined', { symbols: unsupported.join(', ') }));
  return VARIABLES.filter((v) => (v === 'T' ? !!ci.present.T : ci.present[v]));
}

function companionsOf(others: readonly Variable[], notActing: boolean): Variable[][] {
  return notActing ? subsets(others) : [[...others]];
}

export function tableOf(input?: LoadPlanInput): FactorTable {
  const given = input ? codeInput<NbrBasisInput>(input, BR_ADAPTER.basis) : {};
  const invalid = invalidField(given, { table: TABLES });
  if (invalid) throw new EngineMessageError(invalid);
  return given.table ?? BASIS_DEFAULTS.table;
}

export function nbrStrength(ci: CombinationInputs, input?: LoadPlanInput): { combinations: LoadCombinationSpec[]; refs: ClauseRef[]; notes: EngineMessage[] } {
  const vars = variablesOf(ci);
  const f = factorsOf(tableOf(input), ci.maxLoKNm2);
  const psi = psiSet(input);
  const notActing = ci.notActing ?? false;
  const refs = [REF_FORM, ...f.refs];
  const b: Builder = { out: [], seen: new Set() };
  const lowered = (lead: Variable | 'E') => lead === 'W' || lead === 'E';
  if (!vars.length) push(b, 'N0', permanent(ci, f.gSup), 'strength', refs);
  for (const lead of vars) {
    companionsOf(vars.filter((v) => v !== lead), notActing).forEach((set, k) => {
      const q: CombinationTerm[] = [
        { symbol: lead as LoadSymbol, factor: f.q(lead) },
        ...set.map((v) => ({ symbol: v as LoadSymbol, factor: f.q(v) * psi[v][0] })),
      ];
      push(b, `N-${lead}-${k + 1}`, [...permanent(ci, f.gSup), ...q], 'strength', refs);
      if (lowered(lead)) push(b, `N-${lead}-${k + 1}-inf`, [...permanent(ci, f.gInf), ...q], 'strength', refs);
    });
  }
  if (ci.present.E) {
    const excRefs = [NBR_8681('5.1.3', 'combinações últimas excepcionais'), REF_EXC, ...f.refs];
    const others = vars.filter((v) => v !== 'W' && psi[v][0] > 0 && !(v === 'T' && f.table === 'nbr6118'));
    companionsOf(others, notActing).forEach((set, k) => {
      const q = set.map((v) => ({ symbol: v as LoadSymbol, factor: f.qExc * psi[v][0] }));
      for (const [tag, g] of [['', f.gExc], ['-inf', f.gInf]] as const) {
        push(b, `E-${k + 1}${tag}`, [...permanent(ci, g), { symbol: 'E', factor: 1 }, ...q], 'strength', excRefs);
      }
    });
  }
  const notes: EngineMessage[] = [msg(TABLE_NOTE[f.table], { g: f.gSup, type: f.type ?? '' })];
  if (vars.includes('L')) notes.push(msg(PSI_NOTE[psi.group], { psi0: psi.L[0] }));
  if (vars.includes('Lr')) notes.push(msg('loads.nbr.combo.roofPsi'));
  if (ci.present.E) notes.push(msg('loads.nbr.combo.seismic', { g: f.gExc }));
  if (ci.present.E && vars.includes('T') && f.table === 'nbr6118') notes.push(msg('loads.nbr.combo.seismicNoTemperature'));
  if (f.table === 'nbr8681') notes.push(msg('loads.nbr.combo.edition'));
  return { combinations: b.out, refs, notes };
}

export function nbrService(ci: CombinationInputs, input?: LoadPlanInput): LoadCombinationSpec[] {
  const vars = variablesOf(ci);
  const psi = psiSet(input);
  const notActing = ci.notActing ?? false;
  const b: Builder = { out: [], seen: new Set() };
  const refs = [REF_SERVICE];
  for (const lead of vars) {
    const others = vars.filter((v) => v !== lead);
    companionsOf(others, notActing).forEach((set, k) => {
      push(b, `R-${lead}-${k + 1}`, [...permanent(ci, 1), { symbol: lead as LoadSymbol, factor: 1 }, ...set.map((v) => ({ symbol: v as LoadSymbol, factor: psi[v][1] }))], 'service', refs);
    });
    if (psi[lead][1] > 0) {
      companionsOf(others.filter((v) => psi[v][2] > 0), notActing).forEach((set, k) => {
        push(b, `F-${lead}-${k + 1}`, [...permanent(ci, 1), { symbol: lead as LoadSymbol, factor: psi[lead][1] }, ...set.map((v) => ({ symbol: v as LoadSymbol, factor: psi[v][2] }))], 'service', refs);
      });
    }
  }
  push(b, 'QP', [...permanent(ci, 1), ...vars.filter((v) => psi[v][2] > 0).map((v) => ({ symbol: v as LoadSymbol, factor: psi[v][2] }))], 'service', refs);
  return b.out;
}
