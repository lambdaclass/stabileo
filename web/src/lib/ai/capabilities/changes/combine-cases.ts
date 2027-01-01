import { EngineMessageError } from '../../../codes/message';
import { loadCodeFor, withOrigin } from '../../../codes/families';
import type { CombinationCode } from '../../../codes/families/load-codes';
import type { CombinationOrigin } from '../../../codes/families/origin';
import { statedInput } from '../../../codes/families/stated-input';
import { combinationLabel, type LoadCombinationSpec, type LoadSymbol } from '../../../codes/cirsoc101/combinations';
import { presentSymbols, symbolOfCase, type CombinationCase } from '../../../engine/loads/combination-cases';
import { loadCasesOutOfCombinations } from '../../../engine/loads/uncombined-cases';
import type { ResultScopes } from '../../../engine/result-scopes';
import type { Json } from '../snapshot-json';
import { nextRow, plain } from './snap';

interface Factor { caseId: number; factor: number }
interface Combo { id: number; name: string; factors: Factor[]; origin?: CombinationOrigin; method?: string }
type Purpose = CombinationOrigin['purpose'];
/** One way an action enters a combination: its cases, for a factor of 1 of the action. */
interface Way { factors: Factor[]; label: string }

const DIRECTIONAL: ReadonlySet<LoadSymbol> = new Set(['W', 'Wa', 'E']);
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const factorOf = (c: Combo, caseId: number) => c.factors.filter((f) => f.caseId === caseId).reduce((s, f) => s + f.factor, 0);
const keyOf = (l: readonly Factor[]) => l.filter((f) => f.factor !== 0).map((f) => `${f.caseId}:${+f.factor.toFixed(6)}`).sort().join(' ');
const purposeOf = (c: Combo): Purpose => c.origin?.purpose ?? 'strength';
const linear = (c: Combo) => !c.method || c.method === 'linear';
const outside = (snap: Json) => loadCasesOutOfCombinations(snap as never);

/** What each action of a combination is multiplied by; a direction counts by its size. */
function bySymbol(c: Combo, symbols: ReadonlyMap<number, LoadSymbol>): Map<LoadSymbol, number> {
  const out = new Map<LoadSymbol, number>();
  for (const { caseId } of c.factors) {
    const s = symbols.get(caseId), f = factorOf(c, caseId);
    if (s && f !== 0) out.set(s, DIRECTIONAL.has(s) ? Math.max(Math.abs(f), out.get(s) ?? 0) : f);
  }
  return out;
}

const termsOf = (rule: LoadCombinationSpec) => rule.terms.filter((t) => t.factor !== 0);

/** Whether a combination is the rule without the new action. An earthquake's vertical part is written into D, so beside one D only has to be on the same side of 1. */
function isRuleWithout(rule: LoadCombinationSpec, left: LoadSymbol, has: ReadonlyMap<LoadSymbol, number>): boolean {
  const asks = new Map(termsOf(rule).filter((t) => t.symbol !== left).map((t) => [t.symbol, DIRECTIONAL.has(t.symbol) ? Math.abs(t.factor) : t.factor]));
  return asks.size === has.size && [...asks].every(([s, f]) => {
    const g = has.get(s);
    return g !== undefined && (near(f, g) || (s === 'D' && asks.has('E') && f >= 1 === g >= 1));
  });
}

/** The ways the model's combinations already take an action in: its directions, its alternatives, its cases together. */
function waysOf(combos: readonly Combo[], symbol: LoadSymbol, symbols: ReadonlyMap<number, LoadSymbol>, names: ReadonlyMap<number, string>): Way[] {
  const ways = new Map<string, Way>();
  for (const c of combos) {
    const own = [...new Set(c.factors.map((f) => f.caseId))].filter((id) => symbols.get(id) === symbol).map((caseId) => ({ caseId, factor: factorOf(c, caseId) })).filter((f) => f.factor !== 0);
    if (!own.length) continue;
    const most = Math.max(...own.map((f) => Math.abs(f.factor)));
    const factors = own.map((f) => ({ ...f, factor: f.factor / most }));
    ways.set(keyOf(factors), { factors, label: factors.map((f) => `${f.factor < 0 ? '−' : ''}${names.get(f.caseId)}`).join(' + ') });
  }
  return [...ways.values()];
}

/** The rules of a code for those actions; none where it does not combine one of them. */
function rulesOf(basis: CombinationCode, purpose: Purpose, present: ReturnType<typeof presentSymbols>, settings: unknown): LoadCombinationSpec[] {
  try {
    return purpose === 'strength' ? basis.strength({ present }, statedInput(basis, settings)).combinations : basis.service({ present });
  } catch (e) {
    if (e instanceof EngineMessageError) return [];
    throw e;
  }
}

function fileInScopes(snap: Json, made: ReadonlyArray<{ id: number; purpose: Purpose }>): void {
  const scopes = snap.resultScopes as ResultScopes | undefined;
  if (!scopes || !made.length) return;
  const of = (p: Purpose) => made.filter((m) => m.purpose === p).map((m) => m.id);
  const service = scopes.envelopes?.find((e) => e.purpose === 'service');
  snap.resultScopes = {
    ...scopes,
    ...(scopes.active ? { active: [...scopes.active, ...of('strength')] } : {}),
    ...(service ? { envelopes: scopes.envelopes!.map((e) => (e === service ? { ...e, comboIds: [...e.comboIds, ...of('service')] } : e)) } : {}),
  };
}

/**
 * The load cases an edit loaded and left out of every combination, taken into the model's own:
 * beside the cases of the same action where there are, else by the rules of the code that wrote
 * them, or of the project's. Without it design and checks would never see what was just added.
 * Returns the names of the ones nothing says how to combine.
 */
export function combineLeftOut(snap: Json, before: Json, projectBasis?: string): string[] {
  const stated = (snap.regulations as { roles?: { basis?: { adapterId?: string; settings?: unknown } } } | undefined)?.roles?.basis;
  const was = new Set(outside(before).map((c) => c.id));
  const left = outside(snap).filter((c) => !was.has(c.id));
  if (!left.length) return [];
  const cases = plain<CombinationCase>(snap, 'loadCases');
  const names = new Map(cases.map((c) => [c.id, c.name]));
  const symbols = new Map(cases.flatMap((c) => { const s = symbolOfCase(c); return s ? [[c.id, s] as const] : []; }));
  let combos = [...plain<Combo>(snap, 'combinations')];
  const made: Array<{ id: number; purpose: Purpose }> = [];
  const add = (c: Omit<Combo, 'id'>, purpose: Purpose) => {
    const key = keyOf(c.factors);
    if (combos.some((k) => linear(k) && purposeOf(k) === purpose && keyOf(k.factors) === key)) return;
    const id = nextRow(snap, 'combinations', combos.map((k) => k.id));
    combos.push({ ...c, id });
    made.push({ id, purpose });
  };

  for (const symbol of new Set(left.map((c) => symbols.get(c.id)!))) {
    const mine = left.filter((c) => symbols.get(c.id) === symbol), ids = new Set(mine.map((c) => c.id));
    const uses = (id: number) => combos.filter((c) => linear(c) && factorOf(c, id) !== 0);
    const peer = cases.filter((c) => symbols.get(c.id) === symbol && !ids.has(c.id) && uses(c.id).length).sort((a, b) => uses(b.id).length - uses(a.id).length)[0];
    const apart = DIRECTIONAL.has(symbol) || mine.some((c) => c.alternatives || c.pattern) || !!peer?.alternatives || !!peer?.pattern;
    if (peer && !apart) {
      const taking = new Set(uses(peer.id));
      combos = combos.map((c) => (taking.has(c) ? { ...c, factors: [...c.factors, ...mine.map(({ id }) => ({ caseId: id, factor: factorOf(c, peer.id) }))] } : c));
      continue;
    }
    if (peer) {
      const alone = uses(peer.id).filter((c) => c.factors.every((f) => f.caseId === peer.id || f.factor === 0 || symbols.get(f.caseId) !== symbol));
      for (const c of alone.length ? alone : uses(peer.id)) {
        for (const m of mine) add({ name: `${c.name.split(` (${peer.name}`)[0]!} (${m.name})`, factors: c.factors.map((f) => (f.caseId === peer.id ? { ...f, caseId: m.id } : f)), ...(c.origin ? { origin: c.origin } : {}) }, purposeOf(c));
      }
      continue;
    }
    const own: Way[] = !apart ? [{ factors: mine.map(({ id }) => ({ caseId: id, factor: 1 })), label: '' }]
      : mine.flatMap((c) => (symbol === 'E' ? [1, -1] : [1]).map((sense) => ({ factors: [{ caseId: c.id, factor: sense }], label: `${sense < 0 ? '−' : ''}${c.name}` })));
    const taken = new Set(combos.flatMap((c) => c.factors.filter((f) => f.factor !== 0).map((f) => f.caseId)));
    const present = presentSymbols(cases.filter((c) => taken.has(c.id) || ids.has(c.id)));
    for (const purpose of ['strength', 'service'] as const) {
      const written = combos.filter((c) => linear(c) && purposeOf(c) === purpose);
      const code = [...written.map((c) => c.origin?.code), projectBasis].map((id) => loadCodeFor(id)).find((m) => m?.role === 'basis') as CombinationCode | undefined;
      if (!code || !written.length) continue;
      for (const rule of rulesOf(code, purpose, present, stated?.adapterId === code.adapterId ? stated.settings : undefined)) {
        const term = termsOf(rule).find((x) => x.symbol === symbol);
        if (!term) continue;
        const { origin } = withOrigin(rule, code);
        const like = written.filter((c) => isRuleWithout(rule, symbol, bySymbol(c, symbols)));
        if (like.length) {
          for (const c of like) for (const w of own) add({ name: `${c.name} + ${combinationLabel([term])}${w.label && ` (${w.label})`}`, factors: [...c.factors, ...w.factors.map((f) => ({ ...f, factor: f.factor * term.factor }))], origin }, purpose);
          continue;
        }
        const slots = termsOf(rule).map((x) => ({ x, ways: x === term ? own : waysOf(written, x.symbol, symbols, names) }));
        let picks: Way[] = [{ factors: [], label: '' }];
        for (const { x, ways } of slots) {
          picks = picks.flatMap((p) => ways.map((w) => ({
            factors: [...p.factors, ...w.factors.map((f) => ({ ...f, factor: f.factor * x.factor }))],
            label: [p.label, ways.length > 1 || (x === term && w.label) ? w.label : ''].filter(Boolean).join(', '),
          })));
        }
        for (const p of picks) add({ name: `${combinationLabel(termsOf(rule))}${p.label && ` (${p.label})`}`, factors: p.factors, origin }, purpose);
      }
    }
  }
  snap.combinations = combos;
  fileInScopes(snap, made);
  return outside(snap).filter((c) => !was.has(c.id)).map((c) => c.name);
}
