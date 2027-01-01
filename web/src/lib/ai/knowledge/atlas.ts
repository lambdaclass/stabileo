import { msg, type EngineMessage } from '../../codes/message';
import atlasData from './data/atlas-truss.json';

/**
 * Solutions computed ahead for planar trusses: per scenario (spacing, loads, wind suction, bracing,
 * supports, slope, profile families, steel, code, deflection limit), typology, span and live load,
 * the span/depth of the lightest grouped sizing, the band within 5 % of it, the panels and the
 * profiles. A row holds only for its own scenario: spans and live loads are interpolated inside a
 * scenario, never across scenarios, and a request no scenario covers gets the reasons and no row.
 */
export const ATLAS_SCHEMA = 'stabileo.atlas.truss/2';

export type BottomBracing = 'each' | 'every2' | 'supports';

export interface AtlasScenario {
  deflection: number;
  slopeDeg: number;
  spacingM: number;
  deadKnM2: number;
  suctionKnM2: number;
  bottomBracing: BottomBracing;
  supports: string;
  chords: string;
  webs: string;
  fyMPa: number;
  code: string;
  deflectionBase: string;
}

type Row = [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number];

export interface AtlasTable {
  schema: string;
  id: string;
  provenance: { sources: Array<{ id: string; file: string; sha256: string }>; derivedBy: string; engine: string; date: string };
  domain: { loads: string; shape: string; note: string };
  scenarios: AtlasScenario[];
  typologies: string[];
  profiles: string[];
  columns: string[];
  rows: Row[];
}

export type AtlasTypology = 'pratt' | 'howe' | 'warren' | 'warren_v' | 'k' | 'fink' | 'trapecial_howe' | 'trapecial_pratt' | 'triangular_howe' | 'triangular_pratt';

export interface AtlasQuery {
  typology?: AtlasTypology;
  spanM: number;
  liveKnM2: number;
  /** The divisor of the span the deflection is limited to; 0 for none. Default 300. */
  deflection?: number;
  spacingM?: number;
  deadKnM2?: number;
  /** Wind suction on the roof, kN/m²; 0 for gravity alone. Default 0. */
  suctionKnM2?: number;
  bottomBracing?: BottomBracing;
  slopeDeg?: number;
  chords?: string;
  webs?: string;
  fyMPa?: number;
  code?: string;
  /** Wind or earthquake with no suction value to look up: nothing in the table answers it. */
  lateral?: boolean;
  /** The deepest truss that can be transported, m; deeper optima are marked. */
  maxDepthM?: number;
}

export interface AtlasRow {
  typology: AtlasTypology;
  spanM: number;
  liveKnM2: number;
  deflection: number;
  spanOverDepth: number;
  band: [number, number];
  panels: number;
  kgM2: number;
  depthM: number;
  profiles: { topChord: string; bottomChord: string; web: string; post: string | null };
  scenario: AtlasScenario;
  /** Read off one computed case, or interpolated between the cases around it. */
  interpolated: boolean;
  /** Read at the computed spacing under the same line loads, not at the spacing or dead load asked for. */
  equivalent?: boolean;
  /** Its best depth is over the transportable one asked for. */
  tooDeep: boolean;
  source: 'atlas-v1' | 'atlas-v1-302';
}

export type AtlasAnswer =
  | { inDomain: true; rows: AtlasRow[]; table: string }
  | { inDomain: false; reasons: EngineMessage[]; table: string };

let table: AtlasTable = atlasData as unknown as AtlasTable;

/** The table in use; a newer one replaces it when its schema is the same. */
export function atlasTable(): AtlasTable { return table; }

export function useAtlas(next: AtlasTable): void {
  if (next.schema !== ATLAS_SCHEMA) throw new Error(`atlas schema ${next.schema} is not ${ATLAS_SCHEMA}`);
  table = next;
}

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
/** What a request asks for and the table was not computed at, by its name in a sentence. */
const ASKED: Partial<Record<keyof AtlasScenario, string>> = {
  deflection: 'knowledge.out.deflection', spacingM: 'knowledge.out.spacing', deadKnM2: 'knowledge.out.dead', suctionKnM2: 'knowledge.out.suction',
};

function rowOf(t: AtlasTable, r: Row, maxDepthM?: number): AtlasRow {
  const p = (i: number) => (i >= 0 ? t.profiles[i]! : null);
  const scenario = t.scenarios[r[0]]!;
  return {
    typology: t.typologies[r[1]] as AtlasTypology, spanM: r[2], liveKnM2: r[3], deflection: scenario.deflection,
    spanOverDepth: r[4], band: [r[5], r[6]], panels: r[7], kgM2: r[8], depthM: r[14],
    profiles: { topChord: p(r[10])!, bottomChord: p(r[11])!, web: p(r[12])!, post: p(r[13]) },
    scenario, interpolated: false, tooDeep: maxDepthM !== undefined && r[14] > maxDepthM + 1e-9, source: r[16] ? 'atlas-v1-302' : 'atlas-v1',
  };
}

function between(a: AtlasRow, b: AtlasRow, s: number, by: 'spanM' | 'liveKnM2'): AtlasRow {
  const k = (s - a[by]) / (b[by] - a[by]);
  const lerp = (x: number, y: number) => Math.round((x + (y - x) * k) * 100) / 100;
  return {
    ...b, [by]: s, spanOverDepth: lerp(a.spanOverDepth, b.spanOverDepth), band: [lerp(a.band[0], b.band[0]), lerp(a.band[1], b.band[1])],
    kgM2: lerp(a.kgM2, b.kgM2), depthM: lerp(a.depthM, b.depthM), tooDeep: a.tooDeep || b.tooDeep, interpolated: true,
  };
}

function along(rows: AtlasRow[], s: number, by: 'spanM' | 'liveKnM2'): AtlasRow | null {
  const sorted = [...rows].sort((p, q) => p[by] - q[by]);
  const exact = sorted.find((r) => near(r[by], s));
  if (exact) return exact;
  const hi = sorted.findIndex((r) => r[by] > s);
  if (hi <= 0) return null;
  return between(sorted[hi - 1]!, sorted[hi]!, s, by);
}

/** What the table knows of a truss, or why it does not apply. */
export function queryAtlas(q: AtlasQuery, t: AtlasTable = table): AtlasAnswer {
  if (q.lateral) return { inDomain: false, reasons: [msg('knowledge.out.lateral')], table: t.id };
  const want: Partial<AtlasScenario> = {
    deflection: q.deflection ?? 300, spacingM: q.spacingM ?? 6, deadKnM2: q.deadKnM2 ?? 0.35, suctionKnM2: q.suctionKnM2 ?? 0,
    bottomBracing: q.bottomBracing ?? 'each', slopeDeg: q.slopeDeg ?? 0, chords: q.chords ?? 'cf_shs', webs: q.webs ?? q.chords ?? 'cf_shs',
    fyMPa: q.fyMPa ?? 275, code: q.code ?? 'cirsoc301', supports: 'bottomPinRoller', deflectionBase: 'D+L',
  };
  const reasons: EngineMessage[] = [];
  let scenarios = t.scenarios.map((s, i) => ({ s, i }));
  for (const [k, v] of Object.entries(want) as Array<[keyof AtlasScenario, number | string]>) {
    const same = (x: number | string) => (typeof v === 'number' ? near(x as number, v) : x === v);
    const kept = scenarios.filter(({ s }) => same(s[k]));
    if (!kept.length) { reasons.push(typeof v === 'number' && ASKED[k] ? msg(ASKED[k], { v }) : msg('knowledge.out.other')); break; }
    scenarios = kept;
  }
  if (!reasons.length) {
    const ids = new Set(scenarios.map(({ i }) => i));
    const rows = t.rows.filter((r) => ids.has(r[0]) && (!q.typology || t.typologies[r[1]] === q.typology)).map((r) => rowOf(t, r, q.maxDepthM));
    const spans = rows.map((r) => r.spanM), loads = rows.map((r) => r.liveKnM2);
    if (rows.length && (q.spanM < Math.min(...spans) || q.spanM > Math.max(...spans))) reasons.push(msg('knowledge.out.span', { v: q.spanM, min: Math.min(...spans), max: Math.max(...spans) }));
    if (rows.length && (q.liveKnM2 < Math.min(...loads) || q.liveKnM2 > Math.max(...loads))) reasons.push(msg('knowledge.out.live', { v: q.liveKnM2, min: Math.min(...loads), max: Math.max(...loads) }));
    if (!reasons.length) {
      const out: AtlasRow[] = [];
      for (const typ of [...new Set(rows.map((r) => r.typology))]) {
        const own = rows.filter((r) => r.typology === typ);
        const atLoads = [...new Set(own.map((r) => r.liveKnM2))].map((l) => along(own.filter((r) => near(r.liveKnM2, l)), q.spanM, 'spanM')).filter((r): r is AtlasRow => r !== null);
        const row = along(atLoads, q.liveKnM2, 'liveKnM2');
        if (row) out.push(row);
      }
      if (out.length) return { inDomain: true, rows: out.sort((a, b) => a.kgM2 - b.kgM2), table: t.id };
      reasons.push(msg('knowledge.out.none'));
    }
  }
  return { inDomain: false, reasons, table: t.id };
}

/** The spacing and dead load of the gravity cases computed over the widest range of spans and live loads. */
const GRAVITY_CASE = { spacingM: 6, deadKnM2: 0.35 } as const;
const ULS_DEAD_OVER_LIVE = 1.2 / 1.6;

/**
 * What the table knows of a truss at a spacing or dead load it was not computed at. A plane truss
 * sees its line loads only, so under gravity it is read at the computed spacing with the live load
 * that gives the same ones: a dead load over the computed one is taken as live in full, one under
 * it takes off what weighs the same in 1.2D + 1.6L, neither lighter than asked in strength or
 * deflection. The weight per square metre is over the spacing asked for. A suction is read only at
 * its own scenario: a lighter roof is the worse one there.
 */
export function queryTruss(q: AtlasQuery, t: AtlasTable = table): AtlasAnswer {
  const exact = queryAtlas(q, t);
  if (exact.inDomain || q.lateral || q.suctionKnM2 || (q.bottomBracing && q.bottomBracing !== 'each')) return exact;
  const spacingM = q.spacingM ?? GRAVITY_CASE.spacingM, share = spacingM / GRAVITY_CASE.spacingM;
  const excess = (q.deadKnM2 ?? GRAVITY_CASE.deadKnM2) * share - GRAVITY_CASE.deadKnM2;
  const liveKnM2 = q.liveKnM2 * share + (excess > 0 ? excess : excess * ULS_DEAD_OVER_LIVE);
  const same = queryAtlas({ ...q, ...GRAVITY_CASE, liveKnM2 }, t);
  if (!same.inDomain) return same.reasons.some((r) => r.key === 'knowledge.out.live') ? exact : same;
  return { ...same, rows: same.rows.map((r) => ({ ...r, liveKnM2: q.liveKnM2, kgM2: Math.round((r.kgM2 / share) * 100) / 100, equivalent: true })) };
}

export interface AppShape { kind: 'pratt' | 'trapezoidal'; web: 'pratt' | 'howe' | 'warrenPosts'; pointed?: true }

/**
 * The generator's truss with the very geometry a typology was computed with. The study's Warren
 * has two diagonals a panel meeting at mid-panel on top, its K opens towards midspan and its Fink
 * has four panels over three: the generator has none of the three, so they are read only.
 */
export const APP_SHAPE: Record<AtlasTypology, AppShape | null> = {
  pratt: { kind: 'pratt', web: 'pratt' }, howe: { kind: 'pratt', web: 'howe' }, warren_v: { kind: 'pratt', web: 'warrenPosts' },
  trapecial_pratt: { kind: 'trapezoidal', web: 'pratt' }, trapecial_howe: { kind: 'trapezoidal', web: 'howe' },
  triangular_pratt: { kind: 'trapezoidal', web: 'pratt', pointed: true }, triangular_howe: { kind: 'trapezoidal', web: 'howe', pointed: true },
  warren: null, k: null, fink: null,
};
