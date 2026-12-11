import { describe, expect, it, vi } from 'vitest';
import { modelStore, resultsStore, uiStore, historyStore } from '../../store';
import { centerlineInput } from '../../store/dynamic-input';
import { plasticCourse } from '../../store/plastic-course.svelte';
import * as plasticSolver from '../plastic-collapse';
import { memberPlasticMoments, PlasticWithheld, runPlasticCollapse } from '../../actions/plastic';
import { mpOfContext } from '../steps/plastic-common';
import { certifyJobOf } from '../certify-tags';
import { plasticModulus, plasticModulusWeak, plasticInput3D, plasticMoments } from '../plastic-moments';
import { plasticForSolve, pushoverNonSteel } from '../advanced-analyses';
import { solvePlastic3D } from '../wasm-solver';
import { knownIssueResultDisposition } from '../known-issues';

function cantilevers(mode: '2d' | 'pro', idleFy: number, weak = false, modified = false, loadedFy = 235) {
  historyStore.clear();
  uiStore.analysisMode = mode;
  uiStore.includeSelfWeight = false;
  modelStore.clear();
  const root = modelStore.addNode(0, 0, 3);
  const opposite = modelStore.addNode(-4, 0, 3);
  const tip = modelStore.addNode(4, 0, 3);
  const idle = modelStore.addElement(root, opposite, 'frame');
  const loaded = modelStore.addElement(root, tip, 'frame');
  const steel = (fy: number) => modelStore.addMaterial({ name: `S${fy}`, e: 200000, nu: 0.3, rho: 78.5, fy, fu: 510 });
  modelStore.updateElementMaterial(idle, steel(idleFy));
  modelStore.updateElementMaterial(loaded, steel(loadedFy));
  if (modified) {
    const el = modelStore.elements.get(loaded)!;
    modelStore.elements.set(loaded, { ...el, stiffness: { iy: 0.5, iz: 0.5 } });
  }
  if (mode === 'pro') {
    modelStore.addSupport(root, 'fixed3d');
    modelStore.addNodalLoad3D(tip, 0, weak ? -10 : 0, weak ? 0 : -10, 0, 0, 0);
  } else {
    modelStore.addSupport(root, 'fixed');
    modelStore.addNodalLoad(tip, 0, -10);
  }
  const section = modelStore.sections.get(modelStore.elements.get(loaded)!.sectionId)!;
  const zp = (weak ? plasticModulusWeak : plasticModulus)(section).zp;
  return { loaded, idle, mp: loadedFy * 1000 * zp, idleMp: idleFy * 1000 * zp };
}

describe('#2658 member plastic capacity', () => {
  it.each([[355, 235], [235, 235], [235, 355]])('uses each cantilever’s material in Basic, teaching, history and certificate with unloaded grade %s and loaded grade %s', (idleFy, loadedFy) => {
    const { loaded, idle, mp, idleMp } = cantilevers('2d', idleFy, false, false, loadedFy);
    const input = modelStore.buildSolverInput(false)!;
    const run = runPlasticCollapse()!;
    expect.soft(run.result.isMechanism).toBe(true);
    expect.soft(run.result.collapseFactor).toBeCloseTo(mp / (10 * 4), 9);
    expect.soft(run.result.steps[0].loadFactor).toBeCloseTo(mp / (10 * 4), 9);
    const lookup = mpOfContext({ input } as Parameters<typeof mpOfContext>[0]);
    resultsStore.setPlasticResult(run.result);
    const job = certifyJobOf(run.result)!;
    expect(job.name).toBe('certify_plastic_2d');
    const wire = JSON.parse(String(job.args[0]));
    for (const [id, expected] of [[loaded, mp], [idle, idleMp]]) {
      expect.soft(lookup(id)).toBeCloseTo(expected, 9);
      expect.soft(plasticCourse.mpOf(id)).toBeCloseTo(expected, 9);
      expect.soft(wire.mpOverrides[wire.solver.elements[id].sectionId]).toBeCloseTo(expected, 9);
      expect.soft(wire.sections[wire.solver.elements[id].sectionId].materialId).toBe(wire.solver.elements[id].materialId);
    }
  });

  it.each([[355, false, false, 235], [355, true, false, 235], [355, false, true, 235], [235, false, false, 235], [235, false, false, 355], [235, true, false, 355]] as const)(
    'solves Pro through WASM with unloaded grade %s, weak axis %s, modified stiffness %s, loaded grade %s', (idleFy, weak, modified, loadedFy) => {
      const { mp, loaded } = cantilevers('pro', idleFy, weak, modified, loadedFy);
      expect(pushoverNonSteel(modelStore.elements.values(), modelStore.materials as never)).toEqual([]);
      const solver = centerlineInput({ caseDisplacements: false });
      const p = plasticForSolve(plasticInput3D(modelStore.sections, modelStore.materials, modelStore.elements), solver);
      const r = solvePlastic3D({ ...p, maxHinges: 20 });
      expect(knownIssueResultDisposition(r).refused).toBe(false);
      expect(r.isMechanism).toBe(true);
      expect(r.hinges[0].elementId).toBe(loaded);
      expect(r.collapseFactor).toBeCloseTo(mp / (10 * 4), 4);
    },
  );
});

it('known wrong result: #1927 — missing member strength and a failed solve retain their own diagnostics', () => {
  cantilevers('2d', 355);
  const model = modelStore.buildSolverInput(false)!;
  expect(() => memberPlasticMoments(model, [])).toThrow(/(member|element|barra)/i);
  const failure = new Error('solver interrupted');
  const spy = vi.spyOn(plasticSolver, 'plasticCollapse2D').mockImplementation(() => { throw failure; });
  try {
    expect(() => runPlasticCollapse()).toThrow(failure);
    expect(() => runPlasticCollapse()).not.toThrow(PlasticWithheld);
  } finally {
    spy.mockRestore();
  }
});

it.each([0, -1, NaN, Infinity])('known wrong result: #1927 — a declared yield strength of %s invalidates every member capacity path', fy => {
  const { loaded } = cantilevers('2d', 355);
  const element = modelStore.elements.get(loaded)!;
  const original = modelStore.materials.get(element.materialId)!;
  modelStore.materials.set(element.materialId, { ...original, fy });
  const teaching = () => mpOfContext({ input: modelStore.buildSolverInput(false)! } as Parameters<typeof mpOfContext>[0]);
  const pro = () => plasticInput3D(modelStore.sections, modelStore.materials, modelStore.elements);
  expect.soft(teaching).toThrow(Number.isFinite(fy) ? /member|element|barra/i : new RegExp(`materials\\.${element.materialId}\\.fy`));
  for (const run of [pro, runPlasticCollapse]) expect.soft(run).toThrow(/member|element|barra/i);
  modelStore.materials.set(element.materialId, { ...original, fy: undefined });
  expect(pro().moments.find(m => m.memberIds.includes(loaded))?.fyAssumed).toBe(true);
});

it.each(['2d', 'pro'] as const)('known wrong result: #1927 missing section in %s refuses the entire capacity table', mode => {
  const { loaded } = cantilevers(mode, 355);
  const e = modelStore.elements.get(loaded)!;
  modelStore.elements.set(loaded, { ...e, sectionId: 9199 });
  expect(() => mode === 'pro'
    ? plasticInput3D(modelStore.sections, modelStore.materials, modelStore.elements)
    : plasticMoments(modelStore.sections, modelStore.materials, modelStore.elements)).toThrow(new RegExp(`${loaded}.*9199`));
});

it.each(['2d', 'pro'] as const)('known wrong result: #1927 a section change in %s selects the current section and grade', async mode => {
  const { loaded } = cantilevers(mode, 355);
  const member = modelStore.elements.get(loaded)!;
  const { plasticWireSections } = await import('../plastic-moments');
  const original = plasticInput3D(modelStore.sections, modelStore.materials, modelStore.elements);
  const old = original.moments.find(row => row.memberIds.includes(loaded))!;
  const id = 9199;
  const replacement = { ...old, sectionId: id, memberIds: [], mp: old.mp * 2, mpz: old.mpz * 2 };
  const moments = [...original.moments, replacement];
  if (mode === '2d') {
    const input = modelStore.buildSolverInput(false)!;
    input.elements.set(loaded, { ...input.elements.get(loaded)!, sectionId: id });
    input.sections.set(id, { ...input.sections.get(member.sectionId)!, id });
    expect.soft(memberPlasticMoments(input, moments).get(loaded)).toBe(replacement.mp);
    expect.soft(plasticWireSections(input, moments, m => m.mp).mpOverrides[id]).toBe(replacement.mp);
    expect(() => memberPlasticMoments(input, original.moments)).toThrow();
  } else {
    const solver = centerlineInput({ caseDisplacements: false });
    solver.elements.set(loaded, { ...solver.elements.get(loaded)!, sectionId: id });
    solver.sections.set(id, { ...solver.sections.get(member.sectionId)!, id });
    const p = plasticForSolve({ ...original, moments }, solver);
    expect.soft(p.mpOverrides[p.solver.elements.get(loaded)!.sectionId]).toEqual([replacement.mp, replacement.mpz]);
    expect(() => plasticForSolve(original, solver)).toThrow();
  }
});
