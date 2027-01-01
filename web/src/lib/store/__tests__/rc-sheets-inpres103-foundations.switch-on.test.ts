/** The foundations of a shaken building and of a wall, solved, to CIRSOC 201 with INPRES-CIRSOC 103 Parte II (chapter 6). */
import { beforeAll, describe, expect, it } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { modelStore, resultsStore } from '..';
import { axesStore } from '../../axes/axes.svelte';
import type { AxesChoice } from '../../axes/frame';
import { DEFAULT_103, elasticR, type Settings103 } from '../../codes/inpres103/basis';
import type { FootingRow } from '../../rc-sheets/footing-types';
import { footingScheduleRows } from '../../rc-sheets/plans/footing-detail';
import { pileDetail } from '../../rc-sheets/pile-cap-detail';
import { rulesFor } from '../../rc-sheets/codes';
import { designData, patchDesignData } from '../design-data';
import { setSeismicBasis } from '../inpres103-settings';
import { patchSeismic } from '../seismic-design.svelte';
import { setFoundationSystem } from '../rc-sheets-footings';
import { buildSheetRows, setSheetCode } from '../rc-sheets.svelte';
import { solveShaken, solveShakenWall } from './rc-shaken-building';

const CODE = 'cirsoc201-2025';
const TURNED: AxesChoice = { up: '+Y', right: '+Z', hand: 'right' };
const seismic = () => patchDesignData({ designOptions: { ...(designData().designOptions ?? {}), seismic: true } as never });
function rowsWith(patch: Partial<Settings103>) {
  seismic();
  patchSeismic({ inpres103: { ...DEFAULT_103, ...patch } });
  return buildSheetRows();
}
function chapter18() {
  seismic();
  setSeismicBasis('aci');
  return buildSheetRows();
}
const failing = (r: FootingRow) => r.verifications.filter((v) => !v.ok).map((v) => v.label);
const quakes = () => modelStore.model.loadCases.filter((c) => c.type === 'E' && resultsStore.perCase3D.get(c.id)?.reactions.some((r) => Math.abs(r.fx) + Math.abs(r.fy) > 1e-6)).map((c) => c.id);
const byName = (rows: FootingRow[]) => new Map(rows.map((r) => [r.name, r]));

describe('the footings of a building', () => {
  beforeAll(async () => {
    await wasmSolver.initSolver();
    await solveShaken('3d-building', 300);
    setSheetCode(CODE);
    setFoundationSystem('footings');
  }, 120000);

  it('take each earthquake to the strength of the column over them, and leave the gravity alone', () => {
    const plain = byName(chapter18().footing), own = byName(rowsWith({}).footing);
    expect([...own.keys()]).toEqual([...plain.keys()]);
    for (const [name, r] of own) {
      const { demand: was } = plain.get(name)!;
      expect(was.inpres).toBeUndefined();
      r.demand.combos.forEach((k, i) => {
        const p = was.combos[i]!, f = modelStore.combinations.find((c) => c.name === k.combo)!.factors.find((x) => quakes().includes(x.caseId) && x.factor);
        expect(k.quake).toBeUndefined();
        if (!f) { expect(k).toEqual(p); return; }
        const react = resultsStore.perCase3D.get(f.caseId)!.reactions.find((q) => q.nodeId === r.demand.nodeId)!, along = Math.abs(react.fx) > Math.abs(react.fy);
        const phi = 1 + Math.abs((along ? k.Vx - p.Vx : k.Vy - p.Vy) / (f.factor * (along ? react.fx : react.fy)));
        expect(phi, `${name} ${k.combo}`).toBeGreaterThan(1.4 / 0.9 - 1e-6);
        expect(phi, `${name} ${k.combo}`).toBeLessThanOrEqual(r.demand.inpres!.phi + 1e-6);
        const turned = along ? 'My' : 'Mx', grown = Math.abs((k[turned] - p[turned]) / (f.factor * (along ? react.my : react.mx)));
        expect(1 + grown, `${name} ${k.combo}`).toBeCloseTo(phi, 6);
      });
    }
  }, 120000);

  it('take the same strength whichever axes name the combinations', () => {
    const own = rowsWith({}).footing, quake = modelStore.model.loadCases.filter((c) => c.type === 'E'), names = quake.map((c) => c.name);
    quake.forEach((c, i) => { c.name = `Sismo ${i % 2 ? 'Y' : 'X'}${i > 1 ? ` ${i}` : ''}`; modelStore.markLoadCaseAxisNamed(c.id); });
    const combos = modelStore.model.combinations.filter((c) => c.factors.some((f) => f.factor && quake.some((q) => q.id === f.caseId)));
    const kept = combos.map((c) => ({ name: c.name, origin: c.origin }));
    combos.forEach((c, i) => { c.name = `${i + 1}: 1.0 D + ${quake.find((q) => c.factors.some((f) => f.caseId === q.id && f.factor))!.name}`; c.origin = { purpose: 'strength' } as never; });
    axesStore.choice = TURNED;
    try {
      const turned = rowsWith({}).footing;
      expect(turned.flatMap((r) => r.demand.combos.map((k) => k.combo))).not.toEqual(own.flatMap((r) => r.demand.combos.map((k) => k.combo)));
      turned.forEach((r, i) => {
        expect(r.demand.inpres!.phi).toBeGreaterThan(1);
        expect(r.demand.inpres).toEqual(own[i]!.demand.inpres);
        expect(r.demand.combos.map(({ combo: _, ...k }) => k)).toEqual(own[i]!.demand.combos.map(({ combo: _, ...k }) => k));
      });
    } finally {
      axesStore.reset();
      quake.forEach((c, i) => { c.name = names[i]!; });
      combos.forEach((c, i) => { c.name = kept[i]!.name; c.origin = kept[i]!.origin; });
    }
  }, 120000);

  it.each([{ edition: '2021', r: 6 }, { edition: '2005', r: 6 }] as Array<Partial<Settings103>>)('go no further than an elastic response: %o', (patch) => {
    const most = elasticR({ ...DEFAULT_103, ...patch })!, rows = rowsWith(patch).footing;
    for (const r of rows) {
      expect(r.demand.inpres).toMatchObject({ phi: most, capped: true });
      expect(r.steps.some((g) => g.title === 'rcSheets.g.seismic103')).toBe(true);
    }
  }, 60000);

  it('verify where the ground holds them down, and say so where the earthquake lifts a corner', () => {
    for (const r of rowsWith({ r: 6 }).footing) {
      const lifted = Math.min(...r.demand.combos.map((k) => k.N)) < 0;
      expect(failing(r), r.name).toEqual(lifted ? ['rcSheets.v.footNoCompression'] : []);
    }
  }, 60000);

  it('repeat the same rows when nothing changed', () => {
    const told = () => JSON.stringify(rowsWith({ r: 6 }).footing.map((r) => [r.name, r.B, r.L, r.h, r.verifications]));
    expect(told()).toBe(told());
  }, 60000);

  it('hold their piles as columns from the head down, and the drawings and the schedule count the hoops', () => {
    setFoundationSystem('piles');
    const rows = rowsWith({ r: 6 }).footing;
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      const { hoop } = r.adopted.piles!, zs = pileDetail(r, rulesFor(CODE).bends)!.hoop.zs;
      expect(failing(r).filter((x) => x.startsWith('rcSheets.inpres.')), r.name).toEqual([]);
      expect(hoop.zones!.map((z) => z.spacing <= hoop.spacing)).toEqual([true, true]);
      expect(zs.length).toBeGreaterThan(r.adopted.piles!.length / hoop.spacing);
      expect(footingScheduleRows(r, CODE).filter((x) => x.kind === 'pileHoop').reduce((n, x) => n + x.total, 0)).toBe(zs.length * r.adopted.piles!.at.length);
    }
    for (const r of chapter18().footing) expect(r.adopted.piles!.hoop.zones).toBeUndefined();
  }, 120000);
});

describe('the footing of a wall', () => {
  it('takes what its foot resists at the overstrength of its bars', async () => {
    await wasmSolver.initSolver();
    solveShakenWall({ storeys: 6, piers: [4], thickness: 0.25, dead: 500, base: 500 });
    setSheetCode(CODE);
    setFoundationSystem('auto');
    const plain = chapter18().footing[0]!.demand.combos, rows = rowsWith({}), foot = rows.footing[0]!, phi = rows.wall.find((w) => w.level === 'N0')!.seismic!.capacity!.phi;
    expect(foot.demand.inpres!.phi).toBeCloseTo(phi, 9);
    const moment = (k: { Mx: number; My: number }) => Math.hypot(k.Mx, k.My), quake = foot.demand.combos.findIndex((k) => k.combo === '0.9D+E');
    expect(moment(foot.demand.combos[quake]!) / moment(plain[quake]!)).toBeCloseTo(phi, 2);
    expect(foot.demand.combos[quake]!.N).toBeCloseTo(plain[quake]!.N, 3);
    expect(foot.status).toBe('ok');
  }, 120000);
});
