/**
 * What a slab's typology does to the model, not only to its name: a ribbed slab (joists one way,
 * a waffle two ways) is modelled as the solid slab of equal stiffness, and the weight its ribs
 * really have is made up by an area load on the dead case, so the analysis has its stiffness and
 * its weight; the rib geometry is kept as the slab's system, which the ribbed design reads.
 */
import { modelStore } from '../../store/model.svelte';
import { addPlateLoad, setPlateProperties } from '../../store/physical-plates';
import { setSlabSystem } from '../../store/special-floors';
import { removeFloorLoadDef } from '../../store/defined-loads';
import { ribbedProperties, CONCRETE_WEIGHT, type RibbedGeometry } from '../../engine/design/slabs/ribbed';

export interface Ribs { h: number; c: number; spacing: number; rib: number }
export const DEFAULT_RIBS: Ribs = { h: 0.3, c: 0.05, spacing: 0.6, rib: 0.12 };

/** The rib geometry of a typology: one-way joists, a two-way waffle; null for any other slab. */
export function ribbedGeometry(typology: string | undefined, r: Ribs): RibbedGeometry | null {
  if (typology !== 'joist' && typology !== 'waffle') return null;
  return { h: r.h, c: r.c, spacingX: r.spacing, ...(typology === 'waffle' ? { spacingY: r.spacing } : {}), ribBottom: r.rib, filler: typology === 'waffle' ? 'removable' : 'permanent' };
}

/** The solid thickness of equal stiffness, and the area load that makes up the ribs' weight (kN/m², may be negative). */
export function ribbedModel(g: RibbedGeometry): { thickness: number; extraWeight: number } {
  const p = ribbedProperties(g);
  return { thickness: p.hEq, extraWeight: p.selfWeight - CONCRETE_WEIGHT * p.hEq };
}

/**
 * Seats a slab as its typology: for a ribbed one, the equivalent thickness, the ribs' weight on
 * the dead case and the system; for a solid one, none of them. A slab seated before loses the
 * weight load it was given then, so a change of type leaves no stale load. Returns what it did.
 */
export function seatSlabSystem(groupId: number, typology: string | undefined, ribs: Ribs, direction: 'x' | 'y'): { thickness: number; extraWeight: number } | null {
  const g = ribbedGeometry(typology, ribs);
  const before = (modelStore.model.groups.get(groupId)?.data as { ribs?: { loadId?: number } } | undefined)?.ribs;
  if (!g && !before) return null;
  const m = g ? ribbedModel(g) : null;
  modelStore.batch(() => {
    if (before?.loadId !== undefined && modelStore.model.groups.has(before.loadId)) removeFloorLoadDef(before.loadId);
    if (!g || !m) {
      setSlabSystem(`S${groupId}`, null);
      const grp = modelStore.model.groups.get(groupId);
      if (grp) { const { ribs: _drop, ...rest } = (grp.data ?? {}) as Record<string, unknown>; void _drop; modelStore.setGroupData(groupId, rest); }
      return;
    }
    setPlateProperties(groupId, { thickness: m.thickness });
    const dead = modelStore.model.loadCases.find((c) => c.type === 'D')?.id;
    const loadId = dead !== undefined && Math.abs(m.extraWeight) > 1e-6 ? addPlateLoad(groupId, dead, m.extraWeight) : null;
    setSlabSystem(`S${groupId}`, { ribbed: g, direction });
    const grp = modelStore.model.groups.get(groupId);
    if (grp) modelStore.setGroupData(groupId, { ...(grp.data ?? {}), ribs: { ...ribs, direction, ...(loadId !== null ? { loadId } : {}) } });
  });
  return m;
}
