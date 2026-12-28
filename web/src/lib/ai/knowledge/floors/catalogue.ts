/**
 * The concrete floor systems the app proposes: what each one is, the spans the app builds it for,
 * what it leaves to be decided and how far the app takes it. A `conceptual` system is only told of:
 * it has no slab type, so nothing can build it. Read and checked from `data/floor-systems.json`.
 */
import data from '../data/floor-systems.json';
import { KNOWLEDGE_CODES, type KnowledgeCode } from '../rules';
import type { SlabType } from '../../../pro/ai-building/plan-spec';

export const FLOORS_SCHEMA = 'stabileo.knowledge.floors/1';
export const FLOOR_FAMILIES = ['monolithic', 'precast'] as const;
export const FLOOR_NEEDS = ['lateral', 'punching', 'producer', 'bearing', 'diaphragm', 'wetJoints', 'prestress', 'tendons', 'pinnedJoints', 'bracing', 'erection'] as const;
export type FloorNeed = (typeof FLOOR_NEEDS)[number];
const LEVELS = ['yes', 'partial', 'no'] as const;
type Level = (typeof LEVELS)[number];
const CAPABILITIES = ['predimension', 'generate', 'analyse', 'verify'] as const;
const SLABS: readonly SlabType[] = ['solid', 'joist', 'waffle', 'hollowCore'];

interface SystemBase {
  id: string;
  family: (typeof FLOOR_FAMILIES)[number];
  /** Spans between columns the app proposes it for, m. */
  spanM: readonly [number, number];
  params: Readonly<Record<string, number>>;
  /** What a code changes of `params`. */
  byCode?: Readonly<Partial<Record<KnowledgeCode, Readonly<Record<string, number>>>>>;
  excludes: readonly 'seismic'[];
  needs: readonly FloorNeed[];
  codes: ReadonlyArray<KnowledgeCode | 'any'>;
  capabilities: Readonly<Record<(typeof CAPABILITIES)[number], Level>>;
  sources: ReadonlyArray<{ id: string; at: string }>;
}
export interface BuiltSystem extends SystemBase { modality: 'generates'; slab: SlabType; beams: boolean }
export interface ConceptualSystem extends SystemBase { modality: 'conceptual' }
export type FloorSystem = BuiltSystem | ConceptualSystem;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const KEYS = new Set(['id', 'family', 'modality', 'slab', 'beams', 'spanM', 'params', 'byCode', 'excludes', 'needs', 'codes', 'capabilities', 'sources']);

export function parseFloorSystems(raw: unknown): FloorSystem[] {
  const bad = (at: string, what: string): never => { throw new Error(`floor systems: ${at}: ${what}`); };
  const each = <T extends string>(v: unknown, of: readonly T[], at: string): T[] => (Array.isArray(v) && v.every((x) => of.includes(x as T)) ? v as T[] : bad(at, `must be a list of ${of.join(', ')}`));
  if (!isObj(raw) || raw.schema !== FLOORS_SCHEMA || !Number.isInteger(raw.version)) bad('file', `must be ${FLOORS_SCHEMA} with a version`);
  const list = (raw as Record<string, unknown>).systems;
  if (!Array.isArray(list) || !list.length) return bad('systems', 'must be a list');
  const seen = new Set<string>();
  return list.map((s: unknown, i): FloorSystem => {
    if (!isObj(s) || typeof s.id !== 'string') return bad(`systems[${i}]`, 'must have an id');
    const at = s.id;
    if (seen.has(at)) bad(at, 'is given twice');
    seen.add(at);
    for (const k of Object.keys(s)) if (!KEYS.has(k)) bad(at, `unknown field ${k}`);
    each([s.family], FLOOR_FAMILIES, `${at}.family`);
    each([s.modality], ['generates', 'conceptual'], `${at}.modality`);
    const span = s.spanM as number[];
    if (!Array.isArray(span) || span.length !== 2 || !span.every(Number.isFinite) || !(span[0]! > 0 && span[0]! < span[1]!)) bad(`${at}.spanM`, 'must be [least, most], m');
    const positive = (v: unknown) => isObj(v) && Object.values(v).every((x) => typeof x === 'number' && x > 0);
    if (!positive(s.params)) bad(`${at}.params`, 'must be positive numbers');
    if (s.byCode !== undefined && !(isObj(s.byCode) && Object.entries(s.byCode).every(([c, v]) => (s.codes as string[] | undefined)?.includes(c) && positive(v)))) bad(`${at}.byCode`, 'must give positive numbers for a code of its own');
    each(s.excludes, ['seismic'], `${at}.excludes`);
    if (!each(s.needs, FLOOR_NEEDS, `${at}.needs`).length) bad(`${at}.needs`, 'must say what is left to decide');
    if (!each(s.codes, [...KNOWLEDGE_CODES, 'any'], `${at}.codes`).length) bad(`${at}.codes`, 'must name a code, or any');
    const can = s.capabilities;
    if (!isObj(can) || Object.keys(can).length !== CAPABILITIES.length || !CAPABILITIES.every((c) => LEVELS.includes(can[c] as Level))) return bad(`${at}.capabilities`, `must give ${CAPABILITIES.join(', ')}`);
    if (!Array.isArray(s.sources) || !s.sources.length || !s.sources.every((x) => isObj(x) && typeof x.id === 'string' && typeof x.at === 'string')) bad(`${at}.sources`, 'must cite where it comes from');
    if (s.modality === 'conceptual') {
      if (s.slab !== undefined || s.beams !== undefined || can.generate !== 'no' || can.analyse !== 'no' || can.verify !== 'no') bad(at, 'is conceptual, so nothing of it can be built');
    } else {
      each([s.slab], SLABS, `${at}.slab`);
      if (typeof s.beams !== 'boolean' || can.generate !== 'yes') bad(at, 'must say whether it has beams, and be built');
    }
    if (can.verify === 'yes') bad(`${at}.capabilities.verify`, 'needs the evidence and the review a rule needs to be checked');
    return s as unknown as FloorSystem;
  });
}

export const FLOOR_SYSTEMS: readonly FloorSystem[] = /* @__PURE__ */ parseFloorSystems(data);
export const FLOORS_VERSION: number = data.version;
export const paramsOf = (s: FloorSystem, code: KnowledgeCode): Readonly<Record<string, number>> => ({ ...s.params, ...s.byCode?.[code] });
export const floorSystem = (id: string): FloorSystem | undefined => FLOOR_SYSTEMS.find((s) => s.id === id);
