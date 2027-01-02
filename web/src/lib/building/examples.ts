import { figure } from './format';
import { constructionProps } from '../engine/architecture/architecture';
import { architecture } from '../store/architecture';
import { historyStore, modelStore, tabManager, uiStore } from '../store';
import { slabOutlines } from '../model/building/slab-outlines';
import { addPlateLoad } from '../store/physical-plates';
import { liveCaseId } from '../store/use-zones';
import { copyStorey } from './copy-storey';
import { addFloor, addOpening, addRoof, addRoomAt, addSection, addSeparator, addWall, wallWasAdded } from './edit-architecture';
import { addBeam, addColumn, addSlab } from './edit-structure';
import { addStair } from './stairs';
import { applyWeights } from './weights';
import { concreteFor, currentBuilding, levelAbove, startBuilding } from './project';
import type { P2 } from './wall-bodies';
import { periodTo, recordMeasure } from './works/measure';
import { ruleFor } from './works/project-rule';
import { commitWorks, recordDay, recordIssue, recordPour, recordProgress, recordRebar, recordTest, reply, setCriterion, today, works, type By } from './works/records';
import { addDays, proposePhases, setBaseline } from './works/schedule';
import { REBAR_ITEMS, type Pour } from './works/types';

export type Tr = (key: string, params?: Record<string, string | number>) => string;
export type Line = [number, number, number, number];
const at = (x: number, y: number): P2 => ({ x, y });

/** A home's live load, kN/m², on every slab there is. */
const HOME = 2;
export function liveOnSlabs(name: string): void {
  const live = liveCaseId();
  if (live !== null) for (const s of slabOutlines()) addPlateLoad(s.id, live, HOME, name);
}

/** An empty project to put the example in: this one while nothing is in it, else a tab of its own. */
export function fresh(name: string, tr: Tr, storeys: number, height: number): void {
  const used = modelStore.nodes.size + modelStore.elements.size > 0 || architecture().walls.length > 0 || works().records.length > 0;
  if (used) tabManager.createTab();
  uiStore.analysisMode = 'pro';
  modelStore.model.name = name;
  if (concreteFor('column') === null) modelStore.addMaterial({ name: 'H-30', e: 27800, nu: 0.2, rho: 25, fy: 30, fc: 30 });
  startBuilding({ storeys, height, baseName: tr('bim.groundFloor'), storeyName: (n) => tr('bim.storeyN', { n }) }, tr);
}

const levels = () => currentBuilding().levels;
export function wallsOn(level: number, lines: readonly Line[], type: string, exterior = false): string[] {
  const l = levels()[level]!, top = levelAbove(l.id, levels());
  return lines.map(([ax, ay, bx, by]) => { const id = addWall({ a: at(ax, ay), b: at(bx, by), levelId: l.id, ...(top ? { topLevelId: top.id } : { height: 2.8 }), constructionId: type, ...(exterior ? { exterior: true } : {}) }); if (!wallWasAdded(id)) throw new Error(`example wall: ${id}`); return id; });
}
/** Rooms by a point inside each, every one with its floor. */
function roomsOn(level: number, list: ReadonlyArray<[number, number, string]>, tr: Tr): void {
  const l = levels()[level]!, finish = architecture().constructions.find((c) => c.id === 'bim-f1');
  for (const [x, y, key] of list) {
    const id = addRoomAt(l.id, at(x, y), tr(`bim.example.${key}`));
    if (id === 'open' || id === 'taken') throw new Error(`example room: ${key} ${id}`);
    const r = architecture().rooms.find((q) => q.id === id)!;
    if (finish) addFloor({ levelId: l.id, outline: r.outline, ...(r.holes ? { holes: r.holes } : {}), role: 'floor', constructionId: finish.id, offset: constructionProps(finish).thickness });
  }
}

/** A two-storey house with its frame, its rooms and its roof, ready to be calculated and printed. */
export function exampleHouse(tr: Tr): void {
  fresh(tr('bim.example.house'), tr, 2, 2.8);
  const W = 10, D = 7, [l0, l1, l2] = levels() as [ReturnType<typeof levels>[number], ReturnType<typeof levels>[number], ReturnType<typeof levels>[number]];
  for (const l of [l0, l1]) for (const x of [0, 6, W]) for (const y of [0, D]) addColumn(at(x, y), l.id, 0.3, 0.3);
  for (const l of [l1, l2]) for (const [ax, ay, bx, by] of [[0, 0, 6, 0], [6, 0, W, 0], [0, D, 6, D], [6, D, W, D], [0, 0, 0, D], [W, 0, W, D], [6, 0, 6, D]] as Line[]) addBeam(at(ax, ay), at(bx, by), l.id, ax === 6 && bx === 6 ? 0.25 : 0.2, ax !== bx ? 0.45 : ax === 6 ? 0.65 : 0.55);
  addSlab([at(0, 0), at(6, 0), at(6, D), at(0, D)], l1.id, 0.18); addSlab([at(6, 0), at(W, 0), at(W, D), at(6, D)], l1.id, 0.18);

  const shell: Line[] = [[0, 0, W, 0], [W, 0, W, D], [W, D, 0, D], [0, D, 0, 0]];
  const [f0, e0, b0, w0] = wallsOn(0, shell, 'bim-w20', true) as [string, string, string, string];
  const [s0, t0] = wallsOn(0, [[6, 0, 6, D], [6, 3.5, W, 3.5], [8, 3.5, 8, D]], 'bim-w10') as [string, string];
  addOpening(f0, 'bim-d90', 2.6); addOpening(f0, 'bim-v180', 4.6); addOpening(f0, 'bim-v120', 8); addOpening(e0, 'bim-v120', 1.8); addOpening(e0, 'bim-v60', 5.3); addOpening(b0, 'bim-v60', 3); addOpening(b0, 'bim-d160', 7); addOpening(w0, 'bim-v120', 5.9);
  addOpening(s0, 'bim-d90', 2.4); addOpening(s0, 'bim-d80', 5.4); addOpening(t0, 'bim-d80', 3);
  roomsOn(0, [[3.5, 3, 'living'], [8, 1.5, 'kitchen'], [7, 5.5, 'toilet'], [9, 5.5, 'laundry']], tr);
  addStair([at(0.75, 1.2), at(0.75, 5.4)], l0.id, { width: 1, waist: 0.26, live: 3 });

  const [f1, e1, b1, w1] = wallsOn(1, shell, 'bim-w20', true) as [string, string, string, string];
  const [n1, , , p1] = wallsOn(1, [[1.5, 3, W, 3], [1.5, 0, 1.5, 3], [5.5, 0, 5.5, 3], [2.8, 4.2, W, 4.2], [2.8, 4.2, 2.8, D], [6, 4.2, 6, D]], 'bim-w10') as [string, string, string, string];
  addOpening(f1, 'bim-v180', 3.5); addOpening(f1, 'bim-v180', 7.8); addOpening(e1, 'bim-v120', 1.5); addOpening(e1, 'bim-v60', 3.6); addOpening(e1, 'bim-v120', 5.6); addOpening(b1, 'bim-v120', 2); addOpening(b1, 'bim-v60', 5.6); addOpening(w1, 'bim-v120', 5.5);
  addOpening(n1, 'bim-d80', 3.2); addOpening(n1, 'bim-d80', 4.8); addOpening(p1, 'bim-d80', 1.2); addOpening(p1, 'bim-d80', 4.2);
  addSeparator(l1.id, at(1.5, 3), at(1.5, 5.4)); addSeparator(l1.id, at(1.5, 5.4), at(0, 5.4));
  roomsOn(1, [[3.5, 1.5, 'bedroom'], [8, 1.5, 'bedroom'], [8, 5.6, 'bedroom'], [4.4, 5.6, 'bathroom'], [5, 3.6, 'hall']], tr);

  const o = 0.5, slope = 22;
  addRoof({ levelId: l2.id, outline: [at(-o, -o), at(W + o, -o), at(W + o, D + o), at(-o, D + o)], slopes: [slope, slope, slope, slope], offset: -(o - 0.125) * Math.tan((slope * Math.PI) / 180), constructionId: 'bim-r1' });
  addSection(at(0.75, -1), at(0.75, D + 1), W + 1); addSection(at(-1, 3.5), at(W + 1, 3.5), D);
  liveOnSlabs(tr('bim.example.live')); applyWeights();
  historyStore.clear();
}

/** A four-storey frame whose works go a little behind: two storeys poured, one sample low, a query open and a first measurement. */
export function exampleWorks(tr: Tr): void {
  fresh(tr('works.example.building'), tr, 4, 3);
  const xs = [0, 5, 10, 15], ys = [0, 5, 10], lv = levels();
  for (const x of xs) for (const y of ys) addColumn(at(x, y), lv[0]!.id, 0.35, 0.35);
  for (const y of ys) for (let i = 0; i < 3; i++) addBeam(at(xs[i]!, y), at(xs[i + 1]!, y), lv[1]!.id, 0.2, 0.5);
  for (const x of xs) for (let j = 0; j < 2; j++) addBeam(at(x, ys[j]!), at(x, ys[j + 1]!), lv[1]!.id, 0.2, 0.5);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) addSlab([at(xs[i]!, ys[j]!), at(xs[i + 1]!, ys[j]!), at(xs[i + 1]!, ys[j + 1]!), at(xs[i]!, ys[j + 1]!)], lv[1]!.id, 0.15);
  const [front, right, back, left] = wallsOn(0, [[0, 0, 15, 0], [15, 0, 15, 10], [15, 10, 0, 10], [0, 10, 0, 0]], 'bim-w20', true) as [string, string, string, string];
  for (const s of [2.5, 7.5, 12.5]) { addOpening(front, 'bim-v180', s); addOpening(back, 'bim-v180', s); }
  for (const s of [2.5, 7.5]) { addOpening(right, 'bim-v120', s); addOpening(left, 'bim-v120', s); }
  copyStorey(lv[0]!.id, lv.slice(1, 4).map((l) => l.id));
  liveOnSlabs(tr('bim.example.live')); applyWeights();

  const day = (n: number) => addDays(today(), n), who: By = { name: 'L. Paz', role: tr('works.role.director') }, lab: By = { name: 'D. Ríos', role: tr('works.role.lab') }, builder: By = { name: 'M. Sosa', role: tr('works.role.builder') };
  const done = (r: { id: string } | { problem: string }): { id: string } => { if ('problem' in r) throw new Error(`example works: ${r.problem}`); return r; };
  const b = currentBuilding(), on = (kinds: string[], level: number) => b.elements.filter((e) => e.source === 'structure' && !e.opening && kinds.includes(e.kind) && e.levelId === lv[level]!.id);
  proposePhases(day(-66), 9, tr); setBaseline(who);

  const good = Object.fromEntries(REBAR_ITEMS.map((k) => [k, { result: 'ok' as const }]));
  /** The specimens of each pour, by its number: under what is asked only in the third. */
  const fc = modelStore.materials.get(concreteFor('column') ?? -1)?.fc ?? 30, strength = [[4.1, 5], [3.2, 2.6], [-4.6, -3.8], [5.3, 4.4]].map((l) => l.map((d) => Math.round((fc + d) * 10) / 10));
  if (!ruleFor(works()).limits(fc)) setCriterion({ mode: 'own', ownMean: 0, ownEach: 3.5 });
  let ticket = 1180;
  const cast = (kinds: string[], level: number, when: number, cm: number) => {
    const es = on(kinds, level), uids = es.map((e) => e.uid), volume = es.reduce((s, e) => s + e.volume, 0), n = works().records.filter((r) => r.kind === 'pour').length;
    done(recordRebar({ elements: uids, date: day(when - 1), items: good, result: 'released' }, who));
    const trucks = Math.max(1, Math.ceil((volume * 1.04) / 7)), each = Math.round(((volume * 1.04) / trucks) * 10) / 10;
    const r = done(recordPour({ elements: uids, date: day(when), fc, age: 28, supplier: tr('works.example.supplier'), weather: tr('works.example.weather'), deliveries: Array.from({ length: trucks }, (_, i) => ({ ticket: `0004-${++ticket}`, volume: each, time: `${String(8 + i).padStart(2, '0')}:20`, slump: cm / 100, temperature: 24 + (i % 3) })), samples: [{ mark: `M${n + 1}`, delivery: 0 }] }, who));
    if (when <= -28) done(recordTest({ sampleId: (works().records.find((x) => x.id === r.id) as Pour).samples[0]!.id, date: day(when + 28), size: '150x300', specimens: strength[n]!.map((v, i) => ({ mark: `${n + 1}${'AB'[i]}`, strength: v })) }, lab));
    return uids;
  };
  cast(['column'], 0, -58, 12); cast(['beam', 'slab'], 1, -48, 10); const low = cast(['column'], 1, -36, 16); cast(['beam', 'slab'], 2, -12, 11);
  const walls = b.elements.filter((e) => e.source === 'architecture' && e.kind === 'wall' && e.levelId === lv[0]!.id);
  done(recordProgress({ elements: walls.slice(0, 2).map((e) => e.uid), date: day(-6), state: 'done' }, who)); done(recordProgress({ elements: [walls[2]!.uid], date: day(-3), state: 'started' }, who));

  const q = done(recordIssue({ kind: 'query', title: tr('works.example.queryTitle'), text: tr('works.example.queryText', { a: figure((strength[2]![0]! + strength[2]![1]!) / 2, 'stress', 1), f: figure(fc, 'stress', 0) }), to: tr('works.role.designer'), due: day(5), elements: low, blocks: true }, who));
  reply(q.id, tr('works.example.queryReply'), { name: 'A. Vera', role: tr('works.role.designer') }, false);
  const order = done(recordIssue({ kind: 'order', title: tr('works.example.orderTitle'), text: tr('works.example.orderText'), elements: on(['column'], 2).slice(0, 4).map((e) => e.uid) }, who));
  reply(order.id, tr('works.example.orderReply'), builder, true);
  const crew = (a: number, c: number) => [{ trade: tr('works.example.skilled'), count: a }, { trade: tr('works.example.helper'), count: c }];
  done(recordDay({ date: day(-12), weather: tr('works.example.weather'), crew: crew(6, 5), work: tr('works.example.day1'), equipment: tr('works.example.pump') }, builder));
  done(recordDay({ date: day(-4), weather: tr('works.example.rain'), crew: crew(5, 4), work: tr('works.example.day2'), incidents: tr('works.example.incident'), lostHours: 4 }, builder));
  done(recordDay({ date: day(-1), weather: tr('works.example.weather'), crew: crew(7, 5), work: tr('works.example.day3') }, builder));
  // A record is entered the day it is about, and the plan is agreed before the first one.
  const entered = (date: string) => `${date}T18:00:00.000Z`, w = works();
  commitWorks({ baseline: { ...w.baseline!, at: entered(day(-70)) }, records: w.records.map((r) => ({ ...r, at: entered('date' in r ? r.date : r.id === q.id ? day(-7) : day(-14)) })).sort((a, b) => a.at.localeCompare(b.at)), replies: Object.fromEntries(Object.entries(w.replies).map(([id, l]) => [id, l.map((x) => ({ ...x, at: entered(id === q.id ? day(-6) : day(-13)) }))])) });
  const p = periodTo(day(-10), works(), currentBuilding());
  done(recordMeasure({ to: day(-10), held: new Map(p.built.filter((x) => x.hold).map((x) => [x.element.uid, tr(`works.measure.hold.${x.hold}`)])) }, who));
  commitWorks({ records: works().records.map((r) => (r.kind === 'measure' ? { ...r, at: entered(day(-9)) } : r)).sort((x, y) => x.at.localeCompare(y.at)) });
  historyStore.clear();
}
