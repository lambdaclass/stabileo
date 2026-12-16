/**
 * Sizing the FIUBA purlin (Pentaka C 180×100×30×3,2, 4 m simply supported, 2 kN/m, Mu = 4 kN·m) to
 * CIRSOC 303 over the Argentine cold-formed catalogues, through the sheet's own reading of the
 * model. The engine's capacities are pinned against an independent calculation in
 * engine/tests/cirsoc303_sizing.rs; here the wiring is checked: the members' declarations reach
 * the search, nothing incomplete is chosen, and the chosen profile is the one the sheet verifies
 * once it is applied and solved again.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../data/steel-profiles';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { coldFormedSizing } from '../../store/cold-formed-sizing.svelte';
import { profileOfAlternative, sizingCandidates } from '../../engine/codes/argentina/cirsoc303-sizing';

function purlin() {
  modelStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  historyStore.clear();
  const p = PROFILE_FAMILIES.PKC.find((x) => x.name === 'Pentaka C 180x100x30x3.2')!;
  const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
  const mat = modelStore.addMaterial({ name: 'F24', e: 200000, nu: 0.3, rho: 0, fy: 240, fu: 370 } as never);
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0);
  const id = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementSection(id, sec);
  modelStore.updateElementMaterial(id, mat);
  modelStore.addSupport(a, 'fixed3d'); modelStore.addSupport(b, 'pinned3d');
  modelStore.toggleHinge3D(id, 'start');
  modelStore.addDistributedLoad3D(id, 0, 0, -2, -2);
  const r = modelStore.solve3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setResults3D(r);
  return id;
}

describe('sizing a cold-formed purlin to CIRSOC 303', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; steelSheets.clear(); coldFormedSizing.clear(); coldFormedSizing.setCriteria({ deflection: true, rankBy: 'weight', target: undefined }); });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('chooses nothing while the twist of the C is not stated, and says what to state', async () => {
    const id = purlin();
    const r = (await coldFormedSizing.run('p', [id]))!;
    expect(r.chosen).toBeUndefined();
    expect(r.alternatives).toHaveLength(sizingCandidates(coldFormedSizing.criteria.families).length);
    expect(r.alternatives.some((a) => a.status === 'incomplete')).toBe(true);
    expect(r.alternatives.some((a) => a.status === 'passes')).toBe(false);
    expect(r.heldBy.map((m) => m.key)).toContain('c303.refuse.torsion');
  });

  it('with the twist restrained, picks the lightest profile that passes in strength and deflection, and the sheet verifies it once applied', async () => {
    const id = purlin();
    modelStore.setSteelCheckData('coldFormed', new Map([[id, { torsionRestrained: true }]]));
    const r = (await coldFormedSizing.run('p', [id]))!;
    expect(coldFormedSizing.resultFor('p')).toBe(r);
    expect(coldFormedSizing.resultFor('other')).toBeNull();
    const chosen = r.alternatives[0]!;
    expect(r.chosen).toBe(chosen.name);
    expect(chosen.status).toBe('passes');
    expect(chosen.ratio!).toBeLessThanOrEqual(1);
    for (const a of r.alternatives) if (a.mass! < chosen.mass!) expect(a.status, a.name).not.toBe('passes');
    expect(chosen.deflectionRatio!).toBeLessThanOrEqual(1);
    expect(r.alternatives.filter((a) => a.status === 'fails').every((a) => a.reasons.length > 0)).toBe(true);

    await steelSheets.setCode('cirsoc301-2018');
    await steelSheets.verify();
    await steelSheets.assignProfile([id], profileOfAlternative(chosen)!);
    const member = steelSheets.sheet!.pieces.flatMap((p) => p.members).find((m) => m.elementId === id)!;
    expect(modelStore.sections.get(modelStore.elements.get(id)!.sectionId)!.name).toBe(chosen.name);
    expect(member.verdict).toBe('ok');
    expect(member.ratio!).toBeCloseTo(chosen.ratio!, 2);
    expect(coldFormedSizing.resultFor('p')).toBeNull();
  });

  it('drops the alternatives read before a declaration or a criterion changed', async () => {
    const id = purlin();
    await steelSheets.setCode('cirsoc301-2018');
    await steelSheets.verify();
    const key = steelSheets.sheet!.pieces[0]!.groupKey;
    const held = (await coldFormedSizing.run(key, [id]))!;
    expect(held.chosen).toBeUndefined();
    expect(coldFormedSizing.resultFor(key)).toBe(held);
    await steelSheets.setColdFormed([id], { torsionRestrained: true });
    expect(coldFormedSizing.resultFor(key)).toBeNull();
    const found = (await coldFormedSizing.run(key, [id]))!;
    expect(found.chosen).toBeDefined();
    coldFormedSizing.setCriteria({ maxDepthMm: 150 });
    expect(coldFormedSizing.resultFor(key)).toBeNull();
    coldFormedSizing.setCriteria({ maxDepthMm: undefined });
  });

  it('keeps only the answer of the latest search', async () => {
    const id = purlin();
    modelStore.setSteelCheckData('coldFormed', new Map([[id, { torsionRestrained: true }]]));
    const first = coldFormedSizing.run('p', [id]);
    expect(coldFormedSizing.runningFor('p')).toBe(true);
    coldFormedSizing.setCriteria({ families: ['IRAMPC'] });
    const second = coldFormedSizing.run('p', [id]);
    expect(await first).toBeNull();
    const kept = (await second)!;
    expect(coldFormedSizing.runningFor('p')).toBe(false);
    expect(coldFormedSizing.resultFor('p')).toBe(kept);
    expect(new Set(kept.alternatives.map((a) => a.family))).toEqual(new Set(['IRAMPC']));
    coldFormedSizing.setCriteria({ families: ['PKC', 'IRAMPC', 'IRAMPU'] });
  });

  it('is not held busy by a search that could not start while another ran', async () => {
    const id = purlin();
    modelStore.setSteelCheckData('coldFormed', new Map([[id, { torsionRestrained: true }]]));
    const first = coldFormedSizing.run('p', [id]);
    expect(await coldFormedSizing.run('q', [])).toBeNull();
    expect(coldFormedSizing.errorFor('q')?.message).toBe('c303.ui.sizing.notReadable');
    const kept = (await first)!;
    expect(kept.chosen).toBeDefined();
    expect(coldFormedSizing.runningFor('p')).toBe(false);
    expect(coldFormedSizing.resultFor('p')).toBe(kept);
  });

  it('keeps to the families and size limits asked for', async () => {
    const id = purlin();
    modelStore.setSteelCheckData('coldFormed', new Map([[id, { torsionRestrained: true }]]));
    coldFormedSizing.setCriteria({ families: ['IRAMPC'], maxDepthMm: 140 });
    const r = (await coldFormedSizing.run('p', [id]))!;
    expect(new Set(r.alternatives.map((a) => a.family))).toEqual(new Set(['IRAMPC']));
    for (const a of r.alternatives) if (a.geometry.h > 140) expect(a.status).toBe('filtered');
    coldFormedSizing.setCriteria({ families: ['PKC', 'IRAMPC', 'IRAMPU'], maxDepthMm: undefined });
  });
});
