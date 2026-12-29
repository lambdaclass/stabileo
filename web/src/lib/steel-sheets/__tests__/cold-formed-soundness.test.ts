/**
 * What the steel sheet keeps for cold-formed purlins under real load combinations (1.4D,
 * 1.2D + 1.6Lr, and wind uplift 0.9D + 1.6W): it never checks them with CIRSOC 301, never calls
 * one verified with a check held, and the section its sizing chooses or its proposal names is the
 * one it verifies once written and solved again, as its trial said.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../data/steel-profiles';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { verificationStore } from '../../store/verification.svelte';
import { coldFormedSizing } from '../../store/cold-formed-sizing.svelte';
import { solveForDesign } from '../../store/design-resize';
import { profileOfAlternative } from '../../engine/codes/argentina/cirsoc303-sizing';
import { checkerFor } from '../checkers';
import { VERDICT_RANK } from '../verdict';
import { proposalFor } from '../proposals';

/** Two spans of `span` m with the purlin continuous over the middle support, 1.5 m apart. */
function purlins(name: string, span: number, dead: number, live: number, uplift: number): number[] {
  modelStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  historyStore.clear();
  const p = [...PROFILE_FAMILIES.PKC, ...PROFILE_FAMILIES.IRAMPC].find((x) => x.name === name)!;
  const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
  const mat = modelStore.addMaterial({ name: 'F-24', e: 200000, nu: 0.3, rho: 0, fy: 240, fu: 370 } as never);
  const D = modelStore.addLoadCase('D', 'D'), Lr = modelStore.addLoadCase('Lr', 'Lr'), W = modelStore.addLoadCase('W', 'W');
  const nodes = [0, 1, 2].map((k) => modelStore.addNode(k * span, 0, 0));
  modelStore.addSupport(nodes[0]!, 'fixed3d');
  modelStore.addSupport(nodes[1]!, 'pinned3d');
  modelStore.addSupport(nodes[2]!, 'pinned3d');
  const ids = [0, 1].map((k) => {
    const id = modelStore.addElement(nodes[k]!, nodes[k + 1]!, 'frame');
    modelStore.updateElementSection(id, sec);
    modelStore.updateElementMaterial(id, mat);
    modelStore.addDistributedLoad3D(id, 0, 0, -dead, -dead, undefined, undefined, D);
    modelStore.addDistributedLoad3D(id, 0, 0, -live, -live, undefined, undefined, Lr);
    modelStore.addDistributedLoad3D(id, 0, 0, uplift, uplift, undefined, undefined, W);
    return id;
  });
  modelStore.toggleHinge3D(ids[0]!, 'start');
  modelStore.addCombination('1.4D', [{ caseId: D, factor: 1.4 }]);
  modelStore.addCombination('1.2D + 1.6Lr', [{ caseId: D, factor: 1.2 }, { caseId: Lr, factor: 1.6 }]);
  modelStore.addCombination('0.9D + 1.6W', [{ caseId: D, factor: 0.9 }, { caseId: W, factor: 1.6 }]);
  modelStore.setSteelCheckData('coldFormed', new Map(ids.map((id) => [id, { torsionRestrained: true }])));
  expect(solveForDesign()).toBe(true);
  return ids;
}

const memberOf = (id: number) => steelSheets.sheet!.pieces.flatMap((p) => p.members).find((m) => m.elementId === id)!;
const groupOf = (id: number) => steelSheets.sheet!.groups.find((g) => g.elementIds.includes(id))!;

const CASES: Array<[string, number, number, number, number]> = [
  ['Pentaka C 120x50x15x1.6', 4, 0.3, 1.9, 1.5],
  ['Pentaka C 180x100x30x3.2', 6, 0.3, 1.9, 1.5],
  ['PC 140x60x20x2', 6, 0.3, 1.9, 2.5],
];

describe('the steel sheet on cold-formed purlins under load combinations', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(async () => { uiStore.analysisMode = 'pro'; steelSheets.clear(); coldFormedSizing.clear(); await steelSheets.setCode('cirsoc301-2018'); });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  for (const [name, span, dead, live, uplift] of CASES) {
    it(`${name} over 2 × ${span} m: read by CIRSOC 303 only, never verified with a check held`, { timeout: 60_000 }, async () => {
      const ids = purlins(name, span, dead, live, uplift);
      await steelSheets.verify();
      for (const id of ids) {
        const m = memberOf(id);
        expect(m.rows.length, `${id}`).toBeGreaterThan(0);
        expect(new Set(m.rows.map((r) => r.code))).toEqual(new Set(['cirsoc-303', 'serviceability']));
        if (m.verdict === 'ok') expect(m.rows.every((r) => r.status !== 'unsupported' && r.status !== 'fail'), `${id}`).toBe(true);
        expect(verificationStore.steel.map((v) => v.elementId)).not.toContain(id);
      }
    });

    it(`${name} over 2 × ${span} m: the section sized, and the one proposed, verify once written and solved`, { timeout: 60_000 }, async () => {
      const ids = purlins(name, span, dead, live, uplift);
      await steelSheets.verify();
      const key = groupOf(ids[0]!).key;
      const proposal = proposalFor('cirsoc301-2018', groupOf(ids[0]!));
      const sized = (await coldFormedSizing.run(key, ids))!;
      const chosen = sized.alternatives.find((a) => a.name === sized.chosen);
      expect(chosen, 'a section is chosen').toBeDefined();
      const profile = profileOfAlternative(chosen!)!;
      const trial = checkerFor('cirsoc301-2018').trial(ids, profile)!;
      expect(trial.verdict).toBe('ok');
      await steelSheets.assignProfile(ids, profile);
      for (const id of ids) expect(memberOf(id).verdict, `${profile.name} on ${id}`).toBe('ok');
      if (proposal?.kind === 'change') {
        await steelSheets.assignProfile(ids, proposal.profile);
        for (const id of ids) expect(memberOf(id).verdict, `proposed ${proposal.profile.name} on ${id}`).toBe('ok');
      }
    });
  }

  for (const code of ['nch427-2016', 'nsr10-f2'] as const) {
    it(`${code}: the section sized is the one its own sheet verifies`, { timeout: 60_000 }, async () => {
      const [name, span, dead, live, uplift] = CASES[1]!;
      const ids = purlins(name, span, dead, live, uplift);
      await steelSheets.setCode(code);
      await steelSheets.verify();
      const sized = (await coldFormedSizing.run(groupOf(ids[0]!).key, ids))!;
      const chosen = sized.alternatives.find((a) => a.name === sized.chosen)!;
      const profile = profileOfAlternative(chosen)!;
      const trial = checkerFor(code).trial(ids, profile)!;
      expect(trial.verdict).toBe('ok');
      expect(trial.ratio).toBeCloseTo(Math.max(chosen.ratio!, chosen.deflectionRatio ?? 0), 3);
      const lighter = PROFILE_FAMILIES.PKC.filter((p) => p.weight < profile.weight - 0.01).slice(-6);
      for (const p of lighter) expect(checkerFor(code).trial(ids, p)!.verdict, p.name).not.toBe('ok');
      await steelSheets.assignProfile(ids, profile);
      for (const id of ids) expect(memberOf(id).verdict, `${profile.name} on ${id}`).toBe('ok');
    });
  }

  it('a trial of each catalogue profile gives the verdict the sheet gives it once written', { timeout: 120_000 }, async () => {
    const ids = purlins('Pentaka C 180x100x30x3.2', 6, 0.3, 1.9, 1.5);
    const sample = PROFILE_FAMILIES.PKC.filter((_, i) => i % 9 === 0);
    for (const p of sample) {
      const trial = checkerFor('cirsoc301-2018').trial(ids, p)!;
      await steelSheets.assignProfile(ids, p);
      const read = ids.map(memberOf);
      const verdict = read.map((m) => m.verdict).reduce((w, v) => (VERDICT_RANK[v] > VERDICT_RANK[w] ? v : w));
      expect(trial.verdict, p.name).toBe(verdict);
      expect(trial.ratio, p.name).toBeCloseTo(Math.max(...read.map((m) => m.ratio ?? 0)), 6);
    }
  });
});
