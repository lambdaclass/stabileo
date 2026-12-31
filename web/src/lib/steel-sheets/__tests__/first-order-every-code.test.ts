/**
 * Compression that amplifies the moments past 10 % holds every steel code on a linear analysis, not CIRSOC 301 and AISC
 * 360 alone. The case is an HEA 200 cantilever of 4 m past its own Euler load (412 kN), which K = 1 reads as verified.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PROFILE_FAMILIES, profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { t } from '../../i18n';
import { ACI318, EC2 } from '../../engine/design/other-codes/concrete-codes';
import { FIRST_ORDER_GAP, OTHER_CODES, memberContexts, runOtherCode } from '../../engine/design/other-codes';
import { runGlobalSolve } from '../../engine/live-calc';
import { initSolver } from '../../engine/wasm-solver';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { activeCombinations, activePerCombo3D } from '../../store/active-results';
import { deserializeProject, serializeProject } from '../../store/file';
import { foreignRun } from '../../store/foreign-design';
import { materialCheckState, runMaterialChecks } from '../../store/material-check.svelte';
import { checkerFor } from '../checkers';
import { STEEL_SHEET_CODE_LIST } from '../codes';
import { pendingKind } from '../missing';

beforeAll(async () => { await initSolver(); });
afterEach(() => { modelStore.clear(); resultsStore.clear(); uiStore.analysisMode = '3d'; });

async function cantilever(P: number, how: 'linear' | 'pdelta', K?: number, H = 0, held = false, profile = PROFILE_FAMILIES.HEA.find((p) => p.name === 'HEA 200')!): Promise<number> {
  uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); resultsStore.clear();
  modelStore.setAnalysis({ perCombination: how });
  const section = modelStore.addSection({ name: profile.name, profileFamily: profile.family, ...profileToSectionFull(profile) } as never);
  const material = modelStore.addMaterial({ name: 'A572', e: 200000, nu: 0.3, rho: 78.5, fy: 345, fu: 450 } as never);
  const base = modelStore.addNode(0, 0, 0), top = modelStore.addNode(0, 0, 4), e = modelStore.addElement(base, top, 'frame');
  modelStore.updateElementSection(e, section); modelStore.updateElementMaterial(e, material);
  if (held) {
    modelStore.addSupport(base, 'custom3d', undefined, { dofRestraints: { tx: true, ty: true, tz: true, rx: false, ry: false, rz: true } });
    modelStore.addSupport(top, 'custom3d', undefined, { dofRestraints: { tx: true, ty: true, tz: false, rx: false, ry: false, rz: false } });
  } else modelStore.addSupport(base, 'fixed3d');
  if (K) modelStore.updateElement(e, { kStrong: K, kWeak: K } as never);
  modelStore.addNodalLoad3D(top, H, 0, -P, 0, 0, 0, 1);
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  modelStore.addCombination('1.4 D', [{ caseId: 1, factor: 1.4 }]);
  expect(await runGlobalSolve({ force: true })).toMatchObject({ ok: true });
  return e;
}
const read = (code: (typeof STEEL_SHEET_CODE_LIST)[number], e: number) => checkerFor(code).check([e]).get(e)!;

describe('first-order moments under compression, by every steel code', { timeout: 60_000 }, () => {
  it('560 kN on a column that buckles at 412 kN verifies by none of them, and says why', async () => {
    const e = await cantilever(400, 'linear');
    for (const code of STEEL_SHEET_CODE_LIST) {
      const m = read(code, e);
      expect([code, m.verdict, pendingKind(m)]).toEqual([code, 'incomplete', 'secondOrder']);
    }
  });

  it('titles every row in words, by every steel code and for a tube, an I and a cold-formed channel', async () => {
    for (const name of ['HEA 200', 'HF SHS 200x200x10', 'Pentaka C 180x100x30x3.2']) {
      const e = await cantilever(5, 'pdelta', undefined, 1, false, profileByName(name)!);
      const keys = new Set(STEEL_SHEET_CODE_LIST.flatMap((code) => read(code, e).rows.flatMap((r) => (r.titleKey ? [r.titleKey] : []))));
      expect(keys.size).toBeGreaterThan(3);
      expect([...keys].filter((k) => t(k) === k)).toEqual([]);
    }
  });

  it('stays so after saving and opening the project', async () => {
    const e = await cantilever(400, 'linear');
    const file = serializeProject();
    modelStore.clear(); resultsStore.clear();
    expect(deserializeProject(file)).toBe(true);
    uiStore.analysisMode = 'pro';
    expect(await runGlobalSolve({ force: true })).toMatchObject({ ok: true });
    expect(STEEL_SHEET_CODE_LIST.filter((code) => read(code, e).verdict !== 'incomplete')).toEqual([]);
  });

  it('what already fails on first-order moments fails', async () => {
    const e = await cantilever(400, 'linear', 2);
    expect(STEEL_SHEET_CODE_LIST.filter((code) => read(code, e).verdict !== 'fail')).toEqual([]);
  });

  it('is asked neither of a P-Delta analysis nor below the limit', async () => {
    const pdelta = await cantilever(200, 'pdelta', undefined, 1);
    expect(STEEL_SHEET_CODE_LIST.filter((code) => read(code, pdelta).verdict !== 'ok')).toEqual([]);
    const light = await cantilever(15, 'linear', undefined, 1);
    expect(STEEL_SHEET_CODE_LIST.filter((code) => read(code, light).verdict !== 'ok')).toEqual([]);
  });

  it('a strut held at both ends keeps the reading of the codes whose interaction factors amplify it', async () => {
    const e = await cantilever(200, 'linear', undefined, 0, true);
    expect(activePerCombo3D().values().next().value!.structuredDiagnostics!.some((d) => d.phase === 'LIN-SECOND-ORDER')).toBe(true);
    const verdicts = Object.fromEntries(STEEL_SHEET_CODE_LIST.map((code) => [code, read(code, e).verdict]));
    for (const code of ['en1993-1-1', 'is800-2007', 'ce2021-steel', 'ntc2018-steel']) expect([code, verdicts[code]]).toEqual([code, 'ok']);
    for (const code of ['cirsoc301-2018', 'aisc360-22']) expect([code, verdicts[code]]).toEqual([code, 'incomplete']);
  });

  it('a trial of another profile is held with it, and no profile is named as passing', async () => {
    const e = await cantilever(400, 'linear');
    const heavier = PROFILE_FAMILIES.HEA.find((p) => p.name === 'HEA 220')!;
    for (const code of ['en1993-1-1', 'is800-2007', 'ce2021-steel', 'ntc2018-steel'] as const) expect(checkerFor(code).trial([e], heavier)?.verdict).toBe('incomplete');
    const design = foreignRun('ec3');
    expect(design.members.map((m) => [m.status, m.proposal])).toEqual([['notVerified', undefined]]);
  });

  it('a cold-formed member read by AISI S100 is left unread, not failed, with the ratio it had', async () => {
    const e = await cantilever(2, 'linear', undefined, 0, false, PROFILE_FAMILIES.IRAMPC.find((p) => p.h >= 160)!);
    runMaterialChecks();
    const r = materialCheckState.results.get(e)!;
    expect([r.family, r.status, r.rows[0]!.status, r.rows[0]!.ratio! < 1]).toEqual(['coldFormed', 'unsupported', 'ok', true]);
    expect(r.rows.filter((x) => x.titleKey === FIRST_ORDER_GAP).map((x) => x.status)).toEqual(['unsupported']);
  });

  it('every steel code of the other-codes panel is held, and no concrete one', async () => {
    const e = await cantilever(400, 'linear');
    const contexts = () => memberContexts(modelStore.model as never, activePerCombo3D(), activeCombinations(), [e]);
    for (const code of OTHER_CODES.filter((c) => c.family === 'steel')) {
      const row = runOtherCode(code, contexts()).rows[0]!;
      expect(row.status === 'checked' && [row.reading.pass, row.reading.unevaluated.includes(FIRST_ORDER_GAP)]).toEqual([false, true]);
    }
    modelStore.updateMaterial(modelStore.elements.get(e)!.materialId, { name: 'H-30', e: 30000, rho: 25, fy: 30 } as never);
    modelStore.updateSection(modelStore.elements.get(e)!.sectionId, { name: '15x15', a: 0.0225, iy: 4.21875e-5, iz: 4.21875e-5, j: 7.1e-5, b: 0.15, h: 0.15, shape: 'rect', profileFamily: undefined, profileName: undefined } as never);
    expect(await runGlobalSolve({ force: true })).toMatchObject({ ok: true });
    expect(contexts()[0]!.firstOrder).toBe('sway');
    for (const code of [ACI318, EC2]) for (const row of runOtherCode(code, contexts()).rows) if (row.status === 'checked') expect(row.reading.unevaluated).not.toContain(FIRST_ORDER_GAP);
  });
});
