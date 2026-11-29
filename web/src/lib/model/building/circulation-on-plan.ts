/**
 * A stair or ramp laid out on the plan (`circulation.ts`) built into the model: each flight and
 * ramp an inclined plate, each landing a flat one, joined where they meet. The steps' weight goes
 * on the dead case (the waist's comes from the material), the beams their edges land on are cut
 * so the plates share their nodes, and each flight of steps is designed as a stair, linked to its
 * plates. Declared one physical stair (or ramp), with its layout kept to be read again.
 */
import { modelStore } from '../../store/model.svelte';
import { buildFlightInto } from '../stair-convert';
import { stepWeightPerInclinedArea, type Vec3 } from '../stair';
import { splitAtNodes } from '../edit/cut-members';
import { designStairFromFlight } from '../../store/stair-link';
import { declare, nextName } from './declare';
import { flightCorners3, type CirculationLayout, type CirculationSpec } from './circulation';

export interface CirculationPlaced { created: number; groupId?: number; quads: number; stairs: string[] }

export function placeCirculation(spec: CirculationSpec, layout: CirculationLayout, o: { materialId: number; waist: number }): CirculationPlaced {
  const out: CirculationPlaced = { created: 0, quads: 0, stairs: [] };
  if (!layout.flights.length) return out;
  const dead = modelStore.model.loadCases.find((c) => c.type === 'D')?.id ?? modelStore.model.loadCases[0]?.id ?? 1;
  const density = modelStore.materials.get(o.materialId)?.rho ?? 25;
  modelStore.batch(() => {
    const quads: number[] = [];
    const flat = (corners: Array<{ x: number; y: number; z: number }>) => corners.map((c) => ({ x: c.x, y: c.y, z: c.z })) as [Vec3, Vec3, Vec3, Vec3];
    for (const f of layout.flights) {
      const steps = f.kind === 'stairs' && f.risers && f.riser && f.tread ? { riser: f.riser, tread: f.tread, steps: f.risers, waist: o.waist } : null;
      const stepLoad = steps ? stepWeightPerInclinedArea(steps, density) : 0;
      const divisions = Math.max(1, Math.round(f.length / 1));
      const made = buildFlightInto(flat(flightCorners3(f, spec.width)), { divisions, materialId: o.materialId, waist: o.waist, stepLoad, deadCase: dead });
      quads.push(...made);
      if (steps && made.length) out.stairs.push(designStairFromFlight(steps, spec.width, made));
    }
    for (const l of layout.landings) {
      const corners = l.corners.map((c) => ({ x: c.x, y: c.y, z: l.z }));
      quads.push(...buildFlightInto(flat(corners), { divisions: 1, materialId: o.materialId, waist: o.waist, stepLoad: 0, deadCase: dead }));
    }
    if (!quads.length) return;
    // The plates' nodes that lie on a beam of their level cut it there, so the stair bears on it.
    const nodes = [...new Set(quads.flatMap((q) => modelStore.quads.get(q)?.nodes ?? []))];
    const zs = new Set(nodes.map((n) => modelStore.nodes.get(n)?.z ?? 0));
    for (const z of zs) {
      const at = nodes.filter((n) => Math.abs((modelStore.nodes.get(n)?.z ?? 0) - z) < 1e-6);
      const bars = [...modelStore.elements.values()].filter((e) => [e.nodeI, e.nodeJ].every((n) => Math.abs((modelStore.nodes.get(n)?.z ?? NaN) - z) < 1e-6)).map((e) => e.id);
      if (bars.length && at.length) splitAtNodes(bars, at);
    }
    const kind = layout.flights.some((f) => f.kind === 'stairs') ? 'stair' : 'ramp';
    out.groupId = declare(nextName(kind === 'stair' ? 'E' : 'R')(), { quads }, {
      kind, provenance: 'declared', circulation: {
        path: spec.path, kinds: spec.kinds ?? [], width: spec.width, zFrom: spec.zFrom, zTo: spec.zTo, riserTarget: spec.riserTarget, maxSlope: spec.maxSlope,
        ...(spec.risers ? { risers: spec.risers } : {}), ...(spec.firstRiser !== undefined ? { firstRiser: spec.firstRiser } : {}), ...(spec.lastRiser !== undefined ? { lastRiser: spec.lastRiser } : {}),
      },
    } as never);
    out.created = 1;
    out.quads = quads.length;
  });
  return out;
}
