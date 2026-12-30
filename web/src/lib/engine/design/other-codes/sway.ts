/**
 * What the engine's second-order warning (#1551, `LIN-SECOND-ORDER`) means for a steel code's member check.
 *
 * The engine names the members whose compression passes N/Ncr = 0.0748 on a critical load it could bound: with K = 1 where
 * supports hold both ends in translation, with K = 2 where one end is built in. In the first the amplification is the
 * member's own, which the interaction factors of EN 1993-1-1 6.3.3 and IS 800 9.3.2.2 carry on first-order moments. In the
 * second the end may sway, and those codes ask for second-order effects too (EN 1993-1-1 5.2.1(3), IS 800 4.4.2).
 *
 * Every steel member waits on one of the second kind, as CIRSOC 301 and AISC 360 have it: the moments a swaying column adds
 * are carried by the members framing into it.
 *
 * A combination is bounded by the sum of its cases and names no member: it is read as swaying unless supports hold both
 * ends of every member of the model.
 */
import type { AnalysisResults3D } from '../../types-3d';
import type { ModelData } from '../../solver-service';
import { mapModelNodeToSolver3D, shouldEmbedFlat2DModelIn3D } from '../../model-embedding';
import { supportDofs3D } from '../../support-dofs-3d';

export type FirstOrder = 'member' | 'sway';

const PAST = 'LIN-SECOND-ORDER';

export function firstOrderOf(
  results: Iterable<AnalysisResults3D>,
  model: Pick<ModelData, 'nodes' | 'elements' | 'supports'>,
  chainOf: (elementId: number) => readonly number[] | undefined,
): FirstOrder | undefined {
  let found: FirstOrder | undefined;
  const supports = new Map([...model.supports.values()].map((s) => [s.nodeId, s]));
  for (const r of results) for (const d of r.structuredDiagnostics ?? []) {
    if (d.code !== 'known_issue' || d.phase !== PAST) continue;
    const named = d.elementIds?.length ? d.elementIds : [...model.elements.keys()];
    if (named.some((id) => !heldAtBothEnds(chainOf(id) ?? [id], model, supports))) return 'sway';
    found = 'member';
  }
  return found;
}

/** Whether the piece runs through its joint at `node`: framed, with nothing released there. */
function runsThrough(e: ModelData['elements'] extends ReadonlyMap<number, infer E> ? E : never, node: number): boolean {
  if (e.type !== 'frame') return false;
  const release = e.nodeI === node ? e.releaseI : e.releaseJ, joint = e.nodeI === node ? e.jointI : e.jointJ;
  return !Object.values(release ?? {}).some(Boolean) && !joint?.dof.some(Boolean);
}

/** Whether a support holds each end of a straight chain of elements across its line, as the engine's own test reads it. */
function heldAtBothEnds(chain: readonly number[], model: Pick<ModelData, 'nodes' | 'elements'>, supports: ReadonlyMap<number, Parameters<typeof supportDofs3D>[0]>): boolean {
  const seen = new Map<number, number>();
  for (const id of chain) {
    const e = model.elements.get(id);
    if (!e) return false;
    for (const n of [e.nodeI, e.nodeJ]) seen.set(n, (seen.get(n) ?? 0) + 1);
  }
  const ends = [...seen].filter(([, n]) => n === 1).map(([n]) => n);
  if (chain.some((id) => { const e = model.elements.get(id)!; return [e.nodeI, e.nodeJ].some((n) => !ends.includes(n) && !runsThrough(e, n)); })) return false;
  const flat = shouldEmbedFlat2DModelIn3D(model as ModelData);
  const [a, b] = ends.map((n) => { const at = model.nodes.get(n); return at && mapModelNodeToSolver3D(at, flat); });
  if (ends.length !== 2 || !a || !b) return false;
  const chord = [b.x - a.x, b.y - a.y, b.z - a.z];
  return ends.every((n) => {
    const s = supports.get(n);
    // An inclined support holds one direction only, and one set in a member's axes is not read against the chord here.
    if (!s || s.isInclined) return false;
    let held: boolean[];
    try { const r = supportDofs3D(s, flat); held = [r.rx, r.ry, r.rz]; } catch { return false; }
    return held.every((h, i) => h || (s.dofFrame !== 'local' && chord[i] !== 0 && chord.every((c, j) => j === i || c === 0)));
  });
}
