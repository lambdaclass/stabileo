import { expect, it } from 'vitest';
import { Model } from '../pro-examples/model';

it.skip.each([false, true])('known wrong result: #2670 weld existing bracket and subdivision stations into the example line (reverse %s)', reverse => {
  for (const dz of [0, 1]) {
    const m = new Model('test', []);
    const point = (x: number) => ({ x, y: 0, z: dz * x });
    const node = (x: number) => m.node(x, 0, dz * x);
    const bracket = node(2), centre = node(3);
    node(-1); node(8); m.node(1, 0.5, dz);
    const stations = [node(0), bracket, centre, node(6)];
    if (reverse) stations.reverse();
    const ids = m.line(point(reverse ? 6 : 0), point(reverse ? 0 : 6), 4, 7, 2);
    expect(ids.map(id => m.members.get(id))).toEqual(stations.slice(1).map((j, i) =>
      expect.objectContaining({ i: stations[i], j, type: 'frame', sec: 4 })));
  }
});

it.skip('known wrong result: #2670 preserve uniform subdivisions on a fresh example line', () => {
  const m = new Model('test', []);
  const ids = m.line({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 6 }, 1, 1, 2);
  expect(ids.map(id => m.nodes.get(m.members.get(id)!.j)!.z)).toEqual([3, 6]);
});
