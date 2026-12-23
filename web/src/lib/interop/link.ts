import type { ModelGroup } from '../store/model.svelte';

export const LINK_KIND = 'interopLink';

export type LinkFamily = 'nodes' | 'members' | 'shells' | 'cases' | 'combinations';

/**
 * What a model read from another program remembers of it: which program and document, and the
 * source's id of each node, member, shell, case and combination it created. Kept as a derived
 * group (`model.svelte.ts` `ModelGroup`) so it rides on the snapshot, undo and the .ded with the
 * model; the group's members are the linked entities, so deleting one drops its link.
 */
export interface InteropLink {
  program: string;
  document: string;
  /** ISO time of the last read or write. */
  at: string;
  nodes: Record<string, number>;
  members: Record<string, number>;
  shells: Record<string, number>;
  cases: Record<string, number>;
  combinations: Record<string, number>;
}

export function emptyLink(program: string, document: string, at: string): InteropLink {
  return { program, document, at, nodes: {}, members: {}, shells: {}, cases: {}, combinations: {} };
}

const FAMILIES: readonly LinkFamily[] = ['nodes', 'members', 'shells', 'cases', 'combinations'];

function isLink(data: unknown): data is InteropLink {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  return typeof d.program === 'string' && typeof d.document === 'string'
    && FAMILIES.every((f) => d[f] && typeof d[f] === 'object' && !Array.isArray(d[f]));
}

interface LinkedModel {
  groups: ReadonlyMap<number, ModelGroup>;
  nodes: ReadonlyMap<number, unknown>;
  elements: ReadonlyMap<number, unknown>;
  plates: ReadonlyMap<number, unknown>;
  quads: ReadonlyMap<number, unknown>;
  loadCases: ReadonlyArray<{ id: number }>;
  combinations: ReadonlyArray<{ id: number }>;
}

/**
 * The model's links, each with only the entries whose entity is still there and still a member
 * of the group: a deleted entity leaves the group, and a renumbered one moves with it.
 */
export function readLinks(m: LinkedModel): Array<{ groupId: number; link: InteropLink }> {
  const out: Array<{ groupId: number; link: InteropLink }> = [];
  for (const g of m.groups.values()) {
    if (g.kind !== LINK_KIND || !isLink(g.data)) continue;
    const members = {
      nodes: new Set(g.members.nodes ?? []),
      members: new Set(g.members.elements ?? []),
      shells: new Set([...(g.members.plates ?? []).map((id) => -id), ...(g.members.quads ?? [])]),
    };
    const alive = {
      nodes: (id: number) => members.nodes.has(id) && m.nodes.has(id),
      members: (id: number) => members.members.has(id) && m.elements.has(id),
      shells: (id: number) => members.shells.has(id) && (id < 0 ? m.plates.has(-id) : m.quads.has(id)),
      cases: (id: number) => m.loadCases.some((c) => c.id === id),
      combinations: (id: number) => m.combinations.some((c) => c.id === id),
    };
    const link: InteropLink = { ...g.data, nodes: {}, members: {}, shells: {}, cases: {}, combinations: {} };
    for (const f of FAMILIES) {
      for (const [ext, id] of Object.entries(g.data[f])) if (typeof id === 'number' && alive[f](id)) link[f][ext] = id;
    }
    out.push({ groupId: g.id, link });
  }
  return out;
}

/** The link for a program's document, if the model has one. */
export function findLink(m: LinkedModel, program: string, document: string): { groupId: number; link: InteropLink } | null {
  return readLinks(m).find((l) => l.link.program === program && l.link.document === document) ?? null;
}

/** The group members and data that store `link`. Shells: plates as negative ids, quads as positive. */
export function linkGroup(link: InteropLink): { name: string; members: ModelGroup['members']; data: Record<string, unknown> } {
  const shells = Object.values(link.shells);
  return {
    name: `${link.program}: ${link.document}`,
    members: {
      nodes: Object.values(link.nodes),
      elements: Object.values(link.members),
      plates: shells.filter((id) => id < 0).map((id) => -id),
      quads: shells.filter((id) => id > 0),
    },
    data: link as unknown as Record<string, unknown>,
  };
}

/**
 * The ids `renumber` gave the model's entities, applied to a link's data. Entries whose entity had
 * already left the group are dropped first: renumbered, their old number would name another one.
 */
export function renumberLinkData(
  data: unknown, members: ModelGroup['members'],
  maps: { node: (id: number) => number; element: (id: number) => number; plate: (id: number) => number; quad: (id: number) => number },
): unknown {
  if (!isLink(data)) return data;
  const had = {
    nodes: new Set(members.nodes ?? []), elements: new Set(members.elements ?? []),
    plates: new Set(members.plates ?? []), quads: new Set(members.quads ?? []),
  };
  const remap = (rec: Record<string, number>, keep: (id: number) => boolean, fn: (id: number) => number) =>
    Object.fromEntries(Object.entries(rec).filter(([, v]) => keep(v)).map(([k, v]) => [k, fn(v)]));
  return {
    ...data,
    nodes: remap(data.nodes, (id) => had.nodes.has(id), maps.node),
    members: remap(data.members, (id) => had.elements.has(id), maps.element),
    shells: remap(data.shells, (id) => (id < 0 ? had.plates.has(-id) : had.quads.has(id)), (id) => (id < 0 ? -maps.plate(-id) : maps.quad(id))),
  };
}
