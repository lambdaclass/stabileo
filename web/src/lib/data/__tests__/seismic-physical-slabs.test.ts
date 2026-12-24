/**
 * The earthquake on slabs drawn as physical plates: the generator writes each storey's force on a plate
 * as a definition along a global direction, and the analysis must take it as such.
 */
import { describe, it, expect, vi } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { mitc4Distorted } from '../../model/physical/plate';
import { PRO_EXAMPLES } from '../pro-examples';
import { calculates, openAsThePage, pageFlush } from './pro-examples-calculate';

vi.mock('svelte', async (importOriginal) => {
  const svelte = await importOriginal<typeof import('svelte')>();
  return { ...svelte, flushSync: (fn?: () => unknown) => { const r = svelte.flushSync(fn as never); pageFlush.after(); return r; } };
});

const open = (id: string) => openAsThePage(() => PRO_EXAMPLES.find((e) => e.id === id)!.load());
const caseNamed = (name: string) => modelStore.loadCases.find((c) => c.name === name)!.id;

describe('earthquake on physical slabs', () => {
  it('loads the corner building\'s chamfered slabs, meshes them without distorted quads and calculates', async () => {
    await open('pro-corner-chamfer');
    const x = caseNamed('Seismic X');
    const along = [...modelStore.model.groups.values()].filter((g) => g.kind === 'floorLoad' && (g.data as { caseId?: number }).caseId === x);
    expect(along.length).toBeGreaterThan(0);
    expect(along.every((g) => JSON.stringify((g.data as { dir?: number[] }).dir) === '[1,0,0]')).toBe(true);
    const skewed = (nodes: number[]) => nodes.some((id, k) => {
      const a = modelStore.nodes.get(id)!, b = modelStore.nodes.get(nodes[(k + 1) % nodes.length]!)!;
      return Math.abs(a.x - b.x) > 1e-9 && Math.abs(a.y - b.y) > 1e-9;
    });
    const outlines = new Map([...modelStore.model.groups.values()].map((g) => [g.id, g.members.nodes ?? []]));
    const loaded = along.map((g) => outlines.get((g.data as { target: { groupId: number } }).target.groupId)!);
    expect(loaded.filter(skewed), 'the chamfer\'s cantilevers, cut on the bias, two on each of six floors').toHaveLength(12);
    await calculates('pro-corner-chamfer');
    const at = (id: number) => { const n = modelStore.nodes.get(id)!; return [n.x, n.y, n.z ?? 0] as [number, number, number]; };
    expect([...modelStore.quads.values()].filter((q) => mitc4Distorted(q.nodes.map(at))).map((q) => q.id)).toEqual([]);
  }, 300_000);

  it('ends a member\'s earthquake within the member\'s length as the solver measures it', async () => {
    await open('pro-steel-tension-x');
    const x = caseNamed('Seismic X');
    const lines = modelStore.loads.filter((l) => l.type === 'distributed3d' && (l.data as { caseId?: number }).caseId === x);
    expect(lines.length).toBeGreaterThan(0);
    const length = (id: number) => {
      const e = modelStore.elements.get(id)!, i = modelStore.nodes.get(e.nodeI)!, j = modelStore.nodes.get(e.nodeJ)!;
      return Math.sqrt((j.x - i.x) ** 2 + (j.y - i.y) ** 2 + ((j.z ?? 0) - (i.z ?? 0)) ** 2);
    };
    expect(lines.filter((l) => {
      const d = l.data as { elementId: number; b?: number };
      return d.b !== undefined && d.b > length(d.elementId);
    }).map((l) => (l.data as { elementId: number }).elementId)).toEqual([]);
  }, 300_000);
});
