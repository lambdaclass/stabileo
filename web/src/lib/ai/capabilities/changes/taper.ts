import { isPlainObject } from '../actions';
import { AiActionError } from '../limits';
import { pieceSegments } from '../../../engine/variable-members';
import type { MemberShape } from '../../../section/built-shape';
import { asTemplate, sectionAlong, type TaperStation, templated, varyingPair } from '../../../section/taper';
import type { Context } from './read-fields';
import { memberRuns, type Run } from './runs';
import { type Data, entries, idOf, type P3 } from './snap';
import { cutMember, readPoint } from './split';

const NEAR_M = 0.05;
/** Plates are cut to the millimetre. */
const ROUND_M = 0.001;
const MAX_STATIONS = 20;
const MAX_STEPS = 50;

/** How a section is asked to change along a line of members. */
export interface Taper { stations: Array<{ at: number; section: unknown }>; steps?: number; from?: P3 }
export interface Tapered { runs: number; plates: boolean; members: number[] }

export const TAPER_DOC = 'taper: a section that changes along the whole beam or column, whatever members it is cut into. {stations: [{at: 0, …}, {at: 1, …}]}, at being the fraction of its length from its start, and each station a section (a name, or a definition) or only the dimensions that change from the one it has, in metres ({at: 0, h: 0.7}, {at: 1, h: 0.35}); more stations between make a haunch ({at: 0, h: 0.8}, {at: 0.15, h: 0.4}, {at: 1, h: 0.4}) or a beam deep at both ends. A column starts at its base, a rafter at its eave, a cantilever where it is held, a level beam at its end of least x; from: [x, y, z] starts it at the end nearest that point. A rolled I or H becomes the welded one of its own plates, which is how a tapered member is made. steps: n makes n lengths of constant section instead, each the shallower of its ends, which the steel sheet can check member by member'
  + '. stepped: [sections] gives equal lengths of constant section in order from the start, as three rolled profiles in a row';

const shapeOf = (ctx: Context, id: number): MemberShape => {
  const { id: _id, canonical: _c, ...shape } = entries(ctx.snap, 'sections').find(([k]) => k === id)![1];
  return shape as unknown as MemberShape;
};

/** The section a run has at its start. */
const presentShape = (ctx: Context, run: Run): MemberShape => {
  const m = run.members[0]!, e = entries(ctx.snap, 'elements').find(([id]) => id === m.id)![1], far = (e.variableSection as { sectionJ?: number } | undefined)?.sectionJ;
  return shapeOf(ctx, m.flipped && far !== undefined ? far : idOf(e.sectionId));
};

export function readTaper(raw: unknown, at: string): Taper {
  if (!isPlainObject(raw)) throw new AiActionError(`${at} must be {stations: [{at, section or h}, …]}`);
  const unknown = Object.keys(raw).filter((k) => !['stations', 'steps', 'from'].includes(k));
  if (unknown.length) throw new AiActionError(`${at} has no ${unknown.join(', ')}; it takes stations, steps and from`);
  const list = raw.stations;
  if (!Array.isArray(list) || list.length < 2 || list.length > MAX_STATIONS) throw new AiActionError(`${at}.stations must be a list of 2 to ${MAX_STATIONS} sections along the member, each {at, section} or {at, h}`);
  const stations = list.map((s, k) => {
    const where = `${at}.stations[${k}]`;
    if (!isPlainObject(s)) throw new AiActionError(`${where} must be {at, section} or {at, h}`);
    const { at: t = k === 0 ? 0 : k === list.length - 1 ? 1 : undefined, ...section } = s;
    if (typeof t !== 'number' || !(t >= 0 && t <= 1)) throw new AiActionError(`${where}.at must be a number from 0, the start, to 1, the end`);
    if (!Object.keys(section).length) throw new AiActionError(`${where} needs a section, or the dimensions that change there (h, b, tw, tf in metres)`);
    return { at: t, section };
  });
  if (stations[0]!.at !== 0 || stations.at(-1)!.at !== 1) throw new AiActionError(`${at}.stations must start at 0 and end at 1`);
  if (stations.some((s, k) => k > 0 && s.at <= stations[k - 1]!.at)) throw new AiActionError(`${at}.stations must be in order along the member, one section each`);
  const steps = raw.steps;
  if (steps !== undefined && !(Number.isInteger(steps) && Number(steps) >= 2 && Number(steps) <= MAX_STEPS)) throw new AiActionError(`${at}.steps must be a whole number from 2 to ${MAX_STEPS}`);
  return { stations, ...(steps !== undefined ? { steps: Number(steps) } : {}), ...(raw.from !== undefined ? { from: readPoint(raw.from, `${at}.from`) } : {}) };
}

/** The section of a station: the one it names, or the one the member has, with the dimensions given in place of its own. */
function stationShape(ctx: Context, given: Record<string, unknown>, present: MemberShape, at: string): MemberShape {
  const { section, ...rest } = given;
  const named = section !== undefined || ['profile', 'shape', 'parts', 'properties', 'name'].some((k) => k in rest);
  const dims = named && section === undefined ? {} : rest;
  let base = present;
  if (named) {
    const def = section ?? rest;
    const known = typeof def === 'string' || typeof def === 'number' ? ctx.refs.knownSection(def) : undefined;
    base = known !== undefined ? shapeOf(ctx, known) : (ctx.refs.defineSection(def) as unknown as MemberShape);
    if (present.rotation && !base.rotation && !(isPlainObject(def) && def.rotation_deg !== undefined)) base = { ...base, rotation: present.rotation };
  }
  if (!Object.keys(dims).length) return base;
  const t = asTemplate(base);
  if (!t) throw new AiActionError(`${at}: ${base.name} has no plates to change; give the section at each station`);
  const extra = Object.keys(dims).filter((k) => !(k in t.params));
  if (extra.length) throw new AiActionError(`${at} has no ${extra.join(', ')}; a ${t.shapeType} section takes ${Object.keys(t.params).join(', ')} in metres`);
  return ctx.refs.defineSection({ shape: t.shapeType, ...t.params, ...dims, rotation_deg: base.rotation ?? 0 }) as unknown as MemberShape;
}

/** Each station as a section that varies into the next. */
function blended(ctx: Context, taper: Taper, present: MemberShape, at: string): { stations: TaperStation[]; plates: boolean } {
  const given = taper.stations.map((s, k) => ({ at: s.at, section: stationShape(ctx, s.section as Record<string, unknown>, present, `${at}.stations[${k}]`) }));
  const drawn = given.every((s) => s.section.drawn);
  const stations = drawn ? given : given.map((s) => ({ at: s.at, section: templated(s.section) }));
  const lost = stations.findIndex((s) => !s.section);
  if (lost >= 0) throw new AiActionError(`${at}.stations[${lost}]: ${given[lost]!.section.name} cannot vary along a member; give a rolled or welded I, a tube, a channel, a T or a concrete section by its shape and dimensions, or two drawings of the same parts`);
  const whole = stations as TaperStation[];
  whole.slice(1).forEach((s, k) => {
    if (!same(whole[k]!.section, s.section) && !varyingPair(whole[k]!.section, s.section)) throw new AiActionError(`${at}: ${whole[k]!.section.name} cannot vary into ${s.section.name}; the sections along a member are of one shape and turned the same way`);
  });
  return { stations: whole, plates: given.some((s) => !s.section.built && !s.section.drawn) };
}
const same = (a: MemberShape, b: MemberShape) => JSON.stringify([a.built, a.drawn, a.rotation ?? 0]) === JSON.stringify([b.built, b.drawn, b.rotation ?? 0]);

/** The run cut wherever a mark falls inside a member. */
function cutAt(ctx: Context, run: Run, marks: readonly number[]): void {
  for (const t of marks) {
    const x = t * run.length, k = run.members.findIndex((m) => x > m.from + NEAR_M && x < m.to - NEAR_M), m = run.members[k];
    if (!m) continue;
    const f = (x - m.from) / (m.to - m.from), { node, piece } = cutMember(ctx.snap, m.id, m.flipped ? 1 - f : f, ctx.space);
    const [near, far] = m.flipped ? [piece, m.id] : [m.id, piece];
    run.members.splice(k, 1, { ...m, id: near, to: x }, { ...m, id: far, from: x });
    run.nodes.splice(k + 1, 0, node);
  }
}

/** The stations moved to the nodes they fall by, so the section of each is at one. */
const onNodes = (run: Run, stations: readonly TaperStation[]): TaperStation[] => stations.map((s) => {
  const x = [0, ...run.members.map((m) => m.to)].find((v) => Math.abs(v - s.at * run.length) <= NEAR_M);
  return x === undefined ? s : { ...s, at: s.at === 0 || s.at === 1 ? s.at : x / run.length };
});

type Ends = (t0: number, t1: number) => [MemberShape, MemberShape];

/** Writes to each member of a run the section at each of its ends. */
function write(ctx: Context, run: Run, ends: Ends, materialId?: number): void {
  const rows = new Map(entries(ctx.snap, 'elements'));
  for (const m of run.members) {
    const share = (m.to - m.from) / run.length, [a, b] = ends(m.from / run.length, m.to / run.length), row = rows.get(m.id)!;
    const [i, j] = (m.flipped ? [b, a] : [a, b]).map((s) => ctx.refs.placeSection(s as unknown as Data));
    row.sectionId = i;
    if (i === j) delete row.variableSection;
    else row.variableSection = { sectionJ: j, ...(run.members.length > 1 ? { segments: pieceSegments(share) } : {}) };
    row.materialId = materialId ?? ctx.refs.materialFor(i!, idOf(row.materialId));
  }
}

function framesOnly(ctx: Context, ids: readonly number[], at: string): void {
  const wanted = new Set(ids), slack = entries(ctx.snap, 'elements').find(([id, e]) => wanted.has(id) && (e.type === 'truss' || e.behaviour));
  if (slack) throw new AiActionError(`${at}: member ${slack[0]} carries axial force only, so its section does not vary; give it type: "frame" and behaviour: null first, or for a roof truss put a solid-web rafter in its place: {"do": "replace", "what": "member", "where": {"part": "truss"}, "data": {"taper": …}}`);
}

/** An overhang this short beside the beam it goes on from, as that of a roof past its columns to the eave line, keeps the section the beam has over the support. */
const STUB = 0.1;

/** The beams and columns, and the short overhangs each carries: the run and whether it is at its far end. */
function withStubs(runs: readonly Run[]): Array<{ run: Run; stubs: Array<{ run: Run; far: boolean }> }> {
  const of = new Map<Run, { host: Run; far: boolean }>(), ends = (r: Run) => [r.nodes[0]!, r.nodes.at(-1)!];
  for (const s of runs) {
    const beside = runs.filter((r) => r !== s && ends(r).some((n) => ends(s).includes(n)));
    const [host] = beside;
    if (beside.length === 1 && !host!.crown && s.length < STUB * host!.length) of.set(s, { host: host!, far: !ends(s).includes(host!.nodes[0]!) });
  }
  return runs.filter((r) => !of.has(r)).map((run) => ({ run, stubs: [...of].filter(([, o]) => o.host === run).map(([s, o]) => ({ run: s, far: o.far })) }));
}
const idsOf = (all: ReturnType<typeof withStubs>) => all.flatMap(({ run, stubs }) => [run, ...stubs.map((s) => s.run)]).flatMap((r) => r.members.map((m) => m.id));

/** Gives the members of every beam or column among `ids` a section that changes along the whole of it. */
export function taperMembers(ctx: Context, ids: readonly number[], taper: Taper, at: string, materialId?: number): Tapered {
  framesOnly(ctx, ids, at);
  const runs = withStubs(memberRuns(ctx.snap, ids, ctx.space, taper.from)), n = taper.steps;
  let plates = false;
  for (const { run, stubs } of runs) {
    const { stations, plates: made } = blended(ctx, taper, presentShape(ctx, run), at);
    plates ||= made;
    if (run.crown) { write(ctx, run, () => [stations.at(-1)!.section, stations.at(-1)!.section], materialId); continue; }
    cutAt(ctx, run, n ? Array.from({ length: n - 1 }, (_, k) => (k + 1) / n) : stations.slice(1, -1).map((s) => s.at));
    const own = onNodes(run, stations), section = (t: number) => sectionAlong(own, t, ROUND_M)!;
    const step = (t: number): [MemberShape, MemberShape] => {
      const k = Math.min(n! - 1, Math.floor(t * n!)), p = section(k / n!), q = section((k + 1) / n!), least = q.a < p.a ? q : p;
      return [least, least];
    };
    write(ctx, run, n ? (t0, t1) => step((t0 + t1) / 2) : (t0, t1) => [section(t0), section(t1)], materialId);
    for (const s of stubs) write(ctx, s.run, () => (n ? step(s.far ? 1 : 0) : [section(s.far ? 1 : 0), section(s.far ? 1 : 0)]), materialId);
  }
  return { runs: runs.length, plates, members: idsOf(runs) };
}

/** Equal lengths of constant section along every beam or column among `ids`, in order from its start. */
export function stepMembers(ctx: Context, ids: readonly number[], raw: unknown, at: string, materialId?: number): Tapered {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > MAX_STEPS) throw new AiActionError(`${at} must be a list of 2 to ${MAX_STEPS} sections, in order from the start`);
  framesOnly(ctx, ids, at);
  const runs = withStubs(memberRuns(ctx.snap, ids, ctx.space)), n = raw.length;
  for (const { run, stubs } of runs) {
    const present = presentShape(ctx, run);
    const sections = raw.map((s, k) => stationShape(ctx, { section: s }, present, `${at}[${k}]`));
    if (run.crown) { write(ctx, run, () => [sections.at(-1)!, sections.at(-1)!], materialId); continue; }
    cutAt(ctx, run, Array.from({ length: n - 1 }, (_, k) => (k + 1) / n));
    write(ctx, run, (t0, t1) => { const s = sections[Math.min(n - 1, Math.floor(((t0 + t1) / 2) * n))]!; return [s, s]; }, materialId);
    for (const s of stubs) { const over = sections[s.far ? n - 1 : 0]!; write(ctx, s.run, () => [over, over], materialId); }
  }
  return { runs: runs.length, plates: false, members: idsOf(runs) };
}
