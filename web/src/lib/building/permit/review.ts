import { architecture } from '../../store/architecture';
import { unitQ } from '../../store/display-units.svelte';
import type { Room } from '../../engine/architecture/architecture';
import { figure } from '../format';
import { commitArchitecture, currentBuilding } from '../project';
import type { Building } from '../building';
import { roomAt } from '../rooms';
import type { P2 } from '../wall-bodies';
import { AR_CABA } from './codes/ar-caba';
import { subjectsOf } from './measure';
import { review, type CheckDone, type Finding, type Measured, type PermitCode, type Subject, type Verdict } from './rules';
import { frameOf } from './shapes';
import type { Lot, PermitData } from './types';

export const CODES: readonly PermitCode[] = [AR_CABA];
export const codeOf = (d?: PermitData): PermitCode => CODES.find((c) => c.id === d?.code) ?? CODES[0]!;
export const VERDICTS: readonly Verdict[] = ['fail', 'missing', 'person', 'ok'];

export const permitData = (): PermitData => architecture().permit ?? { code: CODES[0]!.id };
export const setPermit = (patch: Partial<PermitData>): void => commitArchitecture({ permit: { ...permitData(), ...patch } });
export const setLot = (patch: Partial<Lot>): void => { const lot = permitData().lot; if (lot) setPermit({ lot: { ...lot, ...patch } }); };
export const setLook = (openingId: string, look: 'urban' | 'court'): void => setPermit({ looks: { ...permitData().looks, [openingId]: look } });

/** The corners of a rectangular lot from its front's left corner, and its sides; null of any other shape. */
export function rectangleOf(lot: Lot | undefined): { width: number; depth: number } | null {
  const f = lot && lot.outline.length === 4 ? frameOf(lot.outline, lot.front) : null;
  if (!f) return null;
  const square = lot!.outline.every((p, i, l) => { const a = l[(i + 3) % 4]!, b = l[(i + 1) % 4]!; return Math.abs((a.x - p.x) * (b.x - p.x) + (a.y - p.y) * (b.y - p.y)) < 1e-3 * Math.hypot(a.x - p.x, a.y - p.y) * Math.hypot(b.x - p.x, b.y - p.y); });
  return square ? { width: f.width, depth: f.depth } : null;
}

/** A rectangular lot: where the one there was stood, or with the building against its front and its left side. */
export function setRectangle(width: number, depth: number): void {
  const lot = permitData().lot, f = lot && frameOf(lot.outline, lot.front);
  let o: P2 = { x: 0, y: 0 }, u: P2 = { x: 1, y: 0 };
  if (f) { o = f.o; u = f.u; }
  else { const l = currentBuilding().elements.filter((e) => (e.kind === 'wall' || e.kind === 'column') && e.box); if (l.length) o = { x: Math.min(...l.map((e) => e.box![0])), y: Math.min(...l.map((e) => e.box![1])) }; }
  const at = (s: number, t: number): P2 => ({ x: o.x + u.x * s - u.y * t, y: o.y + u.y * s + u.x * t });
  drawLot([at(0, 0), at(width, 0), at(width, depth), at(0, depth)]);
}
/** A lot by its corners, the first two on the street. */
export function drawLot(outline: P2[]): boolean {
  if (!frameOf(outline, 0)) return false;
  const was = permitData().lot, ground = currentBuilding().levels[0]?.z ?? 0;
  setPermit({ lot: { datum: ground, ...was, outline, front: 0 } });
  return true;
}

export function markRooms(uids: readonly string[], patch: Pick<Room, 'purpose' | 'dwelling' | 'roomClass'>): void {
  const set = new Set(uids);
  commitArchitecture({ rooms: architecture().rooms.map((r) => (set.has(r.id) ? { ...r, ...patch } : r)) });
}

/** The room of a storey under a point, whatever finish or furniture is drawn over it. */
export function roomUnder(b: Building, levelId: string, p: P2): string | null {
  const inRoom = b.elements.filter((e) => e.kind === 'room' && e.levelId === levelId && e.space);
  const found = roomAt(inRoom.map((e) => e.space!), p);
  return found ? inRoom.find((e) => e.space === found)!.uid : null;
}

export function byRule(list: readonly Finding[]): Array<[string, Finding[]]> {
  const m = new Map<string, Finding[]>();
  for (const f of list) m.set(f.rule.id, [...(m.get(f.rule.id) ?? []), f]);
  return [...m];
}

export interface Ask { what: string; count: number; /** Windows nobody knows what they look on. */ windows: string[] }
export interface PermitReview { code: PermitCode; subjects: Subject[]; findings: Finding[]; count: Record<Verdict, number>; asks: Ask[] }

export function reviewBuilding(date: string): PermitReview {
  const a = architecture(), b = currentBuilding(), code = codeOf(a.permit), { findings, subjects } = review(code, subjectsOf(b, a, code), date);
  const count: Record<Verdict, number> = { ok: 0, fail: 0, missing: 0, person: 0 }, asks = new Map<string, Ask>();
  for (const f of findings) { count[f.verdict]++; if (f.verdict === 'missing') for (const m of f.missing) { const k = asks.get(m) ?? { what: m, count: 0, windows: [] }; k.count++; asks.set(m, k); } }
  const looks = asks.get('looks');
  if (looks) looks.windows = [...new Set(findings.filter((f) => f.missing.includes('looks')).flatMap((f) => f.subject.unseen ?? []))];
  return { code, subjects, findings, count, asks: [...asks.values()].sort((p, q) => q.count - p.count) };
}

/** The measure that settles a check, and the limit it is read against, in the project's units. */
export function sayCheck(c: CheckDone): { value: string; limits: Array<{ kind: 'least' | 'most'; text: string }> } {
  const edge = [c.least, c.most].filter((k): k is number => k !== undefined), fine = (v: number) => c.unit === 'length' && (Math.abs(v) < 0.5 || (c.verdict === 'fail' && edge.some((k) => Math.abs(k - v) < 0.0101 && k !== v)));
  const digits = c.value !== undefined && fine(c.value) ? 3 : 2;
  const say = (v: number) => (c.unit === 'count' ? String(Math.round(v * 100) / 100) : `${figure(v, QUANTITY[c.unit], digits)} ${unitQ(QUANTITY[c.unit])}`);
  return { value: c.value === undefined || Math.abs(c.value) > 1e8 ? '' : say(c.value), limits: (['least', 'most'] as const).flatMap((kind) => (c[kind] === undefined ? [] : [{ kind, text: say(c[kind]!) }])) };
}
const QUANTITY: Record<Exclude<Measured, 'count'>, 'length' | 'planArea'> = { length: 'length', area: 'planArea' };
