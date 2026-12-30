/**
 * What the sheets leave out of a model in concrete, and why: members in no physical element, physical
 * elements of a kind the sheets do not design or whose members they could not lay out as one run, columns that are neither rectangles nor solid circles and beams that are neither
 * rectangles, T nor inverted L,
 * columns carrying more torsion than may be neglected (the column sheets do not check torsion), and
 * elements designed with an assumed f'c because their material states none.
 */

import type { SheetCode } from './types';
import type { SheetRoute } from './typology-routes';

export type LeftOutReason = 'notPhysical' | 'kind' | 'layout' | 'section' | 'torsion' | 'fcAssumed' | Exclude<SheetRoute, 'rc'>;

export interface LeftOut {
  reason: LeftOutReason;
  /** The physical element or row; absent for members in no physical element. */
  name?: string;
  level?: string;
  kind?: string;
  /** How many analysis members (bars or shell elements) it stands for. */
  members: number;
  /** Torsion: the largest Tu and the most the column may take unchecked, kN·m. */
  tu?: number;
  limit?: number;
  /** fcAssumed: the f'c it was designed with, MPa. */
  fc?: number;
}

export interface CoverageGroup {
  /** The design its typology takes (`typology-routes.ts`); absent, concrete. */
  route?: SheetRoute;
  id: number; name: string; kind: string; level?: string;
  /** Its members in concrete. */
  elements: number; shells: number; memberKeys: readonly string[];
  /** Some of its members are of a material with no f'c. */
  noFc?: boolean;
  /** Some of its bars have a section the sheets do not design. */
  otherShape?: boolean;
}

export interface CoverageInput {
  groups: readonly CoverageGroup[];
  /** Members in concrete in no physical element. */
  looseElements: number;
  looseShells: number;
  covered: Iterable<{ key: string; members: readonly string[] }>;
  code: SheetCode;
  columns: ReadonlyArray<{ name: string; level?: string; b: number; h: number; round?: boolean; fc: number; tu: number; axialMin?: number }>;
  /** The f'c a member whose material states none is designed with, MPa. */
  defaultFc: number;
}

const ELEMENT_KINDS = new Set(['beam', 'column']);
const DESIGNED_FAMILIES = new Set(['beam', 'column', 'slab', 'wall', 'stair']);

/** The torsion a solid rectangular section, or a round one of diameter b, may take without torsion reinforcement, kN·m: φ·0.083·√f'c·Acp²/pcp (ACI 318-19 / CIRSOC 201-2025 §22.7.4.1, φ = 0.75). */
export function torsionThreshold(b: number, h: number, fc: number, round = false): number {
  const acp = round ? (Math.PI * b * b) / 4 : b * h, pcp = round ? Math.PI * b : 2 * (b + h);
  return pcp > 0 ? 0.75 * 0.083 * Math.sqrt(Math.max(0, fc)) * (acp * acp) / pcp * 1000 : 0;
}

export function sheetsLeftOut(c: CoverageInput): LeftOut[] {
  const designed = new Map<number, Set<string>>();
  for (const row of c.covered) {
    const [family, id] = row.key.split(':');
    if (!family || !DESIGNED_FAMILIES.has(family) || id === undefined) continue;
    const covered = designed.get(Number(id)) ?? new Set<string>();
    for (const member of row.members) covered.add(member);
    designed.set(Number(id), covered);
  }
  const out: LeftOut[] = [];
  if (c.looseElements > 0) out.push({ reason: 'notPhysical', members: c.looseElements, kind: 'element' });
  if (c.looseShells > 0) out.push({ reason: 'notPhysical', members: c.looseShells, kind: 'shell' });
  for (const g of c.groups) {
    const covered = g.memberKeys.filter(member => designed.get(g.id)?.has(member)).length;
    if (covered && g.noFc) out.push({ reason: 'fcAssumed', name: g.name, ...(g.level ? { level: g.level } : {}), kind: g.kind, members: covered, fc: c.defaultFc });
    const members = g.memberKeys.length - covered;
    if (!members) continue;
    const reason: LeftOutReason = g.route && g.route !== 'rc' ? g.route : g.shells === 0 && !ELEMENT_KINDS.has(g.kind) ? 'kind' : g.otherShape ? 'section' : 'layout';
    out.push({ reason, name: g.name, ...(g.level ? { level: g.level } : {}), kind: g.kind, members });
  }
  for (const col of c.columns) {
    const aci = c.code === 'aci318-19' || c.code === 'cirsoc201-2025';
    const limit = aci && col.axialMin !== undefined && col.axialMin >= 0 ? torsionThreshold(col.b, col.h, col.fc, col.round) : undefined;
    if (limit === undefined ? col.tu > 0 : col.tu > 0 && col.tu >= limit) {
      out.push({ reason: 'torsion', name: col.name, ...(col.level ? { level: col.level } : {}), kind: 'column', members: 1, tu: col.tu, ...(limit !== undefined ? { limit } : {}) });
    }
  }
  return out;
}
