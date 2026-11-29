import data from '../../../../../engine/tests/benchmarks/shell_obstacle_course.json';
import type { SolverInput3D } from '../../../lib/engine/types-3d';
import { knownIssueRefusal, knownIssueResultDisposition, refusedKnownIssues } from '../../../lib/engine/known-issues';

// Normalize numeric-keyed maps at the JSON boundary; otherwise every mesh produces
// a distinct huge object union throughout the viewer and editor type checks.
type Example = typeof data.cases[0];
type WireInput = Example['input'];
type NumericMapKeys = 'nodes' | 'materials' | 'supports' | 'quads';
type Input = Omit<WireInput, NumericMapKeys> & {
  [K in NumericMapKeys]: Record<string, NonNullable<WireInput[K][keyof WireInput[K]]>>;
};
export type Case = Omit<Example, 'input'> & { input: Input };
export const cases = data.cases as unknown as Case[];
export const nativeOnly = data.nativeOnly;
export const tolerance = data.accuracyTolerance;
export const groups = ['roof', 'cylinder', 'hemisphere'];
export const finest = groups.map(group => cases.filter(c => c.group === group).at(-1)!);
export type Result = { id: string; value: number | null; error: number | null; pass: boolean; refused?: boolean; knownIssue?: string; issue?: number; failure?: string; displacement?: Record<string, number>[] };

export function inputFor(c: Case): SolverInput3D {
  const input: Record<string, unknown> = { ...c.input };
  for (const key of ['nodes', 'materials', 'sections', 'elements', 'supports', 'quads', 'plates', 'connectors', 'curvedShells']) {
    input[key] = new Map(Object.entries((c.input as Record<string, unknown>)[key] ?? {}).map(([id, value]) => [Number(id), value]));
  }
  return input as unknown as SolverInput3D;
}

export function signedReference(c: Case): number {
  return (c.group === 'hemisphere' ? 1 : -1) * c.reference;
}

export function responseRatio(c: Case, value: number): number {
  return value / signedReference(c);
}

export function compare(c: Case, displacements: Record<string, number>[]): Result {
  // Signed, as in the engine test: the roof and the pinched cylinder deflect downward, the
  // hemisphere outward, so a response in the wrong direction fails instead of passing on magnitude.
  const nodes = Object.values(c.input.nodes);
  if (!Array.isArray(displacements) || displacements.length !== nodes.length) throw new Error(`Incomplete displacement field: ${c.id}`);
  const byNode = new Map(displacements.map(d => [d.nodeId, d]));
  if (!nodes.every(n => {
    const d = byNode.get(n.id);
    return d && [d.ux, d.uy, d.uz].every(Number.isFinite);
  })) throw new Error(`Invalid displacement field: ${c.id}`);
  const value = byNode.get(c.measurement.node)?.[c.measurement.component] ?? NaN;
  if (!Number.isFinite(value)) throw new Error(`Missing or non-finite displacement: ${c.id}`);
  const error = Math.abs(responseRatio(c, value) - 1);
  return { id: c.id, value, error, pass: error < c.tolerance, displacement: displacements };
}

/** Only the three distorted hemisphere meshes currently trigger the #798 refusal. */
export function refusalFor(c: Case, e: unknown): Result {
  const failure = knownIssueRefusal(e) ?? String(e);
  const refused = c.group === 'hemisphere' && refusedKnownIssues(e).some(d => d.phase === 'SH-MITC4-DISTORTION' && d.value === 798);
  return { id: c.id, value: null, error: null, pass: false, failure,
    ...(refused ? { refused: true, knownIssue: 'SH-MITC4-DISTORTION', issue: 798 } : {}) };
}

export function shown(result?: Result): { value: number | null; error: number | null } {
  if (!result || result.refused) return { value: null, error: null };
  return { value: result.value, error: result.error };
}

export async function runCases(onResult?: (r: Result) => void, only: Case[] = cases): Promise<Result[]> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  const rows: Result[] = [];
  for (const c of only) {
    let row: Result;
    try {
      const result = engine.solve3D(inputFor(c));
      if (knownIssueResultDisposition(result).refused) throw new Error(JSON.stringify({ structuredDiagnostics: result.structuredDiagnostics }));
      row = compare(c, result.displacements as unknown as Record<string, number>[]);
    } catch (e) {
      row = refusalFor(c, e);
    }
    rows.push(row);
    onResult?.(row);
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  return rows;
}

export function project(x: number, y: number, z: number): number[] {
  return [(x - y) / Math.sqrt(2), z * Math.sqrt(2 / 3) - (x + y) / Math.sqrt(6)];
}

export function viewerData(c: Case, result?: Result) {
  const nodes = Object.values(c.input.nodes).sort((a, b) => a.id - b.id);
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  const byNode = new Map(result?.displacement?.map(d => [d.nodeId, d]));
  const xy = nodes.flatMap(n => project(n.x, n.y, n.z));
  const cells = Object.values(c.input.quads).flatMap(e => e.nodes.map((n: number) => index.get(n)!));
  const displacement = result?.displacement ? nodes.flatMap(n => {
    const d = byNode.get(n.id)!;
    return project(d.ux, d.uy, d.uz);
  }) : null;
  const values = nodes.map(n => {
    const d = byNode.get(n.id);
    return d ? Math.hypot(d.ux, d.uy, d.uz) : 0;
  });
  return { xy, cells, displacement, values, range: { min: 0, max: Math.max(...values, 1e-12) } };
}
