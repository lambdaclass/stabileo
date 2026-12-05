/**
 * A pretensioned girder made composite with a cast-in-place slab, as a specification on members
 * of any model: drawn node by node, or written by bridge mode for each girder of its deck. It is a
 * model group of kind `prestressedBeam` over the girder's members, so splitting, renumbering or
 * deleting them keeps it current; the data holds the girder's section, the slab it carries, the
 * concretes, the strands and the design data, and what each load case is to the girder.
 *
 * The checks (`lib/bridge/checks.ts`) read the effects at the members' ends from the model's own
 * solve: the cases on the girder alone give stresses on the girder's section, the cases on the
 * composite deck on the composite one, and the live load is enveloped over its cases (cases that
 * are alternatives of one action are not added).
 */
import type { ModelGroup, LoadCase } from '../store/model.svelte';
import type { AnalysisResults3D, ElementForces3D } from '../engine/types-3d';
import type { SpanDeflection, StationResult, Resp } from '../bridge/analysis';
import type { CaseKey } from '../bridge/generate';
import { GIRDER_CATALOG, DEFAULT_CUSTOM_I, iOutline, iProps, type IDims, type SectionProps } from '../bridge/girders';
import { compositeProps, type PrecastGirder } from '../bridge/checks';
import { concreteOf } from '../bridge/codes';
import { defaultBridgeSpec, type BridgeCode, type DesignSpec, type PrestressSpec } from '../bridge/spec';

export const PRESTRESSED_KIND = 'prestressedBeam';

/** What a load case is to the girder: on the girder alone (its weight, the wet slab), on the composite deck, or live. */
export type CaseRole = 'girder' | 'slab' | 'superimposed' | 'wearing' | 'live' | 'none';
export const CASE_ROLES: readonly CaseRole[] = ['girder', 'slab', 'superimposed', 'wearing', 'live', 'none'];

export interface PrestressedBeam {
  version: 1;
  code: BridgeCode;
  /** A catalogue name (`GIRDER_CATALOG`) or 'custom'. */
  girderType: string;
  custom: IDims;
  fc: number; fci: number; fcDeck: number;
  /** The cast-in-place slab the girder carries: its effective width, thickness and haunch, m. */
  slabWidth: number; slab: number; haunch: number;
  prestress: PrestressSpec;
  design: DesignSpec;
  /** Load case id → its role; a case not listed takes the role `defaultRole` gives it. */
  roles: Record<string, CaseRole>;
  /** Each end on a simple support (a bearing, not made continuous). */
  simpleStart: boolean; simpleEnd: boolean;
  /**
   * Written by bridge mode for its girder `line` over `span`; its analysis gives the effects.
   * `ownStrands`: the strands were changed on this girder, and writing the bridge again keeps them.
   */
  /** A bridge's girder: its line and span, whether its strands are its own, and the girders and spans the bridge had when it was written. */
  bridge?: { line: number; span: number; ownStrands?: boolean; of?: number; spans?: number };
}

export function defaultPrestressedBeam(): PrestressedBeam {
  const b = defaultBridgeSpec();
  return {
    version: 1, code: b.code, girderType: b.deck.girderType, custom: { ...DEFAULT_CUSTOM_I },
    fc: b.deck.fcGirder, fci: b.deck.fciGirder, fcDeck: b.deck.fcDeck,
    slabWidth: b.deck.girderSpacing, slab: b.deck.slab, haunch: b.deck.haunch,
    prestress: structuredClone(b.prestress), design: structuredClone(b.design),
    roles: {}, simpleStart: true, simpleEnd: true,
  };
}

export function beamDims(b: PrestressedBeam): IDims {
  return b.girderType === 'custom' ? b.custom : (GIRDER_CATALOG[b.girderType] ?? b.custom);
}

export function beamProps(b: PrestressedBeam): SectionProps { return iProps(beamDims(b)); }

export function precastGirder(b: PrestressedBeam): PrecastGirder {
  const d = beamDims(b);
  return {
    code: b.code, g: beamProps(b), bt: d.bt, bb: d.bb, outline: iOutline(d),
    fc: b.fc, fci: b.fci, fcDeck: b.fcDeck, slab: b.slab, haunch: b.haunch, width: b.slabWidth,
    prestress: b.prestress, design: b.design, simpleStart: b.simpleStart, simpleEnd: b.simpleEnd,
  };
}

/** A case's role when none was chosen: the self-weight case is the girder's, other permanent cases sit on the deck, live and traffic cases are live. */
export function defaultRole(c: Pick<LoadCase, 'type' | 'name'>, selfWeightCaseId: number | undefined, id: number): CaseRole {
  if (id === selfWeightCaseId) return 'girder';
  const t = (c.type ?? '').toUpperCase();
  if (t === 'D' || t === 'DC' || t === 'G') return 'superimposed';
  if (t === 'DW') return 'wearing';
  if (t === 'L' || t === 'LL' || t === 'LR' || t === 'Q' || t === 'M' || t === 'MOVING' || t === 'TRAFFIC') return 'live';
  return 'none';
}

export function roleOf(b: PrestressedBeam, c: LoadCase, selfWeightCaseId: number | undefined): CaseRole {
  return b.roles[String(c.id)] ?? defaultRole(c, selfWeightCaseId, c.id);
}

export interface ChainMember { id: number; reversed: boolean; from: number; to: number }

/**
 * The members of a girder in order along it, each with the node it starts from walking the chain;
 * null when they do not make one unbranched line.
 */
export function memberChain(ids: readonly number[], ends: (id: number) => { nodeI: number; nodeJ: number } | undefined): ChainMember[] | null {
  const at = new Map<number, number[]>();
  const ok = ids.filter((id) => ends(id));
  for (const id of ok) {
    const e = ends(id)!;
    for (const n of [e.nodeI, e.nodeJ]) at.set(n, [...(at.get(n) ?? []), id]);
  }
  if (ok.length === 0 || [...at.values()].some((l) => l.length > 2)) return null;
  const tips = [...at].filter(([, l]) => l.length === 1).map(([n]) => n);
  if (tips.length !== 2) return null;
  const out: ChainMember[] = [];
  const used = new Set<number>();
  let node = Math.min(...tips);
  while (out.length < ok.length) {
    const next = (at.get(node) ?? []).find((id) => !used.has(id));
    if (next === undefined) return null;
    const e = ends(next)!;
    const reversed = e.nodeJ === node;
    const to = reversed ? e.nodeI : e.nodeJ;
    out.push({ id: next, reversed, from: node, to });
    used.add(next);
    node = to;
  }
  return out;
}

/** The girder's stations: every node along it, at its distance from the first. */
export interface BeamStation { s: number; member: number; end: 'start' | 'end'; reversed: boolean; node: number }

export function beamStations(chain: ChainMember[], pos: (node: number) => [number, number, number]): BeamStation[] {
  const out: BeamStation[] = [];
  let s = 0;
  chain.forEach((m, i) => {
    const a = pos(m.from), b = pos(m.to);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    out.push({ s, member: m.id, end: m.reversed ? 'end' : 'start', reversed: m.reversed, node: m.from });
    s += len;
    if (i === chain.length - 1) out.push({ s, member: m.id, end: m.reversed ? 'start' : 'end', reversed: m.reversed, node: m.to });
  });
  return out;
}

const RESPONSES: Resp[] = ['sb', 'st', 'sd', 'm', 'v'];
const ROLE_CASE: Record<Exclude<CaseRole, 'live' | 'none'>, CaseKey> = { girder: 'DC1', slab: 'DC2', superimposed: 'DC3', wearing: 'DW' };

interface Effects { n: number; my: number; vz: number }

function effectsAt(f: ElementForces3D | undefined, st: BeamStation): Effects {
  if (!f) return { n: 0, my: 0, vz: 0 };
  const sgn = st.reversed ? -1 : 1;
  return st.end === 'start'
    ? { n: f.nStart, my: f.myStart, vz: sgn * f.vzStart }
    : { n: f.nEnd, my: f.myEnd, vz: sgn * f.vzEnd };
}

/** The responses the checks read, from a member's effects: on the girder alone or on the composite section; MPa from kN and m. */
export function responsesOf(b: PrestressedBeam, e: Effects, composite: boolean): Record<Resp, number> {
  const g = beamProps(b), k = 1 / 1000;
  if (!composite) return { sb: k * (e.n / g.a + (e.my * g.yb) / g.ix), st: k * (e.n / g.a - (e.my * g.yt) / g.ix), sd: 0, m: e.my, v: e.vz };
  const nDeck = concreteOf(b.code).modulus(b.fcDeck) / concreteOf(b.code).modulus(b.fc);
  const cp = compositeProps(g, b.slabWidth, b.slab, b.haunch, nDeck);
  return {
    sb: k * (e.n / cp.a + (e.my * cp.yb) / cp.ix),
    st: k * (e.n / cp.a - (e.my * (g.h - cp.yb)) / cp.ix),
    sd: k * nDeck * (e.n / cp.a - (e.my * (cp.h - cp.yb)) / cp.ix),
    m: e.my, v: e.vz,
  };
}

/**
 * The checks' effects at each station from the model's results per case. Live cases that are
 * alternatives of one action (`alternatives`) give their worst; the actions add where they hurt.
 */
export function beamEffects(
  b: PrestressedBeam, stations: BeamStation[], cases: readonly LoadCase[],
  perCase: ReadonlyMap<number, AnalysisResults3D>, selfWeightCaseId: number | undefined,
): StationResult[] {
  const forces = new Map<number, Map<number, ElementForces3D>>();
  for (const c of cases) {
    const r = perCase.get(c.id);
    if (r) forces.set(c.id, new Map(r.elementForces.map((f) => [f.elementId, f])));
  }
  const roles = cases.map((c) => ({ c, role: roleOf(b, c, selfWeightCaseId) }));
  return stations.map((st, i): StationResult => {
    const dead = Object.fromEntries((['DC1', 'DC2', 'DC3', 'DW', 'PS', 'PSLT', 'TU', 'BR'] as CaseKey[]).map((k) => [k, {}])) as StationResult['dead'];
    const live = new Map<string, Array<Record<Resp, number>>>();
    for (const { c, role } of roles) {
      if (role === 'none') continue;
      const f = forces.get(c.id)?.get(st.member);
      if (!f) continue;
      const r = responsesOf(b, effectsAt(f, st), role !== 'girder' && role !== 'slab');
      if (role === 'live') {
        const key = c.alternatives ? `alt:${c.alternatives}` : `case:${c.id}`;
        live.set(key, [...(live.get(key) ?? []), r]);
        continue;
      }
      const into = dead[ROLE_CASE[role]];
      for (const q of RESPONSES) into[q] = (into[q] ?? 0) + r[q];
    }
    const ll: StationResult['ll'] = {};
    for (const q of RESPONSES) {
      let max = 0, min = 0;
      for (const group of live.values()) {
        max += Math.max(0, ...group.map((r) => r[q]));
        min += Math.min(0, ...group.map((r) => r[q]));
      }
      ll[q] = { max, min };
    }
    return { s: st.s, span: 0, x: stations.length > 1 ? i / (stations.length - 1) : 0, dead, ll };
  });
}

export function prestressedGroups(groups: Iterable<ModelGroup>): ModelGroup[] {
  return [...groups].filter((g) => g.kind === PRESTRESSED_KIND);
}

export function beamOf(g: ModelGroup): PrestressedBeam {
  return { ...defaultPrestressedBeam(), ...(g.data as Partial<PrestressedBeam> | undefined) };
}

/**
 * The girder's deflection at the node nearest its middle, downward positive, m: each permanent role's
 * as solved, and the live cases' worst (alternatives of one action not added).
 */
export function beamDeflection(
  b: PrestressedBeam, stations: BeamStation[], cases: readonly LoadCase[],
  perCase: ReadonlyMap<number, AnalysisResults3D>, selfWeightCaseId: number | undefined,
): SpanDeflection | null {
  if (stations.length < 2) return null;
  const L = stations[stations.length - 1]!.s;
  const mid = stations.reduce((a, c) => (Math.abs(c.s - L / 2) < Math.abs(a.s - L / 2) ? c : a));
  const dead: Partial<Record<CaseKey, number>> = {};
  const live = new Map<string, number[]>();
  for (const c of cases) {
    const role = roleOf(b, c, selfWeightCaseId);
    if (role === 'none') continue;
    const d = perCase.get(c.id)?.displacements.find((x) => x.nodeId === mid.node);
    if (!d) continue;
    const down = -d.uz;
    if (role === 'live') {
      const key = c.alternatives ? `alt:${c.alternatives}` : `case:${c.id}`;
      live.set(key, [...(live.get(key) ?? []), down]);
    } else {
      const k = ROLE_CASE[role];
      dead[k] = (dead[k] ?? 0) + down;
    }
  }
  let ll = 0;
  for (const g of live.values()) ll += Math.max(0, ...g);
  return { span: 0, s: mid.s, length: L, live: ll, dead };
}
