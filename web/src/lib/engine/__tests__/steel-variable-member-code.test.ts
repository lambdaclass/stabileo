import { beforeAll, describe, expect, it } from 'vitest';
import { modelStore, type SteelSlendernessData } from '../../store/model.svelte';
import { uiStore } from '../../store';
import { computeSteelVerifications } from '../../store/steel-check';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { modelFeatures } from '../../provenance/model-features';
import { initSolver } from '../wasm-solver';
import { runGlobalSolve } from '../live-calc';
import { steelGoverningRatio } from '../verification-service';
import type { SteelSpec } from '../codes/argentina/cirsoc301';
import type { MemberTensionConnection } from '../steel/tension-connection';

type Stated = Partial<{ kStrong: number; kWeak: number; steelLoadHeight: 'topFlange'; steelSlenderness: SteelSlendernessData; tensionConnection: MemberTensionConnection }>;

beforeAll(async () => { await initSolver(); });

/** A 4 m cantilever column, S275, IPE 300 unless `ends` says otherwise; `tapered` with one profile at both ends is the uniform member again. */
async function column(tapered: boolean, stated: Stated, { lateral = 0, axial = -80, ends = ['IPE 300', 'IPE 300'] }: { lateral?: number; axial?: number; ends?: [string, string] } = {}) {
  uiStore.analysisMode = 'pro';
  modelStore.clear();
  const section = (name: string) => {
    const p = profileByName(name)!;
    return modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p), fabrication: 'rolled' } as never);
  };
  const material = modelStore.addMaterial({ name: 'S275', e: 200000, nu: 0.3, rho: 0, fy: 275, fu: 430 } as never), at = section(ends[0]), to = section(ends[1]);
  const base = modelStore.addNode(0, 0, 0), top = modelStore.addNode(0, 0, 4), id = modelStore.addElement(base, top, 'frame');
  modelStore.updateElementMaterial(id, material);
  modelStore.updateElementSection(id, at);
  Object.assign(modelStore.elements.get(id)!, stated, tapered ? { variableSection: { sectionJ: to } } : {});
  modelStore.addSupport(base, 'fixed3d');
  const loads = modelStore.loadCases[0]!.id;
  modelStore.addNodalLoad3D(top, lateral, 0, axial, 0, 0, 0, loads);
  modelStore.model.combinations = [];
  modelStore.addCombination('1.0 D', [{ caseId: loads, factor: 1 }]);
  modelStore.model.analysis = { ...modelStore.analysis, perCombination: 'pdelta' } as never;
  expect(await runGlobalSolve()).toMatchObject({ ok: true });
}

function read(spec: SteelSpec | undefined) {
  const out = computeSteelVerifications(spec);
  if (!Array.isArray(out)) throw new Error(out.refused);
  expect(out).toHaveLength(1);
  const v = out[0]!;
  return { status: v.overallStatus, ratio: steelGoverningRatio(v), Pn: (v.compression ?? v.tension)!.phiPn, tension: v.tension };
}

const CODES: Array<SteelSpec | undefined> = [undefined, 'aisc360-22', 'nsr10-f2', 'nch427-2016', 'bnbc2020-steel', 'nec15-steel', 'cythye-2018', 'sni1729-2020', 'e090-2006', 'nbr8800-2008', 'nbr8800-2024', 'ntc-acero-2023'];
const near = (a: number, b: number) => expect(Math.abs(a - b) / b).toBeLessThan(1.5e-3);

describe('a tapered member against the uniform one', () => {
  it.each<[string, Stated, [string, string]?]>([
    ['nothing stated', {}],
    ['K = 2', { kStrong: 2, kWeak: 2 }],
    ['the slenderness limits of dynamic actions', { steelSlenderness: { dynamicActions: true } }],
    ['a hot-finished tube', {}, ['HF RHS 300x200x10', 'HF RHS 300x200x10']],
  ])('gives the same result in every code with %s', async (_, stated, ends) => {
    await column(false, stated, { ends });
    const uniform = CODES.map(read);
    await column(true, stated, { ends });
    const tapered = CODES.map(read);
    tapered.forEach((t, i) => {
      expect(t.status, String(CODES[i])).toBe(uniform[i]!.status);
      near(t.Pn, uniform[i]!.Pn);
      near(t.ratio, uniform[i]!.ratio);
    });
  });

  it('fails with K = 2 by CIRSOC 301, where it read as passing with K = 1', async () => {
    await column(true, {});
    const braced = read(undefined);
    expect(braced.status).toBe('ok');
    await column(true, { kStrong: 2, kWeak: 2 });
    const sway = read(undefined);
    expect(sway.status).toBe('fail');
    expect(sway.Pn).toBeLessThan(braced.Pn / 3);
  });

  it('reads the code asked for', async () => {
    await column(true, {});
    expect(read(undefined).Pn).toBeCloseTo(547.7, 0);
    expect(read('ntc-acero-2023').Pn).toBeCloseTo(531.9, 0);
    expect(read('aisc360-22').Pn).toBeCloseTo(579.9, 0);
    expect(read('nbr8800-2024').Pn).toBeCloseTo(585.7, 0);
  });

  it('reads a load on the top flange as the uniform one does', async () => {
    await column(false, { steelLoadHeight: 'topFlange' }, { lateral: 10 });
    const uniform = read('nbr8800-2024');
    await column(true, { steelLoadHeight: 'topFlange' }, { lateral: 10 });
    near(read('nbr8800-2024').ratio, uniform.ratio);
  });
});

describe('the end connections of a tapered member', () => {
  const WELDED: MemberTensionConnection['i'] = { kind: 'welded', connected: 'flanges', weld: 'longitudinal', lengthMm: 200 };
  const BOLTED: MemberTensionConnection['j'] = { kind: 'bolted', connected: 'flanges', holeKind: 'standard', diameterMm: 30, boltsPerLine: 3, lines: 2, pitchMm: 90 };
  const pull = async (tapered: boolean, ends: [string, string], tensionConnection?: MemberTensionConnection) => {
    await column(tapered, tensionConnection ? { tensionConnection } : {}, { axial: 80, ends });
    return CODES.map(read);
  };

  it('are read each on the section of its own end', async () => {
    const small = await pull(false, ['IPE 100', 'IPE 100'], { i: WELDED, j: WELDED });
    const large = await pull(false, ['IPE 400', 'IPE 400'], { i: BOLTED, j: BOLTED });
    const tapered = await pull(true, ['IPE 100', 'IPE 400'], { i: WELDED, j: BOLTED });
    tapered.forEach((t, i) => {
      expect(t.tension!.notEvaluated, String(CODES[i])).toBeUndefined();
      expect(large[i]!.tension!.notEvaluated, String(CODES[i])).toBeUndefined();
      expect(large[i]!.Pn).toBeGreaterThan(small[i]!.Pn);
      near(t.Pn, small[i]!.Pn);
    });
    const reversed = await pull(true, ['IPE 400', 'IPE 100'], { i: BOLTED, j: WELDED });
    reversed.forEach((t, i) => near(t.Pn, small[i]!.Pn));
  });

  it('are asked for when none is stated, as on the uniform one', async () => {
    const uniform = await pull(false, ['IPE 300', 'IPE 300']);
    (await pull(true, ['IPE 300', 'IPE 300'])).forEach((t, i) => {
      expect(t.status, String(CODES[i])).toBe(uniform[i]!.status);
      expect(t.tension!.notEvaluatedMessage).toEqual(uniform[i]!.tension!.notEvaluatedMessage);
    });
  });
});

describe('the notice of the tapered steel members', () => {
  const told = async (tapered: boolean, stated: Stated) => {
    await column(tapered, stated);
    return modelFeatures(modelStore.snapshot() as never).has('taperedSteelMembers');
  };
  it('is for every one of them, whatever it states, and for no uniform member', async () => {
    expect(await told(true, {})).toBe(true);
    expect(await told(true, { kStrong: 2 })).toBe(true);
    expect(await told(false, { kStrong: 2 })).toBe(false);
  });
});
