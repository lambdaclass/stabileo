import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { buildSheetRows, type SheetRows } from '../rc-sheets.svelte';
import { deflectionTriangles, levelMapOf, mapResults } from '../rc-level-map';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { solvedFixture } from './rc-rebar-3d-fixture';
import { FOUNDATIONS, storeyOf } from '../../rc-sheets/storeys';
import { pressureCells } from '../../rc-sheets/level-map';

let rows: SheetRows;
beforeAll(async () => {
  await wasmSolver.initSolver();
  await solvedFixture('rc-qa-diagnostic-shells');
  rows = buildSheetRows();
}, 240_000);

const storeys = () => [...new Set([...rows.column, ...rows.wall].map((r) => storeyOf('column', r.level, rows.levels ?? [])))];

describe('a storey of a solved building in plan', () => {
  it('holds every column, wall, beam and slab the rows have on it, inside its frame', () => {
    expect(storeys().length).toBeGreaterThan(0);
    for (const storey of storeys()) {
      const map = levelMapOf(storey, rows), order = rows.levels ?? [];
      const drawn = new Set(map.items.map((i) => i.key));
      for (const r of [...rows.column, ...rows.wall]) if (storeyOf('column', r.level, order) === storey) expect(drawn.has(r.key), r.name).toBe(true);
      expect(map.slabs.map((r) => r.key).sort()).toEqual(rows.slab.filter((r) => storeyOf('slab', r.level, order) === storey).map((r) => r.key).sort());
      for (const i of map.items) if (i.kind === 'column') {
        expect(i.at[0]).toBeGreaterThanOrEqual(map.bounds.x0 - 1e-9); expect(i.at[0]).toBeLessThanOrEqual(map.bounds.x1 + 1e-9);
        expect(i.at[1]).toBeGreaterThanOrEqual(map.bounds.y0 - 1e-9); expect(i.at[1]).toBeLessThanOrEqual(map.bounds.y1 + 1e-9);
      }
      expect(map.footings).toEqual([]);
    }
  });

  it('reads the deflection of the slabs from the solved nodes, positive downwards', () => {
    const slabs = storeys().flatMap((s) => levelMapOf(s, rows).slabs);
    expect(slabs.length).toBeGreaterThan(0);
    const nodes = new Set(slabs.flatMap((r) => (r.demand.memberKeys ?? []).flatMap((k) => (k[0] === 'q' ? modelStore.quads : modelStore.plates).get(Number(k.slice(1)))?.nodes ?? [])));
    const results = mapResults();
    expect(results.length).toBe(resultsStore.perCombo3D.size + resultsStore.perCase3D.size);
    for (const r of results) {
      const [kind, id] = r.id.split(':');
      const solved = (kind === 'case' ? resultsStore.perCase3D : resultsStore.perCombo3D).get(Number(id))!;
      const down = solved.displacements.filter((d) => nodes.has(d.nodeId)).map((d) => -d.uz * 1000);
      const drawn = deflectionTriangles(slabs, r.id).flatMap((t) => t.v);
      expect(Math.max(...drawn), r.name).toBeCloseTo(Math.max(...down), 9);
      expect(Math.min(...drawn), r.name).toBeCloseTo(Math.min(...down), 9);
    }
    expect(deflectionTriangles(slabs, 'combo:99999')).toEqual([]);
  });

  it('the foundations hold every footing whole, and each one\'s painted pressure never passes the one its bearing was checked on', () => {
    const map = levelMapOf(FOUNDATIONS, rows);
    expect(map.footings.map((f) => f.row.key).sort()).toEqual(rows.footing.filter((r) => r.B > 0 && r.L > 0).map((r) => r.key).sort());
    for (const f of map.footings) {
      expect(f.box.x0).toBeGreaterThanOrEqual(map.bounds.x0 - 1e-9); expect(f.box.x1).toBeLessThanOrEqual(map.bounds.x1 + 1e-9);
      for (const c of pressureCells(f)) expect(c.v).toBeLessThanOrEqual(f.row.bearing!.qMax * (1 + 1e-6));
    }
  });
});
