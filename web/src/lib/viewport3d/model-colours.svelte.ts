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
import { theme } from '../store/theme.svelte';
import { ROLE_COLOURS } from './role-palette';
import { t, tp } from '../i18n';
import type { MasonryFinish } from '../three/masonry-finish';

export type ColourScheme = 'role' | 'distinct' | 'realistic';
export const COLOUR_SCHEMES: readonly ColourScheme[] = ['role', 'distinct', 'realistic'];

export const COLOUR_KEYS = [
  'column', 'beam', 'brace', 'cable', 'steel', 'timber',
  'slab.solid', 'slab.joist', 'slab.waffle', 'slab.hollowCore', 'slab.composite', 'slab.postTensioned', 'slab.onGrade', 'slab.ramp',
  'wall.concrete', 'wall.masonry', 'wall.basement', 'stair', 'footing',
] as const;
export type ColourKey = (typeof COLOUR_KEYS)[number];

export const SCHEMES: Record<ColourScheme, Record<ColourKey, string>> = {
  role: {
    column: ROLE_COLOURS.column, beam: ROLE_COLOURS.beam, brace: ROLE_COLOURS.brace, cable: ROLE_COLOURS.cable, steel: ROLE_COLOURS.beam, timber: '#b5854b',
    'slab.solid': ROLE_COLOURS.slab, 'slab.joist': '#a8d4c9', 'slab.waffle': '#b3dbc9', 'slab.hollowCore': '#a7c9e0',
    'slab.composite': '#97cddf', 'slab.postTensioned': '#b8d3e6', 'slab.onGrade': '#b8ae9d', 'slab.ramp': '#c0d9de',
    'wall.concrete': ROLE_COLOURS.wall, 'wall.masonry': '#b5654a', 'wall.basement': '#5d8670', stair: '#d6c19b', footing: '#9d9a92',
  },
  distinct: {
    column: '#8b9cb3', beam: '#b3c0cd', brace: '#b3c0cd', cable: '#b3c0cd', steel: '#6f9bd1', timber: '#c99a5e',
    'slab.solid': '#d0d4d8', 'slab.joist': '#d8ccb2', 'slab.waffle': '#c4d3b9', 'slab.hollowCore': '#c2cbe3',
    'slab.composite': '#b6c7cf', 'slab.postTensioned': '#dcc4c6', 'slab.onGrade': '#b8ae9d', 'slab.ramp': '#c9c1da',
    'wall.concrete': '#9fb3a9', 'wall.masonry': '#c1846a', 'wall.basement': '#9a927f', stair: '#d6c19b', footing: '#b8b2a7',
  },
  realistic: {
    column: '#a9a9a4', beam: '#a9a9a4', brace: '#a9a9a4', cable: '#a9a9a4', steel: '#7c848c', timber: '#b5854b',
    'slab.solid': '#a9a9a4', 'slab.joist': '#a9a9a4', 'slab.waffle': '#a9a9a4', 'slab.hollowCore': '#c3c2bc',
    'slab.composite': '#a9a9a4', 'slab.postTensioned': '#a9a9a4', 'slab.onGrade': '#9d9a92', 'slab.ramp': '#a9a9a4',
    'wall.concrete': '#a9a9a4', 'wall.masonry': '#a65a3c', 'wall.basement': '#9d9a92', stair: '#a9a9a4', footing: '#9d9a92',
  },
};

export const ROLE_ON_DARK: Partial<Record<ColourKey, string>> = {
  column: '#d9a441', beam: '#7aa2e3', brace: '#e57352', cable: '#dccaa2', 'wall.concrete': '#62b58e',
};

type Custom = Record<ColourScheme, Partial<Record<ColourKey, string>>>;
const STORE_KEY = 'stabileo-model-colours';

export type MasonryLook = MasonryFinish | 'plain';
export const MASONRY_LOOKS: readonly MasonryLook[] = ['brick', 'block', 'plain'];

function load(): { scheme: ColourScheme; custom: Custom; masonry: MasonryLook } {
  const empty = { scheme: 'role' as ColourScheme, custom: { role: {}, distinct: {}, realistic: {} }, masonry: 'brick' as MasonryLook };
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as { scheme?: string; custom?: Partial<Custom>; masonry?: string } | null;
    if (!raw) return empty;
    const pick = (c: unknown) => Object.fromEntries(Object.entries((c ?? {}) as Record<string, unknown>)
      .filter(([k, v]) => (COLOUR_KEYS as readonly string[]).includes(k) && typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)));
    return {
      scheme: (COLOUR_SCHEMES as readonly string[]).includes(raw.scheme ?? '') ? raw.scheme as ColourScheme : 'role',
      masonry: (MASONRY_LOOKS as readonly string[]).includes(raw.masonry ?? '') ? raw.masonry as MasonryLook : 'brick',
      custom: { role: pick(raw.custom?.role), distinct: pick(raw.custom?.distinct), realistic: pick(raw.custom?.realistic) },
    };
  } catch { return empty; }
}

const initial = load();
let scheme = $state<ColourScheme>(initial.scheme);
let custom = $state<Custom>(initial.custom);
let masonry = $state<MasonryLook>(initial.masonry);

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify({ scheme, custom, masonry })); } catch { return; }
}

const schemeColour = (key: ColourKey): string => (scheme === 'role' && theme.current !== 'light' ? ROLE_ON_DARK[key] : undefined) ?? SCHEMES[scheme][key];

export const modelColours = {
  get scheme() { return scheme; },
  set scheme(v: ColourScheme) { scheme = v; save(); },
  /** The bond masonry walls are drawn with in 3D. */
  get masonry() { return masonry; },
  set masonry(v: MasonryLook) { masonry = v; save(); },
  /** Read by the scene so a change repaints it. */
  get version() { return `${scheme}|${masonry}|${JSON.stringify(custom[scheme])}`; },
  css(key: ColourKey): string { return custom[scheme][key] ?? schemeColour(key); },
  hex(key: ColourKey): number { return parseInt(this.css(key).slice(1), 16); },
  changed(key: ColourKey): boolean { return custom[scheme][key] !== undefined; },
  set(key: ColourKey, css: string) {
    const rest = { ...custom[scheme] };
    if (css.toLowerCase() === schemeColour(key)) delete rest[key]; else rest[key] = css.toLowerCase();
    custom = { ...custom, [scheme]: rest };
    save();
  },
  reset() { custom = { ...custom, [scheme]: {} }; save(); },
};

type Family = ReturnType<typeof familyOfMaterial>;

export type Stance = 'vertical' | 'horizontal' | 'inclined';

export function stanceOf(rise: number, run: number): Stance {
  const deg = (Math.atan2(Math.abs(rise), Math.abs(run)) * 180) / Math.PI;
  return deg >= 70 ? 'vertical' : deg <= 20 ? 'horizontal' : 'inclined';
}

export function roleColourKey(kind: string | undefined, stance: Stance, cable = false): ColourKey {
  if (cable) return 'cable';
  if (kind === 'column' || kind === 'beam' || kind === 'brace') return kind;
  return stance === 'vertical' ? 'column' : stance === 'horizontal' ? 'beam' : 'brace';
}

export function schemeKeys(s: ColourScheme): readonly ColourKey[] {
  return COLOUR_KEYS.filter((k) => (s === 'role' ? k !== 'steel' && k !== 'timber' : k !== 'brace' && k !== 'cable'));
}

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

type MemberLike = { id: number; materialId: number; nodeI: number; nodeJ: number; behaviour?: string; cablePretension?: number };

/** A member's colour by what it is; vertical when its rise beats its run, if no element says what it is. */
function keyOfMember(elem: MemberLike, idx: PhysicalIndex): ColourKey {
  const p = idx.element.get(elem.id);
  const a = nodeAt(elem.nodeI), b = nodeAt(elem.nodeJ);
  const rise = a && b ? (b.z ?? 0) - (a.z ?? 0) : 0;
  const run = a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 1;
  if (scheme === 'role') return roleColourKey(p?.kind, stanceOf(rise, run), elem.behaviour === 'cable' || elem.cablePretension !== undefined);
  const mat = modelStore.materials.get(elem.materialId);
  return memberColourKey(p?.kind, p?.typology, mat ? familyOfMaterial(mat) : null, !p && Math.abs(rise) > run);
}

export function memberElementColour(elem: MemberLike): number {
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

/** The bond a shell is drawn with in PRO: a masonry wall's, unless its colour says its material or its group. */
export function shellMasonry(key: string, of?: { kind: string; typology?: string }): MasonryFinish | undefined {
  if (masonry === 'plain' || !byElement()) return undefined;
  const p = of ?? physicalIndex(modelStore.model.groups as never).shell.get(key);
  return p && shellColourKey(p.kind, p.typology, false) === 'wall.masonry' ? masonry : undefined;
}

/** An element named by its kind and typology, in the order the language puts them: «Losa de viguetas», «joist slab». */
export function kindTypName(kind: string, typ: string): string {
  const x = tp('buildEdit.kindTyp', { kind: t(`physical.kind.${kind}`).toLocaleLowerCase(), typ: t(`physical.typ.${typ}`) });
  return x.charAt(0).toLocaleUpperCase() + x.slice(1);
}

export function colourLabel(k: ColourKey): string {
  if (scheme === 'role' && (k === 'column' || k === 'beam' || k === 'brace')) return t(`physical.kind.${k}`);
  if (k === 'brace') return t('physical.kind.brace');
  if (k === 'cable') return t('modelColours.cable');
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
