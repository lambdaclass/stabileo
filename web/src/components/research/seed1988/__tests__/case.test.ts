import { describe, expect, it } from 'vitest';
import reference from '../../../../../../research/case-studies/seed-1988/reference-results/reference.json';
import {
  benchmark, buildingWith, column, editorModel, frame, G, geometry, layeredPeriod, layersOf, presetOf, recordedRatio, replay, replayBuilding, replaySoil, replaySweep,
  REPLAY_STOREYS, soilWith, spectralAcceleration, STOREYS, sweepWith, type Wasm,
} from '../case';

async function engine(): Promise<Wasm> {
  const solver = await import('../../../../lib/engine/wasm-solver');
  await solver.initSolver();
  return (await import('../../../../lib/wasm/dedaliano_engine.js')) as unknown as Wasm;
}

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe('Mexico City 1985, lake-bed site amplification (Seed et al. 1987/1988)', () => {
  it('builds the native test’s soil column: guided nodes, a fixed base, springs G / h and the whole mass at the free nodes', () => {
    const c = column([[38, 75]]);
    expect(Object.keys(c.input.nodes)).toHaveLength(39);
    expect(Object.values(c.input.supports).filter((s) => s.type === 'guidedX')).toHaveLength(38);
    expect(c.input.supports[39].type).toBe('fixed');
    expect(c.masses.reduce((a, b) => a + b, 0)).toBeCloseTo(benchmark.soil.density * 38 - benchmark.soil.density / 2, 12);
    const e = c.input.materials[1].e * 1000;
    const k = (12 * e * c.input.sections[1].iz) / 1;
    expect(k).toBeCloseTo(benchmark.soil.density * 75 * 75, 9);
    const layered = column(layersOf('sct'));
    expect(Object.keys(layered.input.elements)).toHaveLength(38);
  });

  it('builds the native test’s frames: three bays, gravity-sized columns, the floors’ mass at the joints', () => {
    const f = frame(12, false);
    expect(Object.keys(f.input.nodes)).toHaveLength(13 * 4);
    expect(Object.keys(f.input.elements)).toHaveLength(12 * 7);
    expect(f.mass).toBeCloseTo(reference.frames.find((r) => r.storeys === 12 && !r.cracked)!.mass, 9);
    const cracked = frame(12, true);
    const column1 = (fr: typeof f) => fr.input.sections[fr.input.elements[1].sectionId].iz;
    expect(column1(cracked) / column1(f)).toBeCloseTo(benchmark.frame.cracked.column, 12);
  });

  it('solves in the browser engine the columns, frames and spectra the native test solved', async () => {
    const w = await engine();
    for (const site of ['sct', 'caf', 'cao'] as const) {
      const s = benchmark.soil.sites[site];
      const live = soilWith(w, s.depth, s.vs);
      const native = replaySoil(site);
      live.periods.forEach((t, k) => expect(rel(t, native.periods[k])).toBeLessThan(1e-6));
      expect(live.amplification).toHaveLength(native.amplification.length);
      live.amplification.forEach(([t, a], k) => {
        expect(t).toBeCloseTo(native.amplification[k][0], 6);
        expect(Math.abs(a - native.amplification[k][1])).toBeLessThan(6e-5 + 1e-6 * a);
      });
      expect(rel(layeredPeriod(w, site), replay.columns[site].layeredPeriod)).toBeLessThan(1e-6);
    }
    for (const n of [3, 12, 25]) {
      const b = buildingWith(w, n, false, 'sct');
      const native = replayBuilding(n);
      expect(Math.abs(b.baseShear - native.baseShear)).toBeLessThan(0.006);
      b.periods.forEach((t, k) => expect(rel(t, native.periods[k])).toBeLessThan(1e-5));
      const top = Math.max(...native.ux.map(Math.abs));
      b.ux.forEach((u, k) => expect(Math.abs(u - native.ux[k])).toBeLessThan(6e-6 + 1e-6 * top));
    }
    const row = reference.frames.find((r) => r.storeys === 16 && r.cracked)!;
    const cracked = buildingWith(w, 16, true, 'cao');
    expect(rel(cracked.periods[0], row.periods[0])).toBeLessThan(1e-8);
    expect(rel(cracked.baseShear, row.cao.baseShear)).toBeLessThan(1e-7);
  }, 120_000);

  it('sweeps every frame height on the four spectra as the native test did', async () => {
    const w = await engine();
    const rows = (await sweepWith(w, true))!;
    const native = replaySweep(true);
    expect(rows.map((r) => r.storeys)).toEqual(native.map((r) => r.storeys));
    rows.forEach((r, k) => {
      for (const s of ['unam', 'sct', 'caf', 'cao'] as const) expect(Math.abs(r[s] - native[k][s])).toBeLessThan(2e-6);
    });
    expect(await sweepWith(w, false, () => true)).toBeNull();
  }, 120_000);

  it('reads the recorded spectra as the engine does and keeps the replay consistent with the defaults', () => {
    expect(spectralAcceleration('sct', 2)).toBeCloseTo(benchmark.spectra.sct.find(([t]) => t === 2)![1], 12);
    expect(spectralAcceleration('unam', 0.01)).toBe(benchmark.spectra.unam[0][1]);
    expect(spectralAcceleration('cao', 9)).toBe(benchmark.spectra.cao[benchmark.spectra.cao.length - 1][1]);
    expect(Math.max(...recordedRatio('sct').map(([, r]) => r))).toBeGreaterThan(7);
    expect(REPLAY_STOREYS[0]).toBe(STOREYS[0]);
    expect(REPLAY_STOREYS[REPLAY_STOREYS.length - 1]).toBe(benchmark.defaults.storeys);
    expect(presetOf(38, 75)).toBe('sct');
    expect(presetOf(38, 76)).toBeNull();
    const b = replayBuilding(12);
    expect(b.baseShear / (b.mass * G)).toBeCloseTo(replaySweep(false).find((r) => r.storeys === 12)!.sct, 5);
  });

  it('draws the frame over the soil column and the two ground lines', () => {
    const b = replayBuilding(12);
    const g = geometry(b, replaySoil('sct'), 10, 4);
    expect(g.xy.length / 2).toBe(52 + 39 + 4);
    expect(g.cells.length / 2).toBe(84 + 38 + 2);
    expect(g.values).toHaveLength(84 + 38 + 2);
    expect(g.displacement).toHaveLength(g.xy.length);
    expect(Math.max(...g.cells)).toBeLessThan(g.xy.length / 2);
    const hill = geometry(b, null, 10, 0);
    expect(hill.xy.length / 2).toBe(52);
  });

  it('exports the frame to Basic 2D with horizontal point masses and the floors’ weight in one case', () => {
    const m = editorModel(12, true, { model: 'm', load: 'Weight', material: 'Concrete', column: 'Column', beam: 'Beam' });
    expect(m.m).toBe('2d');
    expect(m.sw.analyses).toEqual([]);
    expect(m.e).toHaveLength(84);
    expect(m.l).toHaveLength(48);
    expect(m.ms.points).toHaveLength(48);
    expect(m.ms.points.every((p) => p.horizontalOnly)).toBe(true);
    const total = m.ms.points.reduce((s, p) => s + p.m, 0);
    expect(total).toBeCloseTo(frame(12, true).mass, 9);
    expect(m.l.reduce((s, l) => s - l.data.fy, 0)).toBeCloseTo(total * G, 6);
    expect(m.sc.map((s) => s[1])).toContain('Beam 35×70');
  });
});
