import { thermalAlphaForDisplay, type AlphaReadableMaterial } from './thermal-alpha';

interface TautModel {
  nodes: ReadonlyMap<number, { x: number; y: number; z?: number }>;
  elements: ReadonlyMap<number, { type?: string; nodeI: number; nodeJ: number; sectionId: number; materialId: number }>;
  materials: ReadonlyMap<number, AlphaReadableMaterial>;
  sections: ReadonlyMap<number, { a: number; iy?: number; iz?: number }>;
  loads: Iterable<{ type: string; data: object }>;
}

/**
 * Members an initial strain or a cooling pulls harder than their Euler load, or that an initial strain pulls and have no
 * bending stiffness: they work as cables, and the modes of the unloaded model leave out the stiffness of their tension.
 */
export function tautMembers({ nodes, elements, sections, materials, loads }: TautModel): number {
  const taut = new Set<number>();
  for (const { type, data } of loads) {
    const { elementId, strain = 0, dtUniform = 0 } = data as { elementId?: number; strain?: number; dtUniform?: number };
    if (type !== 'thermal' || elementId === undefined || !(strain < 0 || dtUniform < 0) || taut.has(elementId)) continue;
    const e = elements.get(elementId), i = e && nodes.get(e.nodeI), j = e && nodes.get(e.nodeJ), s = e && sections.get(e.sectionId);
    if (!e || !i || !j || !s) continue;
    const pull = -(strain + dtUniform * thermalAlphaForDisplay(materials.get(e.materialId)));
    if (!(pull > 0)) continue;
    const bending = Math.min(...[s.iy, s.iz].filter((v): v is number => v !== undefined));
    const lengthSquared = (j.x - i.x) ** 2 + (j.y - i.y) ** 2 + ((j.z ?? 0) - (i.z ?? 0)) ** 2;
    if ((e.type === 'truss' && strain < 0) || pull * s.a * lengthSquared > Math.PI ** 2 * bending) taut.add(elementId);
  }
  return taut.size;
}
