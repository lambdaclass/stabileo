import { t, tp } from '../../i18n';
import { isValidReleaseShape } from '../build-model';

type Rows<T> = Array<[number, T]>;
interface Drawn {
  nodes?: Rows<{ x: number; y: number }>;
  elements?: Rows<{ nodeI: number; nodeJ: number; releaseI?: unknown; releaseJ?: unknown }>;
  supports?: Rows<{ nodeId: number }>;
  materials?: Rows<unknown>;
  sections?: Rows<unknown>;
  loads?: Array<Record<string, unknown>>;
}

/** Whether an answer holds a structure at all, and not only words. */
export function hasStructure(snapshot: Record<string, unknown> | null | undefined): snapshot is Record<string, unknown> {
  const some = (v: unknown) => Array.isArray(v) && v.length > 0;
  return !!snapshot && typeof snapshot === 'object' && some(snapshot.nodes) && some(snapshot.elements);
}

/** What keeps a snapshot from being put on the canvas, worded for the person; empty when it can be. */
export function snapshotErrors(snapshot: Record<string, unknown>): string[] {
  const s = snapshot as Drawn;
  const missing = ([['nodes', 2, 'ai.val.minNodes'], ['elements', 1, 'ai.val.minElements'], ['supports', 1, 'ai.val.minSupports'], ['materials', 1, 'ai.val.minMaterials'], ['sections', 1, 'ai.val.minSections']] as const)
    .filter(([key, least]) => !Array.isArray(s[key]) || s[key]!.length < least).map(([, , said]) => t(said));
  if (missing.length) return missing;

  const errors: string[] = [];
  const nodes = new Set(s.nodes!.map(([id]) => id)), members = new Set(s.elements!.map(([id]) => id));
  for (const [id, e] of s.elements!) {
    for (const node of [e.nodeI, e.nodeJ]) if (!nodes.has(node)) errors.push(tp('ai.val.elemMissingNode', { id, node }));
    if (!isValidReleaseShape(e.releaseI)) errors.push(tp('ai.val.badReleaseI', { id }));
    if (!isValidReleaseShape(e.releaseJ)) errors.push(tp('ai.val.badReleaseJ', { id }));
  }
  for (const [id, sup] of s.supports!) if (!nodes.has(sup.nodeId)) errors.push(tp('ai.val.supportMissingNode', { id, node: sup.nodeId }));
  for (const load of Array.isArray(s.loads) ? s.loads : []) {
    const d = (load.data as Record<string, unknown>) ?? load;
    if (d.elementId && !members.has(d.elementId as number)) errors.push(tp('ai.val.loadMissingElement', { id: String(d.elementId) }));
    if (d.nodeId && !nodes.has(d.nodeId as number)) errors.push(tp('ai.val.loadMissingNode', { id: String(d.nodeId) }));
  }
  for (const [id, n] of s.nodes!) if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) errors.push(tp('ai.val.badCoords', { id }));
  return errors;
}
