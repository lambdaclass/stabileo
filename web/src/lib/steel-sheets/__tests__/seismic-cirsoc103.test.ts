/** The seismic frame of INPRES-CIRSOC 103 Parte IV on the CIRSOC 301 sheet: moment and braced frames solved with D and E. */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { PROFILE_FAMILIES, profileToSectionFull, type ProfileFamily } from '../../data/steel-profiles';
import { publishCombinations3D } from '../../store/active-results';
import { patchDesignData } from '../../store/design-data';
import { setMemberLateral } from '../../store/lateral-system';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { te } from '../../i18n/engine-text';
import { checkerFor, trialOn } from '../checkers';
import type { SteelSeismicSystem } from '../../model/steel-seismic';

const profile = (f: ProfileFamily, name: string) => PROFILE_FAMILIES[f].find((p) => p.name === name)!;
const section = (f: ProfileFamily, name: string) => { const p = profile(f, name); return modelStore.addSection({ name, profileFamily: f, ...profileToSectionFull(p) } as never); };

interface Frame { columns: number[]; beams: number[]; braces: number[] }

/** One 6 m bay of two 3.5 m storeys, held out of its plane at every joint. */
function frame(o: { column?: string; braces?: 'x' | 'v' | 'k'; pinnedBeams?: boolean } = {}): Frame {
  modelStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  historyStore.clear();
  const steel = modelStore.addMaterial({ name: 'F-24', e: 200000, nu: 0.3, rho: 0, fy: 235, fu: 360 } as never);
  const col = section('HEB', o.column ?? 'HEB 240'), bm = section('IPE', 'IPE 300'), br = section('HEB', 'HEB 120');
  const N = [0, 3.5, 7].map((z) => [0, 6].map((x) => modelStore.addNode(x, 0, z)));
  const add = (a: number, b: number, s: number, type: 'frame' | 'truss' = 'frame') => { const id = modelStore.addElement(a, b, type); modelStore.updateElementSection(id, s); modelStore.updateElementMaterial(id, steel); return id; };
  const columns = [0, 1].flatMap((x) => {
    if (o.braces === 'k' && x === 0) {
      const mid = modelStore.addNode(0, 0, 1.75);
      N[0]!.push(mid);
      return [add(N[0]![0]!, mid, col), add(mid, N[1]![0]!, col), add(N[1]![0]!, N[2]![0]!, col)];
    }
    return [add(N[0]![x]!, N[1]![x]!, col), add(N[1]![x]!, N[2]![x]!, col)];
  });
  const beams: number[] = [], braces: number[] = [];
  for (const z of [1, 2]) {
    if (o.braces === 'v') {
      const mid = modelStore.addNode(3, 0, 3.5 * z);
      beams.push(add(N[z]![0]!, mid, bm), add(mid, N[z]![1]!, bm));
      braces.push(add(N[z - 1]![0]!, mid, br, 'truss'), add(N[z - 1]![1]!, mid, br, 'truss'));
    } else beams.push(add(N[z]![0]!, N[z]![1]!, bm));
    if (o.braces === 'x') braces.push(add(N[z - 1]![0]!, N[z]![1]!, br, 'truss'), add(N[z - 1]![1]!, N[z]![0]!, br, 'truss'));
  }
  if (o.braces === 'k') braces.push(add(N[0]![2]!, N[1]![1]!, br, 'truss'));
  if (o.pinnedBeams) for (const id of beams) { modelStore.toggleHinge3D(id, 'start'); modelStore.toggleHinge3D(id, 'end'); }
  for (const n of N[0]!.slice(0, 2)) modelStore.addSupport(n, 'fixed3d');
  const caseOf = (type: string) => modelStore.model.loadCases.find((c) => c.type === type)!.id;
  const [D, E] = [caseOf('D'), caseOf('E')];
  for (const id of beams) modelStore.addDistributedLoad3D(id, 0, 0, -15, -15, undefined, undefined, D);
  for (const z of [1, 2]) modelStore.addNodalLoad3D(N[z]![0]!, 15 * z, 0, 0, 0, 0, 0, E);
  modelStore.addCombination('1.2 D + E', [{ caseId: D, factor: 1.2 }, { caseId: E, factor: 1 }]);
  modelStore.addCombination('1.2 D − E', [{ caseId: D, factor: 1.2 }, { caseId: E, factor: -1 }]);
  return { columns, beams, braces };
}

function solve(seismic?: SteelSeismicSystem) {
  const r = modelStore.solve3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setResults3D(r);
  const all = modelStore.solveCombinations3D(false, false);
  if (!all || typeof all === 'string') throw new Error(String(all));
  publishCombinations3D(all as never);
  patchDesignData({ steelSheets: { code: 'cirsoc301-2018', ...(seismic ? { seismic } : {}) } });
}

const all = () => [...modelStore.elements.keys()];
const read = (id: number) => checkerFor('cirsoc301-2018').check(all()).get(id)!;
const seismic = (id: number) => read(id).rows.filter((r) => r.code === 'inpres-cirsoc-103-iv');
const kinds = (id: number) => [...new Set(seismic(id).map((r) => r.titleKey!.replace('ic103iv.check.', '')))].sort();

describe('a steel seismic frame on the Argentine sheet', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; steelSheets.clear(); });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('adds nothing until a system is declared, nor on another country’s sheet', () => {
    const f = frame();
    solve();
    expect(all().flatMap(seismic)).toEqual([]);
    patchDesignData({ steelSheets: { code: 'aisc360-22', seismic: { moment: 'special' } } });
    expect(checkerFor('aisc360-22').check(all()).get(f.beams[0]!)!.rows.some((r) => r.code === 'inpres-cirsoc-103-iv')).toBe(false);
  });

  it('asks the beams and columns of a special moment frame for their own checks', () => {
    const f = frame();
    solve({ moment: 'special' });
    expect(kinds(f.beams[0]!)).toEqual(['flange', 'lateralBracing', 'steel', 'web']);
    const lb = seismic(f.beams[0]!).find((r) => r.titleKey === 'ic103iv.check.lateralBracing')!;
    expect([lb.demand, lb.status]).toEqual([6, 'fail']);
    expect(lb.capacity!).toBeGreaterThan(2.4);
    expect(lb.capacity!).toBeLessThan(2.6);
    expect(kinds(f.columns[0]!)).toEqual(['flange', 'panelThickness', 'panelZone', 'strongColumn', 'web']);
    expect(read(f.beams[0]!).verdict).toBe('fail');
  });

  it('exempts the top joint of 9.5 and reads the lower one with both columns', () => {
    const f = frame();
    solve({ moment: 'special' });
    const row = seismic(f.columns[1]!).find((r) => r.titleKey === 'ic103iv.check.strongColumn')!;
    const text = row.derivationMessages!.map((m) => te(m)).join('\n');
    expect(row.derivationMessages!.filter((m) => m.key === 'ic103iv.columnMoment')).toHaveLength(2);
    expect(row.derivationMessages!.filter((m) => m.key === 'ic103iv.beamMoment')).toHaveLength(1);
    expect(text).not.toMatch(/\{|ic103iv/);
  });

  it('fails a column weaker than its beam and passes a stronger candidate, as the sheet then reads it', () => {
    const f = frame({ column: 'HEB 140' });
    solve({ moment: 'special' });
    const ratio = () => seismic(f.columns[0]!).find((r) => r.titleKey === 'ic103iv.check.strongColumn')!;
    expect(ratio().status).toBe('fail');
    const g = checkerFor('cirsoc301-2018').prepare(f.columns)!;
    expect(trialOn(g, profile('HEB', 'HEB 140'))!.verdict).toBe('fail');
    const better = trialOn(g, profile('HEB', 'HEB 260'))!;
    expect(better.verdict).not.toBe('fail');
    const s = section('HEB', 'HEB 260');
    for (const id of f.columns) modelStore.updateElementSection(id, s);
    solve({ moment: 'special' });
    expect(ratio().status).toMatch(/ok|nearLimit/);
  });

  it('leaves out pinned beams and members declared outside the system', () => {
    const p = frame({ pinnedBeams: true });
    solve({ moment: 'special' });
    expect([...p.beams, ...p.columns].flatMap(seismic)).toEqual([]);
    const f = frame();
    solve({ moment: 'special' });
    setMemberLateral([f.beams[1]!], 'gravity');
    expect(seismic(f.beams[1]!)).toEqual([]);
    expect(seismic(f.beams[0]!).length).toBeGreaterThan(0);
  });

  it('reads the braces and columns of a special braced frame to Tabla 9.1', () => {
    const f = frame({ braces: 'x', pinnedBeams: true });
    solve({ braced: 'special' });
    expect(kinds(f.braces[0]!)).toEqual(['flange', 'slenderness', 'steel', 'web']);
    const slender = seismic(f.braces[0]!).find((r) => r.titleKey === 'ic103iv.check.slenderness')!;
    expect(slender.demand!).toBeCloseTo((Math.hypot(6, 3.5) / 0.0306), -1);
    expect(kinds(f.columns[0]!)).toEqual(expect.arrayContaining(['flange', 'web']));
    expect(seismic(f.beams[0]!)).toEqual([]);
  });

  it('checks an ordinary braced frame under the forces with Ω0', () => {
    const f = frame({ braces: 'x', pinnedBeams: true });
    solve({ braced: 'ordinary' });
    const brace = f.braces[0]!;
    expect(read(brace).reasonKeys).toContain('ic103iv.reason.specialHeld');
    patchDesignData({ steelSheets: { code: 'cirsoc301-2018', seismic: { braced: 'ordinary' }, connections: { brace: { kind: 'welded', connected: 'all', weld: 'transverse' } } } } as never);
    const row = seismic(brace).find((r) => r.titleKey === 'ic103iv.check.special')!;
    const caseOf = (type: string) => resultsStore.perCase3D.get(modelStore.loadCases.find((c) => c.type === type)!.id)!.elementForces.find((x) => x.elementId === brace)!.nStart;
    const compression = Math.max(...[1, -1].flatMap((s) => [1.2, 0.9].map((d) => -(d * caseOf('D') + s * 2 * caseOf('E')))));
    const strength = read(brace).rows.find((r) => r.title === 'Compression')!;
    expect(row.ratio ?? NaN).toBeCloseTo(compression / strength.capacity!, 3);
  });

  it('holds the beam of a V bracing with a storey above it, and refuses K bracing', () => {
    const v = frame({ braces: 'v', pinnedBeams: false });
    solve({ braced: 'special' });
    const row = seismic(v.beams[0]!).find((r) => r.titleKey === 'ic103iv.check.beamAtBraces')!;
    expect(row.status).toBe('notVerified');
    expect(read(v.beams[0]!).reasonKeys).toContain('ic103iv.reason.beamAtBraces');
    expect(kinds(v.beams[2]!)).not.toContain('beamAtBraces');
    const k = frame({ braces: 'k' });
    solve({ braced: 'special' });
    expect(kinds(k.braces[0]!)).toContain('kBracing');
    expect(read(k.braces[0]!).verdict).toBe('fail');
  });

  it('says the seismic case is missing instead of passing a column without Ω0', () => {
    const f = frame({ braces: 'x', pinnedBeams: true });
    solve({ braced: 'special' });
    const { perCombo3D, envelope3D } = resultsStore;
    resultsStore.setCombinationResults3D(new Map(), perCombo3D, envelope3D!);
    expect(read(f.columns[0]!).reasonKeys).toContain('ic103iv.reason.noCases');
    expect(read(f.columns[0]!).verdict).not.toBe('ok');
  });

  it('stores the system with the project and drops what it does not know', async () => {
    frame();
    solve();
    await steelSheets.setTypical({ seismic: { moment: 'special', braced: 'ordinary' } });
    expect(modelStore.model.designData?.steelSheets?.seismic).toEqual({ moment: 'special', braced: 'ordinary' });
    await steelSheets.setTypical({ seismic: null });
    expect(modelStore.model.designData?.steelSheets?.seismic).toBeUndefined();
  });
});
