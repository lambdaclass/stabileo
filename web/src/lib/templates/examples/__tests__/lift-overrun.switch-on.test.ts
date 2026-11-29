import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { BUILDINGS } from '../../../../../scripts/pro-examples/buildings';
import { codeToModel } from '../../../model/code/format';
import { windHeightField } from '../../../engine/loads/wind-pressure-field';

for (const id of ['pro-rc-lift-core', 'pro-rc-party-wall']) {
  for (const entry of ['generator', 'gallery']) {
    it.skip.each(['x', 'y'] as const)(`known wrong result: #2670 ${id} ${entry} has physical walls alone supporting its overrun in %s`, axis => {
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
      expect(() => field(elevations[0]!, cap)).toThrow('wind.pressure.heightGap');
      expect(field(elevations[0]!, roof).members.length).toBeGreaterThan(0);
    });
  }
}
