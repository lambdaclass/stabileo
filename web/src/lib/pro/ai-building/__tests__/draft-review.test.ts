import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { draftBuilding } from '../draft';
import { parsePlanBuildingSpec } from '../plan-spec';
import { reviewDraft, reviewLines } from '../draft-review';
import { flight, held, reading, ringBuilding, RING } from './reading-fixture';

const C: Array<[number, number]> = [[0, 0], [6, 0], [6, 5], [0, 5]];
const frame = (o: { columnsTo?: string; beamLevels?: string[]; extraBeams?: unknown[]; slabs?: unknown[] } = {}) => ({
  levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3 }, { name: 'P2', elevation: 6 }],
  columns: C.map((at) => ({ at, b: 0.3, h: 0.3, from: 'PB', to: o.columnsTo ?? 'P2' })),
  beams: [...(o.beamLevels ?? ['P1', 'P2']).flatMap((level) => C.map((from, k) => ({ level, from, to: C[(k + 1) % 4], b: 0.2, h: 0.5 }))), ...(o.extraBeams ?? [])],
  slabs: o.slabs ?? [],
});
const build = (spec: Record<string, unknown>) => draftBuilding(parsePlanBuildingSpec(spec));

describe('the compact review of a drafted building', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('finds nothing in a sound frame, and says the rank analysis waits for the slabs to be meshed', () => {
    build(frame());
    expect(reviewDraft()).toEqual({ items: [], omitted: 0, rank: 'available' });
    modelStore.clear(); historyStore.clear();
    build(frame({ slabs: [{ level: 'P1', outline: C, thickness: 0.15 }, { level: 'P2', outline: C, thickness: 0.15 }] }));
    const r = reviewDraft();
    expect(r.items).toEqual([]);
    expect(r.rank).toBe('unavailable');
    expect(reviewLines(r)).toEqual(['the rank analysis needs the plates meshed and did not run: beyond parts with no path to a support, no mechanism is claimed either way']);
  });

  it('proves a slab-less storey of beams on no column even before the slabs are meshed, and a slab alone on it with them', () => {
    build(frame({ columnsTo: 'P1', slabs: [{ level: 'P1', outline: C, thickness: 0.15 }, { level: 'P2', outline: C, thickness: 0.15 }] }));
    const proven = reviewDraft().items.filter((x) => x.proven);
    expect(proven).toEqual([expect.objectContaining({ kind: 'floating', level: 'P2' })]);
  });

  it('proves a storey of beams that stands on no column: a part joined to no support, on its level, with what would mend it', () => {
    build(frame({ columnsTo: 'P1' }));
    const r = reviewDraft();
    const proven = r.items.filter((x) => x.proven);
    expect(proven.length).toBeGreaterThan(0);
    expect(proven[0]).toMatchObject({ kind: 'floating', level: 'P2' });
    expect(proven[0]!.cause).toMatch(/joined to one another but with no path to a support/);
    expect(reviewLines(r)[0]).toMatch(/^proven floating \(P2 at /);
  });

  it('only suspects a member that stops 3 cm short of a beam, and says it is a suspicion, not a mechanism', () => {
    build(frame());
    const corner = [...modelStore.nodes.values()].find((n) => Math.abs(n.x - 6) < 1e-9 && Math.abs(n.y - 5) < 1e-9 && Math.abs((n.z ?? 0) - 3) < 1e-9)!;
    modelStore.addElement(corner.id, modelStore.addNode(3, 0.03, 3));
    const before = { nodes: modelStore.nodes.size, supports: modelStore.supports.size };
    const r = reviewDraft();
    expect(r.items.filter((x) => x.proven)).toEqual([]);
    expect(r.items).toEqual([expect.objectContaining({ proven: false, kind: 'near', level: 'P1' })]);
    expect(r.items[0]!.cause).toMatch(/^a member ends 3\.00 cm from member \d+ without meeting it$/);
    expect({ nodes: modelStore.nodes.size, supports: modelStore.supports.size }).toEqual(before);
  });

  it('suspects two nodes 3 cm apart that nothing joins, and leaves them alone once a link joins them on purpose', () => {
    build(frame());
    const top = [...modelStore.nodes.values()].find((n) => Math.abs(n.x) < 1e-9 && Math.abs(n.y) < 1e-9 && Math.abs((n.z ?? 0) - 3) < 1e-9)!;
    const near = modelStore.addNode(0.03, 0, 3);
    const far = modelStore.addNode(1.5, 2, 3);
    modelStore.addElement(near, far);
    const r = reviewDraft();
    expect(r.items.filter((x) => x.kind === 'near' && x.nodeIds.includes(top.id) && x.nodeIds.includes(near))).toHaveLength(1);
    modelStore.addConstraint({ type: 'rigidLink', masterNode: top.id, slaveNode: near });
    expect(reviewDraft().items.filter((x) => x.kind === 'near')).toEqual([]);
  });

  it('keeps its answer short on a large sound building, and counts what it leaves out', () => {
    const xs = [0, 5, 10, 15, 20, 25, 30], ys = [0, 6, 12, 18];
    const levels = Array.from({ length: 9 }, (_, k) => ({ name: k ? `P${k}` : 'PB', elevation: 3 * k }));
    build({
      levels,
      columns: xs.flatMap((x) => ys.map((y) => ({ at: [x, y], b: 0.4, h: 0.4, from: 'PB', to: 'P8' }))),
      beams: levels.slice(1).flatMap((l) => [
        ...ys.flatMap((y) => xs.slice(1).map((x, i) => ({ level: l.name, from: [xs[i]!, y], to: [x, y], b: 0.2, h: 0.5 }))),
        ...xs.flatMap((x) => ys.slice(1).map((y, i) => ({ level: l.name, from: [x, ys[i]!], to: [x, y], b: 0.2, h: 0.5 }))),
      ]),
    });
    const r = reviewDraft();
    expect(r.items, 'no false positive on a sound regular frame').toEqual([]);
    expect(reviewLines(r).join('\n').length).toBe(0);
  });

  it('raises nothing proven, and counts its suspicions, on the sound buildings drawn on a reading', () => {
    const roof = { level: 'Techo', outline: RING, thickness: 0.12 };
    const cases: Array<[string, Record<string, unknown>, ReturnType<typeof reading>]> = [
      ['typical floor, two flights, closed roof', ringBuilding({ levels: [['PB', 0], ['P1', 3], ['P2', 6], ['Techo', 9]], slabs: ['P1', 'P2', 'Techo'].map((level) => ({ level, outline: RING, thickness: 0.12 })), stairs: [{ bottom: 'PB', top: 'P1' }, { bottom: 'P1', top: 'P2' }] }),
        reading([['PB', 0], ['P1', 3], ['P2', 6]], [flight('PB', 0, 'P1'), flight('P1', 3, 'P2')], [held('P2', 'arrives', 'typical')])],
      ['roof stair with its bulkhead', ringBuilding({ levels: [['PB', 0], ['Techo', 3], ['Casilla', 5.4]], slabs: [roof, { level: 'Casilla', outline: RING, thickness: 0.1 }], stairs: [{ bottom: 'PB', top: 'Techo' }] }),
        reading([['PB', 0]], [flight('PB', 0, null)], [held('PB', 'asked')])],
    ];
    const found: Record<string, { proven: number; suspected: number; chars: number }> = {};
    for (const [name, spec, r] of cases) {
      modelStore.clear(); historyStore.clear();
      draftBuilding(parsePlanBuildingSpec(spec), { reading: r });
      const review = reviewDraft();
      found[name] = { proven: review.items.filter((x) => x.proven).length, suspected: review.items.filter((x) => !x.proven).length, chars: reviewLines(review).join('\n').length };
    }
    console.log(`review on sound reading buildings: ${JSON.stringify(found)}`);
    for (const f of Object.values(found)) expect(f.proven).toBe(0);
  });
});

