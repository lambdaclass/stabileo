import { modelStore, type Material } from '../../store/model.svelte';
import { tabManager } from '../../store/tabs.svelte';
import { currentBuilding } from '../project';

/**
 * Opens a copy of the project in a tab of its own with the elements in the strength the site
 * measured, to be solved and checked again. The project itself is not touched. The modulus goes
 * with the square root of the strength, as the codes that state Ec from f'c have it.
 */
export function openWithStrength(uids: readonly string[], strength: number, name: string, materialName: string): { members: number; shells: number } | null {
  const pieces = uids.map((u) => currentBuilding().byUid.get(u)?.piece).filter((p): p is NonNullable<typeof p> => !!p);
  if (!pieces.length || !(strength > 0)) return null;
  const snap = modelStore.snapshot(), own = new Map<number, number>(), materials = [...snap.materials];
  let next = Math.max(0, ...materials.map(([id]) => id));
  const measured = (id: number): number => {
    const had = own.get(id);
    if (had !== undefined) return had;
    const m = materials.find(([k]) => k === id)?.[1] as Material | undefined, fc = m?.fc ?? 0;
    if (!m || !(fc > 0)) { own.set(id, id); return id; }
    const { gradeId: _grade, ...rest } = m as Material & { gradeId?: string };
    materials.push([++next, { ...rest, id: next, name: materialName, fc: strength, ...(m.fy === m.fc ? { fy: strength } : {}), e: m.e * Math.sqrt(strength / fc) } as never]);
    own.set(id, next);
    return next;
  };
  const bars = new Set(pieces.flatMap((p) => p.elements)), shells = new Set(pieces.flatMap((p) => p.shells)), groups = new Set(pieces.filter((p) => !p.elements.length).map((p) => p.groupId));
  let n = 0, k = 0;
  const swap = <T extends { materialId: number }>(v: T): T => ({ ...v, materialId: measured(v.materialId) });
  const elements = snap.elements.map(([id, e]) => (bars.has(id) ? (n++, [id, swap(e as never)]) : [id, e])) as typeof snap.elements;
  const quads = snap.quads?.map(([id, q]) => (shells.has(`q${id}`) ? (k++, [id, swap(q as never)]) : [id, q])) as typeof snap.quads;
  const plates = snap.plates?.map(([id, q]) => (shells.has(`p${id}`) ? (k++, [id, swap(q as never)]) : [id, q])) as typeof snap.plates;
  const surfaces = snap.groups?.map(([id, g]) => { const s = (g.data as { surface?: { materialId: number } } | undefined)?.surface; return groups.has(id) && s ? [id, { ...g, data: { ...g.data, surface: swap(s) } }] : [id, g]; }) as typeof snap.groups;
  const design = snap.designData as { site?: { works?: unknown } } | undefined;
  const { works: _records, ...site } = design?.site ?? {};
  tabManager.openCopy(name, { ...snap, name, ...(design?.site ? { designData: { ...design, site } as typeof snap.designData } : {}), materials, elements, ...(quads ? { quads } : {}), ...(plates ? { plates } : {}), ...(surfaces ? { groups: surfaces } : {}) }, 'pro');
  return { members: n, shells: k };
}
