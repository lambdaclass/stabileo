/**
 * A joint laid out as the engine's finite element analysis takes it: the members as stubs that
 * begin where their connection does, each connection's plates and bolts placed in space
 * (`layouts.ts`), every seam welded or bolted as its connection says, and the capacities the
 * clause modules give. What touches what is found by the engine from the geometry.
 */
import type { Connection } from '../../joint-study/connections';
import { MPA, draftOf, lowest, type FeJointSpec } from './layout-kit';
import { layBasePlate, layEndPlate, layFinPlate, laySplice, layWelded } from './layouts';
import { layGusset } from './layout-gusset';
import type { FeJointInput, FeSteel } from './types';

export { outOf, type FeJointMember, type FeJointSpec } from './layout-kit';

export type FeLayout =
  | { input: FeJointInput; /** The members no connection holds and that carry nothing: they are left out of the model. */ left: number[] }
  | { unsupportedKey: string; /** The member whose connection cannot be laid out. */ member?: number };

export const PLATE_STEEL = { fy: 240, fu: 370 };
export const WELD_FEXX = 480;
const E_STEEL = 210e6;
const WELD_PHI = 0.6;
const WELD_LEG = 6e-3;

function lay(d: ReturnType<typeof draftOf>, c: Connection): string | null {
  switch (c.kind) {
    case 'endPlate': return layEndPlate(d, c);
    case 'welded': return layWelded(d, c);
    case 'finPlate': return layFinPlate(d, c);
    case 'splice': return laySplice(d, c);
    case 'gusset': return layGusset(d, c);
    case 'basePlate': return layBasePlate(d, c);
  }
}

export function jointFeLayout(spec: FeJointSpec): FeLayout {
  const steels = new Map<string, FeSteel>();
  const steel = (fy: number, fu: number) => {
    const id = `S${Math.round(fy)}-${Math.round(fu)}`;
    if (!steels.has(id)) steels.set(id, { id, e: E_STEEL, nu: 0.3, yieldStress: fy * MPA, ultimate: Math.max(fu, fy) * MPA });
    return id;
  };
  const plate = spec.plate ?? PLATE_STEEL;
  if (spec.connections.length === 0) return { unsupportedKey: 'jointFe.unsupported.noConnection' };
  const held = new Set<number>();
  for (const c of spec.connections) {
    if (held.has(c.member)) return { unsupportedKey: 'jointFe.unsupported.twice', member: c.member };
    held.add(c.member);
    if (!spec.members.find((m) => m.id === c.member)?.section) return { unsupportedKey: 'jointFe.unsupported.section', member: c.member };
  }
  const d = draftOf({ ...spec, members: spec.members.filter((m) => m.section) }, steel, steel(plate.fy, plate.fu));
  for (const c of spec.connections) {
    if (d.members.some((m) => m.id === `m${c.member}`)) return { unsupportedKey: 'jointFe.unsupported.twice', member: c.member };
    const refused = lay(d, c);
    if (refused) return { unsupportedKey: refused, member: c.member };
  }
  for (const m of d.carriers) if (!d.members.some((x) => x.id === `m${m.id}`)) d.members.push(d.stub(m));
  const bearers = d.carriers.filter((m) => !held.has(m.id));
  const bearing = d.foundation ? null : `m${lowest(bearers.length ? bearers : d.carriers).id}`;
  if (!d.foundation && d.carriers.length === 0) return { unsupportedKey: 'jointFe.unsupported.support' };

  const ids = new Map(spec.members.map((m) => [m.id, `m${m.id}`]));
  const used = new Set(d.members.map((m) => m.id));
  const cases = spec.cases.map((c) => ({ id: c.id, forces: [...c.forces].filter(([id]) => used.has(ids.get(id) ?? '')).map(([id, forces]) => ({ member: ids.get(id)!, forces })) }));
  return {
    left: spec.members.filter((m) => !used.has(`m${m.id}`)).map((m) => m.id),
    input: {
      steels: [...steels.values()], members: d.members, plates: d.plates, bolts: d.bolts,
      welds: { throat: Math.SQRT1_2 * WELD_LEG, strength: WELD_PHI * 0.6 * (spec.weldFexx ?? WELD_FEXX) * MPA, criterion: { elliptical: { transverse: 1 } } },
      foundation: d.foundation, bearing, cases, plateFactor: 0.9,
      ...(d.seams.length ? { weldOverrides: d.seams } : {}),
      ...(spec.limitUpTo !== undefined ? { limitUpTo: spec.limitUpTo } : {}),
      ...(spec.meshFactor !== undefined && spec.meshFactor !== 1 ? { options: { meshFactor: spec.meshFactor } } : {}),
    },
  };
}
