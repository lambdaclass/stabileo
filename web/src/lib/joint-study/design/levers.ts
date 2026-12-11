/**
 * What can be changed in a joint to make a part stronger or lighter: a lever is one size of one
 * connection (its plate, a group of bolts, a weld, the anchors, an angle, the stiffeners). A part
 * the engine names in a check is traced back to the lever that sizes it, through the names the
 * layout gives the parts of each connection; each lever steps up or down through the stock.
 */
import type { BoltSpec, Connection, ConnectionKind, Fastening, TrussNodeConnection, WeldSpec } from '../connections';
import type { JointStudy } from '../study';
import { PROFILE_FAMILIES } from '../../data/steel-profiles';
import { BOLT_GRADES } from '../../connection/bolted-joint';
import type { DesignObjective, JointPreferences } from './preferences';

export type LeverPath =
  | 'plateT' | 'join' | 'flanges' | 'web' | 'supportJoin' | 'memberJoin' | 'carrierJoin' | 'member'
  | 'flangeWeld' | 'webWeld' | 'supportWeld' | 'carrierWeld' | 'anchors' | 'angle' | 'ribs' | 'stiffeners';

export interface Lever {
  connection: number;
  path: LeverPath;
  /** For `member`: which of a truss node's members. */
  index?: number;
}

export const leverKey = (l: Lever): string => `${l.connection}:${l.path}${l.index !== undefined ? `:${l.index}` : ''}`;

const FASTENINGS = new Set<LeverPath>(['join', 'flanges', 'web', 'supportJoin', 'memberJoin', 'carrierJoin', 'member']);
const WELDS = new Set<LeverPath>(['flangeWeld', 'webWeld', 'supportWeld', 'carrierWeld']);

/** The pieces each kind of connection lays, by the names the layout gives them, and what sizes each. */
const PIECES: Record<ConnectionKind, [RegExp, LeverPath][]> = {
  endPlate: [[/^b\d+$/, 'join'], [/^endPlate2?$/, 'plateT'], [/^stiffener\d\d$/, 'stiffeners']],
  welded: [[/^stiffener\d\d$/, 'stiffeners']],
  finPlate: [[/^b\d+$/, 'join'], [/^tab$/, 'plateT']],
  gusset: [[/^b\d+$/, 'join'], [/^gusset$/, 'plateT']],
  basePlate: [[/^a\d+$/, 'anchors'], [/^basePlate$/, 'plateT'], [/^rib/, 'ribs']],
  splice: [[/^f\d+$/, 'flanges'], [/^w\d+$/, 'web'], [/^(cover|webPlate)/, 'plateT']],
  cleat: [[/^[st]\d+$/, 'supportJoin'], [/^w\d+$/, 'memberJoin'], [/^cleatB?$/, 'angle']],
  seat: [[/^s\d+$/, 'supportJoin'], [/^w\d+$/, 'memberJoin'], [/^seat$/, 'angle']],
  trussNode: [[/^b\d+$/, 'member'], [/^c\d+$/, 'carrierJoin'], [/^gusset$/, 'plateT']],
  lap: [[/^b\d+$/, 'join']],
};

/** A member wall's name: `m<member>/<wall>`. */
const WALL = /^m(\d+)\/(\w+)$/;

/** The connection a part of the layout belongs to and the part's own name within it. */
function ownerOf(id: string, study: JointStudy): { connection: Connection; piece: string } | null {
  const [piece, owner] = id.split('~') as [string, string | undefined];
  if (owner !== undefined) {
    const connection = study.connections.find((c) => c.member === Number(owner));
    return connection ? { connection, piece } : null;
  }
  return study.connections.length === 1 ? { connection: study.connections[0]!, piece } : null;
}

function pieceLever(connection: Connection, piece: string): Lever | null {
  for (const [pattern, path] of PIECES[connection.kind]) {
    if (!pattern.test(piece)) continue;
    if (path === 'member') {
      const index = Number(piece.slice(1, -1) || '0');
      return index < (connection as TrussNodeConnection).members.length ? { connection: connection.id, path, index } : null;
    }
    if (path === 'ribs' && !(connection.kind === 'basePlate' && connection.ribs)) return null;
    return { connection: connection.id, path };
  }
  return null;
}

/** The weld lever of a seam between a member wall and a connection's plate, or between two members. */
function seamLever(a: string, b: string, study: JointStudy): Lever | null {
  const wallA = WALL.exec(a), wallB = WALL.exec(b);
  if (wallA && wallB) {
    const c = study.connections.find((x) => x.kind === 'welded' && (x.member === Number(wallA[1]) || x.member === Number(wallB[1])));
    if (!c) return null;
    const own = c.member === Number(wallA[1]) ? wallA : wallB;
    return { connection: c.id, path: /Flange/i.test(own[2]!) ? 'flangeWeld' : 'webWeld' };
  }
  const plate = wallA ? b : a, wall = wallA ?? wallB;
  const owner = ownerOf(plate, study);
  if (!owner) return null;
  const { connection: c, piece } = owner;
  const onWall = wall ? Number(wall[1]) : null;
  const flange = wall ? /Flange/i.test(wall[2]!) : false;
  switch (c.kind) {
    case 'endPlate':
      if (onWall === c.member) return { connection: c.id, path: flange ? 'flangeWeld' : 'webWeld' };
      return c.join.by === 'weld' ? { connection: c.id, path: 'join' } : null;
    case 'basePlate': return onWall === c.member ? { connection: c.id, path: flange ? 'flangeWeld' : 'webWeld' } : null;
    case 'finPlate': case 'gusset': return piece === 'tab' || piece === 'gusset' ? { connection: c.id, path: 'supportWeld' } : null;
    case 'trussNode':
      if (piece !== 'gusset') return null;
      if (onWall === c.to) return { connection: c.id, path: 'carrierWeld' };
      { const index = c.members.findIndex((m) => m.id === onWall); return index >= 0 && c.members[index]!.join.by === 'weld' ? { connection: c.id, path: 'member', index } : null; }
    case 'cleat': case 'seat': {
      const path = onWall === c.to ? 'supportJoin' : 'memberJoin';
      return (c[path] as Fastening).by === 'weld' ? { connection: c.id, path } : null;
    }
    case 'lap': return c.join.by === 'weld' ? { connection: c.id, path: 'join' } : null;
    default: return null;
  }
}

/**
 * The levers that size the part a check names, the first the one to try first: the bolts of a
 * group before the plate they bear on; a member's own wall only through what stiffens it.
 */
export function leversOf(part: string, study: JointStudy, kind?: string): Lever[] {
  if (part.includes('>')) {
    const [a, b] = part.split('#')[0]!.split('>') as [string, string];
    const lever = seamLever(a, b, study);
    return lever ? [lever] : [];
  }
  const [first, bearsOn] = part.split('@') as [string, string | undefined];
  const out: Lever[] = [];
  const wall = WALL.exec(first);
  if (wall) {
    const c = study.connections.find((x) => (x.kind === 'endPlate' || x.kind === 'welded') && x.to === Number(wall[1]));
    if (c) out.push({ connection: c.id, path: 'stiffeners' });
    return out;
  }
  const owner = ownerOf(first, study);
  const lever = owner && pieceLever(owner.connection, owner.piece);
  if (lever) out.push(lever);
  if (bearsOn) {
    const plate = ownerOf(bearsOn, study);
    const plateLever = plate && !WALL.test(bearsOn) ? pieceLever(plate.connection, plate.piece) : null;
    if (plateLever && plateLever.path === 'plateT') {
      if (kind === 'boltTearOut') out.unshift(plateLever); else out.push(plateLever);
    }
  }
  return out;
}

/** Equal-leg angles of the catalogue, smallest first. */
export const ANGLES: readonly string[] = (PROFILE_FAMILIES.L ?? []).filter((p) => p.h === p.b).sort((a, b) => a.h - b.h || (a.t ?? 0) - (b.t ?? 0)).map((p) => p.name);

const ANCHOR_COUNTS = [4, 6, 8];

/** The fewest rows a group of bolts may have: two bolts at the least (CIRSOC 301 J.3), and an end plate or a splice lays them in pairs. */
export const fewestRows = (c: Connection, path: LeverPath) => (c.kind === 'endPlate' || (c.kind === 'splice' && path === 'flanges') ? 1 : 2);
const MOST_ROWS = 10;

const next = (stock: readonly number[], value: number, dir: 1 | -1): number | null => {
  const sorted = [...stock].sort((a, b) => a - b);
  return dir > 0 ? sorted.find((s) => s > value + 1e-9) ?? null : [...sorted].reverse().find((s) => s < value - 1e-9) ?? null;
};

function readFastening(c: Connection, lever: Lever): Fastening | null {
  if (lever.path === 'member') return (c as TrussNodeConnection).members[lever.index ?? 0]?.join ?? null;
  const v = (c as unknown as Record<string, unknown>)[lever.path];
  return v && typeof v === 'object' && 'by' in v ? (v as Fastening) : null;
}

function writeFastening(c: Connection, lever: Lever, f: Fastening): Connection {
  if (lever.path === 'member') {
    const t = c as TrussNodeConnection;
    return { ...t, members: t.members.map((m, k) => (k === (lever.index ?? 0) ? { ...m, join: f } : m)) };
  }
  return { ...c, [lever.path]: f } as Connection;
}

/** The bolts of a group stepped, in the order the objective prefers: more rows before larger bolts unless the fewest bolts is asked for. */
function boltSteps(c: Connection, lever: Lever, b: BoltSpec & { by: 'bolts' }, dir: 1 | -1, prefs: JointPreferences, objective: DesignObjective, pulled: boolean): Fastening[] {
  const rows = dir > 0 ? (b.rows < MOST_ROWS ? { ...b, rows: b.rows + 1 } : null) : b.rows > fewestRows(c, lever.path) ? { ...b, rows: b.rows - 1 } : null;
  const d = next(prefs.diameters, b.d, dir);
  const larger = d !== null ? { ...b, d } : null;
  const gradeAt = BOLT_GRADES.indexOf(b.grade);
  const grade = dir > 0 && gradeAt >= 0 && gradeAt < BOLT_GRADES.length - 1 && BOLT_GRADES.indexOf(prefs.grade) > gradeAt ? { ...b, grade: BOLT_GRADES[gradeAt + 1]! } : null;
  const fewerLarger = dir > 0 && d !== null && b.rows > fewestRows(c, lever.path) ? { ...b, d, rows: Math.max(fewestRows(c, lever.path), Math.ceil(b.rows * (b.d / d) ** 2)) } : null;
  const order = dir > 0 ? (objective === 'bolts' || pulled ? [larger, grade, rows, fewerLarger] : [rows, larger, grade, fewerLarger]) : (objective === 'bolts' ? [rows, larger] : [larger, rows]);
  return order.filter((x): x is BoltSpec & { by: 'bolts' } => x !== null);
}

const weldStep = (w: WeldSpec, dir: 1 | -1, prefs: JointPreferences): WeldSpec | null => {
  if (w.type !== 'fillet') return null;
  const leg = next(prefs.legs, w.leg, dir);
  return leg !== null ? { ...w, leg } : null;
};

/**
 * The connection with `lever` one step up or down the stock, each way it can go, the one to try
 * first first; none when it is at the end of the stock.
 */
export function stepsOf(c: Connection, lever: Lever, dir: 1 | -1, prefs: JointPreferences, pulled = false): Connection[] {
  const any = c as unknown as Record<string, unknown>;
  if (lever.path === 'plateT') {
    const t = next(prefs.thicknesses, any.plateT as number, dir);
    return t !== null ? [{ ...c, plateT: t } as Connection] : [];
  }
  if (FASTENINGS.has(lever.path)) {
    const f = readFastening(c, lever);
    if (!f) return [];
    if (f.by === 'weld') {
      const w = weldStep(f, dir, prefs);
      return w ? [writeFastening(c, lever, { ...w, by: 'weld' })] : [];
    }
    return boltSteps(c, lever, f, dir, prefs, prefs.objective, pulled).map((b) => writeFastening(c, lever, b));
  }
  if (WELDS.has(lever.path)) {
    const w = any[lever.path] as WeldSpec | undefined;
    const stepped = w ? weldStep(w, dir, prefs) : null;
    return stepped ? [{ ...c, [lever.path]: stepped } as Connection] : [];
  }
  if (lever.path === 'anchors' && c.kind === 'basePlate') {
    const more = next(ANCHOR_COUNTS, c.anchors, dir), d = next(prefs.anchorDiameters, c.anchorD, dir);
    const out: Connection[] = [];
    if (more !== null) out.push({ ...c, anchors: more });
    if (d !== null) out.push({ ...c, anchorD: d });
    return out;
  }
  if (lever.path === 'angle' && (c.kind === 'cleat' || c.kind === 'seat')) {
    const at = ANGLES.indexOf(c.angle);
    const to = at < 0 ? null : ANGLES[at + dir];
    return to ? [{ ...c, angle: to }] : [];
  }
  if (lever.path === 'ribs' && c.kind === 'basePlate' && c.ribs) {
    const t = next(prefs.thicknesses, c.ribs.t, dir);
    return t !== null ? [{ ...c, ribs: { ...c.ribs, t } }] : [];
  }
  if (lever.path === 'stiffeners' && (c.kind === 'endPlate' || c.kind === 'welded')) {
    return c.stiffeners === dir > 0 ? [] : [{ ...c, stiffeners: dir > 0 }];
  }
  return [];
}

/** Every lever a connection has, for the economy pass. */
export function leversOfConnection(c: Connection): Lever[] {
  const out: Lever[] = [];
  const any = c as unknown as Record<string, unknown>;
  if (typeof any.plateT === 'number') out.push({ connection: c.id, path: 'plateT' });
  for (const path of ['join', 'flanges', 'web', 'supportJoin', 'memberJoin', 'carrierJoin'] as const) if (any[path] && typeof any[path] === 'object') out.push({ connection: c.id, path });
  if (c.kind === 'trussNode') c.members.forEach((_, index) => out.push({ connection: c.id, path: 'member', index }));
  for (const path of ['flangeWeld', 'webWeld', 'supportWeld', 'carrierWeld'] as const) if (any[path] && typeof any[path] === 'object') out.push({ connection: c.id, path });
  if (c.kind === 'basePlate') out.push({ connection: c.id, path: 'anchors' }, ...(c.ribs ? [{ connection: c.id, path: 'ribs' as const }] : []));
  if (c.kind === 'cleat' || c.kind === 'seat') out.push({ connection: c.id, path: 'angle' });
  return out;
}

/** `to` with the size `lever` has in `from`, every other size its own. */
export function copyLever(from: Connection, to: Connection, lever: Lever): Connection {
  const a = from as unknown as Record<string, unknown>;
  if (lever.path === 'plateT') return { ...to, plateT: a.plateT } as Connection;
  if (FASTENINGS.has(lever.path)) { const f = readFastening(from, lever); return f ? writeFastening(to, lever, f) : to; }
  if (lever.path === 'anchors') return { ...to, anchors: a.anchors, anchorD: a.anchorD } as Connection;
  return { ...to, [lever.path]: a[lever.path] } as Connection;
}

/** The bolts of a bolted lever, or null for a lever of anything else. */
export function boltsOf(c: Connection, lever: Lever): (BoltSpec & { by: 'bolts' }) | null {
  if (!FASTENINGS.has(lever.path)) return null;
  const f = readFastening(c, lever);
  return f?.by === 'bolts' ? f : null;
}

/** `c` with the bolt group of `lever` made of `bolts`. */
export const withBolts = (c: Connection, lever: Lever, bolts: BoltSpec & { by: 'bolts' }): Connection => writeFastening(c, lever, bolts);

/** Whether every size of `lever` is one of the stock's: bolts of a diameter and grade in it, a plate, a fillet leg or an anchor of a size in it. */
export function stocks(c: Connection, lever: Lever, prefs: JointPreferences): boolean {
  const any = c as unknown as Record<string, unknown>;
  if (lever.path === 'plateT') return prefs.thicknesses.includes(any.plateT as number);
  if (lever.path === 'ribs') return c.kind !== 'basePlate' || !c.ribs || prefs.thicknesses.includes(c.ribs.t);
  if (lever.path === 'anchors') return c.kind !== 'basePlate' || prefs.anchorDiameters.includes(c.anchorD);
  const f = FASTENINGS.has(lever.path) ? readFastening(c, lever) : WELDS.has(lever.path) ? ({ ...(any[lever.path] as WeldSpec), by: 'weld' } as Fastening) : null;
  if (!f) return true;
  if (f.by === 'bolts') return prefs.diameters.includes(f.d) && f.grade === prefs.grade;
  return f.type !== 'fillet' || prefs.legs.includes(f.leg);
}

/** The study with connection `c` in place of the one with its id. */
export const withConnection = (study: JointStudy, c: Connection): JointStudy => ({ ...study, connections: study.connections.map((x) => (x.id === c.id ? c : x)) });

/**
 * A study made of the stock: every bolt of the preferred grade and of a diameter in stock, every
 * plate and fillet of a thickness and a leg in stock, the smallest at least the size it had.
 */
export function inStock(study: JointStudy, prefs: JointPreferences): JointStudy {
  const up = (stock: readonly number[], v: number) => [...stock].sort((a, b) => a - b).find((s) => s >= v - 1e-9) ?? Math.max(...stock);
  const fastening = (f: Fastening): Fastening => (f.by === 'bolts' ? { ...f, grade: prefs.grade, d: up(prefs.diameters, f.d) } : f.type === 'fillet' ? { ...f, leg: up(prefs.legs, f.leg) } : f);
  const weld = (w: WeldSpec): WeldSpec => (w.type === 'fillet' ? { ...w, leg: up(prefs.legs, w.leg) } : w);
  const connections = study.connections.map((c) => {
    const any = { ...(c as unknown as Record<string, unknown>) };
    if (typeof any.plateT === 'number') any.plateT = up(prefs.thicknesses, any.plateT);
    for (const k of ['join', 'flanges', 'web', 'supportJoin', 'memberJoin', 'carrierJoin']) if (any[k] && typeof any[k] === 'object') any[k] = fastening(any[k] as Fastening);
    for (const k of ['flangeWeld', 'webWeld', 'supportWeld', 'carrierWeld']) if (any[k] && typeof any[k] === 'object') any[k] = weld(any[k] as WeldSpec);
    if (c.kind === 'trussNode') any.members = c.members.map((m) => ({ ...m, join: fastening(m.join) }));
    if (c.kind === 'basePlate') any.anchorD = up(prefs.anchorDiameters, c.anchorD);
    return any as unknown as Connection;
  });
  return { ...study, connections };
}
