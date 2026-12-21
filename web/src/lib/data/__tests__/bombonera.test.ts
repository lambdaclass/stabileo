/**
 * The fourth stand the gallery's Bombonera gets on request: the south stand across the pitch's long axis,
 * in place of the boxes, every member, shell and support with its twin.
 */
import { describe, it, expect } from 'vitest';
import fixture from '../../templates/fixtures/la-bombonera.json';
import { mirrorBombonera, type BomboneraFixture } from '../bombonera';

const src = fixture as unknown as BomboneraFixture;
const full = mirrorBombonera(src);
const at = (n: { x: number; y: number; z: number }) => `${n.x.toFixed(6)},${n.y.toFixed(6)},${n.z.toFixed(6)}`;

describe('the Bombonera completed', () => {
  it('starts from a fixture with no loads of its own: the example states them on the model it opens', () => {
    expect(src.loads).toEqual([]);
  });

  it('stands symmetric about the pitch\'s long axis, every node with its twin and none left of the boxes', () => {
    const where = new Set(full.nodes.map(at));
    for (const n of full.nodes) expect(where.has(at({ ...n, y: -n.y })), at(n)).toBe(true);
    const north = src.nodes.filter((n) => n.y > 1e-6).length, south = src.nodes.filter((n) => n.y < -1e-6).length, plane = src.nodes.length - north - south;
    expect(full.nodes).toHaveLength(2 * south + plane);
    expect(new Set(full.nodes.map((n) => n.id)).size).toBe(full.nodes.length);
  });

  it('copies every member, shell and support below the axis, and no member onto itself', () => {
    const below = (ids: number[]) => ids.every((i) => src.nodes.find((n) => n.id === i)!.y <= 1e-6);
    const kept = src.elements.filter((e) => below([e.nodeI, e.nodeJ]));
    const onAxis = kept.filter((e) => [e.nodeI, e.nodeJ].every((i) => Math.abs(src.nodes.find((n) => n.id === i)!.y) <= 1e-6));
    expect(full.elements).toHaveLength(2 * kept.length - onAxis.length);
    expect(new Set(full.elements.map((e) => e.id)).size).toBe(full.elements.length);
    const byId = new Map(full.nodes.map((n) => [n.id, n]));
    const span = (e: { nodeI: number; nodeJ: number }) => { const a = byId.get(e.nodeI)!, b = byId.get(e.nodeJ)!; return `${Math.min(a.y, b.y) < -1e-6 ? 's' : Math.max(a.y, b.y) > 1e-6 ? 'n' : 'o'}`; };
    const tally = full.elements.reduce((m, e) => ((m[span(e)] = (m[span(e)] ?? 0) + 1), m), {} as Record<string, number>);
    expect(tally.n).toBe(tally.s);
    const shellSide = (side: 1 | -1) => [...full.quads, ...full.plates].filter((x) => x.nodes.some((i) => side * byId.get(i)!.y > 1e-6)).length;
    expect(shellSide(1)).toBe(shellSide(-1));
    expect(full.supports.filter((s) => byId.get(s.nodeId)!.y > 1e-6)).toHaveLength(full.supports.filter((s) => byId.get(s.nodeId)!.y < -1e-6).length);
  });

  it('turns a shell copied across so it faces the same way', () => {
    const byId = new Map(full.nodes.map((n) => [n.id, n]));
    const normalZ = (ids: number[]) => {
      const [a, b, c] = ids.map((i) => byId.get(i)!);
      return (b!.x - a!.x) * (c!.y - a!.y) - (b!.y - a!.y) * (c!.x - a!.x);
    };
    const shellsOf = (side: 1 | -1) => [...full.quads, ...full.plates].filter((s) => s.nodes.some((i) => side * byId.get(i)!.y > 1e-6));
    const up = (side: 1 | -1) => shellsOf(side).filter((s) => normalZ(s.nodes) > 0).length;
    expect(up(1)).toBe(up(-1));
  });
});
