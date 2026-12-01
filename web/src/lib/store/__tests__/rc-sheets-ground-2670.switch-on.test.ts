import { describe, expect, it, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { attachService } from '../rc-sheets-service';
import type { DemandGroup, DemandInput } from '../../rc-sheets/demands';
import type { BeamDemand } from '../../rc-sheets/beam-row';
import type { SlabDemand } from '../../rc-sheets/slab-row';

type Off = { serviceOff?: true };

function grid(n: number, size: number) {
  const ids: number[][] = [];
  for (let j = 0; j <= n; j++) {
    ids.push([]);
    for (let i = 0; i <= n; i++) ids[j]!.push(modelStore.addNode((i * size) / n, (j * size) / n, 3));
  }
  const quads = new Map<number, { id: number; nodes: number[]; thickness: number }>();
  let q = 1;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    quads.set(q, { id: q, nodes: [ids[j]![i]!, ids[j]![i + 1]!, ids[j + 1]![i + 1]!, ids[j + 1]![i]!], thickness: 0.15 });
    q++;
  }
  return { ids, quads };
}

function nodesOf() {
  return new Map([...modelStore.nodes.values()].map((p) => [p.id, { x: p.x, y: p.y, z: p.z ?? 0 }]));
}

function slabCase(n: number, held: (i: number, j: number) => boolean) {
  const { ids, quads } = grid(n, 4);
  const supportNodes = new Set<number>();
  ids.forEach((row, j) => row.forEach((id, i) => { if (held(i, j)) { modelStore.addSupport(id, 'pinned3d'); supportNodes.add(id); } }));
  const group: DemandGroup = { id: 1, name: 'L1', kind: 'slab', elements: [], quads: [...quads.keys()], plates: [] };
  const input = { nodes: nodesOf(), elements: new Map(), sections: new Map(), supportNodes, shells: { nodes: nodesOf(), quads }, groups: [group], sets: [] } as unknown as DemandInput;
  const slab = { key: 'slab:1', h: 0.15 } as unknown as SlabDemand & Off;
  attachService(input, [], [slab], [], () => 0.15);
  return slab.serviceOff === true;
}

function beamCase(count: number, held: (k: number) => 'spring' | 'pinned' | null) {
  const nodes = Array.from({ length: count + 1 }, (_, k) => modelStore.addNode(k * (6 / count), 0, 0));
  const elements = new Map(nodes.slice(1).map((nj, k) => [k + 1, { id: k + 1, nodeI: nodes[k]!, nodeJ: nj, sectionId: 1 }]));
  const supportNodes = new Set<number>();
  nodes.forEach((id, k) => {
    const h = held(k);
    if (h === 'spring') modelStore.addSupport(id, 'spring3d', { kz: 5000 } as never);
    else if (h === 'pinned') modelStore.addSupport(id, 'pinned3d');
    if (h) supportNodes.add(id);
  });
  const input = { nodes: nodesOf(), elements, sections: new Map(), supportNodes, shells: { nodes: nodesOf() }, groups: [], sets: [] } as unknown as DemandInput;
  const beam = { key: 'beam:1:0', memberKeys: [...elements.keys()].map((k) => `e${k}`), line: { group: 1, index: 0, spans: 1, startNode: nodes[0], endNode: nodes[count], lineName: 'V1' } } as unknown as BeamDemand & Off;
  attachService(input, [beam], [], [], () => null);
  return beam.serviceOff === true;
}

describe('#2670 c61 rc-sheets-service.ts:130/275: only a member bedded on its supports is on the ground', () => {
  beforeEach(() => modelStore.clear());

  it.skip('known wrong result: #2670: a suspended 4 × 4 m slab held along its four edges keeps its deflection check', () => {
    expect(slabCase(4, (i, j) => i === 0 || j === 0 || i === 4 || j === 4)).toBe(false);
  });

  it.skip('known wrong result: #2670: a slab held at its rim and at all but one inner node keeps its check', () => {
    expect(slabCase(4, (i, j) => !(i === 2 && j === 2))).toBe(false);
  });

  it.skip('known wrong result: #2670: a single panel on four corner posts keeps its check', () => {
    expect(slabCase(1, () => true)).toBe(false);
  });

  it('a mat held at every node is on the ground', () => {
    expect(slabCase(4, () => true)).toBe(true);
  });

  it.skip('known wrong result: #2670: a beam on springs at both ends only keeps its check', () => {
    expect(beamCase(4, (k) => (k === 0 || k === 4 ? 'spring' : null))).toBe(false);
  });

  it.skip('known wrong result: #2670: a single-element beam between two springs keeps its check', () => {
    expect(beamCase(1, () => 'spring')).toBe(false);
  });

  it('a grade beam on springs at every node is on the ground', () => {
    expect(beamCase(4, () => 'spring')).toBe(true);
  });

  it.skip('known wrong result: #2670: a grade beam with one inner node free keeps its check', () => {
    expect(beamCase(4, (k) => (k === 2 ? null : 'spring'))).toBe(false);
  });
});
