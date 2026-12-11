import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { BUILDINGS } from '../../../../../scripts/pro-examples/buildings';
import { codeToModel } from '../../../model/code/format';
import { windHeightField, windHeightLoads } from '../../../engine/loads/wind-pressure-field';

for (const id of ['pro-rc-lift-core', 'pro-rc-party-wall']) {
  for (const entry of ['generator', 'gallery']) {
    it.each(['x', 'y'] as const)(`${id} ${entry}: the wind on its overrun, carried by walls alone, is lumped on the frame's top nodes in %s`, axis => {
      const text = entry === 'generator' ? BUILDINGS[id]!() : readFileSync(new URL(`../${id}.stabileo.txt`, import.meta.url), 'utf8');
      const parsed = codeToModel(text);
      expect(parsed.errors).toEqual([]);
      const snapshot = parsed.snapshot!;
      const nodes = new Map(snapshot.nodes!);
      const elevations = [...new Set([...nodes.values()].map(n => n.z ?? 0))].sort((a, b) => a - b);
      const roof = elevations.at(-2)!, cap = elevations.at(-1)!;
      const walls = snapshot.groups!.map(([, group]) => group).filter(g => g.data?.kind === 'wall' && g.members.nodes?.some(id => nodes.get(id)!.z === cap));
      expect(walls).toHaveLength(4);
      const capNodes = new Set(walls.flatMap(g => g.members.nodes!.filter(id => nodes.get(id)!.z === cap)));
      expect(capNodes.size).toBe(4);
      const elements = new Map(snapshot.elements!);
      expect([...elements.values()].filter(e => capNodes.has(e.nodeI) || capNodes.has(e.nodeJ))).toEqual([]);
      const model = { nodes, elements };
      const field = (from: number, to: number) => windHeightField({ model, axis, from, to, width: 1, pressure: () => 1 });
      expect(() => field(roof, cap)).toThrow('wind.pressure.noHeightCarriers');
      const whole = field(elevations[0]!, cap), below = field(elevations[0]!, roof);
      expect(below.members.length).toBeGreaterThan(0);
      expect(below.tops).toBeUndefined();
      const tops = whole.tops!;
      expect(tops.every(t => nodes.get(t.nodeId)!.z === roof), 'on the roof, where the frame ends').toBe(true);
      expect(tops.reduce((s, t) => s + t.force, 0), 'the unit pressure over the overrun, times the declared width').toBeCloseTo(cap - roof, 9);
      expect(whole.members).toEqual(below.members);
      const e = 1.7, force = tops.reduce((s, t) => s + t.force, 0);
      const lumped = (ecc: number) => windHeightLoads({ ...whole, members: [] }, axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, ecc).nodal.map(l => ({ ...l, p: nodes.get(l.nodeId)! }));
      const plain = lumped(0), twisted = lumped(e);
      const cx = plain.reduce((s, l) => s + l.p.x, 0) / plain.length, cy = plain.reduce((s, l) => s + l.p.y, 0) / plain.length;
      const moment = (ls: typeof plain) => ls.reduce((s, l) => s + (l.p.x - cx) * l.fy - (l.p.y - cy) * l.fx + l.mz, 0);
      expect(twisted.reduce((s, l) => s + l.fx, 0), 'the push, unchanged by the eccentricity').toBeCloseTo(axis === 'x' ? force : 0, 9);
      expect(twisted.reduce((s, l) => s + l.fy, 0)).toBeCloseTo(axis === 'y' ? force : 0, 9);
      expect(moment(twisted) - moment(plain), 'the torque, eccentricity times force').toBeCloseTo(e * force, 6);
    });
  }
}
