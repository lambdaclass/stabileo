import { beforeAll, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { verificationStore } from '../../store/verification.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { ALL_PROFILES, FAMILY_LIST, PROFILE_FAMILIES, profileToSectionFull, type SteelProfile } from '../../data/steel-profiles';
import type { CheckRow } from '../../design-contract';
import { checkerFor, type SheetMember } from '../checkers';
import { STEEL_SHEET_CODE_LIST } from '../codes';

const FY = 250, BATCH = 24;

/** Each profile as a 1 m strut under 1 kN of compression and 1 kN/m, side by side. */
function strutsOf(profiles: readonly SteelProfile[]): Map<number, SteelProfile> {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear(); uiStore.analysisMode = 'pro';
  const mat = modelStore.addMaterial({ name: 'S250', e: 200000, nu: 0.3, rho: 0, fy: FY, fu: 400 } as never);
  const out = new Map<number, SteelProfile>();
  profiles.forEach((p, i) => {
    const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
    const a = modelStore.addNode(0, 2 * i, 0), b = modelStore.addNode(1, 2 * i, 0);
    modelStore.addSupport(a, 'custom3d' as never, undefined, { dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false } } as never);
    modelStore.addSupport(b, 'custom3d' as never, undefined, { dofRestraints: { tx: false, ty: true, tz: true, rx: false, ry: false, rz: false } } as never);
    const e = modelStore.addElement(a, b, 'frame');
    modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
    modelStore.addNodalLoad3D(b, -1, 0, 0, 0, 0, 0, 1);
    modelStore.addDistributedLoad3D(e, 0, 0, -1, -1, undefined, undefined, 1);
    out.set(e, p);
  });
  modelStore.model.combinations = [];
  modelStore.addCombination('1.0 D', [{ caseId: 1, factor: 1 }]);
  const run = modelStore.solveCombinations3D(false, false, true);
  if (!run || typeof run === 'string') throw new Error(String(run));
  resultsStore.setCombinationResults3D(run.perCase, run.perCombo, run.envelope);
  return out;
}

const about = (r: CheckRow, what: string) => r.titleKey?.endsWith(what) ?? false;
/** What is wrong with a row whatever the code: no number, a strength past first principles, or one with neither ratio nor reason. */
const STRIDE = Number(process.env.CATALOGUE_STRIDE ?? 40);

function wrong(p: SteelProfile, m: SheetMember | undefined): string[] {
  if (!m) return ['not read'];
  if (!m.rows.length) return m.verdict === 'skipped' && m.reasonKeys.length ? [] : [`no rows, ${m.verdict}`];
  const squash = p.a * 1e-4 * FY * 1000, elastic = (p.iy * 1e-8) / (p.h / 2000) * FY * 1000;
  return m.rows.flatMap((r) => [
    ...([r.ratio, r.capacity, r.demand].some((x) => typeof x === 'number' && !Number.isFinite(x)) ? [`${r.clause}: not a number`] : []),
    ...(typeof r.capacity === 'number' && r.capacity <= 0 && r.status !== 'fail' && r.status !== 'unsupported' ? [`${r.clause}: capacity ${r.capacity} ${r.status}`] : []),
    ...(r.ratio === null && r.status !== 'unsupported' ? [`${r.clause}: no ratio, ${r.status}`] : []),
    ...(about(r, 'check.compression') && (r.capacity ?? 0) > squash * 1.001 ? [`${r.clause}: ${r.capacity} kN past A·fy = ${squash}`] : []),
    ...(about(r, 'check.flexureStrong') && (r.capacity ?? 0) > 2.1 * elastic ? [`${r.clause}: ${r.capacity} kN·m past 2.1·S·fy = ${2.1 * elastic}`] : []),
  ]);
}

describe('every section of the catalogue reaches the steel checks sound', () => {
  beforeAll(async () => { await initSolver(); }, 60_000);

  const ends = FAMILY_LIST.flatMap((f) => { const l = PROFILE_FAMILIES[f]; return [...new Set([l[0], l[l.length - 1]])].filter((p) => !!p); });
  const batches = Array.from({ length: Math.ceil(ends.length / BATCH) }, (_, i) => ends.slice(i * BATCH, (i + 1) * BATCH));

  it.each(batches.map((b, i) => [i, b] as const))('the lightest and the heaviest of each family under every code, batch %i', (_, batch) => {
    const ids = strutsOf(batch);
    const bad = STEEL_SHEET_CODE_LIST.flatMap((code) => { const read = checkerFor(code).check([...ids.keys()]); return [...ids].flatMap(([id, p]) => wrong(p, read.get(id)).map((x) => `${code} ${p.name} ${x}`)); });
    expect(bad).toEqual([]);
  }, 60_000);

  it('one in every CATALOGUE_STRIDE of them under AISC 360-22', () => {
    const profiles = ALL_PROFILES.filter((_p, k) => k % STRIDE === 0);
    for (let i = 0; i < profiles.length; i += BATCH) {
      const ids = strutsOf(profiles.slice(i, i + BATCH)), read = checkerFor('aisc360-22').check([...ids.keys()]);
      expect([...ids].flatMap(([id, p]) => wrong(p, read.get(id)).map((x) => `${p.name} ${x}`))).toEqual([]);
    }
  }, 1_800_000);
});
