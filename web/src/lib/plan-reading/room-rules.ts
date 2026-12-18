/**
 * How the reading tells a room's use: rules as data in `data/room-rules.json`, each with its
 * coefficients, its sources and how far it has been checked on each kind of sheet. A file that
 * does not keep to the schema is refused whole; a rule not applicable to a sheet kind is never used on it.
 */
import data from './data/room-rules.json';
import { ROOM_USES, type RoomUse } from './types';

export const ROOM_RULES_SCHEMA = 'stabileo.plan.rooms/1';
export const SHEET_KINDS = ['dxf', 'pdf', 'image'] as const;
export type SheetKind = (typeof SHEET_KINDS)[number];
export const ROOM_RULE_STATUSES = ['checked', 'experimental', 'failed', 'notApplicable'] as const;
export type RoomRuleStatus = (typeof ROOM_RULE_STATUSES)[number];
export const ROOM_RULE_KINDS = ['label', 'ai', 'area', 'geometry', 'furniture'] as const;
export type RoomRuleKind = (typeof ROOM_RULE_KINDS)[number];

export interface KindStatus { status: RoomRuleStatus; reason?: string; basis?: string }

export interface RoomRule {
  id: string;
  kind: RoomRuleKind;
  gives: string;
  sources: readonly string[];
  params: Readonly<Record<string, number>>;
  byKind: Readonly<Record<SheetKind, KindStatus>>;
  words?: Readonly<Partial<Record<RoomUse, readonly string[]>>>;
  ranges?: Readonly<Partial<Record<RoomUse, { likely: readonly [number, number]; possible: readonly [number, number] }>>>;
  layers?: readonly string[];
}

export interface RoomRules { rules: Readonly<Record<string, RoomRule>>; resolution: Readonly<Record<string, number>> }

const bad = (where: string, what: string): never => { throw new Error(`room rules: ${where}: ${what}`); };
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, where: string) => (typeof v === 'number' && Number.isFinite(v) ? v : bad(where, 'must be a number'));
const pair = (v: unknown, where: string): [number, number] => {
  if (!Array.isArray(v) || v.length !== 2) return bad(where, 'must be [min, max]');
  const p: [number, number] = [num(v[0], where), num(v[1], where)];
  return p[0] <= p[1] ? p : bad(where, 'min above max');
};
const isUse = (k: string): k is RoomUse => (ROOM_USES as readonly string[]).includes(k);

export function loadRoomRules(doc: unknown): RoomRules {
  if (!isObj(doc) || doc.schema !== ROOM_RULES_SCHEMA) return bad('schema', `must be ${ROOM_RULES_SCHEMA}`);
  if (!Array.isArray(doc.rules)) return bad('rules', 'must be a list');
  const rules: Record<string, RoomRule> = {};
  doc.rules.forEach((raw, n) => {
    const where = `rules[${n}]`;
    if (!isObj(raw)) return bad(where, 'must be an object');
    const id = typeof raw.id === 'string' && !rules[raw.id] ? raw.id : bad(`${where}.id`, 'must be a text of its own');
    const kind = (ROOM_RULE_KINDS as readonly string[]).includes(raw.kind as string) ? raw.kind as RoomRuleKind : bad(`${where}.kind`, `must be one of ${ROOM_RULE_KINDS.join(', ')}`);
    if (typeof raw.gives !== 'string') bad(`${where}.gives`, 'must be a text');
    if (!Array.isArray(raw.sources) || !raw.sources.length || !raw.sources.every((s) => typeof s === 'string')) bad(`${where}.sources`, 'must name a source');
    if (!isObj(raw.params)) bad(`${where}.params`, 'must be an object');
    const params: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw.params as Record<string, unknown>)) params[k] = num(v, `${where}.params.${k}`);
    if (!isObj(raw.byKind)) bad(`${where}.byKind`, 'must be an object');
    const byKind = {} as Record<SheetKind, KindStatus>;
    for (const sk of SHEET_KINDS) {
      const s = (raw.byKind as Record<string, unknown>)[sk];
      if (!isObj(s) || !(ROOM_RULE_STATUSES as readonly string[]).includes(s.status as string)) return bad(`${where}.byKind.${sk}`, `needs a status, one of ${ROOM_RULE_STATUSES.join(', ')}`);
      if (s.status === 'notApplicable' && typeof s.reason !== 'string') bad(`${where}.byKind.${sk}`, 'a rule not applicable says why');
      byKind[sk] = s as unknown as KindStatus;
    }
    const rule: RoomRule = { id, kind, gives: raw.gives as string, sources: raw.sources as string[], params, byKind };
    if (raw.words !== undefined) {
      if (!isObj(raw.words)) bad(`${where}.words`, 'must be an object');
      const words: Partial<Record<RoomUse, string[]>> = {};
      for (const [u, list] of Object.entries(raw.words as Record<string, unknown>)) {
        if (!isUse(u)) bad(`${where}.words.${u}`, 'is no room use');
        if (!Array.isArray(list) || !list.every((w) => typeof w === 'string' && w.trim())) bad(`${where}.words.${u}`, 'must be a list of words');
        words[u as RoomUse] = list as string[];
      }
      rule.words = words;
    }
    if (raw.ranges !== undefined) {
      if (!isObj(raw.ranges)) bad(`${where}.ranges`, 'must be an object');
      const ranges: Partial<Record<RoomUse, { likely: [number, number]; possible: [number, number] }>> = {};
      for (const [u, r] of Object.entries(raw.ranges as Record<string, unknown>)) {
        if (!isUse(u) || !isObj(r)) return bad(`${where}.ranges.${u}`, 'must be a room use with likely and possible');
        const likely = pair(r.likely, `${where}.ranges.${u}.likely`), possible = pair(r.possible, `${where}.ranges.${u}.possible`);
        if (likely[0] < possible[0] || likely[1] > possible[1]) bad(`${where}.ranges.${u}`, 'likely must lie within possible');
        ranges[u] = { likely, possible };
      }
      rule.ranges = ranges;
    }
    if (raw.layers !== undefined) {
      if (!Array.isArray(raw.layers) || !raw.layers.every((l) => typeof l === 'string')) bad(`${where}.layers`, 'must be a list of texts');
      rule.layers = raw.layers as string[];
    }
    rules[id] = rule;
  });
  if (!isObj(doc.resolution)) return bad('resolution', 'must be an object');
  const resolution: Record<string, number> = {};
  for (const [k, v] of Object.entries(doc.resolution)) resolution[k] = num(v, `resolution.${k}`);
  return { rules, resolution };
}

export const ROOM_RULES: RoomRules = loadRoomRules(data);

/** The rule by id; a missing one is a fault of the file, not of the drawing. */
export function roomRule(id: string): RoomRule {
  return ROOM_RULES.rules[id] ?? bad(id, 'no such rule');
}

/** Whether a rule may be used on a sheet of this kind. */
export const ruleApplies = (rule: RoomRule, kind: SheetKind) => rule.byKind[kind].status !== 'notApplicable' && rule.byKind[kind].status !== 'failed';
