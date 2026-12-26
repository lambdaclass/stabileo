import { loadCodeFor } from '../../../codes/families';
import type { CombinationCode } from '../../../codes/families/load-codes';
import { msg, round, type EngineMessage } from '../../../codes/message';
import { craneSeatM, type ShedCrane } from '../../../engine/generators/shed';
import { tp } from '../../../i18n';
import { cranePatterns, craneStations, DEFAULT_WHEEL_BASE_M, horizontalForces, leastWheelLoadKn, type CraneInput, type CranePattern, type Runway } from '../../crane-loads';
import { checkCraneLoads, craneCode, craneLoadsOf, craneOf } from '../crane-input';
import { AiActionError } from '../limits';
import { startingProfiles } from '../starting-profiles';
import { type CraneColumn, type CraneLine, craneLines, LATTICE_WIDTH_M } from './crane-lines';
import { type Context, nodeRef } from './read-fields';
import { isConcreteShape } from './refs';
import { append, type Data, entries, idOf, nextIn, nextLoad, nextRow, nodeMap, type P3, plain } from './snap';

export const CRANE_COLUMNS = ['keep', 'latticed', 'stepped'] as const;
type Columns = (typeof CRANE_COLUMNS)[number];
/** Past this capacity a bracket on a plain column stops being how a runway is carried. */
const BRACKET_UP_TO_T = 10;
const CRANE_KEYS = ['rail_height_m', 'bracket_m', 'capacity_t', 'wheel_load_kn', 'least_wheel_load_kn', 'trolley_t', 'wheel_base_m', 'operation', 'service_class', 'in_spans'] as const;
const OWN_KEYS = ['columns', 'width_m', 'across', 'between', 'beam_section', 'bracket_section', 'leg_section', 'lacing_section', 'shaft_section', 'lower_section', 'bracing', 'bracing_section'] as const;

export const CRANE_DOC = `an overhead crane (puente grúa) on a shed that is there: the app finds the column lines and the frames, puts the runway beams on them, each simply supported over one bay, adapts the columns it rides on and writes the crane's loads and their combinations; nothing else of the shed changes. rail_height_m* above the floor; capacity_t, wheel_load_kn, least_wheel_load_kn, trolley_t, wheel_base_m, operation, service_class and in_spans as in create_shed's crane (without capacity_t it has no loads yet: ask for it). columns: "keep" leaves the columns as they are, with a bracket (bracket_m, default 0.5) for the runway, up to about ${BRACKET_UP_TO_T} t; "latticed" gives each a crane leg on the crane's side at width_m, laced to it up to the runway, and the column goes on above as the shaft up to the end node of the truss; "stepped" makes it a wider solid-web one below the runway, flush with its outer face, and the column goes on above as the shaft. Default: latticed above ${BRACKET_UP_TO_T} t, else keep. On a column that is latticed already, "latticed" ends its inner chord at the runway as the crane leg and the outer one goes on as the shaft (an interior one takes a bracket on its chord). bracing: crosses under the runway from the column feet up to it, in the end bays, which take the crane's braking; true by default where the columns are or become latticed, whose chords are weak that way. Optional sections: bracing_section, beam_section, bracket_section, leg_section, lacing_section, shaft_section, lower_section. between: [a, b], the two column lines, where the shed has others`;

interface Work {
  ctx: Context;
  at: string;
  data: Data;
  axis: 'x' | 'y';
  seatZ: number;
  profile: Record<string, string>;
}
const point = (w: Pick<Work, 'axis'>, u: number, v: number, z: number): P3 => (w.axis === 'x' ? [u, v, z] : [v, u, z]);
const sectionOf = (w: Work, key: string, fallback: unknown): number => w.ctx.refs.section(w.data[key] ?? fallback);
const row = (ctx: Context, key: string, id: number): Data => entries(ctx.snap, key).find(([i]) => i === id)![1];

const memberBetween = (w: Work, a: number, b: number) =>
  entries(w.ctx.snap, 'elements').find(([, e]) => (idOf(e.nodeI) === a && idOf(e.nodeJ) === b) || (idOf(e.nodeI) === b && idOf(e.nodeJ) === a));

function join(w: Work, from: P3 | number, to: P3 | number, sectionId: number, extra: Data = {}): number {
  const nodeI = nodeRef(w.ctx, from, w.at), nodeJ = nodeRef(w.ctx, to, w.at);
  if (nodeI === nodeJ) throw new AiActionError(`${w.at}: a member of the runway or its column would start and end at node ${nodeI}; give another rail_height_m, width_m or bracket_m`);
  const twin = memberBetween(w, nodeI, nodeJ);
  if (twin) throw new AiActionError(`${w.at}: member ${twin[0]} is already where the runway or its column goes, as if the shed had this crane; change what is there with set`);
  const id = nextIn(w.ctx.snap, 'elements');
  append(w.ctx.snap, 'elements', [id, { id, type: 'frame', nodeI, nodeJ, sectionId, materialId: w.ctx.refs.materialFor(sectionId, undefined), ...extra }]);
  return id;
}

/** The members on a plumb line, from the lowest, once it is cut at the heights given. */
function piecesOn(w: Work, line: P3, heights: readonly number[]): Array<{ id: number; z0: number; z1: number; e: Data }> {
  for (const z of heights) nodeRef(w.ctx, [line[0], line[1], z], w.at);
  const nodes = nodeMap(w.ctx.snap), on = (p: P3) => Math.hypot(p[0] - line[0], p[1] - line[1]) < 0.02;
  return entries(w.ctx.snap, 'elements').flatMap(([id, e]) => {
    const a = nodes.get(idOf(e.nodeI))!, b = nodes.get(idOf(e.nodeJ))!;
    return on(a) && on(b) ? [{ id, e, z0: Math.min(a[2], b[2]), z1: Math.max(a[2], b[2]) }] : [];
  }).sort((p, q) => p.z0 - q.z0);
}

const turnedLike = (e: Data): Data => Object.fromEntries(['rollAngle', 'localYx', 'localYy', 'localYz'].flatMap((k) => (e[k] !== undefined ? [[k, e[k]]] : [])));

const acrossRun = (w: Work, e: Data): number => {
  const nodes = nodeMap(w.ctx.snap), k = w.axis === 'x' ? 0 : 1;
  return Math.abs(nodes.get(idOf(e.nodeI))![k] - nodes.get(idOf(e.nodeJ))![k]);
};

function footLike(w: Work, foot: P3, leg: P3): void {
  const nodes = nodeMap(w.ctx.snap), near = (p: P3 | undefined, q: P3) => !!p && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.05;
  const held = entries(w.ctx.snap, 'supports').find(([, s]) => near(nodes.get(idOf(s.nodeId)), foot))?.[1];
  const nodeId = nodeRef(w.ctx, leg, w.at);
  if (entries(w.ctx.snap, 'supports').some(([, s]) => idOf(s.nodeId) === nodeId)) return;
  const id = Math.max(nextIn(w.ctx.snap, 'supports'), Number((w.ctx.snap.nextId as Data | undefined)?.support ?? 1));
  append(w.ctx.snap, 'supports', [id, { ...(held ? structuredClone(held) : { type: 'fixed3d' }), id, nodeId }]);
}

function onBracket(w: Work, u: number, v: number, side: 1 | -1, reach: number): P3 {
  const tip = point(w, u + side * reach, v, w.seatZ);
  join(w, point(w, u, v, w.seatZ), tip, sectionOf(w, 'bracket_section', w.profile.bracket));
  return tip;
}

/** On a latticed column the bracket runs through to the other chord: one chord alone would take the braking force as torsion. */
function onLattice(w: Work, c: CraneColumn, side: 1 | -1, reach: number): P3 {
  const ends = [nodeRef(w.ctx, point(w, c.u[0]!, c.v, w.seatZ), w.at), nodeRef(w.ctx, point(w, c.u.at(-1)!, c.v, w.seatZ), w.at)] as const, sectionId = sectionOf(w, 'bracket_section', w.profile.bracket);
  const batten = memberBetween(w, ends[0], ends[1]);
  if (batten) Object.assign(batten[1], { type: 'frame', sectionId, materialId: w.ctx.refs.materialFor(sectionId, undefined) });
  else join(w, ends[0], ends[1], sectionId);
  return onBracket(w, side > 0 ? c.u.at(-1)! : c.u[0]!, c.v, side, reach);
}

/** The column as it is becomes the outer chord and, above the runway, the shaft; a leg laced to it carries the crane. */
function addLeg(w: Work, c: CraneColumn, side: 1 | -1, width: number): P3 {
  const u = c.u[0]!, h = w.seatZ - c.z0, n = Math.max(2, Math.round(h / (1.2 * width)));
  const level = (k: number) => c.z0 + (h * k) / n, col = (k: number) => point(w, u, c.v, level(k)), leg = (k: number) => point(w, u + side * width, c.v, level(k));
  const pieces = piecesOn(w, col(0), Array.from({ length: n }, (_, k) => level(k + 1)));
  const own = pieces[0]!.e;
  if (isConcreteShape(row(w.ctx, 'sections', idOf(own.sectionId)))) throw new AiActionError(`${w.at}: these columns are of concrete, which take no steel crane leg; use columns: "keep", or put steel ones in their place first`);
  const legSection = w.data.leg_section === undefined ? idOf(own.sectionId) : sectionOf(w, 'leg_section', undefined);
  const legFields = { ...turnedLike(own), ...(w.data.leg_section === undefined ? { materialId: own.materialId } : {}) };
  const lacing = sectionOf(w, 'lacing_section', 'L 60x60x6');
  for (let k = 0; k < n; k++) join(w, leg(k), leg(k + 1), legSection, legFields);
  // The batten under the runway is a plate: its node has nothing else that holds it out of the column's plane.
  for (let k = 1; k <= n; k++) join(w, leg(k), col(k), lacing, { type: k === n ? 'frame' : 'truss' });
  for (let k = 0; k < n; k++) join(w, k % 2 ? col(k) : leg(k), k % 2 ? leg(k + 1) : col(k + 1), lacing, { type: 'truss' });
  footLike(w, col(0), leg(0));
  return leg(n);
}

/** A latticed column ends its chord on the crane's side at the runway, and the other goes on alone as the shaft. */
function stepLattice(w: Work, c: CraneColumn, side: 1 | -1): P3 {
  const u = side > 0 ? c.u.at(-1)! : c.u[0]!, other = side > 0 ? c.u[0]! : c.u.at(-1)!;
  const inner = point(w, u, c.v, w.seatZ), outer = point(w, other, c.v, w.seatZ);
  const top = piecesOn(w, outer, [w.seatZ]).at(-1)!, tops = new Set([idOf(top.e.nodeI), idOf(top.e.nodeJ)]), columns = new Set(c.members);
  if (!entries(w.ctx.snap, 'elements').some(([id, e]) => !columns.has(id) && (tops.has(idOf(e.nodeI)) || tops.has(idOf(e.nodeJ))) && acrossRun(w, e) > 0.05)) {
    throw new AiActionError(`${w.at}: the roof does not rest on the outer chord of the latticed columns, which would be the shaft; use columns: "keep"`);
  }
  const above = piecesOn(w, inner, [w.seatZ]).filter((p) => p.z0 > w.seatZ - 0.05), gone = new Set(above.map((p) => p.id));
  const nodes = nodeMap(w.ctx.snap), dropped = new Set(above.flatMap((p) => [idOf(p.e.nodeI), idOf(p.e.nodeJ)]).filter((n) => nodes.get(n)![2] > w.seatZ + 0.05));
  const lacing = entries(w.ctx.snap, 'elements').filter(([id]) => c.lacing.includes(id));
  const crossing: Array<{ low: number; onInner: boolean; e: Data }> = [];
  for (const [id, e] of lacing) {
    const ends = [idOf(e.nodeI), idOf(e.nodeJ)].sort((a, b) => nodes.get(a)![2] - nodes.get(b)![2]), [low, high] = ends as [number, number];
    const crosses = nodes.get(low)![2] < w.seatZ - 0.05 && nodes.get(high)![2] > w.seatZ + 0.05;
    if (crosses) crossing.push({ low, onInner: Math.abs(nodes.get(low)![w.axis === 'x' ? 0 : 1] - u) < 0.02, e });
    if (crosses || ends.some((n) => dropped.has(n))) gone.add(id);
  }
  w.ctx.snap.elements = entries(w.ctx.snap, 'elements').filter(([id]) => !gone.has(id));
  const web = lacing[0]![1], like = { ...turnedLike(web), materialId: web.materialId };
  const [seat, shoulder] = [nodeRef(w.ctx, inner, w.at), nodeRef(w.ctx, outer, w.at)];
  const batten = memberBetween(w, seat, shoulder);
  if (batten) batten[1].type = 'frame';
  else join(w, seat, shoulder, idOf(web.sectionId), { ...like, type: 'frame' });
  for (const x of crossing) join(w, x.low, x.onInner ? shoulder : seat, idOf(x.e.sectionId), { ...turnedLike(x.e), materialId: x.e.materialId, type: x.e.type });
  const stiff = (id: number) => { const s = row(w.ctx, 'sections', id); return Math.max(Number(s.iy ?? 0), Number(s.iz ?? 0)); };
  const shaft = sectionOf(w, 'shaft_section', w.profile.column);
  for (const p of piecesOn(w, outer, [])) {
    if (p.z0 < w.seatZ - 0.05 || p.z0 > c.top - 0.05) continue;
    p.e.type = 'frame';
    if (w.data.shaft_section !== undefined || stiff(shaft) > stiff(idOf(p.e.sectionId))) p.e.sectionId = shaft;
  }
  return inner;
}

const PLATES = { flange: 0.016, web: 0.01, breadth: 0.25, clear: 0.1 };

/** Below the runway a wider solid-web column whose outer face stays where the column's was; above it the column goes on as the shaft. */
function widenBelow(w: Work, c: CraneColumn, sides: ReadonlyArray<1 | -1>, reach: number): P3[] {
  const u = c.u[0]!, foot = point(w, u, c.v, c.z0), low = piecesOn(w, foot, [w.seatZ]).filter((p) => p.z1 < w.seatZ + 0.05);
  const was = row(w.ctx, 'sections', idOf(low[0]!.e.sectionId)), depth = Number(was.h ?? 0);
  if (w.data.lower_section === undefined && isConcreteShape(was)) throw new AiActionError(`${w.at}: these columns are of concrete; give lower_section, the concrete section below the runway, or use columns: "keep"`);
  const both = sides.length > 1, h = both ? 2 * (reach + PLATES.clear) : reach + depth / 2 + PLATES.clear;
  const id = sectionOf(w, 'lower_section', {
    shape: 'I-custom', h: Math.round(h * 100) / 100, b: Math.max(PLATES.breadth, Number(was.b ?? 0)), tw: Math.max(PLATES.web, Math.ceil(h / 0.12) / 1000), tf: PLATES.flange,
    ...(was.rotation ? { rotation_deg: was.rotation } : {}),
  });
  const now = Number(row(w.ctx, 'sections', id).h ?? h), shift = both ? 0 : (sides[0]! * (now - depth)) / 2;
  const off = point(w, shift, 0, 0), offset = { x: off[0], y: off[1], z: 0 };
  for (const p of low) {
    delete p.e.variableSection;
    Object.assign(p.e, { sectionId: id, materialId: w.ctx.refs.materialFor(id, idOf(p.e.materialId)), ...(shift ? { offset: { frame: 'global', i: offset, j: { ...offset } } } : {}) });
  }
  return sides.map((side) => onBracket(w, u, c.v, side, reach));
}

function choice(data: Data, crane: ShedCrane, at: string): Columns {
  if (data.columns !== undefined && !(CRANE_COLUMNS as readonly unknown[]).includes(data.columns)) throw new AiActionError(`${at}.columns must be one of ${CRANE_COLUMNS.join(', ')}`);
  return (data.columns as Columns | undefined) ?? ((crane.capacityT ?? 0) > BRACKET_UP_TO_T ? 'latticed' : 'keep');
}

/** Where a runway beam lands on a frame, and the foot and head of the posts that would brace it along the shed: both chords of an interior latticed column with a bracket on one side. */
interface Seat { at: P3; posts: Array<[P3, P3]>; weak: boolean }

/** The seats of one column line, by frame, for the sides that carry a runway. */
function seatsOn(w: Work, line: CraneLine, sides: ReadonlyArray<1 | -1>, how: Columns, crane: ShedCrane): Map<1 | -1, Seat[]> {
  const out = new Map<1 | -1, Seat[]>(sides.map((s) => [s, []]));
  const given = w.data.width_m;
  if (given !== undefined && !(typeof given === 'number' && given >= 0.3 && given <= LATTICE_WIDTH_M)) throw new AiActionError(`${w.at}.width_m must be between 0.3 and ${LATTICE_WIDTH_M} m`);
  const width = (given as number | undefined) ?? crane.bracketM ?? Math.min(1.2, Math.max(0.6, Math.round((w.seatZ - line.columns[0]!.z0) * 2) / 20));
  for (const c of line.columns) {
    if (w.seatZ > c.top - 0.5 || w.seatZ < c.z0 + 1) {
      throw new AiActionError(`${w.at}: a rail ${w.data.rail_height_m} m up puts the runway beam at ${(w.seatZ - c.z0).toFixed(2)} m on columns ${(c.top - c.z0).toFixed(2)} m high, and it has to be between 1 m above their foot and 0.5 m below their head; give a rail_height_m within that, or make the columns taller first (set node, stretch along z)`);
    }
    const lattice = c.u.length > 1, exterior = line.end !== 0;
    if (lattice && how === 'stepped') throw new AiActionError(`${w.at}: these columns are latticed; use columns: "latticed", which turns them into stepped latticed ones, or put solid ones in their place first`);
    const postAt = (u: number): [P3, P3] => [point(w, u, c.v, c.z0), point(w, u, c.v, w.seatZ)];
    if (!lattice && how === 'stepped') { widenBelow(w, c, sides, width).forEach((at, k) => out.get(sides[k]!)!.push({ at, posts: [postAt(c.u[0]!)], weak: false })); continue; }
    for (const side of sides) {
      const near = side > 0 ? c.u.at(-1)! : c.u[0]!, leg = how === 'latticed' && !lattice;
      const at = leg ? addLeg(w, c, side, width)
        : how === 'latticed' && exterior ? stepLattice(w, c, side)
        : lattice ? onLattice(w, c, side, crane.bracketM ?? 0.5)
        : onBracket(w, near, c.v, side, crane.bracketM ?? 0.5);
      out.get(side)!.push({ at, posts: lattice && !exterior && sides.length === 1 ? c.u.map(postAt) : [postAt(leg ? near + side * width : near)], weak: leg || lattice });
    }
  }
  return out;
}

/** Crosses in the two end bays, from the feet up to the runway: the way the crane's braking gets to the ground. */
function braceRunway(w: Work, seats: readonly Seat[]): void {
  const section = sectionOf(w, 'bracing_section', w.profile.bracing);
  for (const f of new Set([0, seats.length - 2])) {
    for (const [k, a] of seats[f]!.posts.entries()) {
      const b = seats[f + 1]!.posts[k]!;
      join(w, a[0], b[1], section, { type: 'truss' });
      join(w, a[1], b[0], section, { type: 'truss' });
    }
  }
}

export function addCrane(ctx: Context, data: Data, at: string): EngineMessage[] {
  if (!ctx.space) throw new AiActionError(`${at}: an overhead crane is for 3D models; this one is 2D`);
  const unknown = Object.keys(data).filter((k) => !([...CRANE_KEYS, ...OWN_KEYS] as string[]).includes(k));
  if (unknown.length) throw new AiActionError(`${at} has no ${unknown.join(', ')}; it takes ${[...CRANE_KEYS, ...OWN_KEYS].join(', ')}`);
  const shed = craneLines(ctx.snap, data, at), spans = shed.lines.length - 1;
  const crane = craneOf(Object.fromEntries(CRANE_KEYS.flatMap((k) => (data[k] !== undefined ? [[k, data[k]]] : []))), spans)!;
  const frames = shed.frames, bay = Math.max(...frames.slice(1).map((v, k) => v - frames[k]!)), served = crane.inSpans ?? Array.from({ length: spans }, (_, k) => k + 1);
  checkCraneLoads(crane, spans, frames.length, frames.at(-1)! - frames[0]!);
  const floor = Math.min(...shed.lines.flatMap((l) => l.columns.map((c) => c.z0)));
  const span = Math.max(...shed.lines.slice(1).map((l, k) => l.at - shed.lines[k]!.at)), head = Math.max(...shed.lines.flatMap((l) => l.columns.map((c) => c.top - c.z0)));
  const w: Work = { ctx, at, data, axis: shed.across, seatZ: floor + craneSeatM({ bayM: bay, crane }), profile: startingProfiles('shed', { spanM: span, bayM: bay, heightM: head }) };
  if (data.bracing !== undefined && typeof data.bracing !== 'boolean') throw new AiActionError(`${at}.bracing must be true or false`);
  const how = choice(data, crane, at), beam = sectionOf(w, 'beam_section', w.profile.craneBeam);

  const runways: Runway[] = [];
  for (const [k, line] of shed.lines.entries()) {
    const sides = ([-1, 1] as const).filter((s) => served.includes(s > 0 ? k + 1 : k));
    if (!sides.length) continue;
    for (const [side, seats] of seatsOn(w, line, sides, how, crane)) {
      if (data.bracing ?? seats[0]!.weak) braceRunway(w, seats);
      for (let f = 0; f + 1 < seats.length; f++) {
        const [a, b] = [seats[f]!.at, seats[f + 1]!.at];
        const id = join(w, a, b, beam, { releaseI: { my: true, mz: true, t: false }, releaseJ: { my: true, mz: true, t: false } }), e = row(ctx, 'elements', id);
        runways.push({
          elementId: id, y0: frames[f]!, y1: frames[f + 1]!, x: w.axis === 'x' ? a[0] : a[1], nodeAtY0: idOf(e.nodeI), nodeAtY1: idOf(e.nodeJ),
          span: side > 0 ? k + 1 : k, side: side > 0 ? 'low' : 'high', railAboveM: Math.max(floor + crane.railHeightM - w.seatZ, 0),
        });
      }
    }
  }
  const input = craneLoadsOf(crane);
  if (!input) return [msg('generator.assume.craneLoadsMissing')];
  const basis = loadCodeFor(ctx.basis) as CombinationCode | undefined;
  return writeLoads(w, { ...input, code: basis?.role === 'basis' ? craneCode(basis, input) : 'cirsoc' }, runways, frames, crane.inSpans);
}

/** The crane's cases, one alternative each, as the shed generator writes them for a crane asked for from the start. */
function writeLoads(w: Work, input: CraneInput, runways: readonly Runway[], frames: readonly number[], spans: readonly number[] | undefined): EngineMessage[] {
  const plan = cranePatterns(input, runways, craneStations(frames), spans);
  if (plan.refusal) throw new AiActionError(tp(plan.refusal.key, plan.refusal.params as never));
  const { snap } = w.ctx, swap = w.axis === 'y', loads: unknown[] = [], cases: Data[] = [];
  let load = nextLoad(snap);
  let caseId = nextRow(snap, 'loadCases', plain(snap, 'loadCases').map((c) => idOf(c.id)));
  for (const p of plan.patterns) {
    cases.push({ id: caseId, type: 'L', name: caseName(p, input, runways, swap), alternatives: 'crane' });
    for (const d of p.distributed) {
      const [x, y] = swap ? [d.qY ?? 0, d.qX ?? 0] : [d.qX ?? 0, d.qY ?? 0];
      loads.push({ type: 'distributed3d', data: { id: load++, elementId: d.elementId, frame: 'global', qXI: x, qXJ: x, qYI: y, qYJ: y, qZI: d.q, qZJ: d.qJ ?? d.q, a: d.a, b: d.b, caseId } });
    }
    for (const n of p.nodal) {
      const [fx, fy, mx, my] = swap ? [n.fy, n.fx, -(n.my ?? 0), -(n.mx ?? 0)] : [n.fx, n.fy, n.mx ?? 0, n.my ?? 0];
      loads.push({ type: 'nodal3d', data: { id: load++, nodeId: n.nodeId, fx, fy, fz: n.fz, mx, my, mz: 0, caseId } });
    }
    caseId++;
  }
  snap.loadCases = [...plain(snap, 'loadCases'), ...cases];
  snap.loads = [...plain<unknown>(snap, 'loads'), ...loads];
  return [
    msg('ai.crane.added', { cases: cases.length }),
    ...(input.wheelLoadEstimated ? [msg('generator.assume.craneWheelEstimated')] : []),
    ...(input.leastWheelLoadKn === undefined ? [msg('ai.crane.leastWheel', { least: round(leastWheelLoadKn(input), 1) })] : []),
    ...(input.trolleyT === undefined ? [msg('ai.crane.trolleyMissing', { capacity: input.capacityT })] : []),
    ...(input.wheelBaseM === undefined ? [msg('ai.crane.wheelBaseAssumed', { base: DEFAULT_WHEEL_BASE_M })] : []),
  ];
}

function caseName(p: CranePattern, input: CraneInput, runways: readonly Runway[], swap: boolean): string {
  const h = horizontalForces(input), [u, v] = swap ? ['Y', 'X'] : ['X', 'Y'], wheels = p.wheelsY.map((y) => round(y, 2)).join(', ');
  const config = p.cranes.map((c) => `${c.span}: ${u!.toLowerCase()}${c.heavy === 'low' ? '−' : '+'} ${h.lateral ? `${c.lateral > 0 ? '+' : '−'}${u}` : '0'} ${h.braking ? `${c.along > 0 ? '+' : '−'}${v}` : '0'}`).join(' · ');
  const said = p.key === 'column' ? tp('autoLoad.craneAtFrame', { y: round(p.at, 2), wheels, config })
    : tp('autoLoad.craneForRunway', { y0: round(p.at, 2), y1: round(runways.find((r) => Math.abs(r.y0 - p.at) < 1e-3)?.y1 ?? p.at, 2), wheels, config });
  return swap ? said.replace(/\by = /g, 'x = ') : said;
}
