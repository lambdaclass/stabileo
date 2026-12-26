import { loadCodeFor } from '../../codes/families';
import type { SnowCode, WindCode } from '../../codes/families/load-codes';
import type { LowRiseWind } from '../../codes/families/low-rise-wind';
import { fromProject } from '../../codes/regulation';
import { EngineMessageError, msg, round, type EngineMessage } from '../../codes/message';
import type { LoadPlan, PlannedCase } from '../../engine/loads/load-plan';
import { missingIn, type Site } from '../site';
import { SITE_FIELDS } from '../site/fields';
import { SNOW_SHARE, INPRES, inpresCoefficient, type InpresSite } from './seismic-cirsoc';
import { seismicCodeOf, seismicSystemText, shedSeismic } from './seismic';
import { Z, TOL, dirText, nodeAt, shares, totalAlong, type Axis, type CaseLoads, type Geometry, type Sense, type ShedLoadModel } from './geometry';
import type { ProjectLoadCodes, SnowInput } from './skeleton';
import { snowOnRoof, type SnowOnRoof } from './snow';
import { buildingOf, curvedRoof, minimumLoads, roofSpans, windLoads } from './wind';

type CaseHead = Omit<PlannedCase, 'existingId' | 'own' | 'category'>;

/** What the plan under construction takes from each action. */
export interface PlanBook {
  addCase(c: CaseHead, loads: CaseLoads): void;
  derivation: EngineMessage[];
  assumptions: EngineMessage[];
  unsupported: EngineMessage[];
  refs: LoadPlan['refs'];
  factors: Partial<LoadPlan['factors']>;
}

export interface ShedAtSite { model: ShedLoadModel; g: Geometry; site: Site; codes: ProjectLoadCodes }

const same = (m: EngineMessage) => JSON.stringify([m.key, m.params ?? {}]);
export function pushOnce(list: EngineMessage[], more: readonly EngineMessage[]): void {
  const known = new Set(list.map(same));
  for (const m of more) if (!known.has(same(m))) { known.add(same(m)); list.push(m); }
}

const listed = (items: ReadonlyArray<EngineMessage | string>): EngineMessage | string =>
  (items.length === 1 ? items[0]! : msg('ai.site.list', { first: items[0]!, rest: listed(items.slice(1)) }));

/** An action of the site that is not loaded, once for each reason its code gives. */
const leftOut = (role: 'wind' | 'snow' | 'seismic', code: string, reasons: readonly EngineMessage[]): EngineMessage[] =>
  reasons.map((reason) => msg('ai.site.leftOut', { action: msg(`ai.as.siteBy.${role}`, { code }), reason }));

/** What a code's module answers, a refusal it throws being one more reason not to load the action. */
function answered<T extends object>(ask: () => T): T | { blocked: EngineMessage[] } {
  try { return ask(); } catch (e) {
    if (e instanceof EngineMessageError) return { blocked: [msg(e.key, e.params)] };
    throw e;
  }
}

/** Whether the site gives a role's code what it reads; what is missing goes to the plan when not. */
function readable(at: ShedAtSite, role: 'wind' | 'snow' | 'seismic', book: PlanBook): string | null {
  const id = at.codes.regulations[role]?.adapterId;
  if (!id) { book.unsupported.push(msg(`ai.site.noCode.${role}`)); return null; }
  const title = loadCodeFor(id)?.title ?? id;
  const missing = missingIn(at.site, id);
  if (missing.length) { pushOnce(book.unsupported, leftOut(role, title, [msg('ai.site.missing', { values: listed(missing) })])); return null; }
  return id;
}

export function addWind(at: ShedAtSite, mirrored: Record<Axis, boolean>, book: PlanBook): void {
  const id = readable(at, 'wind', book);
  const code = id ? loadCodeFor(id) : undefined;
  if (code?.role !== 'wind') return;
  const { model: m, g, site, codes } = at;
  const directions = (['x', 'y'] as const).flatMap((axis) => ((mirrored[axis] ? [1] : [1, -1]) as Sense[]).map((s) => ({
    axis, s, wind: answered(() => (code as WindCode).lowRise(buildingOf(g, axis, s, site.enclosure), codes.codeInputs)),
  })));
  const refused = directions.flatMap((d) => ('blocked' in d.wind ? d.wind.blocked : []));
  if (refused.length) { pushOnce(book.unsupported, leftOut('wind', code.title, refused)); return; }
  const read = directions as Array<{ axis: Axis; s: Sense; wind: LowRiseWind }>;
  const everywhere = (list: (w: LowRiseWind) => readonly EngineMessage[]) => read.flatMap(({ axis, s, wind }) =>
    list(wind).map((m) => (read.every((r) => list(r.wind).some((x) => same(x) === same(m))) ? m : msg('ai.site.leftOut', { action: dirText(axis, s), reason: m }))));
  const first = read[0]!.wind;
  book.factors.windQh = fromProject(first.q * 1000, 'N/m²');
  pushOnce(book.derivation, everywhere((w) => w.derivation));
  pushOnce(book.assumptions, [...everywhere((w) => w.assumptions), msg('ai.site.windMain')]);
  pushOnce(book.unsupported, everywhere((w) => w.notCovered));
  if (mirrored.x || mirrored.y) book.assumptions.push(msg('ai.site.windSymmetry'));
  if (curvedRoof(g.stations)) book.assumptions.push(msg('ai.site.curvedRoof', { slope: round(g.slopeDeg, 1) }));
  for (const { axis, s, wind } of read) {
    book.refs.push(...wind.refs);
    const dir = dirText(axis, s);
    let horizontal = 0;
    wind.cases.forEach((c, k) => {
      const loads = windLoads(m, g, c, wind.cuts, axis, s);
      if (k === 0) horizontal = Math.abs(totalAlong(m, loads, axis));
      book.addCase({ type: 'W', nameKey: c.nameKey, nameParams: { dir, ...c.nameParams } }, loads);
    });
    if (!wind.minimum) continue;
    const least = minimumLoads(m, g, wind.minimum, axis, s);
    const minimum = Math.abs(totalAlong(m, least, axis));
    if (minimum <= horizontal) continue;
    book.addCase({ type: 'W', nameKey: code.family === 'cirsoc' ? 'autoLoad.windMinimumCase' : 'ai.site.windMinimumCase', nameParams: { dir } }, least);
    book.derivation.push(msg('ai.site.windMinimum', { dir, code: code.title, minimum: round(minimum, 1), computed: round(horizontal, 1) }));
  }
}

const groundSnowOf = (at: ShedAtSite, id: string): number | undefined => {
  const field = SITE_FIELDS[id]?.find((f) => f.param === 'ground_snow_kn_m2');
  const given = field && (at.site.codes[id]?.[field.key] ?? field.fallback);
  return field && (given !== undefined || field.required) ? Number(given ?? 0) : undefined;
};

export interface ShedSnow { roof: SnowOnRoof; input: Partial<SnowInput>; adapterId: string; codeInput: Record<string, unknown> }

/** The roof's shape as each code's own snow input names it. */
const roofFields = (mono: boolean): Record<string, Record<string, string>> => ({
  'asce7-22-snow': { roofKind: mono ? 'mono' : 'gable' }, 'en1991-1-3': { roof: mono ? 'monopitch' : 'duopitch' }, 'en1991-1-3-uk': { roof: mono ? 'monopitch' : 'duopitch' },
});

/** The snow or hail of the project's code on the roof, or null when there is none to load. */
export function addSnow(at: ShedAtSite, mono: boolean, book: PlanBook): ShedSnow | null {
  if (!at.codes.regulations.snow?.adapterId) return null;
  const id = readable(at, 'snow', book);
  const code = id ? loadCodeFor(id) : undefined;
  if (!id || code?.role !== 'snow') return null;
  const ground = groundSnowOf(at, id);
  if (ground === 0) { book.assumptions.push(msg('ai.site.noSnow', { code: (code as SnowCode).title })); return null; }
  const { model: m, g, site, codes } = at;
  const exposure = Object.values(site.codes).find((v) => typeof v.exposure === 'string')?.exposure as SnowInput['terrain'] | undefined;
  const input: Partial<SnowInput> = { pg: ground ?? 0, source: site.place, ...(exposure ? { terrain: exposure } : {}) };
  const codeInput = { ...(codes.codeInputs[id] as object | undefined), ...(roofFields(mono)[id] ?? {}) };
  const shaped = { ...codes, codeInputs: { ...codes.codeInputs, [id]: codeInput } };
  const roof = answered(() => snowOnRoof(shaped, g.stations, g.box, input));
  if ('derivation' in roof) {
    pushOnce(book.derivation, roof.derivation);
    pushOnce(book.assumptions, roof.assumptions);
  }
  if (!('derivation' in roof) || roof.blocked.length) { pushOnce(book.unsupported, leftOut('snow', (code as SnowCode).title, roof.blocked)); return null; }
  if (!roof.cases.length) { book.assumptions.push(msg('ai.site.noSnow', { code: (code as SnowCode).title })); return null; }
  const stationIndex = new Map(g.stations.map((st, k) => [st.x.toFixed(3), k]));
  const strip = (k: number): [number, number] => {
    const { around } = shares(g.stations), segs = around(k), x = g.stations[k]!.x;
    return [k > 0 ? segs[0]!.mid : x, k < g.stations.length - 1 ? segs.at(-1)!.mid : x];
  };
  for (const c of roof.cases) {
    book.addCase({ type: 'S', nameKey: c.nameKey, ...(c.nameParams ? { nameParams: c.nameParams } : {}), ...(c.alternatives ? { alternatives: c.alternatives } : {}), ...(c.pattern ? { pattern: true } : {}), ...(c.snowBasis ? { snowBasis: c.snowBasis } : {}) }, {
      distributed: g.purlins.flatMap((e) => {
        const k = stationIndex.get(m.nodes.get(e.nodeI)!.x.toFixed(3));
        const q = k === undefined ? 0 : c.load(...strip(k));
        return q > 1e-9 ? [{ elementId: e.id, q: -q, qJ: -q, frame: 'global' as const }] : [];
      }),
      nodal: [],
    });
  }
  book.refs.push(...roof.refs);
  const valleys = roofSpans(g.stations).length > 1;
  if (valleys || !id.endsWith('-hail')) book.assumptions.push(msg(valleys ? 'ai.site.snowValleys' : 'ai.site.snowScope'));
  return { roof, input, adapterId: id, codeInput };
}

/** What weighs above the ground, kN at each node: the bars, the roof and the cranes. */
export type Weights = Map<number, number>;

export interface SeismicOutcome { detail: LoadPlan['seismic']; companions: { f1?: number; f2?: number }; adapterId: string; codeInput?: Record<string, unknown> }

export function addSeismic(at: ShedAtSite, weights: Weights, live: number, snow: ShedSnow | null, book: PlanBook): SeismicOutcome | null {
  if (!at.codes.regulations.seismic?.adapterId) { book.unsupported.push(msg('ai.site.noCode.seismic')); return null; }
  const id = readable(at, 'seismic', book);
  if (!id) return null;
  return id === INPRES ? inpresSeismic(at, weights, snow, book) : codeSeismic(at, id, weights, live, snow, book);
}

function above(at: ShedAtSite, weights: Weights): Array<[number, number]> {
  return [...weights].filter(([node]) => Z(at.model.nodes.get(node)!) > TOL);
}

/** A roof load of some kN over the plan, at the purlins' ends. */
function onRoof(at: ShedAtSite, total: (from: number, to: number) => number): Weights {
  const { model: m, g } = at, out: Weights = new Map();
  const { around } = shares(g.stations), bays = g.frames.map((f, k) => ((k > 0 ? f - g.frames[k - 1]! : 0) + (k < g.frames.length - 1 ? g.frames[k + 1]! - f : 0)) / 2);
  g.stations.forEach((st, k) => {
    const segs = around(k), q = total(k > 0 ? segs[0]!.mid : st.x, k < g.stations.length - 1 ? segs.at(-1)!.mid : st.x);
    g.frames.forEach((f, j) => { const node = nodeAt(m, st.x, f, st.z); if (node !== undefined) out.set(node, q * bays[j]!); });
  });
  return out;
}

const plus = (a: Weights, b: Weights): Weights => { const out = new Map(a); for (const [k, v] of b) out.set(k, (out.get(k) ?? 0) + v); return out; };

function inpresSeismic(at: ShedAtSite, weights: Weights, snow: ShedSnow | null, book: PlanBook): SeismicOutcome | null {
  const found = answered(() => inpresCoefficient(at.site.codes[INPRES] as unknown as InpresSite, at.g.ridgeZ));
  if ('blocked' in found) { pushOnce(book.unsupported, [found.blocked].flat()); return null; }
  if ('none' in found) { (found.assumed ? book.assumptions : book.unsupported).push(found.none); return null; }
  const balanced = snow?.roof.cases[0];
  const mass = above(at, balanced ? plus(weights, onRoof(at, (from, to) => SNOW_SHARE * balanced.load(from, to))) : weights);
  const W = mass.reduce((sum, [, w]) => sum + w, 0);
  for (const axis of ['x', 'y'] as const) {
    book.addCase({ type: 'E', nameKey: 'autoLoad.seismicCaseDir', nameParams: { dir: axis.toUpperCase() } }, {
      distributed: [], nodal: mass.map(([nodeId, w]) => ({ nodeId, fx: axis === 'x' ? found.c * w : 0, fy: axis === 'y' ? found.c * w : 0, fz: 0 })),
    });
  }
  book.factors.seismicWeight = fromProject(W, 'kN');
  book.factors.baseShear = fromProject(found.c * W, 'kN');
  book.derivation.push(...found.derivation, msg('loadPlan.derivation.seismic', { weight: round(W, 1), coefficient: round(found.c, 4), baseShear: round(found.c * W, 1) }));
  book.assumptions.push(msg('ai.site.seismicSystem', { r: found.r }), msg('ai.site.seismicMass'));
  if (balanced) book.assumptions.push(msg('ai.site.seismicSnow', { share: Math.round(100 * SNOW_SHARE) }));
  return { detail: found.detail, adapterId: INPRES, companions: { f1: found.detail.f1, ...(balanced ? { f2: SNOW_SHARE } : {}) } };
}

const share = (v: number, of: number): number => (of > 0 ? Math.round((100 * v) / of) / 100 : 0);

function componentText(c: { x: number; y: number }, vx: number, vy: number): string {
  const parts = ([['X', share(c.x, vx)], ['Y', share(c.y, vy)]] as const).filter(([, f]) => f !== 0).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  return parts.map(([axis, f], k) => `${k > 0 ? (f < 0 ? ' − ' : ' + ') : f < 0 ? '−' : ''}${Math.abs(f) === 1 ? '' : `${Math.abs(f)} `}${axis}`).join('');
}

function codeSeismic(at: ShedAtSite, id: string, weights: Weights, live: number, snow: ShedSnow | null, book: PlanBook): SeismicOutcome | null {
  const { g, codes, site } = at;
  const code = seismicCodeOf(codes)!, title = code.title;
  if (Number(site.codes[id]?.agR ?? 1) === 0) { book.assumptions.push(msg('ai.site.noSeismicHazard', { code: title })); return null; }
  const liveShare = code.roofLiveInMass?.(Math.tan((g.slopeDeg * Math.PI) / 180) * 100) ?? 0;
  const carried = above(at, liveShare > 0 && live > 0 ? plus(weights, onRoof(at, (from, to) => liveShare * live * (to - from))) : weights);
  const W = carried.reduce((sum, [, w]) => sum + w, 0);
  const found = answered(() => shedSeismic(codes, g.box, g.ridgeZ, W, snow?.input ?? null));
  if ('blocked' in found) { pushOnce(book.unsupported, leftOut('seismic', title, found.blocked)); return null; }
  if ('none' in found) { pushOnce(book.assumptions, found.none.length ? found.none : [msg('ai.site.noSeismicHazard', { code: title })]); return null; }
  const snowMass = Math.max(found.weight - W, 0), balanced = snow?.roof.cases[0];
  const whole = balanced ? balanced.load(g.box.minX, g.box.maxX) * (g.box.maxY - g.box.minY) : 0;
  const mass = snowMass > 1e-6 && balanced && whole > 0
    ? [...plus(new Map(carried), onRoof(at, (from, to) => (balanced.load(from, to) * snowMass) / whole))] : carried;
  const total = mass.reduce((sum, [, w]) => sum + w, 0);
  const vx = Math.max(...found.cases.map((c) => Math.abs(c.x))), vy = Math.max(...found.cases.map((c) => Math.abs(c.y)));
  for (const c of found.cases) {
    book.addCase({ type: 'E', nameKey: 'autoLoad.seismicCaseDir', nameParams: { dir: componentText(c, vx, vy) }, ...(c.group ? { group: c.group } : {}) }, {
      distributed: [], nodal: mass.map(([nodeId, w]) => ({ nodeId, fx: (c.x * w) / total, fy: (c.y * w) / total, fz: 0 })),
    });
  }
  book.factors.seismicWeight = fromProject(total, 'kN');
  book.factors.baseShear = fromProject(Math.max(vx, vy), 'kN');
  book.refs.push(...found.refs);
  pushOnce(book.derivation, [...found.derivation, msg('ai.site.seismicBase', { code: title, weight: round(total, 1), x: round(vx, 1), y: round(vy, 1) })]);
  pushOnce(book.assumptions, [...found.assumptions, msg('ai.site.seismicTaken', { code: title, system: seismicSystemText(id, found.codeInput) }), msg('ai.site.seismicScope', { code: title })]);
  if (liveShare > 0 && live > 0) book.assumptions.push(msg('ai.site.seismicLive', { share: Math.round(100 * liveShare) }));
  if (snowMass > 1e-6) book.assumptions.push(msg('ai.site.seismicSnow', { share: Math.round((100 * snowMass) / Math.max(whole, 1e-9)) }));
  return { detail: found.detail, adapterId: id, companions: {}, codeInput: found.codeInput };
}
