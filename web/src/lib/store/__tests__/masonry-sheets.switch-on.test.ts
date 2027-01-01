/** The masonry sheets on the gallery's two masonry buildings: what the walls take is what the building stands on, and what is proposed verifies. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, uiStore, resultsStore } from '..';
import { syncDefinedLoadsForAnalysis } from '../defined-loads';
import { publishCombinations3D } from '../active-results';
import { physicalGroups, recognizePhysicalElements } from '../physical';
import { isMasonry } from '../masonry-walls';
import { ensurePhysicalModel } from '../plates-from-shells';
import { galleryExample } from '../../data/__tests__/gallery-examples';
import { adoptMasonry, masonryCode, masonrySettings, patchMasonrySheet, readMasonry, type MasonryReading } from '../masonry-sheets.svelte';
import { defaultMasonryChoice, setMasonryChoice } from '../masonry-infill';
import { baseForces } from '../../masonry-sheets/walls';
import { masonrySheet } from '../../masonry-sheets/design';
import { MASONRY_SHEET_CODES } from '../../masonry-sheets/types';
import { memberAxes } from '../rc-sheets-piers';
import { particularElements } from '../particular-elements';
import { memoElementState } from '../../report/memoria/types';

beforeAll(async () => { await wasmSolver.initSolver(); });
afterAll(() => { uiStore.analysisMode = '3d'; });

async function open(id: string, prepared: boolean) {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  await galleryExample(id).load();
  syncDefinedLoadsForAnalysis(); recognizePhysicalElements();
  if (prepared) ensurePhysicalModel();
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
}
const read = (): MasonryReading => { const r = readMasonry(); if (r.kind !== 'read') throw new Error(r.kind); return r; };
const casesOf = (type: string) => modelStore.model.loadCases.filter((c) => c.type === type).map((c) => c.id);
function reactions(caseId: number) {
  const r = resultsStore.perCase3D.get(caseId)!.reactions;
  return { x: r.reduce((s, a) => s + a.fx, 0), y: r.reduce((s, a) => s + a.fy, 0), z: r.reduce((s, a) => s + a.fz, 0) };
}
function firstStorey(r: MasonryReading, caseId: number) {
  const result = resultsStore.perCase3D.get(caseId)!;
  return r.readings.filter((x) => x.wall.storey === 1).map((x) => ({ wall: x.wall, f: baseForces(x, `k${caseId}`, result, memberAxes)! }));
}

for (const prepared of [false, true]) for (const [id, storeys, count] of [['pro-confined-masonry-house', 1, 5], ['pro-bearing-masonry', 3, 18]] as const) describe(`${id}, ${prepared ? 'its plates cut where the walls meet, as the app leaves them' : 'as declared'}`, () => {
  beforeAll(async () => { await open(id, prepared); }, 120_000);

  it('reads every wall in its storey, standing on the one below', () => {
    if (id === 'pro-confined-masonry-house') expect(physicalGroups().filter(isMasonry)).toHaveLength(prepared ? 7 : 5);
    const r = read();
    expect(r.unread).toEqual([]);
    expect(r.storeys).toBe(storeys);
    expect(r.readings).toHaveLength(count);
    for (const { wall } of r.readings) expect(!!wall.below, wall.name).toBe(wall.storey > 1);
  });

  it('the walls\' weight at the base is the building\'s, and their shear most of the earthquake\'s', () => {
    const r = read(), dead = casesOf('D')[0]!;
    const n = firstStorey(r, dead).reduce((s, w) => s + w.f.n, 0), total = reactions(dead).z;
    expect(n / total).toBeGreaterThan(0.93);
    expect(n / total).toBeLessThan(1.05);
    const quakes = casesOf('E');
    expect(quakes.length).toBeGreaterThan(1);
    for (const c of quakes) {
      const base = reactions(c), dir = Math.abs(base.x) > Math.abs(base.y) ? 'x' : 'y';
      const v = firstStorey(r, c).filter((w) => w.wall.direction === dir).reduce((s, w) => s + w.f.v, 0);
      if (process.env.SHOW) console.log(id, dir, n / total, Math.abs(v / base[dir]));
      expect(Math.abs(v / base[dir]), dir).toBeGreaterThan(0.75);
      expect(Math.abs(v / base[dir]), dir).toBeLessThan(1.15);
    }
  });

  for (const code of ['inpres-cirsoc-103-iii', 'e070', 'ec6', 'tms402'] as const) for (const kind of MASONRY_SHEET_CODES[code].kinds.filter((k) => k !== 'joints')) it(`${code}, ${kind}: what is proposed fails only where no bar or tie could help`, () => {
    patchMasonrySheet({ code, kind, ...(code === 'e070' ? { peUnit: kind === 'reinforced' ? 'blockP74' : 'kingKongIndustrial' } : { unit: kind === 'reinforced' ? 'hollowConcrete' : 'solidBrick' }) });
    const { sheet } = read();
    expect(sheet.designs).toHaveLength(count);
    const failing = sheet.designs.flatMap((d) => d.rows.filter((x) => x.status === 'fail').map((x) => `${x.titleKey!.replace(/^check\./, '')}`));
    const ofTheMasonry = /slenderness|axialStress|maxSteel|thickness|length|axial|cracking|panel|columnSpacing|midBeam|masonry\.shear$|shearStress|edges|outOfPlane|out[A-Z]/;
    expect(failing.filter((k) => !ofTheMasonry.test(k))).toEqual([]);
    for (const d of sheet.designs) for (const row of d.rows) expect(Number.isNaN(row.ratio ?? 0), `${d.wall.name} ${row.titleKey}`).toBe(false);
    if (process.env.SHOW) console.log(code, kind, JSON.stringify(sheet.designs.map((d) => [d.wall.name, +d.wall.L.toFixed(2), d.wall.columns.length, d.status, d.ratio, d.governing?.titleKey, d.column, d.beam?.bars, d.beam?.barDia, d.horizontal, d.vertical])), JSON.stringify(sheet.storeys.map((s) => [s.storey, s.direction, s.rows.map((x) => [x.demand, x.capacity])])));
  });

  it('E.070 asks for the earthquake when no case of it was solved', () => {
    patchMasonrySheet({ code: 'e070' });
    const quakes = modelStore.model.loadCases.filter((c) => c.type === 'E');
    for (const c of quakes) c.type = 'W';
    expect(readMasonry().kind).toBe('noQuake');
    expect(readMasonry({ ...masonrySettings(), code: 'inpres-cirsoc-103-iii' }).kind).toBe('read');
    const walls = particularElements((k) => k, String).filter((e) => e.family === 'masonry');
    expect(walls.length).toBeGreaterThan(0);
    for (const w of walls) { expect(w.rows).toEqual([]); expect(w.heldBy).toEqual(['masonrySheet.noQuake']); expect(memoElementState(w)).toBe('open'); }
    for (const c of quakes) c.type = 'E';
    expect(readMasonry().kind).toBe('read');
  });

  it('the shear of a storey adds up whichever way each wall was drawn', () => {
    const r = read(), settings = { ...masonrySettings(), code: 'e070' as const };
    const force = (v: number) => ({ n: 100, v, m: 50, across: 0, columns: [] as number[] });
    const pair = r.readings.map((x) => x.wall).filter((w) => w.storey === 1 && w.direction === 'x').slice(0, 2);
    expect(pair).toHaveLength(2);
    const demand = (turned: boolean) => masonrySheet({ settings, storeys: 1, area: () => 50, walls: pair.map((w, i) => {
      const back = turned && i === 1, p = w.plan, sense = (p.x2 >= p.x1 ? 1 : -1) * (back ? -1 : 1), { below: _, ...wall } = w;
      return { wall: { ...wall, columns: [], ...(back ? { plan: { x1: p.x2, y1: p.y2, x2: p.x1, y2: p.y1 } } : {}) }, loads: { dead: force(0), live: force(0), quakes: [force(80 * sense)], combos: [{ name: '', ...force(80) }] } };
    }) }).storeys.map((c) => c.rows.map((x) => x.demand));
    expect(demand(false).flat().some((d) => (d ?? 0) > 0)).toBe(true);
    expect(demand(true)).toEqual(demand(false));
  });

  it('an adopted bar is used as given, kept with the project and taken back', () => {
    patchMasonrySheet({ code: 'inpres-cirsoc-103-iii', kind: 'confined', unit: 'solidBrick' });
    const key = read().sheet.designs[0]!.wall.key;
    adoptMasonry(key, 'beam', { bars: 4, barDia: 20 });
    const d = read().sheet.designs[0]!;
    expect(d.own.beam).toBe(true);
    expect(d.beam).toMatchObject({ bars: 4, barDia: 20 });
    expect(masonrySettings().walls[key]).toEqual({ beam: { bars: 4, barDia: 20 } });
    adoptMasonry(key, 'beam', null);
    expect(read().sheet.designs[0]!.own.beam).toBe(false);
    expect(masonryCode()).toBe('inpres-cirsoc-103-iii');
  });
});

it('starts from the masonry code that goes with the project\'s earthquake', () => {
  modelStore.clear();
  const beside = (adapterId: string) => { modelStore.model.regulations = { roles: { seismic: { adapterId } } } as never; return masonryCode(); };
  expect(['e030-seismic', 'asce7-22-seismic', 'en1998-1', 'inpres103-2018'].map(beside)).toEqual(['e070', 'tms402', 'ec6', 'inpres-cirsoc-103-iii']);
});

it('a combination says whether it carries an earthquake, and the partial factors follow', async () => {
  await open('pro-confined-masonry-house', false);
  patchMasonrySheet({ code: 'ec6', kind: 'confined' });
  const quakes = modelStore.model.loadCases.filter((c) => c.type === 'E'), clauses = () => read().sheet.designs.flatMap((d) => d.rows.map((x) => x.code));
  expect(clauses()).toContain('en-1998-1');
  for (const c of quakes) c.type = 'W';
  expect(clauses()).not.toContain('en-1998-1');
  for (const c of quakes) c.type = 'E';
}, 120_000);

it('starts from what the first wall already states, until the sheets state their own', () => {
  modelStore.clear();
  setMasonryChoice('W1', { ...defaultMasonryChoice('armada', 'hollowCeramic', 'E'), zone: 4 });
  expect(masonrySettings()).toMatchObject({ kind: 'joints', unit: 'hollowCeramic', mortar: 'E', zone: 4 });
  patchMasonrySheet({ zone: 2 });
  setMasonryChoice('W1', defaultMasonryChoice('simple', 'solidBrick', 'N'));
  expect(masonrySettings()).toMatchObject({ kind: 'joints', unit: 'hollowCeramic', mortar: 'E', zone: 2 });
});
