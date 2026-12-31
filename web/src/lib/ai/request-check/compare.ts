import type { DrawPlane } from '../../geometry/plane-projection';
import type { ToolCall } from '../conversation';
import { readDrafted, type Drafted, type DraftedBeam, type DraftedLine, type DraftedPoint, type Hold } from './drafted';
import { readRequest, type Direction, type StatedLoad, type StatedRequest } from './stated';

export type Phrase =
  | { say: string; with?: Record<string, number | { say: string }> }
  | { amount: number; unit: 'm' | 'kN' | 'kN/m'; arrow?: Direction };

export type Target = { kind: 'node' | 'element' | 'load' | 'support'; id: number } | { kind: 'selfWeight' };

export interface Row {
  key: 'structure' | 'length' | 'supports' | 'line' | 'point' | 'selfWeight' | 'other';
  /** `assumed`: the message does not say it, and the draft chose. */
  state: 'same' | 'differs' | 'assumed';
  asked: Phrase[];
  from: string | null;
  drafted: Phrase[];
  where: Target | null;
}

export interface RequestCheck {
  differs: boolean;
  rows: Row[];
  /** Where a difference came in: the tool was told other values than the message's, or it was told them and the model holds others. Null when that is not known. */
  source: 'read' | 'built' | null;
}

export interface Setting { selfWeight: boolean }

const near = (a: number, b: number, rel: number) => Math.abs(a - b) <= Math.max(1e-9, rel * Math.max(Math.abs(a), Math.abs(b)));
const sameLoad = (a: number, b: number) => near(a, b, 0.002);
const sameLength = (a: number, b: number) => near(a, b, 1e-4);
const signed = (load: StatedLoad) => (load.direction === 'down' ? -load.value : load.value);
const pointing = (v: number): Direction => (v < 0 ? 'down' : 'up');

const SUPPORT_NAME: Record<Hold, string> = { fixed: 'selEntity.supFixed', pinned: 'selEntity.supPinned', roller: 'selEntity.supRoller', slider: 'ai.req.slider' };

type Held = 'cantilever' | 'simple' | 'other';

function held(d: DraftedBeam): Held {
  const atEnd = (at: number) => sameLength(at, 0) || sameLength(at, d.length);
  const [a, b] = d.supports;
  if (d.supports.length === 1 && a!.hold === 'fixed' && atEnd(a!.at)) return 'cantilever';
  if (d.supports.length === 2 && near(a!.at, 0, 1e-4) && sameLength(b!.at, d.length) && [a!.hold, b!.hold].sort().join() === 'pinned,roller') return 'simple';
  return 'other';
}

function supportsSaid(d: DraftedBeam): Phrase[] {
  const kind = held(d);
  if (kind === 'cantilever') return [{ say: 'ai.req.cantilever' }];
  if (kind === 'simple') return [{ say: 'ai.req.simple' }];
  if (!d.supports.length) return [{ say: 'ai.req.none' }];
  return d.supports.map((s) => ({ say: 'ai.req.supportAt', with: { what: { say: SUPPORT_NAME[s.hold] }, x: s.at } }));
}

type NetLine =
  | { is: 'none' | 'cancels' | 'varies' }
  | { is: 'uniform'; q: number }
  | { is: 'part'; q: number; from: number; to: number };

/** Loads of different cases do not act together until a combination says so: each case is read on its own. */
function byCase<T extends { caseId: number }>(loads: readonly T[]): T[][] {
  const cases = new Map<number, T[]>();
  for (const load of loads) {
    const same = cases.get(load.caseId);
    if (same) same.push(load); else cases.set(load.caseId, [load]);
  }
  return [...cases.values()];
}

function netLine(lines: readonly DraftedLine[], length: number): NetLine {
  if (!lines.length) return { is: 'none' };
  const ends = lines.flatMap((l) => {
    const slope = (l.qTo - l.qFrom) / (l.to - l.from);
    return [{ at: l.from, q: l.qFrom, slope, open: 1 }, { at: l.to, q: -l.qTo, slope: -slope, open: -1 }];
  }).sort((a, b) => a.at - b.at || a.open - b.open);
  const largest = lines.reduce((most, l) => Math.max(most, Math.abs(l.qFrom), Math.abs(l.qTo)), 0);
  const zero = (q: number) => Math.abs(q) <= 1e-9 * Math.max(1, largest);
  const pieces: Array<{ from: number; to: number; a: number; b: number }> = [];
  let open = 0, q0 = 0, slope = 0, last = 0;
  for (const end of ends) {
    const reach = end.at - last;
    if (reach > 1e-9 * length && open) pieces.push({ from: last, to: end.at, a: q0, b: q0 + slope * reach });
    q0 += slope * reach + end.q;
    slope += end.slope;
    open += end.open;
    last = end.at;
    if (!open) q0 = slope = 0;
  }
  const loaded = pieces.filter((p) => !zero(p.a) || !zero(p.b));
  if (!loaded.length) return { is: 'cancels' };
  const q = loaded[0]!.a;
  const even = loaded.every((p) => sameLoad(p.a, q) && sameLoad(p.b, q));
  const joined = loaded.every((p, k) => k === 0 || near(p.from, loaded[k - 1]!.to, 1e-9));
  if (!even || !joined) return { is: 'varies' };
  const from = loaded[0]!.from, to = loaded.at(-1)!.to;
  return sameLength(to - from, length) ? { is: 'uniform', q } : { is: 'part', q, from, to };
}

function lineSaid(net: NetLine): Phrase[] {
  switch (net.is) {
    case 'none': return [{ say: 'ai.req.none' }];
    case 'cancels': return [{ say: 'ai.req.cancels' }];
    case 'varies': return [{ say: 'ai.req.varies' }];
    case 'uniform': return [{ amount: Math.abs(net.q), unit: 'kN/m', arrow: pointing(net.q) }];
    case 'part': return [{ amount: Math.abs(net.q), unit: 'kN/m', arrow: pointing(net.q) }, { say: 'ai.req.between', with: { from: net.from, to: net.to } }];
  }
}

interface NetPoint { at: number; value: number; first: DraftedPoint }

function netPoints(points: readonly DraftedPoint[], length: number): NetPoint[] {
  const groups: NetPoint[] = [];
  for (const p of [...points].sort((a, b) => a.at - b.at)) {
    const group = groups.at(-1);
    if (group && p.at - group.at <= 1e-6 * length) group.value += p.value; else groups.push({ at: p.at, value: p.value, first: p });
  }
  const largest = points.reduce((most, p) => Math.max(most, Math.abs(p.value)), 0);
  return groups.filter((g) => Math.abs(g.value) > 1e-9 * Math.max(1, largest));
}

const MOST_ROWS = 8;

const loadTarget = (p: { loadId: number | null; elementId: number | null; nodeId?: number | null }, d: DraftedBeam): Target =>
  p.loadId !== null ? { kind: 'load', id: p.loadId } : p.elementId !== null ? { kind: 'element', id: p.elementId } : p.nodeId != null ? { kind: 'node', id: p.nodeId } : { kind: 'element', id: d.elements[0]! };

export function compareRequest(stated: StatedRequest, drafted: Drafted, setting: Setting): Omit<RequestCheck, 'source'> {
  const rows: Row[] = [];
  const structure: Phrase = { say: stated.structure.value === 'cantilever' ? 'ai.req.cantilever' : stated.supports ? 'ai.req.simple' : 'ai.req.beam' };
  if (drafted.kind === 'other') {
    rows.push({ key: 'structure', state: 'differs', asked: [structure], from: stated.structure.from, drafted: [{ say: 'ai.req.notStraight' }], where: null });
    return { differs: true, rows };
  }
  const d = drafted;
  const kind = held(d);
  const statedSupports = stated.structure.value === 'cantilever' ? 'cantilever' : stated.supports ? 'simple' : null;
  const { fixedEnd } = stated;
  const otherEnd = !!fixedEnd && kind === 'cantilever' && !sameLength(d.supports[0]!.at, 0);
  const fixedAtEnd = (x: number): Phrase[] => [{ say: 'ai.req.supportAt', with: { what: { say: SUPPORT_NAME.fixed }, x } }];
  const supportTarget: Target = d.supports[0] ? { kind: 'support', id: d.supports[0].id } : { kind: 'node', id: d.ends[0] };
  rows.push(statedSupports
    ? otherEnd
      ? { key: 'supports', state: 'differs', asked: fixedAtEnd(0), from: fixedEnd.from, drafted: fixedAtEnd(d.supports[0]!.at), where: supportTarget }
      : { key: 'supports', state: kind === statedSupports ? 'same' : 'differs', asked: [structure], from: stated.supports?.from ?? stated.structure.from, drafted: supportsSaid(d), where: supportTarget }
    : { key: 'supports', state: 'assumed', asked: [], from: null, drafted: supportsSaid(d), where: supportTarget });

  rows.push({
    key: 'length', state: sameLength(d.length, stated.length.value) ? 'same' : 'differs',
    asked: [{ amount: stated.length.value, unit: 'm' }], from: stated.length.from, drafted: [{ amount: d.length, unit: 'm' }], where: { kind: 'node', id: d.ends[1] },
  });

  const unasked: Row['state'] = stated.loads.length || stated.selfWeight?.value === true ? 'differs' : 'assumed';
  const askedOf = (load: StatedLoad): Phrase[] => [
    { amount: load.value, unit: load.kind === 'line' ? 'kN/m' : 'kN', arrow: load.direction },
    ...(load.kind === 'point' ? [{ say: load.place === 'mid' ? 'ai.req.mid' : 'ai.req.tip' }] : []),
    ...(load.directionFrom ? [] : [{ say: 'ai.req.assumedDown' }]),
  ];

  const line = stated.loads.find((l) => l.kind === 'line');
  const asIs = (net: NetLine) => !!line && net.is === 'uniform' && sameLoad(net.q, signed(line));
  const nets = byCase(d.lines).map((lines) => ({ net: netLine(lines, d.length), where: loadTarget(lines[0]!, d) }));
  const taken = line ? nets.find((n) => asIs(n.net)) ?? nets[0] ?? { net: { is: 'none' } as const, where: loadTarget({ loadId: null, elementId: d.elements[0]! }, d) } : undefined;
  if (line && taken) rows.push({ key: 'line', state: asIs(taken.net) ? 'same' : 'differs', asked: askedOf(line), from: line.from, drafted: lineSaid(taken.net), where: taken.where });
  const lines = nets.filter((n) => n !== taken);
  for (const n of lines.slice(0, MOST_ROWS)) rows.push({ key: 'line', state: unasked, asked: [], from: null, drafted: lineSaid(n.net), where: n.where });
  if (lines.length > MOST_ROWS) rows.push({ key: 'line', state: unasked, asked: [], from: null, drafted: [{ say: 'edit.overlapMore', with: { n: lines.length - MOST_ROWS } }], where: null });

  const points = byCase(d.points).flatMap((of) => netPoints(of, d.length));
  const fixedAt = kind === 'cantilever' ? d.supports[0]!.at : null;
  const tip = fixedAt === null ? null : sameLength(fixedAt, 0) ? d.length : 0;
  const placeSaid = (at: number): Phrase[] => [
    tip !== null && sameLength(at, tip) ? { say: 'ai.req.tip' } : sameLength(at, d.length / 2) ? { say: 'ai.req.mid' } : { say: 'ai.req.atX', with: { x: at } },
    ...(d.supports.some((s) => sameLength(s.at, at)) && !(tip !== null && sameLength(at, tip)) ? [{ say: 'ai.req.onSupport' }] : []),
  ];
  const pointSaid = (p: NetPoint): Phrase[] => [{ amount: Math.abs(p.value), unit: 'kN', arrow: pointing(p.value) }, ...placeSaid(p.at)];
  const point = stated.loads.find((l) => l.kind === 'point');
  let left = points;
  if (point) {
    const want = point.place === 'mid' ? d.length / 2 : tip;
    const placed = want === null ? [] : points.filter((p) => sameLength(p.at, want) || Math.abs(p.at - want) <= 1e-4 * d.length);
    const there = placed.find((p) => sameLoad(p.value, signed(point))) ?? placed[0];
    const found = there ?? points.find((p) => sameLoad(p.value, signed(point))) ?? (points.length === 1 ? points[0] : undefined);
    left = points.filter((p) => p !== found);
    rows.push({
      key: 'point', state: there && sameLoad(there.value, signed(point)) ? 'same' : 'differs', asked: askedOf(point), from: point.from,
      drafted: found ? pointSaid(found) : [{ say: !points.length && d.points.length ? 'ai.req.cancels' : 'ai.req.none' }],
      where: found ? loadTarget(found.first, d) : { kind: 'element', id: d.elements[0]! },
    });
  }
  for (const p of left.slice(0, MOST_ROWS)) rows.push({ key: 'point', state: unasked, asked: [], from: null, drafted: pointSaid(p), where: loadTarget(p.first, d) });
  if (left.length > MOST_ROWS) rows.push({ key: 'point', state: unasked, asked: [], from: null, drafted: [{ say: 'edit.overlapMore', with: { n: left.length - MOST_ROWS } }], where: null });
  if (d.others) rows.push({ key: 'other', state: unasked, asked: [], from: null, drafted: [{ say: 'ai.req.others', with: { n: d.others } }], where: null });

  const weight: Phrase = { say: setting.selfWeight ? 'ai.req.weightOn' : 'ai.req.weightOff' };
  rows.push(stated.selfWeight
    ? { key: 'selfWeight', state: stated.selfWeight.value === setting.selfWeight ? 'same' : 'differs', asked: [{ say: stated.selfWeight.value ? 'ai.req.weightOn' : 'ai.req.weightOff' }], from: stated.selfWeight.from, drafted: [weight], where: { kind: 'selfWeight' } }
    : { key: 'selfWeight', state: 'assumed', asked: [], from: null, drafted: [weight], where: { kind: 'selfWeight' } });

  return { differs: rows.some((r) => r.state === 'differs'), rows };
}

const HOLD_OF: Record<string, Hold> = { fixed: 'fixed', pinned: 'pinned', rollerX: 'roller', rollerZ: 'slider', rollerY: 'slider' };
const TOLD = {
  create_beam: ['span', 'q', 'p_tip', 'p_mid', 'p', 'p_at', 'self_weight', 'support_left', 'support_right', 'section'],
  create_cantilever: ['length', 'q', 'p_tip', 'p', 'p_at', 'self_weight', 'section'],
} as const;

/**
 * The member a tool call describes, by the tools' own words: a beam's `p_tip` is at its right end,
 * `p_mid` at midspan and `p` at `p_at` from the left, where the tools take them. Null for any other
 * call, and for one that gives a load no place.
 */
export function understood(call: ToolCall | null | undefined): DraftedBeam | null {
  if (!call || !(call.name in TOLD)) return null;
  const { interpretation: _said, ...p } = call.input as Record<string, unknown>;
  const name = call.name as keyof typeof TOLD;
  if (Object.keys(p).some((key) => !(TOLD[name] as readonly string[]).includes(key))) return null;
  const length = name === 'create_beam' ? p.span : p.length;
  if (typeof length !== 'number' || !(length > 0)) return null;
  const given = [p.q ?? 0, p.p_tip ?? 0, p.p_mid ?? 0, p.p ?? 0];
  if (!given.every((v): v is number => typeof v === 'number' && Number.isFinite(v))) return null;
  const [q, tip, mid, placed] = given as [number, number, number, number];
  if (placed && !(typeof p.p_at === 'number' && p.p_at >= 0 && p.p_at <= length)) return null;
  const holds = name === 'create_beam' ? [HOLD_OF[String(p.support_left ?? 'pinned')], HOLD_OF[String(p.support_right ?? 'rollerX')]] : [HOLD_OF.fixed];
  if (holds.some((h) => !h)) return null;
  const point = (at: number, value: number, nodeId: number | null) => ({ at, value, nodeId, elementId: nodeId === null ? 1 : null, loadId: null, caseId: 1 });
  return {
    kind: 'beam', length, ends: [1, 2], elements: [1],
    supports: holds.map((hold, k) => ({ id: k + 1, nodeId: k + 1, at: k * length, hold: hold! })),
    lines: q ? [{ from: 0, to: length, qFrom: q, qTo: q, elementId: 1, loadId: null, caseId: 1 }] : [],
    points: [...(tip ? [point(length, tip, 2)] : []), ...(mid ? [point(length / 2, mid, null)] : []), ...(placed ? [point(p.p_at as number, placed, null)] : [])],
    others: 0,
  };
}

/** Null when the message is not a complete request this reads, or the model holds something this does not read: nothing is said then. */
export function checkRequest(typed: string, call: ToolCall | null | undefined, snapshot: Record<string, unknown> | (() => Record<string, unknown>), plane: DrawPlane, setting: Setting): RequestCheck | null {
  const stated = readRequest(typed);
  if (!stated) return null;
  const drafted = readDrafted(typeof snapshot === 'function' ? snapshot() : snapshot, plane);
  if (!drafted) return null;
  const check = compareRequest(stated, drafted, setting);
  const told = understood(call);
  const apart = (c: { rows: Row[] }) => c.rows.some((r) => r.state === 'differs' && r.key !== 'selfWeight');
  return { ...check, source: told && apart(check) ? (apart(compareRequest(stated, told, setting)) ? 'read' : 'built') : null };
}
