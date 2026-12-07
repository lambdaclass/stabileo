/**
 * A joint's typology laid out as the engine's finite element analysis takes it: the members as
 * stubs that begin where the connection does, the connection's plates and bolts placed in space
 * (`layouts.ts`), and the capacities the clause modules give. What joins what is found by the
 * engine from the geometry.
 */
import { MM, MPA, draftOf, type FeJointMember, type FeJointSpec } from './layout-kit';
import { layBase, layEndPlate, layShearTab, laySplice } from './layouts';
import { layGusset } from './layout-gusset';
import type { FeJointInput, FeSteel } from './types';

export { outOf, type FeJointMember, type FeJointSpec } from './layout-kit';

export type FeLayout = { input: FeJointInput } | { unsupportedKey: string };

const PLATE_STEEL = { fy: 240, fu: 370 };
const E_STEEL = 210e6;
const FEXX = 480;
const WELD_PHI = 0.6;

export function jointFeLayout(spec: FeJointSpec): FeLayout {
  const steels = new Map<string, FeSteel>();
  const steel = (fy: number, fu: number) => {
    const id = `S${Math.round(fy)}-${Math.round(fu)}`;
    if (!steels.has(id)) steels.set(id, { id, e: E_STEEL, nu: 0.3, yieldStress: fy * MPA, ultimate: Math.max(fu, fy) * MPA });
    return id;
  };
  const plateSteel = steel(PLATE_STEEL.fy, PLATE_STEEL.fu);
  const base = spec.typology === 'basePinned' || spec.typology === 'baseFixed';
  const role = (m: FeJointMember) => (spec.typology === 'gusset' ? m.kind === 'brace' : (m.kind === 'column') === base);
  const main = spec.members.find((m) => m.id === spec.mainId) ?? spec.members.find(role) ?? spec.members[0];
  if (!main?.section) return { unsupportedKey: 'jointFe.unsupported.section' };
  const d = draftOf({ ...spec, members: spec.members.filter((m) => m.section) }, main, steel, plateSteel);
  const refused = spec.typology === 'endPlate' || spec.typology === 'knee' || spec.typology === 'apex' ? layEndPlate(d, spec.typology)
    : spec.typology === 'shearTab' ? layShearTab(d)
    : spec.typology === 'splice' ? laySplice(d)
    : spec.typology === 'gusset' ? layGusset(d)
    : base ? layBase(d)
    : 'jointFe.unsupported.typology';
  if (refused) return { unsupportedKey: refused };

  const ids = new Map(spec.members.map((m) => [m.id, `m${m.id}`]));
  const used = new Set(d.members.map((m) => m.id));
  const cases = spec.cases.map((c) => ({ id: c.id, forces: [...c.forces].filter(([id]) => used.has(ids.get(id) ?? '')).map(([id, forces]) => ({ member: ids.get(id)!, forces })) }));
  return {
    input: {
      steels: [...steels.values()], members: d.members, plates: d.plates, bolts: d.bolts,
      welds: { throat: Math.SQRT1_2 * spec.params.weldLeg * MM, strength: WELD_PHI * 0.6 * FEXX * MPA, criterion: { elliptical: { transverse: 1 } } },
      foundation: d.foundation, bearing: d.bearing, cases, plateFactor: 0.9,
      ...(d.seams.length ? { weldOverrides: d.seams } : {}),
      ...(spec.limitUpTo !== undefined ? { limitUpTo: spec.limitUpTo } : {}),
      ...(spec.meshFactor !== undefined && spec.meshFactor !== 1 ? { options: { meshFactor: spec.meshFactor } } : {}),
    },
  };
}
