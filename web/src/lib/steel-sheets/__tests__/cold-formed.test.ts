/**
 * A cold-formed purlin on the steel sheet: the FIUBA purlin (Pentaka C 180×100×30×3,2, 4 m simply
 * supported, Fy 240 MPa) checked to CIRSOC 303-2009 rather than refused or checked to CIRSOC 301.
 *
 * The expected strength comes from an independent thin-walled calculation (centreline with the
 * bends as arcs): Cw = 14 243 cm⁶, Cb = 1,136, Fe = 320,7 MPa, Fc = 211,2 MPa, the section fully
 * effective at Fc, Md = 0,90·Sx·Fc = 15,04 kN·m. The students' sheet gives 9,86 kN·m because it
 * reads the web height (167,2) as Cw.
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
import { checkerFor, drain } from '../checkers';
import { verificationStore } from '../../store/verification.svelte';
import { proposalFor } from '../proposals';
import { te } from '../../i18n/engine-text';

function solve(): boolean {
  const r = modelStore.solve3D(false, false, true);
  if (!r || typeof r === 'string') return false;
  resultsStore.setResults3D(r);
  return true;
}

function purlin(profile = 'Pentaka C 180x100x30x3.2', q = 2) {
  modelStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  historyStore.clear();
  const p = [...PROFILE_FAMILIES.PKC, ...PROFILE_FAMILIES.IRAMPC].find((x) => x.name === profile)!;
  const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
  const mat = modelStore.addMaterial({ name: 'F24', e: 200000, nu: 0.3, rho: 0, fy: 240, fu: 370 } as never);
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0);
  const id = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementSection(id, sec);
  modelStore.updateElementMaterial(id, mat);
  modelStore.addSupport(a, 'fixed3d'); modelStore.addSupport(b, 'pinned3d');
  modelStore.toggleHinge3D(id, 'start');
  modelStore.addDistributedLoad3D(id, 0, 0, -q, -q);
  return id;
}

const memberOf = (id: number) => steelSheets.sheet!.pieces.flatMap((p) => p.members).find((m) => m.elementId === id)!;

/** The same purlin in two halves, with another framing in at midspan. */
function crossed(top: 'stays' | 'points') {
  const id = purlin();
  const e = modelStore.elements.get(id)!, far = e.nodeJ, mid = modelStore.addNode(2, 0, 0);
  for (const l of [...modelStore.loads]) modelStore.removeLoad((l.data as { id: number }).id);
  modelStore.updateElement(id, { nodeJ: mid } as never);
  const second = modelStore.addElement(mid, far, 'frame'), tie = modelStore.addElement(mid, modelStore.addNode(2, 1, 0), 'frame');
  const light = PROFILE_FAMILIES.PKC.reduce((a, b) => (b.a < a.a ? b : a));
  const small = modelStore.addSection({ name: light.name, profileFamily: light.family, ...profileToSectionFull(light) } as never);
  for (const [x, section] of [[second, e.sectionId], [tie, small]] as const) { modelStore.updateElementSection(x, section); modelStore.updateElementMaterial(x, e.materialId); }
  for (const x of [id, second]) {
    modelStore.addDistributedLoad3D(x, 0, 0, -2, -2);
    modelStore.updateElement(x, { bracing: { top: top === 'stays' ? 'stays' : [0, 2] } } as never);
  }
  modelStore.setSteelCheckData('coldFormed', new Map([id, second].map((x) => [x, { torsionRestrained: true }])));
  return [id, second];
}

describe('a cold-formed purlin on the steel sheet', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; steelSheets.clear(); });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('is checked to CIRSOC 303, and stays incomplete while the twist of the C is not stated', async () => {
    const id = purlin();
    expect(solve()).toBe(true);
    await steelSheets.setCode('cirsoc301-2018');
    await steelSheets.verify();
    const member = memberOf(id);
    expect(member.rows.filter((r) => r.code !== 'cirsoc-303').map((r) => r.code)).toEqual(['serviceability']);
    expect(member.rows.map((r) => r.clause)).toEqual(expect.arrayContaining(['B.1', 'C.3.2.1', 'C.3.1']));
    expect(member.verdict).toBe('incomplete');
    expect(verificationStore.steel.map((v) => v.elementId)).not.toContain(id);
    const torsion = member.rows.find((r) => r.titleKey === 'check.c303.torsion')!;
    expect(torsion.status).toBe('unsupported');
    expect([torsion.demand, torsion.capacity, torsion.ratio]).toEqual([undefined, undefined, null]);
    const interaction = member.rows.find((r) => r.titleKey === 'check.c303.flexureShear')!;
    expect([interaction.demand, interaction.capacity]).toEqual([undefined, undefined]);
    expect(interaction.ratio!).toBeGreaterThan(0);
    const shear = member.rows.find((r) => r.titleKey === 'check.c303.shearWeb')!;
    expect(shear.demand!).toBeCloseTo(4, 2);
    expect(shear.capacity!).toBeGreaterThan(shear.demand!);
  });

  it('held on stays nobody has designed is not verified, and is once the points are stated', async () => {
    const at = async (top: 'stays' | 'points') => {
      const ids = crossed(top);
      expect(solve()).toBe(true);
      await steelSheets.setCode('cirsoc301-2018');
      await steelSheets.verify();
      return ids.map(memberOf);
    };
    const stays = await at('stays'), points = await at('points');
    for (const [k, m] of stays.entries()) {
      expect(m.reasons.map((r) => r.key)).toContain('steelSheet.reason.assumedStays');
      expect(m.verdict).toBe('incomplete');
      expect(m.ratio!).toBeCloseTo(points[k]!.ratio!, 9);
      expect(m.ratio!).toBeLessThan(1);
    }
    for (const m of points) expect(m.reasons.map((r) => r.key)).not.toContain('steelSheet.reason.assumedStays');
  });

  it('with the twist restrained, lateral-torsional buckling over 4 m governs flexure at 15,04 kN·m', async () => {
    const id = purlin();
    expect(solve()).toBe(true);
    modelStore.setSteelCheckData('coldFormed', new Map([[id, { torsionRestrained: true }]]));
    await steelSheets.setCode('cirsoc301-2018');
    await steelSheets.verify();
    const member = memberOf(id);
    const flexure = member.rows.find((r) => r.titleKey?.startsWith('check.c303.flexureX'))!;
    expect(flexure.clause, JSON.stringify(flexure.derivationMessages)).toBe('C.3.1.2.1');
    expect(flexure.capacity!).toBeCloseTo(15.04, 1);
    expect(flexure.demand!).toBeCloseTo(4, 2);
    expect(member.verdict).toBe('ok');
  });

  for (const [steel, code, edition, distortional, bending] of [
    ['nch427-2016', 'nch-427-2', '2019', 'C3.1.4', 'C3.1.2.1'],
    ['nsr10-f2', 'nsr-10-f', '2010', 'F.4.3.3.1.4', 'F.4.3.3.1.2.1'],
  ] as const) {
    it(`${steel}: is read in the clauses of ${code}, with distortional buckling, and every text resolves`, async () => {
      const id = purlin();
      expect(solve()).toBe(true);
      modelStore.setSteelCheckData('coldFormed', new Map([[id, { torsionRestrained: true }]]));
      await steelSheets.setCode(steel);
      await steelSheets.verify();
      const member = memberOf(id);
      const rows = member.rows.filter((r) => r.code !== 'serviceability');
      expect(new Set(rows.map((r) => `${String(r.code)} ${r.edition}`))).toEqual(new Set([`${code} ${edition}`]));
      expect(rows.some((r) => /^[BC]\.\d/.test(r.clause ?? ''))).toBe(false);
      const flexure = rows.find((r) => r.titleKey?.startsWith('check.c303.flexureX'))!;
      const steps = flexure.derivationMessages!;
      expect(steps.find((m) => m.key === 's100.dist.flexure')!.params!.cl).toBe(distortional);
      expect(steps.find((m) => m.key === 's100.ltb.title')!.params!.cl).toBe(bending);
      const md = (key: string) => Number(steps.find((m) => m.key === key)!.params!.Md);
      expect(flexure.capacity!).toBeCloseTo(Math.min(md('c303.ltb.mn'), md('s100.dist.mn')), 2);
      expect(member.verdict).toBe('ok');
      for (const m of rows.flatMap((r) => r.derivationMessages ?? [])) {
        const text = te(m);
        expect(text, m.key).not.toContain(m.key);
        expect(text, m.key).not.toMatch(/\{\w+\}|§?[BC]\.\d\.\d/);
      }
    });
  }

  it('is reported not checked under AISC 360: AISI S100 is another method', async () => {
    const id = purlin();
    expect(solve()).toBe(true);
    await steelSheets.setCode('aisc360-22');
    await steelSheets.verify();
    expect(memberOf(id).reasonKeys).toContain('steelSheet.reason.coldFormedCode');
  });

  it('offers no profile the sheet cannot check: under AISC 360 the search finds nothing', async () => {
    const id = purlin();
    expect(solve()).toBe(true);
    await steelSheets.setCode('aisc360-22');
    await steelSheets.verify();
    expect(drain(checkerFor('aisc360-22').search([id], 'PKC'))).toBeNull();
  });

  it('is proposed from another Argentine catalogue when its own runs out', async () => {
    const id = purlin('PC 200x70x25x3.2', 5);
    expect(solve()).toBe(true);
    modelStore.setSteelCheckData('coldFormed', new Map([[id, { torsionRestrained: true }]]));
    await steelSheets.setCode('cirsoc301-2018');
    await steelSheets.verify();
    expect(memberOf(id).verdict).toBe('fail');
    const group = steelSheets.sheet!.groups.find((g) => g.elementIds.includes(id))!;
    const proposal = proposalFor('cirsoc301-2018', group)!;
    expect(proposal.kind).toBe('change');
    if (proposal.kind !== 'change') return;
    expect(proposal.profile.name).toBe('Pentaka C 240x80x30x2');
    expect(proposal.verdict).toBe('ok');
  });
});
