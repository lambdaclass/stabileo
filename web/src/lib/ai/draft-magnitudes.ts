import { i18n, tp } from '../i18n';
import { modelStore } from '../store/model.svelte';
import type { DraftFinding } from './draft-check';

/** Past these a length reads as millimeters taken for meters, and a load as N taken for kN. They warn; nothing is refused. */
export const MEMBER_LONG_M = 200;
export const MEMBER_SHORT_M = 0.1;
export const LINE_LOAD_LARGE_KN_M = 1000;
export const FORCE_LARGE_KN = 10000;

const LINE_FIELDS = ['qI', 'qJ', 'qXI', 'qXJ', 'qYI', 'qYJ', 'qZI', 'qZJ'] as const;
const FORCE_FIELDS = ['fx', 'fy', 'fz', 'p', 'px', 'py', 'pz'] as const;
const LINE_LOADS = new Set(['distributed', 'distributed3d']);
const POINT_LOADS = new Set(['nodal', 'nodal3d', 'pointOnElement', 'pointOnElement3d']);

const shown = (v: number) => v.toLocaleString(i18n.locale, { maximumSignificantDigits: 4, useGrouping: false });
const largest = (data: Record<string, unknown>, fields: readonly string[]) => Math.max(0, ...fields.map((f) => Math.abs(Number(data[f] ?? 0))).filter(Number.isFinite));

/** What in the draft is out of any usual size: members over 200 m or under 0.1 m, line loads over 1000 kN/m, point loads over 10 000 kN. */
export function magnitudeFindings(): DraftFinding[] {
  const long: Array<[id: number, length: number]> = [], short: Array<[id: number, length: number]> = [];
  for (const e of modelStore.elements.values()) {
    const a = modelStore.nodes.get(e.nodeI), b = modelStore.nodes.get(e.nodeJ);
    if (!a || !b) continue;
    const length = Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0));
    if (length > MEMBER_LONG_M) long.push([e.id, length]);
    else if (length > 0 && length < MEMBER_SHORT_M) short.push([e.id, length]);
  }
  const lines: Array<[element: number, q: number]> = [], forces: Array<[at: { elementIds: number[]; nodeIds: number[] }, f: number]> = [];
  for (const load of modelStore.loads) {
    const data = load.data as unknown as Record<string, unknown>;
    if (LINE_LOADS.has(load.type)) {
      const q = largest(data, LINE_FIELDS);
      if (q > LINE_LOAD_LARGE_KN_M) lines.push([Number(data.elementId), q]);
    } else if (POINT_LOADS.has(load.type)) {
      const f = largest(data, FORCE_FIELDS);
      if (f > FORCE_LARGE_KN) forces.push([{ elementIds: data.elementId === undefined ? [] : [Number(data.elementId)], nodeIds: data.nodeId === undefined ? [] : [Number(data.nodeId)] }, f]);
    }
  }
  const found: DraftFinding[] = [];
  // Each text carries its own count: one finding of each kind.
  const warn = (text: string, elementIds: number[], nodeIds: number[] = []) => found.push({ severity: 'warning', text, count: 1, elementIds: [...new Set(elementIds)], nodeIds: [...new Set(nodeIds)] });
  if (long.length) warn(tp('ai.draft.memberLong', { limit: shown(MEMBER_LONG_M), n: long.length, max: shown(Math.max(...long.map(([, l]) => l))) }), long.map(([id]) => id));
  if (short.length) warn(tp('ai.draft.memberShort', { limit: shown(MEMBER_SHORT_M), n: short.length, min: shown(Math.min(...short.map(([, l]) => l))) }), short.map(([id]) => id));
  if (lines.length) warn(tp('ai.draft.lineLoadLarge', { limit: shown(LINE_LOAD_LARGE_KN_M), n: lines.length, max: shown(Math.max(...lines.map(([, q]) => q))) }), lines.map(([id]) => id));
  if (forces.length) warn(tp('ai.draft.forceLarge', { limit: shown(FORCE_LARGE_KN), n: forces.length, max: shown(Math.max(...forces.map(([, f]) => f))) }), forces.flatMap(([at]) => at.elementIds), forces.flatMap(([at]) => at.nodeIds));
  return found;
}
