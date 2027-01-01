/**
 * The unfactored response the sheets' deflection checks read (`rc-sheets/deflection.ts`), by load
 * group: the dead cases, the live cases, and the roof live, snow and rain cases, each at 1.0 from
 * the cases solved apart. A beam span's comes from its own moment diagram; a slab panel's from its
 * shells' vertical displacements, measured from its supporting edges when beams or walls hold all
 * four, from its root when it is a cantilever, else from its corners. A member bedded on its supports (a
 * mat, a grade beam held at every node) is not checked.
 */
import { caseNameOf, caseNameShown, namedCombinations } from '../axes/case-names';
import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { gravityTerms, loadedCaseIds } from './gravity-sum';
import { sumCases, type CaseSumRefusal } from './case-sum';
import { engineText, keyText } from '../rc-sheets/criteria';
import { isCompositeCase } from '../engine/loads/combination-cases';
import { uzAt, type DeflectionModel } from '../engine/detailing/slab-deflection';
import { beamDemands, slabDemands, type DemandGroup, type DemandInput, type DemandSet } from '../rc-sheets/demands';
import { DEFAULT_SUSTAINED, cantileverRoot, chordCurve, governingChordStations, slabEdges, type LoadState, type Serviceable, type ServiceRefusal, type ServiceSpan, type SlabEdges } from '../rc-sheets/deflection';
import type { BeamDemand } from '../rc-sheets/beam-row';
import type { SlabDemand, SlabFace } from '../rc-sheets/slab-row';
import type { LevelGeometry } from '../rc-sheets/slab-plan';
import type { AnalysisResults3D } from '../engine/types-3d';

type Group = 'dead' | 'live' | 'roof';
const GROUPS: readonly Group[] = ['dead', 'live', 'roof'];
const TYPES: Record<Group, readonly string[]> = { dead: ['D'], live: ['L'], roof: ['LR', 'S', 'R'] };

export interface ServiceGroups {
  combined?: true;
  results: Partial<Record<Group, AnalysisResults3D>>;
  names: Record<Group, string>;
  psiCombo?: number;
  /** The sustained group is the generated D + ψ·L at this ψ, named by the steps, not by a combination. */
  generatedShare?: number;
}

/**
 * The live load's share in the project's sustained service combination: a service combination
 * with only dead cases at 1.0 and live cases at one factor below 1.0 (EN 1990's quasi-permanent
 * G + ψ2·Q, ASCE 7's D + 0.5L), the largest where several state one. Undefined where the project has none.
 */
export function sustainedShare(): number | undefined {
  const caseType = new Map(modelStore.loadCases.map((c) => [c.id, (c.type || '').toUpperCase()]));
  const serviceIds = new Set((modelStore.resultScopes?.envelopes ?? []).filter((e) => e.purpose === 'service').flatMap((e) => e.comboIds));
  const found: number[] = [];
  for (const c of modelStore.combinations) {
    if (c.origin?.purpose !== 'service' && !serviceIds.has(c.id)) continue;
    const used = c.factors.filter((f) => f.factor !== 0);
    const live = used.filter((f) => caseType.get(f.caseId) === 'L');
    const dead = used.filter((f) => caseType.get(f.caseId) === 'D');
    if (!live.length || !dead.length || live.length + dead.length !== used.length) continue;
    if (dead.some((f) => Math.abs(f.factor - 1) > 1e-6)) continue;
    const psi = live[0]!.factor;
    if (psi > 0 && psi < 1 - 1e-6 && live.every((f) => Math.abs(f.factor - psi) < 1e-6)) found.push(psi);
  }
  return found.length ? Math.max(...found) : undefined;
}

type Read<T> = { sets: T; refusal?: ServiceRefusal };

const refusalOf = (r: CaseSumRefusal): ServiceRefusal => (r.kind === 'engine' ? { cases: r.cases, message: r.detail ? engineText(r.detail) : keyText('caseSum.noResult') } : r.kind === 'composite' ? { cases: r.cases, composite: true } : { cases: r.cases });

export function readServiceGroups(): Read<ServiceGroups | null> {
  const perCase = resultsStore.perCase3D;
  if (modelStore.loadCases.some(c => TYPES.roof.includes(c.type.toUpperCase()) && !isCompositeCase(c))) return { sets: null };
  if (!perCase.size) return { sets: null };
  const results: ServiceGroups['results'] = {};
  const names = { dead: '', live: '', roof: '' };
  for (const g of GROUPS) {
    const terms = gravityTerms(TYPES[g], { unloaded: true });
    if (terms.refusal) return { sets: null, refusal: refusalOf(terms.refusal) };
    if (!terms.terms.length) continue;
    const sum = sumCases(terms.terms, perCase);
    if (sum.refusal) return { sets: null, refusal: refusalOf(sum.refusal) };
    results[g] = sum.result;
    names[g] = terms.names.join(' + ');
  }
  if (!results.dead) return { sets: null };
  const psi = sustainedShare();
  return { sets: { results, names, ...(psi !== undefined ? { psiCombo: psi } : {}) } };
}

/** Null, never a partial set, without a dead case or when a group's case lacks a result or its cases do not sum. */
export function serviceGroups(): ServiceGroups | null {
  return readServiceGroups().sets;
}

type GravityTerm = { caseId: number; factor: 1 };

type Factors = ReadonlyArray<{ caseId: number; factor: number }>;

/**
 * A loaded dead case is missing from any combination; a live case from one that takes a live case, or from every one
 * when a positive live share must act; a roof case from one that takes its type, unless the combination takes another
 * case of its declared alternatives group.
 */
function leftOut(factors: Factors, terms: readonly GravityTerm[], liveRequired: boolean): number[] {
  const cases = new Map(modelStore.loadCases.map((c) => [c.id, c]));
  const loaded = loadedCaseIds();
  const typeOf = (id: number) => (cases.get(id)?.type || '').toUpperCase();
  const used = new Set(factors.filter((f) => f.factor !== 0).map((f) => f.caseId));
  const usedTypes = new Set([...used].map(typeOf));
  if (liveRequired) usedTypes.add('L');
  const alternative = (id: number) => {
    const group = cases.get(id)?.alternatives;
    return !!group && TYPES.roof.includes(typeOf(id)) && [...used].some((u) => cases.get(u)?.alternatives === group);
  };
  return terms
    .filter((t) => !used.has(t.caseId) && (loaded.has(t.caseId) || isCompositeCase(cases.get(t.caseId)!)) && (typeOf(t.caseId) === 'D' || usedTypes.has(typeOf(t.caseId))) && !alternative(t.caseId))
    .map((t) => t.caseId);
}

function staleIn(set: ReadonlyArray<{ name: string; factors: Factors }>, terms: readonly GravityTerm[], liveRequired = false): ServiceRefusal | undefined {
  const found = set.map((c) => ({ c, missing: leftOut(c.factors, terms, liveRequired) })).find((x) => x.missing.length);
  if (!found) return undefined;
  const missing = found.missing.map((id) => modelStore.loadCases.find((c) => c.id === id)!);
  const shareOnly = liveRequired && missing.some((c) => c.type.toUpperCase() === 'L') && !found.c.factors.some((f) => f.factor !== 0 && modelStore.loadCases.find((c) => c.id === f.caseId)?.type.toUpperCase() === 'L');
  return { cases: missing.map(caseNameShown), combination: found.c.name, ...(shareOnly ? { liveShare: true as const } : {}) };
}

/**
 * A total may take one member of each roof alternatives group; for every set of groups some total takes, each selection
 * of one member per group must have a total taking exactly that set, else the omitted one may govern.
 */
function alternativesGap(total: ReadonlyArray<{ name: string; factors: Factors }>, roofIds: readonly number[]): ServiceRefusal | undefined {
  const cases = new Map(modelStore.loadCases.map((c) => [c.id, c]));
  const groupOf = (id: number) => (TYPES.roof.includes((cases.get(id)?.type || '').toUpperCase()) && cases.get(id)?.alternatives) || undefined;
  const nameOf = (id: number) => caseNameShown(cases.get(id)!);
  const members = new Map<string, Set<number>>();
  const add = (id: number) => { const g = groupOf(id); if (g) members.set(g, (members.get(g) ?? new Set()).add(id)); };
  roofIds.forEach(add);
  const classes = new Map<string, { groups: string[]; taken: Set<string> }>();
  for (const c of total) {
    const taken = c.factors.filter((f) => f.factor !== 0 && groupOf(f.caseId)).map((f) => f.caseId);
    const selection = new Map<string, number>();
    for (const id of taken) {
      const g = groupOf(id)!;
      if (selection.has(g)) return { cases: taken.filter((t) => groupOf(t) === g).map(nameOf), combination: c.name, exclusive: true };
      selection.set(g, id);
      add(id);
    }
    if (!selection.size) continue;
    const groups = [...selection.keys()].sort();
    const key = groups.join('\u0000');
    const found = classes.get(key) ?? { groups, taken: new Set<string>() };
    found.taken.add(groups.map((g) => selection.get(g)).join(','));
    classes.set(key, found);
  }
  for (const { groups, taken } of classes.values()) {
    const missing = firstMissing(groups.map((g) => [...members.get(g)!].sort((a, b) => a - b)), taken);
    if (missing) return { cases: missing.map(nameOf), selection: true };
  }
  return undefined;
}

function firstMissing(options: readonly number[][], taken: ReadonlySet<string>): number[] | undefined {
  const at = options.map(() => 0);
  for (;;) {
    const tuple = at.map((i, k) => options[k]![i]!);
    if (!taken.has(tuple.join(','))) return tuple;
    let k = at.length - 1;
    while (k >= 0 && ++at[k]! === options[k]!.length) at[k--] = 0;
    if (k < 0) return undefined;
  }
}

export function roofServiceGroups(european: boolean, liveShare?: number): Read<ServiceGroups[]> {
  const pick = (types: readonly string[]) => gravityTerms(types, { unloaded: true });
  const roofTerms = pick(TYPES.roof);
  if (!roofTerms.refusal && !roofTerms.terms.length) return { sets: [] };
  const read = [pick(GROUPS.flatMap(g => TYPES[g])), roofTerms, pick(TYPES.dead), pick(TYPES.live)];
  const refused = read.find(t => t.refusal)?.refusal;
  if (refused) return { sets: [], refusal: refusalOf(refused) };
  const [all, roof, dead, live] = read.map(t => (t.refusal ? [] : t.terms)) as [GravityTerm[], GravityTerm[], GravityTerm[], GravityTerm[]];
  const deadNames = (read[2] as { names: string[] }).names;
  const perCase = resultsStore.perCase3D;
  const ids = new Set(all.map(t => t.caseId));
  const serviceIds = new Set((modelStore.resultScopes?.envelopes ?? []).filter(e => e.purpose === 'service').flatMap(e => e.comboIds));
  const service = namedCombinations(modelStore.combinations).filter(c => (c.origin?.purpose === 'service' || serviceIds.has(c.id)) && c.factors.some(f => f.factor !== 0) && c.factors.every(f => f.factor === 0 || ids.has(f.caseId)));
  const total = service.filter(c => !european || (c.origin?.family === 'eurocode' && c.origin.rule.startsWith('6.14b')));
  const stale = staleIn(total, all);
  if (stale) return { sets: [], refusal: stale };
  if (!dead.length) return { sets: [] };
  const loaded = loadedCaseIds();
  const uncovered = roof.filter(c => !total.some(v => v.factors.some(f => f.caseId === c.caseId && f.factor !== 0)) && (loaded.has(c.caseId) || isCompositeCase(modelStore.loadCases.find(l => l.id === c.caseId)!)));
  if (uncovered.length) return { sets: [], refusal: { cases: uncovered.map(c => caseNameOf(c.caseId)!), uncovered: true } };
  if (!roof.every(c => total.some(v => v.factors.some(f => f.caseId === c.caseId && f.factor !== 0)))) return { sets: [] };
  const gap = alternativesGap(total, roof.map(c => c.caseId).filter(id => loaded.has(id) || isCompositeCase(modelStore.loadCases.find(l => l.id === id)!)));
  if (gap) return { sets: [], refusal: gap };
  const sustained = service.filter(c => c.origin?.family === 'eurocode' && c.origin.rule.startsWith('6.16b'));
  const permanent = dead.map(c => ({ caseId: c.caseId, factor: 1 }));
  const psi = liveShare ?? sustainedShare() ?? DEFAULT_SUSTAINED;
  const quasi = sustained.map(c => ({ name: c.name, factors: c.factors.map(f => liveShare !== undefined && live.some(l => l.caseId === f.caseId) ? { ...f, factor: liveShare } : f) }));
  const staleQuasi = staleIn(quasi, all, liveShare !== undefined && liveShare > 0);
  if (staleQuasi) return { sets: [], refusal: staleQuasi };
  const generated = !quasi.length && !european;
  if (generated) quasi.push({ name: '', factors: [...permanent, ...live.map(c => ({ caseId: c.caseId, factor: psi }))] });
  const D = sumCases(permanent, perCase);
  if (D.refusal) return { sets: [], refusal: refusalOf(D.refusal) };
  // Sum each sustained state on first use, preserving the order of engine refusals.
  const sustainedResults = new Map<Factors, AnalysisResults3D>();
  const out: ServiceGroups[] = [];
  for (const t of total) {
    const stored = resultsStore.perCombo3D.get(t.id);
    const T = stored ? { result: stored } : sumCases(t.factors, perCase);
    if (T.refusal) return { sets: [], refusal: refusalOf(T.refusal) };
    for (const q of quasi) {
      let result = sustainedResults.get(q.factors);
      if (!result) {
        const S = sumCases(q.factors, perCase);
        if (S.refusal) return { sets: [], refusal: refusalOf(S.refusal) };
        result = S.result;
        sustainedResults.set(q.factors, result);
      }
      out.push({ combined: true, results: { dead: D.result, live: result, roof: T.result }, names: { dead: deadNames.join(' + '), live: q.name, roof: t.name }, ...(generated ? { generatedShare: psi } : {}) });
    }
  }
  return { sets: out };
}

function commonShape(values: number[][]) {
  const magnitude = (v: number[]) => v.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  const reference = values.reduce((best, v) => magnitude(v) > magnitude(best) ? v : best, [] as number[]);
  const peak = magnitude(reference);
  if (!peak) return true;
  const index = reference.findIndex(x => Math.abs(x) === peak);
  return values.every(v => {
    const factor = v[index]! / reference[index]!;
    const scale = Math.max(1, magnitude(v));
    return v.every((value, i) => Math.abs(value - factor * reference[i]!) <= 1e-10 * scale);
  });
}

const ZERO: LoadState = { k: 0, m: 0 };

/** A member rests on the ground only where every node it has is held and one of them lies inside its rim. */
export function bedded(nodes: ReadonlySet<number>, rim: ReadonlySet<number>, held: (n: number) => boolean): boolean {
  return nodes.size > 0 && [...nodes].every(held) && [...nodes].some((n) => !rim.has(n));
}

function shellRim(shells: readonly { nodes: readonly number[] }[]): Set<number> {
  const count = new Map<string, number>();
  for (const s of shells) s.nodes.forEach((a, i) => {
    const b = s.nodes[(i + 1) % s.nodes.length]!;
    const k = a < b ? `${a}:${b}` : `${b}:${a}`;
    count.set(k, (count.get(k) ?? 0) + 1);
  });
  return new Set([...count].filter(([, c]) => c === 1).flatMap(([k]) => k.split(':').map(Number)));
}

/** The slabs and beam spans that rest on the ground, by demand key, and the nodes of those slabs. */
export function groundMembers(groups: readonly DemandGroup[], beams: readonly Pick<BeamDemand, 'key' | 'memberKeys' | 'line'>[], input: DemandInput): { keys: Set<string>; nodes: Set<number> } {
  const keys = new Set<string>(), nodes = new Set<number>();
  for (const g of groups) {
    const shells = [...g.quads.map((id) => input.shells.quads?.get(id)), ...g.plates.map((id) => input.shells.plates?.get(id))].filter((s): s is NonNullable<typeof s> => !!s);
    const ns = new Set(shells.flatMap((s) => s.nodes));
    if (bedded(ns, shellRim(shells), (n) => input.supportNodes.has(n))) { keys.add(`slab:${g.id}`); for (const n of ns) nodes.add(n); }
  }
  for (const d of beams) {
    const ns = new Set((d.memberKeys ?? []).flatMap((k) => { const e = input.elements.get(Number(k.slice(1))); return e ? [e.nodeI, e.nodeJ] : []; }));
    const rim = new Set([d.line?.startNode, d.line?.endNode].filter((n): n is number => n !== undefined));
    if (bedded(ns, rim, (n) => input.supportNodes.has(n) || nodes.has(n))) keys.add(d.key);
  }
  return { keys, nodes };
}

const everyGroupRead = (own: Partial<Record<Group, { missing?: string[] }>>, sets: ServiceGroups) => GROUPS.every((g) => !own[g]?.missing?.length && (!sets.results[g] || !!own[g]));

/**
 * A span's load groups where the total sags most: each group's chord deflection times EI there,
 * and its moment where the total sagging moment peaks (at the root of a cantilever, as hogging).
 */
export function beamService(d: BeamDemand, own: Partial<Record<Group, BeamDemand>>, sets: ServiceGroups): ServiceSpan | null {
  if (!everyGroupRead(own, sets)) return null;
  const root = d.ends?.start.kind === 'free' ? 'end' : d.ends?.end.kind === 'free' ? 'start' : undefined;
  const curve = (g: Group) => {
    const env = own[g]?.env;
    if (!env?.length) return null;
    const xs = env.map((e) => e.x), ms = env.map((e) => e.pos - e.neg);
    return chordCurve(xs, ms, d.length, root);
  };
  const curves = GROUPS.map(curve);
  if (GROUPS.some((g, i) => sets.results[g] && !curves[i]) || !curves[0]) return null;
  const {names, psiCombo, generatedShare} = sets;
  const active = curves.filter(c => c !== null);
  if (sets.combined) {
    const xs = [...new Set(active.flatMap(c => c.xs))];
    if (active.length !== GROUPS.length || !commonShape(active.map(c => xs.map(x => c.at(x).moment)))) return null;
  }
  const peakCurve = sets.combined ? active.reduce((best, c) => Math.abs(c.at(governingChordStations([c]).moment).moment) >
    Math.abs(best.at(governingChordStations([best]).moment).moment) ? c : best) : active[0]!;
  const peaks = governingChordStations(sets.combined ? [peakCurve] : active);
  const xm = root === 'start' ? 0 : root === 'end' ? d.length : peaks.moment;
  const knots = [...new Set(active.flatMap((c) => c.xs))].sort((a, b) => a - b);
  const momentsOf = (i: number) => knots.map((x) => curves[i]?.at(x).moment ?? 0);
  const along = root ? undefined : { dead: momentsOf(0), live: momentsOf(1), roof: momentsOf(2) };
  const reading = (xd: number): ServiceSpan => {
    const state = (i: number): LoadState => {
      const c = curves[i];
      if (!c) return ZERO;
      const m = c.at(xm).moment;
      return { k: c.at(xd).k, m: root ? -m : m };
    };
    return { dead: state(0), live: state(1), roof: state(2), ...(sets.combined ? {states: { total: state(2), sustained: state(1) }} : {}), ...(along ? { along } : {}), names, ...(psiCombo !== undefined ? { psiCombo } : {}), ...(generatedShare !== undefined ? { generatedShare } : {}) };
  };
  const stations = [peaks.displacement];
  for (const c of active) {
    const x = governingChordStations([c]).displacement;
    if (stations.every((s) => Math.abs(s - x) > 1e-6 * Math.max(1, d.length))) stations.push(x);
  }
  const all = stations.map(reading);
  return all.length === 1 ? all[0]! : { ...all[0]!, alternatives: all };
}

/** A panel's sag at each of its nodes, m, positive down, from the reference its edges call for. */
function panelSag(m: DeflectionModel, nodes: readonly number[], box: { x0: number; x1: number; y0: number; y1: number }, reference: 'edges' | 'corners' | 'root', root: keyof SlabEdges | null): Map<number, number> {
  const near = (x: number, y: number) => {
    let best: number | null = null, dist = Infinity;
    for (const id of nodes) { const p = m.nodes.get(id); if (!p) continue; const r = Math.hypot(p.x - x, p.y - y); if (r < dist) { dist = r; best = id; } }
    return best !== null ? m.uz.get(best) ?? 0 : 0;
  };
  // Nodes in a mesh row or column project onto the same point on the supported edge.
  // Keep exact coordinates and the original shell search, including its nearest-node fallback.
  const samples = new Map<number, Map<number, number>>();
  const sample = (x: number, y: number) => uzAt(m, { x, y }) ?? near(x, y);
  const uz = (x: number, y: number) => {
    if (Object.is(x, -0) || Object.is(y, -0) || !Number.isFinite(x) || !Number.isFinite(y)) return sample(x, y);
    let column = samples.get(x);
    if (!column) {
      column = new Map();
      samples.set(x, column);
    }
    const previous = column.get(y);
    if (previous !== undefined) return previous;
    const value = sample(x, y);
    column.set(y, value);
    return value;
  };
  const lx = Math.max(box.x1 - box.x0, 1e-9), ly = Math.max(box.y1 - box.y0, 1e-9);
  const c00 = uz(box.x0, box.y0), c10 = uz(box.x1, box.y0), c11 = uz(box.x1, box.y1), c01 = uz(box.x0, box.y1);
  const out = new Map<number, number>();
  for (const id of nodes) {
    const p = m.nodes.get(id), w = m.uz.get(id);
    if (!p || w === undefined) continue;
    const u = (p.x - box.x0) / lx, v = (p.y - box.y0) / ly;
    const plane = (1 - u) * (1 - v) * c00 + u * (1 - v) * c10 + u * v * c11 + (1 - u) * v * c01;
    let ref = plane;
    if (reference === 'edges') {
      ref = (1 - v) * uz(p.x, box.y0) + v * uz(p.x, box.y1) + (1 - u) * uz(box.x0, p.y) + u * uz(box.x1, p.y) - plane;
    } else if (reference === 'root' && root) {
      ref = root === 'x0' ? uz(box.x0, p.y) : root === 'x1' ? uz(box.x1, p.y) : root === 'y0' ? uz(p.x, box.y0) : uz(p.x, box.y1);
    }
    out.set(id, ref - w);
  }
  return out;
}

/**
 * A cantilever's moment per metre at its root, kN·m/m: the elements along its held edge averaged
 * over their width, the unit-width strip of FIUBA §5.1 that §24.2.3.7 reads Ie at. The panel's
 * largest element moment sits by a column and is that spot's, not the strip's.
 */
export function rootMoment(d: Pick<SlabDemand, 'topField' | 'bounds'>, root: keyof SlabEdges): number | null {
  if (!d.bounds || !d.topField) return null;
  const across = root.startsWith('x');
  const at = d.bounds[root];
  let sum = 0, width = 0;
  for (const e of d.topField) {
    if (!e.box || Math.abs(e.box[root] - at) > 1e-3) continue;
    const w = across ? e.box.y1 - e.box.y0 : e.box.x1 - e.box.x0;
    sum += w * (across ? e.topX : e.topY);
    width += w;
  }
  return width > 0 ? sum / width : null;
}

/**
 * The groups' element fields, kept only where every group with a result lists the dead field's
 * elements. `invalidFields` where the fields disagree; neither where no group has a field.
 */
export function slabFaces(own: Partial<Record<Group, SlabDemand>>, sets: ServiceGroups): { faces?: NonNullable<ServiceSpan['faces']>; invalidFields?: true } {
  const fieldOf = (k: Group) => (sets.results[k] ? own[k]?.moments : undefined);
  const given = GROUPS.filter((k) => sets.results[k] && Object.keys(fieldOf(k) ?? {}).length);
  if (!given.length) return {};
  const dead = fieldOf('dead');
  const keys = Object.keys(dead ?? {});
  const same = (k: Group) => {
    const m = fieldOf(k);
    return !!m && Object.keys(m).length === keys.length && keys.every((key) => key in m);
  };
  if (!dead || !keys.length || !GROUPS.every((k) => !sets.results[k] || same(k))) return { invalidFields: true };
  return { faces: { dead, live: fieldOf('live') ?? {}, roof: fieldOf('roof') ?? {} } };
}

function slabService(
  d: SlabDemand, g: DemandGroup, input: DemandInput, edges: SlabEdges | undefined, sets: ServiceGroups, own: Partial<Record<Group, SlabDemand>>,
  vertical: (group: Group, result: AnalysisResults3D) => DeflectionModel['uz'],
): ServiceSpan | null {
  if (!everyGroupRead(own, sets)) return null;
  const shells = [...g.quads.map((id) => input.shells.quads?.get(id)), ...g.plates.map((id) => input.shells.plates?.get(id))].filter((s): s is NonNullable<typeof s> => !!s);
  if (!shells.length || !d.bounds) return null;
  const mat = modelStore.materials.get((shells[0] as { materialId?: number }).materialId ?? -1);
  if (!mat || !(mat.e > 0)) return null;
  const nodes = [...new Set(shells.flatMap((s) => s.nodes))];
  const root = edges ? cantileverRoot(edges) : null;
  const held = !!edges && Object.values(edges).every((e) => e.kind === 'beam' || e.kind === 'wall');
  const reference = root ? 'root' : held ? 'edges' : 'corners';
  const xy = new Map(nodes.map((id) => [id, { x: input.nodes.get(id)?.x ?? 0, y: input.nodes.get(id)?.y ?? 0 }]));
  const sags = Object.fromEntries(GROUPS.map((k) => {
    const r = sets.results[k];
    if (!r) return [k, null];
    const uz = vertical(k, r);
    return [k, panelSag({ nodes: xy, shells, uz }, nodes, d.bounds!, reference, root)];
  })) as Record<Group, Map<number, number> | null>;
  if (!sags.dead) return null;
  if (sets.combined && (!GROUPS.every(k => sags[k] && own[k]) || !commonShape(GROUPS.map(k => nodes.map(id => sags[k]!.get(id) ?? 0))))) return null;
  let at = nodes[0]!, best = -Infinity;
  for (const id of nodes) {
    const tot = sets.combined ? Math.max(...GROUPS.map(k => Math.abs(sags[k]?.get(id) ?? 0))) : GROUPS.reduce((s, k) => s + (sags[k]?.get(id) ?? 0), 0);
    if (Math.abs(tot) > best) { best = Math.abs(tot); at = id; }
  }
  const dir = root ? (root.startsWith('x') ? 'X' : 'Y') : null;
  const totalOf = (f: SlabFace) => GROUPS.reduce((s, k) => s + (own[k]?.m[f].value ?? 0), 0);
  const face: SlabFace = dir ? (`top${dir}` as SlabFace) : totalOf('bottomX') >= totalOf('bottomY') ? 'bottomX' : 'bottomY';
  const eiPerM = mat.e * 1000 * (d.h ** 3) / 12;
  const momentOf = (k: Group) => (root && own[k] ? rootMoment(own[k]!, root) : null) ?? own[k]?.m[face].value ?? 0;
  const state = (k: Group): LoadState => (sags[k] ? { k: (sags[k]!.get(at) ?? 0) * eiPerM, m: momentOf(k) } : ZERO);
  const checked = slabFaces(own, sets);
  const faces = root ? (checked.invalidFields ? { invalidFields: true as const } : {}) : checked;
  return { dead: state('dead'), live: state('live'), roof: state('roof'), ...(sets.combined ? { states: { total: state('roof'), sustained: state('live') } } : {}), ...faces, names: sets.names, ...(sets.psiCombo !== undefined ? { psiCombo: sets.psiCombo } : {}), ...(sets.generatedShare !== undefined ? { generatedShare: sets.generatedShare } : {}), strip: { face, reference } };
}

/**
 * Readings are shared within one attachService call. Treat them and the slab moment fields
 * returned by slabFaces as read-only. All pairs for one total are adjacent, so a single
 * roof entry suffices. Revisiting an earlier total would just recompute its readings.
 */
function serviceReader<T>(read: (set: DemandSet) => T) {
  const byGroup: Record<Group, Map<AnalysisResults3D, T>> = { dead: new Map(), live: new Map(), roof: new Map() };
  return (name: Group, result: AnalysisResults3D): T => {
    const cache = byGroup[name];
    const previous = cache.get(result);
    if (previous !== undefined) return previous;
    if (name === 'roof') cache.clear();
    const value = read({ name, result });
    cache.set(result, value);
    return value;
  };
}

function memberReader<T extends { key: string }>(demands: (set: DemandSet) => T[]) {
  const read = serviceReader(set => new Map(demands(set).map(x => [x.key, x])));
  return (sets: ServiceGroups | null) => {
    const group = (name: Group) => {
      const result = sets?.results[name];
      return result && read(name, result);
    };
    const dead = group('dead'), live = group('live'), roof = group('roof');
    return (key: string) => ({ dead: dead?.get(key), live: live?.get(key), roof: roof?.get(key) });
  };
}

/**
 * Each demand with what its deflection check reads: the service response by load group and, for a
 * slab, its edges; or marked as on the ground. Without the cases solved apart a demand gets edges
 * only, and its check reads the depth tables alone.
 */
export function attachService(input: DemandInput, beams: readonly BeamDemand[], slabs: readonly SlabDemand[], levels: readonly LevelGeometry[], thickness: (g: DemandGroup) => number | null, european = false, liveShare?: number): void {
  const normal = readServiceGroups(), roof = normal.sets || normal.refusal ? null : roofServiceGroups(european, liveShare);
  const plans = normal.sets ? [normal.sets] : roof?.sets ?? [];
  const refusal = normal.refusal ?? roof?.refusal;
  const roofNames = modelStore.loadCases.filter(c => TYPES.roof.includes(c.type.toUpperCase()) && !isCompositeCase(c)).map(caseNameShown).join(', ');
  for (const member of [...beams, ...slabs] as Serviceable[]) {
    delete member.serviceOff;
    if (refusal) member.serviceRefusal = refusal;
    else delete member.serviceRefusal;
    if (roofNames) member.service = { dead: ZERO, live: ZERO, roof: ZERO, names: { dead: '', live: '', roof: roofNames }, unsolved: true };
    else delete member.service;
  }
  const variants = new Map<Serviceable, ServiceSpan[]>();
  const record = (s: Serviceable, sv: ServiceSpan | null) => {
    if (sv) variants.set(s, [...(variants.get(s) ?? []), sv]);
  };
  const ground = groundMembers(input.groups.filter((g) => g.kind !== 'wall'), beams, input);
  const readBeams = memberReader(set => beamDemands({ ...input, sets: [set], faces: false, centroidMoments: true }));
  const readSlabs = memberReader(set => slabDemands({ ...input, sets: [set] }, thickness));
  const vertical = serviceReader(({ result }) => new Map(result.displacements.map(x => [x.nodeId, x.uz])));
  const groupOf = new Map(input.groups.map((g) => [`slab:${g.id}`, g]));
  for (const sets of plans.length ? plans : [null]) {
    const beamBy = readBeams(sets);
    for (const d of beams) {
      const s = d as BeamDemand & Serviceable;
      if (ground.keys.has(d.key)) { s.serviceOff = true; continue; }
      const sv = sets ? beamService(d, beamBy(d.key), sets) : null;
      record(s, sv);
    }
    const slabBy = readSlabs(sets);
    for (const d of slabs) {
      const s = d as SlabDemand & Serviceable;
      if (ground.keys.has(d.key)) { s.serviceOff = true; continue; }
      const b = d.bounds;
      const geom = levels.find((l) => l.level === (d.level ?? '') && (l.z === undefined || !b || Math.abs(l.z - b.z) < 0.05));
      if (b && geom) {
        const others = slabs.filter((o) => o !== d && (o.level ?? '') === (d.level ?? '') && o.bounds && Math.abs(o.bounds.z - b.z) < 0.05).map((o) => o.bounds!);
        s.edges = slabEdges(b, d.h, others, geom);
      }
      const g = groupOf.get(d.key);
      const sv = sets && g ? slabService(d, g, input, s.edges, sets, slabBy(d.key), vertical) : null;
      record(s, sv);
    }
  }
  for (const [member, alternatives] of variants) {
    if (alternatives.length !== plans.length || alternatives.some(s => s.strip?.face !== alternatives[0]?.strip?.face)) continue;
    const readings = alternatives.flatMap((s) => s.alternatives ?? [s]);
    member.service = readings.length === 1 ? readings[0] : { ...readings[0]!, alternatives: readings };
  }
}
