/** Frames with a wall between two of their columns, solved, to CIRSOC 201 with INPRES-CIRSOC 103 Parte II. */
import { beforeAll, describe, expect, it } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { modelStore, resultsStore } from '..';
import { DEFAULT_103, type Settings103 } from '../../codes/inpres103/basis';
import { barArea } from '../../rc-sheets/bars';
import type { ColumnRow } from '../../rc-sheets/column-row';
import { designData, patchDesignData } from '../design-data';
import { patchSeismic } from '../seismic-design.svelte';
import { buildSheetRows, setSheetCode } from '../rc-sheets.svelte';
import { solveShakenFrame } from './rc-shaken-building';

const STOREYS = 5, HEIGHT = 15, BASE = 1200, WALL = { from: 6, to: 10 };

function rowsWith(patch: Partial<Settings103>) {
  patchDesignData({ designOptions: { ...(designData().designOptions ?? {}), seismic: true } as never });
  patchSeismic({ inpres103: { ...DEFAULT_103, ...patch } });
  return buildSheetRows();
}
type Rows = ReturnType<typeof buildSheetRows>;
const failing = (rows: Rows) => [...rows.wall, ...rows.column, ...rows.beam].flatMap((r) => r.verifications.filter((x) => !x.ok).map((x) => `${r.name} ${r.level} ${x.label}`));
const free = (rows: Rows): ColumnRow[] => rows.column.filter((r) => !r.pier && r.name === rows.column.find((x) => !x.pier)!.name).sort((a, b) => a.demand.plan!.z - b.demand.plan!.z);
const numbers = (text = '') => [...text.matchAll(/-?\d+(?:,\d+)?/g)].map((m) => Number(m[0].replace(',', '.')));
const step = (r: ColumnRow, label: string) => r.steps.flatMap((g) => g.steps ?? []).find((s) => s.label === label)!;

beforeAll(async () => {
  await wasmSolver.initSolver();
  solveShakenFrame({ storeys: STOREYS, axes: [0, WALL.from, WALL.to, 16], wall: 1, thickness: 0.25, column: { b: 0.5, h: 0.5 }, beam: { b: 0.3, h: 0.6 }, dead: 2400, base: BASE });
  setSheetCode('cirsoc201-2025');
});

describe('frames that walls hold', () => {
  it.each([{ r: 5 }, { edition: '2005' }, { ductility: 'limited' }] as Array<Partial<Settings103>>)('are proposed whole with bars that pass every check: %o', (patch) => {
    const rows = rowsWith(patch);
    expect([rows.wall.length, rows.column.length, rows.beam.length > 0]).toEqual([2 * STOREYS, 8 * STOREYS, true]);
    expect(failing(rows)).toEqual([]);
  });

  it('shear over the columns at their ends too', () => {
    const rows = rowsWith({}), foot = rows.wall.find((w) => w.level === 'N0')!, c = foot.seismic!.capacity!, most = foot.verifications.find((x) => x.label === 'rcSheets.inpres.v.wallMost')!;
    expect(c.lw).toBeCloseTo(WALL.to - WALL.from + 0.5, 6);
    expect(numbers(most.capacity).at(-1)! / ((c.phi / 7 + 0.15) * Math.sqrt(30) * 0.8 * 0.25 * c.lw * 1000)).toBeCloseTo(1, 4);
    expect(failing(rows)).toEqual([]);
  });

  it('raise the shear of the walls by their own part of the base shear', () => {
    const quake = modelStore.model.loadCases.filter((c) => c.type === 'E').at(-1)!.id;
    let wall = 0, all = 0;
    for (const r of resultsStore.perCase3D.get(quake)!.reactions) {
      const x = modelStore.nodes.get(r.nodeId)!.x;
      all += r.fx;
      if (x > WALL.from - 0.1 && x < WALL.to + 0.1) wall += r.fx;
    }
    expect(Math.abs(all)).toBeCloseTo(BASE, 3);
    for (const w of rowsWith({ r: 5 }).wall) expect(w.seismic!.capacity!.omega).toBeCloseTo(1 + (0.9 + STOREYS / 10 - 1) * (wall / all), 2);
  });
});

describe('the columns at the ends of a wall', () => {
  it('are held as its edge, closer where it hinges', () => {
    const rows = rowsWith({ r: 5 }), edges = rows.column.filter((r) => r.pier);
    expect(edges).toHaveLength(4 * STOREYS);
    for (const r of edges) {
      const a = r.adopted, thin = Math.min(a.corner, ...(a.nx ? [a.dx] : []), ...(a.ny ? [a.dy] : [])), hinges = r.demand.plan!.z < 4;
      expect(a.tieSpacing, `${r.name} ${r.level}`).toBeLessThanOrEqual(((hinges ? 6 : 12) * thin) / 1000 + 1e-9);
      const held = r.verifications.find((x) => x.label === 'rcSheets.inpres.v.wallHeld')!;
      expect(held.ok).toBe(true);
      expect(barArea(a.tieDia)).toBeGreaterThanOrEqual((barArea(thin) * 420 * a.tieSpacing) / (96 * 420 * 0.001 * 100) / 10 - 1e-9);
    }
  });
});

describe('the other columns to chapter 4', () => {
  it('follow the ramp of ω, the axial reduction and each storey its shear factor', () => {
    const cols = free(rowsWith({}));
    expect(cols).toHaveLength(STOREYS);
    cols.forEach((r, i) => {
      const ramp = (z: number) => (z <= 0 || z >= HEIGHT ? 1 : Math.min(1.2, 1 + (0.2 * z) / (0.3 * HEIGHT)));
      expect(numbers(step(r, 'rcSheets.inpres.s.omega').value!).slice(0, 2)).toEqual([ramp(3 * i), ramp(3 * i + 3)].map((x) => Math.round(x * 100) / 100));
      const axial = step(r, 'rcSheets.inpres.s.axialForce'), rv = numbers(axial.formula!.split('Rv =')[1]!)[0]!;
      expect(rv).toBeCloseTo(1 - (STOREYS - 1 - i) / 67, 2);
      const q = r.demand.inpres!.x, phi = numbers(step(r, 'rcSheets.inpres.s.beamFactor').value!), vu = numbers(r.verifications.find((x) => x.label === 'rcSheets.v.seisColVe')!.demand)[0]!;
      if (i === 0) {
        const moc = numbers(step(r, 'rcSheets.inpres.s.columnOverstrength').value!)[0]!;
        const foot = vu * (3 - 0.6 + 0.5 * 0.6) - 1.3 * phi[1]! * Math.abs(q.top[0]!);
        expect(foot).toBeLessThanOrEqual(moc * 1.001);
        expect(foot).toBeGreaterThan(0.8 * moc);
      } else expect(vu / ((i === STOREYS - 1 ? 2 : 1.3) * Math.max(...phi.slice(0, 2)) * q.v[0]! + q.gravity.v)).toBeCloseTo(1, 2);
    });
  });

  it('go back to chapter 2 with limited ductility', () => {
    for (const r of free(rowsWith({ ductility: 'limited' }))) expect(r.steps.flatMap((g) => g.steps ?? []).some((s) => /\(4\.2/.test(s.formula ?? ''))).toBe(false);
  });
});
