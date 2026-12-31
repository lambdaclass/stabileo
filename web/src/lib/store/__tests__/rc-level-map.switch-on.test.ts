import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { buildSheetRows, type SheetRows } from '../rc-sheets.svelte';
import { deflectionTriangles, levelMapOf, mapResults } from '../rc-level-map';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { solvedFixture } from './rc-rebar-3d-fixture';
import { FOUNDATIONS, storeyOf } from '../../rc-sheets/storeys';
import { pressureCells, stripDiagrams } from '../../rc-sheets/level-map';
import { footingPlanBars } from '../../rc-sheets/level-bars';
import { levelCard } from '../../rc-sheets/level-card';
import { stripSection } from '../../rc-sheets/strip-section';
import { rulesFor } from '../../rc-sheets/codes';
import { barArea } from '../../rc-sheets/bars';
import { sheetCode } from '../rc-sheets.svelte';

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

  it('the footings\' bars on the plan are the ones their mesh has, inside the concrete by its cover', () => {
    const map = levelMapOf(FOUNDATIONS, rows);
    expect(map.footings.length).toBeGreaterThan(0);
    for (const f of map.footings) {
      const drawn = footingPlanBars(f, rulesFor(sheetCode()).bends);
      for (const dir of ['x', 'y'] as const) {
        const l = drawn.layers.find((q) => q.dir === dir && q.face === 'bottom')!, d = f.row[dir]!;
        expect(l.count * barArea(l.dia), `${f.row.name} ${dir}`).toBeCloseTo(d.asProvided, 6);
      }
      for (const l of drawn.layers) for (const [x1, y1, x2, y2] of l.bars) {
        const c = f.row.cover - 1e-9;
        expect(Math.min(x1, x2), f.row.name).toBeGreaterThanOrEqual(f.box.x0 + c); expect(Math.max(x1, x2)).toBeLessThanOrEqual(f.box.x1 - c);
        expect(Math.min(y1, y2), f.row.name).toBeGreaterThanOrEqual(f.box.y0 + c); expect(Math.max(y1, y2)).toBeLessThanOrEqual(f.box.y1 - c);
      }
    }
  });

  it('the strips cut through a storey have between them every panel\'s design moment, over the capacity its row has', () => {
    let read = 0;
    for (const storey of storeys()) {
      const { slabs } = levelMapOf(storey, rows);
      const plan = rows.slabPlan.find((p) => p.panels.some((q) => slabs.some((r) => r.key === q.key)));
      for (const dir of ['x', 'y'] as const) {
        const worst = new Map<string, number>();
        for (const at of new Set(stripDiagrams(slabs, dir).map((s) => s.at))) {
          const cut = stripSection(slabs, plan, dir, at)!;
          for (const p of cut.spans) for (const l of ['bottom', 'top'] as const) worst.set(`${p.key}|${l}`, Math.max(worst.get(`${p.key}|${l}`) ?? 0, p.peak[l]?.mu ?? 0));
          for (const q of cut.supports) { expect(q.at).toBeGreaterThanOrEqual(cut.from - 0.06); expect(q.at).toBeLessThanOrEqual(cut.to + 0.06); }
        }
        for (const r of slabs) for (const l of ['bottom', 'top'] as const) {
          const face = r.faces[`${l}${dir.toUpperCase()}` as 'bottomX'], own = Math.max(0, ...(r.demand.faceField ?? []).map((c) => c.m[['bottomX', 'bottomY', 'topX', 'topY'].indexOf(`${l}${dir.toUpperCase()}`)]!));
          if (own < 1e-6) continue;
          expect(worst.get(`${r.key}|${l}`), `${r.name} ${l} ${dir}`).toBeCloseTo(own, 9);
          expect(face.phiMn).toBeGreaterThan(0);
          read++;
        }
      }
    }
    expect(read).toBeGreaterThan(0);
  });

  it('the card of every element on the plan says its row\'s name, state and governing check', () => {
    const all = [...storeys(), FOUNDATIONS];
    let said = 0;
    for (const storey of all) {
      const map = levelMapOf(storey, rows);
      const targets = [
        ...map.items.map((i) => [i.kind === 'beam' ? 'line' : i.kind, i.key, i.name, i.status] as const),
        ...map.slabs.map((r) => ['slab', r.key, r.name, r.status] as const), ...map.footings.map((f) => ['footing', f.row.key, f.row.name, f.row.status] as const),
      ];
      for (const [family, key, name, status] of targets) {
        const c = levelCard(rows, map.items, family, key)!;
        expect([c.name, c.status], key).toEqual([name, status]);
        expect(c.size, key).toMatch(/\d/);
        expect(c.bars, key).toContain('Ø');
        if (status === 'fail') expect(c.reading.governs?.check.ok, key).toBe(false);
        said++;
      }
    }
    expect(said).toBeGreaterThan(20);
    expect(levelCard(rows, [], 'slab', 'none')).toBeNull();
  });
});
