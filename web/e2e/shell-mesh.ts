import type { Page } from '@playwright/test';

type Point = [number, number, number];
export type ShellCell = { id: number; nodes: number[]; points: Point[] };

export async function shellMesh(page: Page, owners?: number[]): Promise<ShellCell[]> {
  return page.evaluate(ids => {
    const snap = JSON.parse(window.__stabileo.serializeProject()).snapshot as {
      groups: [number, { members: { quads?: number[] } }][];
      nodes: [number, { x: number; y: number; z?: number }][];
      quads: [number, { nodes: number[] }][];
    };
    const nodes = new Map(snap.nodes), groups = new Map(snap.groups);
    const selected = ids && new Set(ids.flatMap(id => groups.get(id)!.members.quads ?? []));
    return snap.quads.filter(([id]) => !selected || selected.has(id)).map(([id, quad]) => ({
      id, nodes: quad.nodes, points: quad.nodes.map(n => {
        const p = nodes.get(n)!;
        return [p.x, p.y, p.z ?? 0] as [number, number, number];
      }),
    })).sort((a, b) => a.id - b.id);
  }, owners);
}

export function orientedCells(mesh: ShellCell[]): string[] {
  return mesh.map(({ points }) => points.map((_, i) => JSON.stringify([...points.slice(i), ...points.slice(0, i)])).sort()[0]!).sort();
}
