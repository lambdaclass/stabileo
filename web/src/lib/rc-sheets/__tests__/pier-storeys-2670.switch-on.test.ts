import { describe, it, expect } from 'vitest';
import { recognizePiers, type PierColumn, type PierWall } from '../piers';
import { pierSharedVolume } from '../pier-row';

const wall = (key: string, x1: number, z: number, height = 3): PierWall => ({ key, name: key.toUpperCase(), plan: { x1, y1: 0, x2: x1 + 3, y2: 0 }, thickness: 0.2, z, height });
const col = (x: number, z: number, height: number): PierColumn => ({ key: 'c', name: 'C1', x, y: 0, z, height, b: 0.4, h: 0.4, ey: [0, -1], ez: [1, 0] });
const memberships = (ws: PierWall[]) => ws.map((w) => recognizePiers(ws, []).filter((p) => p.walls.some((x) => x.key === w.key)).length);

describe('#2670: a pier member belongs to one storey, and shares only the height it shares', () => {
  it('puts walls at 0, 0.08 and 0.04 m each in one storey group', () => {
    const ws = [wall('a', 0, 0), wall('b', 10, 0.08), wall('c', 20, 0.04)];
    expect(memberships(ws)).toEqual([1, 1, 1]);
  });

  it('reads the same storeys whatever order the walls come in', () => {
    const levels = (ws: PierWall[]) => recognizePiers(ws, []).map((p) => `${p.walls.map((w) => w.key).join('+')}@${p.z}`).sort();
    const ws = [wall('a', 0, 0), wall('b', 3, 0.08), wall('c', 6, 0.04)];
    expect(levels([ws[2]!, ws[0]!, ws[1]!])).toEqual(levels(ws));
    expect(memberships([ws[2]!, ws[0]!, ws[1]!])).toEqual([1, 1, 1]);
  });

  it('joins walls 49 mm apart in level and keeps 50 mm apart as two storeys', () => {
    expect(recognizePiers([wall('a', 0, 0), wall('b', 3, 0.049)], []).map((p) => p.walls.length)).toEqual([2]);
    expect(recognizePiers([wall('a', 0, 0), wall('b', 3, 0.05)], []).map((p) => p.walls.length)).toEqual([1, 1]);
  });

  it('counts a column\'s shared volume over the height it shares with the wall', () => {
    const [short] = recognizePiers([wall('a', 0, 0, 3)], [col(1.5, 0, 1)]);
    expect(short!.columns[0]!.overlap).toBeCloseTo(0.4 * 0.2, 9);
    expect(pierSharedVolume(short!)).toBeCloseTo(0.4 * 0.2 * 1, 9);
    const [full] = recognizePiers([wall('a', 0, 0, 3)], [col(1.5, 0, 3)]);
    expect(pierSharedVolume(full!)).toBeCloseTo(0.4 * 0.2 * 3, 9);
    const [tall] = recognizePiers([wall('a', 0, 0, 2.5)], [col(1.5, 0, 3)]);
    expect(pierSharedVolume(tall!)).toBeCloseTo(0.4 * 0.2 * 2.5, 9);
  });
});

describe('#2670: a column a hair below its wall still joins the pier', () => {
  it('keeps a column 1 mm below the wall\'s level in the wall\'s pier', () => {
    const [p] = recognizePiers([wall('a', 0, 0)], [col(1.5, -0.001, 3)]);
    expect(p!.columns.map((c) => c.key)).toEqual(['c']);
    expect(pierSharedVolume(p!)).toBeCloseTo(0.4 * 0.2 * 2.999, 9);
  });
});
