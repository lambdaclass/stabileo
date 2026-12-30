/** Every table that leaves the app says the same quantities in any units: its figures against the published worth of the unit in their own heading. */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { modelStore, resultsStore, uiStore } from '..';
import { projectSetup } from '../project-setup.svelte';
import { saidPlainly } from '../display-units.svelte';
import { exportResultsCSV } from '../file';
import { physicalForceRows, physicalForcesCsv } from '../design-exchange';
import { initSolver } from '../../engine/wasm-solver';
import { buildForcesReport } from '../../engine/forces-report';
import { RC_FORCES_DEFAULT } from '../../flow/rc-forces-report';
import { specificationRows } from '../../pro/specification-list';
import { cellNumber, OTHER_CHOICES, resolution, worth } from '../../utils/__tests__/reference-units';

const PLAIN = new Set(['rad', 'x/L', '%', '-']);
const unitIn = (h: unknown) => /[[(]([^()[\]]+)[\])]$/.exec(String(h))?.[1];
const one = (h: unknown) => { const u = unitIn(h); return !u || PLAIN.has(u) ? 1 : worth(u); };

beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  uiStore.analysisMode = 'pro'; modelStore.clear(); resultsStore.clear(); projectSetup.setUnits({ system: 'SI' });
  const n = [[0, 0, 0], [0, 0, 3.2], [6.096, 1.5, 3.2], [6.096, 1.5, 0]].map(([x, y, z]) => modelStore.addNode(x!, y!, z!));
  modelStore.addElement(n[0]!, n[1]!); modelStore.addElement(n[1]!, n[2]!); modelStore.addElement(n[2]!, n[3]!);
  modelStore.addSupport(n[0]!, 'fixed3d'); modelStore.addSupport(n[3]!, 'fixed3d');
  modelStore.addNodalLoad3D(n[1]!, 4, 1.25, -20, 0.5, 0, 2, 1);
  modelStore.addDistributedLoad3D(2, 0, 0, -2.4516625, -7.5);
});
afterEach(() => { projectSetup.setUnits({ system: 'SI' }); modelStore.clear(); resultsStore.clear(); });

/** Two tables cell by cell: the text the same, the figures the same quantity by their own headings. Returns how many figures it compared. */
function same(own: readonly unknown[][], si: readonly unknown[][], at: string, digits: 'written' | 'full'): number {
  let compared = 0, head: readonly unknown[] = [], siHead: readonly unknown[] = [];
  expect(own.length, at).toBe(si.length);
  si.forEach((row, r) => {
    const mine = own[r]!;
    if (row.some((h) => unitIn(h) && cellNumber(h) === null)) { head = mine; siHead = row; row.forEach((h, i) => expect(String(mine[i]).replace(/\s*[[(][^()[\]]+[\])]$/, ''), at).toBe(String(h).replace(/\s*[[(][^()[\]]+[\])]$/, ''))); return; }
    row.forEach((cell, i) => {
      const want = cellNumber(cell), got = cellNumber(mine[i]);
      if (want === null || got === null) { expect(mine[i], `${at} row ${r}`).toEqual(cell); return; }
      const [a, b] = [got * one(head[i]), want * one(siHead[i])], slack = digits === 'full' ? 0 : resolution(mine[i]) * one(head[i]) + resolution(cell) * one(siHead[i]);
      expect(Math.abs(a - b), `${at} row ${r} «${head[i]}»: ${mine[i]} for ${cell} «${siHead[i]}»`).toBeLessThanOrEqual(slack + 1e-9 * Math.abs(b) + 1e-15);
      compared++;
    });
  });
  return compared;
}

function solve3D(): void {
  const r = modelStore.solveCombinations3D(false, false, true), single = modelStore.solve3D(false, false, true);
  if (!r || typeof r === 'string' || !single || typeof single === 'string') throw new Error(`${String(r)} ${String(single)}`);
  resultsStore.setResults3D(single);
  resultsStore.setCombinationResults3D(r.perCase, r.perCombo, r.envelope);
}

describe('the results file for a spreadsheet', () => {
  const tables = () => exportResultsCSV().split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split(','));

  it('in space', () => {
    solve3D();
    const si = tables();
    let compared = 0;
    for (const c of OTHER_CHOICES) { projectSetup.setUnits(c); compared += same(tables(), si, `csv in ${uiStore.unitSystem}`, 'full'); }
    expect(compared).toBeGreaterThan(OTHER_CHOICES.length * 60);
  });

  it('in the plane', () => {
    modelStore.clear(); uiStore.analysisMode = '2d';
    const a = modelStore.addNode(0, 0), b = modelStore.addNode(4.5, 0), e = modelStore.addElement(a, b);
    modelStore.addSupport(a, 'fixed'); modelStore.addDistributedLoad(e, -12, -7.25); modelStore.addNodalLoad(b, 3, -8, 2.5);
    const r = modelStore.solve(false);
    if (!r || typeof r === 'string') throw new Error(String(r));
    resultsStore.setResults(r);
    const si = tables();
    let compared = 0;
    for (const c of OTHER_CHOICES) { projectSetup.setUnits(c); compared += same(tables(), si, `csv in ${uiStore.unitSystem}`, 'full'); }
    expect(compared).toBeGreaterThan(OTHER_CHOICES.length * 15);
  });
});

describe('the forces report', () => {
  it('has every table, stations included, in the units its headings name', () => {
    solve3D();
    const sheets = () => buildForcesReport(RC_FORCES_DEFAULT, {
      results: resultsStore.results3D!, perCombo: resultsStore.perCombo3D, comboNames: new Map(modelStore.model.combinations.map((c) => [c.id, c.name])),
      elementNodes: new Map([...modelStore.elements.values()].map((e) => [e.id, [e.nodeI, e.nodeJ]])),
    }, (k) => k, uiStore.unitSystem).sheets;
    const si = sheets();
    expect(si).toHaveLength(5);
    let compared = 0;
    for (const c of OTHER_CHOICES) {
      projectSetup.setUnits(c);
      const own = sheets();
      si.forEach((s, i) => { compared += same(own[i]!.aoa, s.aoa, `${s.section} in ${uiStore.unitSystem}`, 'full'); });
    }
    expect(compared).toBeGreaterThan(OTHER_CHOICES.length * 500);
  });
});

describe('the forces of each physical member', () => {
  it('are in the units their headings name, in the table and in its text file', () => {
    solve3D();
    const csv = () => physicalForcesCsv().trim().split(/\r?\n/).map((l) => l.split(',')), si = physicalForceRows(), siCsv = csv();
    let compared = 0;
    for (const c of OTHER_CHOICES) {
      projectSetup.setUnits(c);
      compared += same(physicalForceRows(), si, `physical members in ${uiStore.unitSystem}`, 'full') + same(csv(), siCsv, `their csv in ${uiStore.unitSystem}`, 'full');
    }
    expect(compared).toBeGreaterThan(OTHER_CHOICES.length * 100);
    projectSetup.setUnits({ system: 'SI', force: 'kgf' });
    expect(physicalForceRows()[0]).toEqual(expect.arrayContaining(['N i (kgf)', 'Mz j (kgf·m)']));
  });
});

describe('the list of specifications', () => {
  it('says a pretension, a buckling length and an offset in the units shown, and groups them as in SI', () => {
    modelStore.updateElement(1, { behaviour: 'cable', cablePretension: 9.80665 } as never);
    modelStore.updateElement(2, { behaviour: 'cable', cablePretension: 9.81 } as never);
    modelStore.updateElement(3, { unbracedLength: 3.048 } as never);
    const rows = () => specificationRows(modelStore.model, (k) => k, saidPlainly).map((r) => [r.what, r.value, r.ids.join()]);
    const si = rows();
    expect(si.filter(([w]) => w === 'spec.axial.cablePretension')).toHaveLength(2);
    for (const c of OTHER_CHOICES) {
      projectSetup.setUnits(c);
      const own = rows();
      expect(own.map(([w, , ids]) => [w, ids]), uiStore.unitSystem).toEqual(si.map(([w, , ids]) => [w, ids]));
      const read = (v: string) => { const m = /^(?:Lb )?(-?[\d.e+-]+) (\S+)$/.exec(v); return m ? Number(m[1]) * worth(m[2]!) : null; };
      own.forEach(([w, v], i) => { const got = read(v!), want = read(si[i]![1]!); if (want !== null) expect(Math.abs(got! / want - 1), `${w} «${v}»`).toBeLessThan(1e-5); });
    }
    projectSetup.setUnits({ system: 'Imperial' });
    expect(rows().find(([w]) => w === 'spec.members.designLengths')![1]).toBe('Lb 10 ft');
  });
});
