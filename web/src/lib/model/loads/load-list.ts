import { LOAD_TARGET, type Load } from '../../store/model.svelte';
import type { Quantity } from '../../utils/units';
import { userSlot } from '../../axes/typed-frame';

export type LoadListKind = 'nodal' | 'displacement' | 'distributed' | 'point' | 'thermal' | 'prestress' | 'surface' | 'thermalQuad' | 'other';
export type LoadTargetKind = 'node' | 'member' | 'shell';

/** One component of a load as the list shows it; `to` is a varying load's value at its far end. */
export interface LoadPart { label: string; value: number; to?: number; quantity: Quantity | 'permille' }

export interface LoadRow {
  id: number;
  caseId: number;
  kind: LoadListKind;
  target: { kind: LoadTargetKind; id: number };
  parts: LoadPart[];
  /** Metres from the member's start: a point load's `a`, a partial load's `a`–`b`. */
  at?: { a: number; b?: number };
  /** Written by a floor-load definition: edited through it, never here. */
  defined: boolean;
  /** The largest absolute component, for sorting by value. */
  magnitude: number;
}

const KIND: Record<string, LoadListKind> = {
  nodal3d: 'nodal', nodal: 'nodal', displacement3d: 'displacement', distributed3d: 'distributed', distributed: 'distributed',
  pointOnElement3d: 'point', pointOnElement: 'point', thermal: 'thermal', prestress3d: 'prestress', surface3d: 'surface', thermalQuad3d: 'thermalQuad',
};

export const LOAD_LIST_KINDS: readonly LoadListKind[] = ['nodal', 'displacement', 'distributed', 'point', 'thermal', 'prestress', 'surface', 'thermalQuad', 'other'];

type Data = Record<string, unknown>;
const n = (d: Data, k: string) => (typeof d[k] === 'number' ? (d[k] as number) : 0);
const AXES = ['x', 'y', 'z'] as const;

/** Components in the user's axes: model keys `keys` read through the user frame. */
function globalParts(d: Data, prefix: string, keys: readonly string[], quantity: LoadPart['quantity'], moment: boolean): LoadPart[] {
  return [0, 1, 2].map((i) => {
    const s = userSlot(i, moment);
    return { label: `${prefix}${AXES[i]}`, value: s.value(n(d, keys[s.k]!)), quantity };
  });
}

function memberParts(d: Data, prefix: string, keys: readonly string[], quantity: LoadPart['quantity'], global: boolean): LoadPart[] {
  if (global) return globalParts(d, prefix, keys, quantity, false);
  return keys.map((k, i) => ({ label: `${prefix}${AXES[i]}`, value: n(d, k), quantity }));
}

function partsOf(kind: LoadListKind, l: Load): LoadPart[] {
  const d = l.data as unknown as Data;
  const global = d.frame === 'global';
  switch (kind) {
    case 'nodal':
      return [...globalParts(d, 'F', ['fx', 'fy', 'fz'], 'force', false), ...globalParts(d, 'M', ['mx', 'my', 'mz'], 'moment', true)];
    case 'displacement':
      return [...globalParts(d, 'd', ['dx', 'dy', 'dz'], 'displacement', false), ...globalParts(d, 'dr', ['drx', 'dry', 'drz'], 'rotation', true)];
    case 'distributed': {
      const ends = (k: string) => ({ value: n(d, `q${k}I`), to: n(d, `q${k}J`) });
      const comps = ['X', 'Y', 'Z'].map((k, i) => ({ label: `q${AXES[i]}`, ...ends(k), quantity: 'distributedLoad' as const }));
      if (!global) return comps;
      return [0, 1, 2].map((i) => {
        const s = userSlot(i, false);
        const c = comps[s.k]!;
        return { label: `q${AXES[i]}`, value: s.value(c.value), to: s.value(c.to), quantity: 'distributedLoad' as const };
      });
    }
    case 'point':
      return [...memberParts(d, 'P', ['px', 'py', 'pz'], 'force', global), ...memberParts(d, 'M', ['mx', 'my', 'mz'], 'moment', global)];
    case 'thermal':
      return [
        { label: 'ΔT', value: n(d, 'dtUniform'), quantity: 'temperatureDelta' },
        { label: 'ΔTz', value: n(d, 'dtGradient'), quantity: 'temperatureDelta' },
        { label: 'ΔTy', value: n(d, 'dtGradientY'), quantity: 'temperatureDelta' },
        { label: 'ε', value: n(d, 'strain') * 1000, quantity: 'permille' },
      ];
    case 'prestress':
      return [{ label: 'P', value: n(d, 'force'), quantity: 'force' }];
    case 'surface':
      return [{ label: 'q', value: n(d, 'q'), quantity: 'areaLoad' }];
    case 'thermalQuad':
      return [{ label: 'ΔT', value: n(d, 'dtUniform'), quantity: 'temperatureDelta' }, { label: 'ΔTz', value: n(d, 'dtGradient'), quantity: 'temperatureDelta' }];
    case 'other':
      return [];
    default: {
      const unknown: never = kind;
      throw new Error(`no load kind ${String(unknown)}`);
    }
  }
}

export function loadRow(l: Load): LoadRow {
  const d = l.data as unknown as Data;
  const kind = KIND[l.type] ?? 'other';
  const targetKind = (LOAD_TARGET as Record<string, LoadTargetKind>)[l.type] ?? 'node';
  const targetId = targetKind === 'node' ? n(d, 'nodeId') : targetKind === 'member' ? n(d, 'elementId') : n(d, 'quadId');
  const all = partsOf(kind, l);
  const parts = all.filter((p) => p.value !== 0 || (p.to ?? 0) !== 0);
  const at = typeof d.a === 'number' ? { a: d.a as number, ...(typeof d.b === 'number' ? { b: d.b as number } : {}) } : undefined;
  return {
    id: l.data.id,
    caseId: (d.caseId as number | undefined) ?? 1,
    kind,
    target: { kind: targetKind, id: targetId },
    parts: parts.length ? parts : all.slice(0, 1),
    at,
    defined: d.fromDef !== undefined,
    magnitude: Math.max(0, ...all.flatMap((p) => [Math.abs(p.value), Math.abs(p.to ?? 0)])),
  };
}

export type LoadSortKey = 'id' | 'case' | 'kind' | 'target' | 'value';
export type LoadGroupKey = 'case' | 'kind' | 'target' | 'none';

const TARGET_ORDER: Record<LoadTargetKind, number> = { node: 0, member: 1, shell: 2 };

export function compareRows(key: LoadSortKey, caseOrder: (caseId: number) => number): (a: LoadRow, b: LoadRow) => number {
  const by: Record<LoadSortKey, (r: LoadRow) => number> = {
    id: (r) => r.id,
    case: (r) => caseOrder(r.caseId),
    kind: (r) => LOAD_LIST_KINDS.indexOf(r.kind),
    target: (r) => TARGET_ORDER[r.target.kind] * 1e9 + r.target.id,
    value: (r) => r.magnitude,
  };
  return (a, b) => by[key](a) - by[key](b) || a.id - b.id;
}

export function sortRows(rows: readonly LoadRow[], key: LoadSortKey, descending: boolean, caseOrder: (caseId: number) => number): LoadRow[] {
  const cmp = compareRows(key, caseOrder);
  return [...rows].sort((a, b) => (descending ? -cmp(a, b) : cmp(a, b)));
}

export interface LoadGroup { key: string; rows: LoadRow[] }

/** Groups in the order of the group key, each group's rows in the order given. */
export function groupRows(rows: readonly LoadRow[], by: LoadGroupKey, caseOrder: (caseId: number) => number): LoadGroup[] {
  if (by === 'none') return [{ key: '', rows: [...rows] }];
  const keyOf = (r: LoadRow) => (by === 'case' ? String(r.caseId) : by === 'kind' ? r.kind : `${r.target.kind}:${r.target.id}`);
  const groups = new Map<string, LoadRow[]>();
  for (const r of rows) {
    const k = keyOf(r);
    const g = groups.get(k);
    if (g) g.push(r); else groups.set(k, [r]);
  }
  const first = (k: string) => groups.get(k)![0]!;
  const order = compareRows(by === 'case' ? 'case' : by === 'kind' ? 'kind' : 'target', caseOrder);
  return [...groups.keys()].sort((a, b) => order(first(a), first(b))).map((key) => ({ key, rows: groups.get(key)! }));
}
