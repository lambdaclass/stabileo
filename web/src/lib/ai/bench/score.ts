import type { BenchModel } from './model';
import { buildingCriteria, LONG_SPAN_M, REFERENCE_SPAN_M, type BuildingCriteria } from './criteria';

/** What was asked, as far as the bench can hold an answer to it. */
export interface BenchExpect {
  building?: boolean;
  /** Whether the request or the plan has a lift; absent, not judged. */
  lift?: boolean;
  /** Storeys above the foundation. */
  storeys?: number;
}

/** What the app found running the draft: the solve, the kinematic check and the senior review. */
export interface BenchEvidence {
  solved?: boolean;
  mechanismModes?: number | null;
  review?: { items: ReadonlyArray<{ key: string; status: 'fail' | 'warn' | 'pending' | 'info' | 'ok' }> } | null;
}

export interface BenchPart { score: number; weight: number; findings: string[] }
export interface BenchScore {
  /** 0 to 100, the parts weighed; a part that does not apply weighs nothing. */
  total: number;
  parts: Record<'completeness' | 'loadPath' | 'stability' | 'criteria' | 'checks', BenchPart>;
  metrics: {
    nodes: number; members: number; shells: number; supports: number; loads: number;
    criteria: BuildingCriteria | null;
  };
}

const WEIGHTS = { completeness: 25, loadPath: 20, stability: 20, criteria: 20, checks: 15 } as const;

function part(weight: number, checks: Array<[boolean, string]>): BenchPart {
  if (!checks.length) return { score: 1, weight: 0, findings: [] };
  const failed = checks.filter(([ok]) => !ok).map(([, why]) => why);
  return { score: (checks.length - failed.length) / checks.length, weight, findings: failed };
}

/** The parts of the model a load cannot reach a support through. */
export function unsupportedLoads(m: BenchModel): { nodes: number[]; elements: number[]; shells: number[] } {
  const parent = new Map<number, number>();
  const find = (a: number): number => { let r = a; while (parent.get(r) !== undefined && parent.get(r) !== r) r = parent.get(r)!; parent.set(a, r); return r; };
  const join = (a: number, b: number) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
  for (const id of m.nodes.keys()) parent.set(id, id);
  for (const e of m.elements) if (m.nodes.has(e.nodeI) && m.nodes.has(e.nodeJ)) join(e.nodeI, e.nodeJ);
  for (const s of m.shells) for (let i = 1; i < s.nodes.length; i++) if (m.nodes.has(s.nodes[0]!) && m.nodes.has(s.nodes[i]!)) join(s.nodes[0]!, s.nodes[i]!);
  const held = new Set(m.supports.filter((s) => m.nodes.has(s.nodeId)).map((s) => find(s.nodeId)));
  const reaches = (n: number | undefined) => n !== undefined && m.nodes.has(n) && held.has(find(n));
  const elementOf = new Map(m.elements.map((e) => [e.id, e]));
  const shellOf = new Map(m.shells.map((s) => [s.id, s]));
  return {
    nodes: [...new Set(m.loaded.nodes.filter((n) => !reaches(n)))],
    elements: [...new Set(m.loaded.elements.filter((id) => !reaches(elementOf.get(id)?.nodeI)))],
    shells: [...new Set(m.loaded.shells.filter((id) => !reaches(shellOf.get(id)?.nodes[0])))],
  };
}

const looksLikeBuilding = (m: BenchModel) => m.groups.some((g) => g.kind === 'slab') && m.groups.some((g) => g.kind === 'column');

/** A deterministic score of a proposed model: no LLM, only the geometry and what the app found running it. */
export function scoreModel(m: BenchModel, evidence: BenchEvidence = {}, expect: BenchExpect = {}): BenchScore {
  const building = expect.building ?? looksLikeBuilding(m);
  const c = building ? buildingCriteria(m) : null;
  const inclined = m.elements.some((e) => {
    const a = m.nodes.get(e.nodeI), b = m.nodes.get(e.nodeJ);
    if (!a || !b) return false;
    const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), dz = Math.abs(b.z - a.z);
    return L > 0 && dz > 0.1 * L && dz < 0.95 * L;
  });
  const fixedBases = m.supports.some((s) => s.type === 'fixed' || s.type === 'fixed3d');
  const lateral = inclined || m.groups.some((g) => g.kind === 'brace' || g.kind === 'wall') || (fixedBases && m.elements.some((e) => e.type === 'frame'));

  const completeness = part(WEIGHTS.completeness, [
    [m.supports.length > 0, 'no supports'],
    [m.loadCount > 0, 'no loads'],
    [lateral, 'nothing takes lateral load: no bracing, walls or fixed frames'],
    ...(c ? [
      [c.slabs > 0, 'no slabs'] as [boolean, string],
      [c.roofCoverage === null || c.roofCoverage >= 0.9, `roof not closed: ${Math.round((c.roofCoverage ?? 0) * 100)} % of the floor below covered`] as [boolean, string],
      ...(c.levels.length > 1 || (expect.storeys ?? 0) > 1 ? [[c.stairs > 0, 'no stair between storeys'] as [boolean, string]] : []),
      ...(expect.storeys ? [[c.levels.length === expect.storeys, `${c.levels.length} slab levels for ${expect.storeys} storeys`] as [boolean, string]] : []),
    ] : []),
  ]);

  const lost = unsupportedLoads(m);
  const lostCount = lost.nodes.length + lost.elements.length + lost.shells.length;
  const sanity = evidence.review?.items.filter((i) => i.key.startsWith('sanity-') && i.status === 'fail') ?? [];
  const loadPath = part(WEIGHTS.loadPath, [
    [lostCount === 0, `${lostCount} loaded parts do not reach a support`],
    ...(evidence.review ? [[sanity.length === 0, `the engine's sanity review fails: ${sanity.map((i) => i.key).join(', ')}`] as [boolean, string]] : []),
  ]);

  const stability = part(WEIGHTS.stability, [
    ...(evidence.mechanismModes !== undefined && evidence.mechanismModes !== null ? [[evidence.mechanismModes === 0, `${evidence.mechanismModes} mechanism modes`] as [boolean, string]] : []),
    ...(evidence.solved !== undefined ? [[evidence.solved, 'the model does not solve'] as [boolean, string]] : []),
  ]);

  const criteria = part(c ? WEIGHTS.criteria : 0, c ? [
    [c.beamEnds === 0 || c.beamEndsOnColumns / c.beamEnds >= 0.85, `beams not from column to column: ${c.beamEndsOnColumns} of ${c.beamEnds} ends on a column or wall`],
    [c.beamFreeEnds === 0, `${c.beamFreeEnds} beam ends on nothing`],
    [c.spansOverLong === 0, `${c.spansOverLong} spans over ${LONG_SPAN_M} m`],
    [c.spans.length === 0 || c.spansOverReference / c.spans.length <= 0.25, `${c.spansOverReference} of ${c.spans.length} spans over the ${REFERENCE_SPAN_M} m reference`],
    [c.narrowSlabs === 0, `${c.narrowSlabs} slabs narrower than 2 m`],
    [c.columnsOnBeams <= Math.max(1, Math.round(c.columns * 0.05)), `${c.columnsOnBeams} columns on beams: transfers should be the exception`],
    [c.columnsOnNothing === 0, `${c.columnsOnNothing} columns on nothing`],
    ...(expect.lift === false ? [[c.concreteWalls <= 2, `${c.concreteWalls} concrete walls with no lift asked for: a core may have been invented`] as [boolean, string]] : []),
  ] : []);

  const statuses = evidence.review?.items.filter((i) => !i.key.startsWith('sanity-')) ?? [];
  const checks = part(WEIGHTS.checks, statuses.filter((i) => i.status !== 'info').map((i) => [i.status === 'ok', `${i.key}: ${i.status}`] as [boolean, string]));

  const parts = { completeness, loadPath, stability, criteria, checks };
  const weight = Object.values(parts).reduce((s, p) => s + p.weight, 0);
  const total = weight ? Math.round((Object.values(parts).reduce((s, p) => s + p.score * p.weight, 0) / weight) * 1000) / 10 : 0;
  return {
    total, parts,
    metrics: { nodes: m.nodes.size, members: m.elements.length, shells: m.shells.length, supports: m.supports.length, loads: m.loadCount, criteria: c },
  };
}
