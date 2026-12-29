import { modelStore } from '../store/model.svelte';
import { isDesignedMember } from '../engine/design/behaviour-demands';
import { materialFamilyOf } from '../engine/steel/material-family';
import { catalogueGradeFamily } from '../engine/steel/grade-family';
import { isVariableMember } from '../section/variable';

/** Why a steel member is not on the sheet. */
export type SteelLeftOutReason = 'composite' | 'variable' | 'notDesigned';

/** Every hot-rolled steel member: on the sheet (`reason` null), or left out and why. */
function steelMembers(): Array<{ elementId: number; reason: SteelLeftOutReason | null }> {
  const out: Array<{ elementId: number; reason: SteelLeftOutReason | null }> = [];
  for (const e of modelStore.elements.values()) {
    const m = modelStore.materials.get(e.materialId);
    if (!m?.fy || m.fy <= 80) continue;
    if (materialFamilyOf(m as never, catalogueGradeFamily).family !== 'steel') continue;
    const reason = (e as { composite?: unknown }).composite ? 'composite'
      : isVariableMember(modelStore.sections, e) ? 'variable'
      : !isDesignedMember(e, modelStore.sections) ? 'notDesigned' : null;
    out.push({ elementId: e.id, reason });
  }
  return out.sort((a, b) => a.elementId - b.elementId);
}

/** The steel members a sheet checks: hot-rolled steel, designed, of one section along their length. */
export function steelMemberIds(): number[] {
  return steelMembers().filter((m) => m.reason === null).map((m) => m.elementId);
}

/** The steel members the sheet leaves out, each with why. */
export function steelLeftOut(): Array<{ elementId: number; reason: SteelLeftOutReason }> {
  return steelMembers().filter((m): m is { elementId: number; reason: SteelLeftOutReason } => m.reason !== null);
}
