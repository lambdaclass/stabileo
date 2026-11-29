import { describe, it, expect } from 'vitest';
import { shellsAsMembers } from '../shells-as-members';
import { modelStore, uiStore } from '../../store';
import { loadFixture } from '../../templates/load-fixture';
import { getFixture } from '../../templates/fixture-index';

async function openPro(id: string) {
  modelStore.clear();
  uiStore.analysisMode = 'pro';
  const m = await getFixture(id)!();
  loadFixture((m.default ?? m) as never, modelStore.fixtureApi() as never);
  return modelStore.snapshot();
}

/** Every vertical force a load case puts on the model, kN (members, nodes and shells). */
function appliedVertical(r: { reactions: Array<{ fz: number }> }) {
  return r.reactions.reduce((a, x) => a + x.fz, 0);
}

describe.each(['pro-edificio-7p', 'mat-foundation'])('the PRO example %s, read in Basic 3D', (id) => {
  it('turns every shell into members and still solves, carrying the same total vertical load', async () => {
    const pro = await openPro(id);
    expect((pro.quads?.length ?? 0) + (pro.plates?.length ?? 0)).toBeGreaterThan(0);
    const proResult = modelStore.solve3D(false, false, true);
    if (!proResult || typeof proResult === 'string') throw new Error(String(proResult));

    const c = shellsAsMembers(pro, { on: false, caseId: null });
    expect(c.snapshot.quads).toEqual([]);
    expect(c.strips + c.joined + c.wallColumns).toBeGreaterThan(0);
    modelStore.restore({ ...c.snapshot, constraints: [], connectors: [], analysisMode: '3d' });
    uiStore.analysisMode = '3d';
    const basic = modelStore.solve3D(false);
    if (!basic || typeof basic === 'string') throw new Error(`the simplified model must solve: ${String(basic)}`);
    expect(appliedVertical(basic)).toBeCloseTo(appliedVertical(proResult), 3);
  });
});
