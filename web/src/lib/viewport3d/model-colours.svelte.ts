/**
 * The colour of each element of a PRO model in 3D, by what it is and what it is made of: a scheme
 * that tells the elements apart within each material, or one close to how they look built, and
 * any colour the user changed in either, kept in this browser.
 */
import { physicalDataOf } from '../model/physical';
import { familyOfMaterial } from '../model/building/typology-defaults';
import { modelStore } from '../store/model.svelte';
import { uiStore } from '../store/ui.svelte';
import { categoryHex } from '../viewport/element-colour';
import { t, tp } from '../i18n';

export type ColourScheme = 'distinct' | 'realistic';

export const COLOUR_KEYS = [
  'column', 'beam', 'steel', 'timber',
  'slab.solid', 'slab.joist', 'slab.waffle', 'slab.hollowCore', 'slab.composite', 'slab.postTensioned', 'slab.onGrade', 'slab.ramp',
  'wall.concrete', 'wall.masonry', 'wall.basement', 'stair', 'footing',
] as const;
export type ColourKey = (typeof COLOUR_KEYS)[number];

export const SCHEMES: Record<ColourScheme, Record<ColourKey, string>> = {
  distinct: {
    column: '#8b9cb3', beam: '#b3c0cd', steel: '#6f9bd1', timber: '#c99a5e',
    'slab.solid': '#d0d4d8', 'slab.joist': '#d8ccb2', 'slab.waffle': '#c4d3b9', 'slab.hollowCore': '#c2cbe3',
    'slab.composite': '#b6c7cf', 'slab.postTensioned': '#dcc4c6', 'slab.onGrade': '#b8ae9d', 'slab.ramp': '#c9c1da',
    'wall.concrete': '#9fb3a9', 'wall.masonry': '#c1846a', 'wall.basement': '#9a927f', stair: '#d6c19b', footing: '#b8b2a7',
  },
  realistic: {
    column: '#a9a9a4', beam: '#a9a9a4', steel: '#7c848c', timber: '#b5854b',
    'slab.solid': '#a9a9a4', 'slab.joist': '#a9a9a4', 'slab.waffle': '#a9a9a4', 'slab.hollowCore': '#c3c2bc',
    'slab.composite': '#a9a9a4', 'slab.postTensioned': '#a9a9a4', 'slab.onGrade': '#9d9a92', 'slab.ramp': '#a9a9a4',
    'wall.concrete': '#a9a9a4', 'wall.masonry': '#a65a3c', 'wall.basement': '#9d9a92', stair: '#a9a9a4', footing: '#9d9a92',
  },
};

type Custom = Record<ColourScheme, Partial<Record<ColourKey, string>>>;
const STORE_KEY = 'stabileo-model-colours';

function load(): { scheme: ColourScheme; custom: Custom } {
  const empty = { scheme: 'distinct' as ColourScheme, custom: { distinct: {}, realistic: {} } };
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as { scheme?: string; custom?: Partial<Custom> } | null;
    if (!raw) return empty;
    const pick = (c: unknown) => Object.fromEntries(Object.entries((c ?? {}) as Record<string, unknown>)
      .filter(([k, v]) => (COLOUR_KEYS as readonly string[]).includes(k) && typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)));
    return {
      scheme: raw.scheme === 'realistic' ? 'realistic' : 'distinct',
      custom: { distinct: pick(raw.custom?.distinct), realistic: pick(raw.custom?.realistic) },
    };
  } catch { return empty; }
}

const initial = load();
let scheme = $state<ColourScheme>(initial.scheme);
let custom = $state<Custom>(initial.custom);

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify({ scheme, custom })); } catch { return; }
}

export const modelColours = {
  get scheme() { return scheme; },
  set scheme(v: ColourScheme) { scheme = v; save(); },
  /** Read by the scene so a change repaints it. */
  get version() { return `${scheme}|${JSON.stringify(custom[scheme])}`; },
  css(key: ColourKey): string { return custom[scheme][key] ?? SCHEMES[scheme][key]; },
  hex(key: ColourKey): number { return parseInt(this.css(key).slice(1), 16); },
  changed(key: ColourKey): boolean { return custom[scheme][key] !== undefined; },
  set(key: ColourKey, css: string) {
    const rest = { ...custom[scheme] };
    if (css.toLowerCase() === SCHEMES[scheme][key]) delete rest[key]; else rest[key] = css.toLowerCase();
    custom = { ...custom, [scheme]: rest };
    save();
  },
  reset() { custom = { ...custom, [scheme]: {} }; save(); },
};

type Family = ReturnType<typeof familyOfMaterial>;

/** A member's key: steel and timber by their material, concrete by what the member is. */
export function memberColourKey(kind: string | undefined, typology: string | undefined, family: Family, vertical: boolean): ColourKey {
  if (typology === 'steel' || typology === 'composite' || family === 'steel') return 'steel';
  if (typology === 'timber' || family === 'timber') return 'timber';
  if (kind === 'column') return 'column';
  if (kind === 'beam' || kind === 'brace') return 'beam';
  return vertical ? 'column' : 'beam';
}

/** A shell's key, from the slab, wall or stair it is part of, or from how it lies when it is part of none. */
export function shellColourKey(kind: string | undefined, typology: string | undefined, horizontal: boolean): ColourKey {
  if (kind === 'stair') return 'stair';
  if (kind === 'ramp') return 'slab.ramp';
  if (kind === 'slab' && typology === 'stair') return 'stair';
  if (kind === 'slab') {
    const k = `slab.${typology ?? 'solid'}`;
    return (COLOUR_KEYS as readonly string[]).includes(k) ? (k as ColourKey) : 'slab.solid';
  }
  if (kind === 'wall') return typology === 'masonry' || typology === 'infill' || typology === 'partition' ? 'wall.masonry' : typology === 'basement' ? 'wall.basement' : 'wall.concrete';
  return horizontal ? 'slab.solid' : 'wall.concrete';
}

type GroupLike = { id: number; kind?: string; data?: unknown; members: { elements?: number[]; quads?: number[]; plates?: number[] } };
export interface PhysicalIndex {
  element: Map<number, { kind: string; typology?: string }>;
  shell: Map<string, { kind: string; typology?: string; group: number }>;
}

const cache = new WeakMap<object, PhysicalIndex>();

/** Which physical element each member and shell is part of, once per state of the groups. */
export function physicalIndex(groups: ReadonlyMap<number, GroupLike>): PhysicalIndex {
  const hit = cache.get(groups);
  if (hit) return hit;
  const out: PhysicalIndex = { element: new Map(), shell: new Map() };
  for (const g of groups.values()) {
    const d = physicalDataOf(g as never);
    if (!d) continue;
    const e = { kind: d.kind, ...(d.typology ? { typology: d.typology } : {}) };
    for (const id of g.members.elements ?? []) if (!out.element.has(id)) out.element.set(id, e);
    for (const id of g.members.quads ?? []) if (!out.shell.has(`q${id}`)) out.shell.set(`q${id}`, { ...e, group: g.id });
    for (const id of g.members.plates ?? []) if (!out.shell.has(`p${id}`)) out.shell.set(`p${id}`, { ...e, group: g.id });
  }
  cache.set(groups, out);
  return out;
}

/** Whether members are coloured by what they are: in PRO, unless coloured by section, material or group. */
export function colourSignature(groups: ReadonlyMap<number, GroupLike>): string {
  const parts: string[] = [];
  for (const g of groups.values()) {
    const d = physicalDataOf(g as never);
    if (d) parts.push(`${g.id}:${d.kind}:${d.typology ?? ''}:${(g.members.elements ?? []).join(',')}:${(g.members.quads ?? []).join(',')}:${(g.members.plates ?? []).join(',')}`);
  }
  return parts.join('|');
}

export const byElement = () => uiStore.analysisMode === 'pro' && uiStore.elementColorMode === 'uniform';

type P3 = { x: number; y: number; z?: number };
const nodeAt = (id: number): P3 | undefined => modelStore.nodes.get(id);

/** A member's colour by what it is; vertical when its rise beats its run, if no element says what it is. */
function keyOfMember(elem: { id: number; materialId: number; nodeI: number; nodeJ: number }, idx: PhysicalIndex): ColourKey {
  const p = idx.element.get(elem.id);
  const mat = modelStore.materials.get(elem.materialId);
  let vertical = false;
  if (!p) {
    const a = nodeAt(elem.nodeI), b = nodeAt(elem.nodeJ);
    if (a && b) vertical = Math.abs((b.z ?? 0) - (a.z ?? 0)) > Math.hypot(b.x - a.x, b.y - a.y);
  }
  return memberColourKey(p?.kind, p?.typology, mat ? familyOfMaterial(mat) : null, vertical);
}

export function memberElementColour(elem: { id: number; materialId: number; nodeI: number; nodeJ: number }): number {
  return modelColours.hex(keyOfMember(elem, physicalIndex(modelStore.model.groups as never)));
}

function keyOfShell(key: string, nodes: readonly number[], idx: PhysicalIndex): ColourKey {
  const p = idx.shell.get(key);
  return shellColourKey(p?.kind, p?.typology, lying(nodes));
}

function lying(nodes: readonly number[]): boolean {
  const [a, b, c] = nodes.map(nodeAt);
  if (!a || !b || !c) return true;
  const u = [b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)], v = [c.x - a.x, c.y - a.y, (c.z ?? 0) - (a.z ?? 0)];
  const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
  const len = Math.hypot(n[0]!, n[1]!, n[2]!);
  return len < 1e-12 || Math.abs(n[2]!) / len > 0.7;
}

/**
 * A shell's face colour in PRO: by the element it is part of (or `of`, for a plate drawn from its
 * outline), by its material or its group when members are coloured so. Elsewhere `fallback`.
 */
export function shellFaceColour(key: string, materialId: number | undefined, nodes: readonly number[], fallback: number, of?: { kind: string; typology?: string; group: number }): number {
  if (uiStore.analysisMode !== 'pro') return fallback;
  const mode = uiStore.elementColorMode;
  if (mode === 'byMaterial' && materialId !== undefined) return categoryHex(materialId);
  const p = of ?? physicalIndex(modelStore.model.groups as never).shell.get(key);
  if (mode === 'byGroup' && p) return categoryHex(p.group);
  return modelColours.hex(shellColourKey(p?.kind, p?.typology, lying(nodes)));
}

/** An element named by its kind and typology, in the order the language puts them: «Losa de viguetas», «joist slab». */
export function kindTypName(kind: string, typ: string): string {
  const x = tp('buildEdit.kindTyp', { kind: t(`physical.kind.${kind}`).toLocaleLowerCase(), typ: t(`physical.typ.${typ}`) });
  return x.charAt(0).toLocaleUpperCase() + x.slice(1);
}

export function colourLabel(k: ColourKey): string {
  if (k === 'column' || k === 'beam') return kindTypName(k, 'concrete');
  if (k === 'steel' || k === 'timber' || k === 'footing') return t(`modelColours.${k}`);
  if (k === 'stair') return t('physical.kind.stair');
  if (k === 'slab.ramp') return t('physical.kind.ramp');
  const [kind, typ] = k.split('.') as [string, string];
  return kindTypName(kind, typ);
}

/** The keys the model's elements are coloured by, in the order of the settings. */
export function usedColourKeys(): ColourKey[] {
  const used = new Set<ColourKey>();
  const idx = physicalIndex(modelStore.model.groups as never);
  for (const e of modelStore.elements.values()) used.add(keyOfMember(e, idx));
  for (const [id, q] of modelStore.quads) used.add(keyOfShell(`q${id}`, q.nodes, idx));
  for (const [id, p] of modelStore.plates) used.add(keyOfShell(`p${id}`, p.nodes, idx));
  for (const g of modelStore.model.groups.values()) {
    const d = physicalDataOf(g as never);
    if (d && (d.kind === 'slab' || d.kind === 'wall' || d.kind === 'stair' || d.kind === 'ramp')) used.add(shellColourKey(d.kind, d.typology, d.kind !== 'wall'));
  }
  if (modelStore.model.footings.size) used.add('footing');
  return COLOUR_KEYS.filter((k) => used.has(k));
}
