import { describe, it, expect, beforeAll } from 'vitest';
import { parseShed, buildGenerated, generatedName } from '../../ai/capabilities/parametric';
import { placeGenerated } from '../../ai/generated-place';
import { runGlobalSolve } from '../../engine/live-calc';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { reviewFindings, seniorReview, withSteelSheet } from '../senior-review';
import { buildSheetSteps } from '../../steel-sheets/sheet';
import { drain } from '../../steel-sheets/checkers';
import { modelDigest } from '../../ai/model-digest';
import { TIE_PROFILE } from '../../ai/capabilities/chord-ties';
import { autoSizeSteel, steelWeightKg, takesProfile, type SizingPass } from '../auto-size';
import { missingSteelInputs } from '../../engine/verification-service';
import { candidateSection, catalogueProfileOf, membersFor } from '../../store/steel-optimise.svelte';
import { lightestPassing, verdictFor, candidates } from '../../engine/steel/profile-optimise';
import type { ProfileFamily } from '../../data/steel-profiles';

const SHED = { span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 }, interpretation: 'x' };

async function placed(input: Record<string, unknown> = SHED) {
  uiStore.analysisMode = 'pro';
  modelStore.clear(); historyStore.clear();
  const { spec } = parseShed(input);
  placeGenerated(spec, '2026-12-08T10:00:00Z');
  const solved = await runGlobalSolve();
  if (!(solved as { ok?: boolean }).ok) throw new Error(JSON.stringify(solved).slice(0, 900));
}

describe('a generated shed as it is built', () => {
  it('has continuous purlins held by the sheeting and a sag rod, crosses in tension only, and the thicknesses the steel check reads', () => {
    const { spec, topology } = parseShed({ ...SHED, frames: 4 });
    const g = buildGenerated(spec, topology, generatedName(spec));
    const roles = topology.members.map((m) => m.role);
    const purlins = g.json.elements.filter((_, k) => roles[k] === 'purlin') as Array<{ releaseI?: object; bracing?: { top?: unknown; bottom?: number[]; Ly?: number } }>;
    expect(purlins.every((e) => !e.releaseI && e.bracing?.top === 'continuous' && e.bracing.bottom?.[0] === 2.5 && Math.abs(e.bracing.Ly! - 2.5) < 1e-9)).toBe(true);
    const braces = g.json.elements.filter((e, k) => roles[k] === 'bracing' || (k >= topology.members.length && e.behaviour === 'tensionOnly'));
    expect(braces.length).toBeGreaterThan(topology.members.filter((m) => m.role === 'bracing').length);
    expect(braces.every((e) => e.behaviour === 'tensionOnly')).toBe(true);
    // The rest of what is added holds the bottom chords: struts from truss to truss, in both senses.
    const tieSection = g.json.sections.find((x) => x.name === TIE_PROFILE)!;
    const added = g.json.elements.slice(topology.members.length).filter((e) => e.behaviour !== 'tensionOnly');
    expect(added.length).toBeGreaterThan(0);
    expect(added.every((e) => e.sectionId === tieSection.id && e.type === 'truss')).toBe(true);
    modelStore.clear(); historyStore.clear();
    placeGenerated(spec, 'x');
    const mat = [...modelStore.materials.values()].find((m) => (m.fy ?? 0) > 100)!;
    for (const s of modelStore.sections.values()) if (s.composition) expect(missingSteelInputs(s as never, mat as never), s.name).toEqual([]);
    expect([...modelStore.elements.values()].filter((e) => (e as { bracing?: object }).bracing).length).toBe(purlins.length);
  });
});

describe('what a senior engineer would check', () => {
  beforeAll(async () => { await placed(); }, 120_000);

  it('lists what failed first, says why it matters, points at the members, and weighs the steel', async () => {
    const r = await seniorReview({ steel: true });
    const order = { fail: 0, warn: 1, pending: 2, info: 3, ok: 4 } as const;
    expect(r.items.map((i) => order[i.status])).toEqual([...r.items.map((i) => order[i.status])].sort((a, b) => a - b));
    expect(r.items.find((i) => i.key === 'lateral')).toMatchObject({ status: 'warn' });
    expect(r.items.find((i) => i.key === 'sanity-clean')?.status).toBe('ok');
    const steel = r.items.filter((i) => i.key.startsWith('steel-'));
    expect(steel.length).toBeGreaterThan(0);
    for (const i of steel.filter((x) => x.status === 'fail')) { expect(i.elementIds!.length).toBeGreaterThan(0); expect(i.why).toBeTruthy(); }
    expect(r.steelKg).toBeGreaterThan(1000);
    expect(r.planAreaM2).toBeCloseTo(12 * 10, 0);
    // The steel goes to the steel sheet, not to the AI: it would resize by eye.
    expect(reviewFindings(r).length).toBe(r.items.filter((i) => (i.status === 'fail' || i.status === 'warn') && !i.key.startsWith('steel-')).length);
  });

  it('hands the AI the failing members by id, the worst ratio and deflection, and the model in numbers', async () => {
    const r = await seniorReview({ steel: true });
    const failing = r.items.filter((i) => (i.status === 'fail' || i.status === 'warn') && i.elementIds?.length && !i.key.startsWith('steel-'));
    const lines = reviewFindings(r);
    for (const i of failing) expect(lines.some((l) => l.includes(`[members ${[...new Set(i.elementIds!)].sort((a, b) => a - b)[0]}`))).toBe(true);
    // The failing profiles are the steel sheet's to correct: the AI is not handed them to resize by eye.
    const steelFails = r.items.filter((i) => i.key.startsWith('steel-') && i.status === 'fail');
    expect(steelFails.length).toBeGreaterThan(0);
    for (const i of steelFails) expect(lines.some((l) => l.includes(i.title))).toBe(false);
    expect(r.utilization!.ratio).toBeGreaterThan(0);
    expect(r.utilization!.elementIds.length).toBeGreaterThan(0);
    const digest = modelDigest(r);
    expect(digest).toMatch(/^Largest displacement: [\d.]+ mm at node \d+\./);
    expect(digest).toContain(`Highest code-check ratio: ${r.utilization!.ratio.toFixed(2)} in ${r.utilization!.name}`);
    expect(digest).toContain('Not passing or to review:');
    expect(modelDigest(r, false)).not.toContain('Not passing or to review:');
  });

  it('on the draft\'s starting profiles, gathers the sections that do not pass into one notice to size them', async () => {
    const plain = await seniorReview({ steel: true });
    const fails = plain.items.filter((i) => i.key.startsWith('steel-') && i.status === 'fail');
    expect(fails.length).toBeGreaterThan(0);
    const r = await seniorReview({ startingProfiles: true, steel: true });
    expect(r.items.filter((i) => i.key.startsWith('steel-') && i.status === 'fail')).toEqual([]);
    const notice = r.items.find((i) => i.key === 'steel-unsized')!;
    expect(notice.status).toBe('warn');
    expect(notice.detail!.split(' · ')).toHaveLength(fails.length);
    expect(new Set(notice.elementIds)).toEqual(new Set(fails.flatMap((f) => f.elementIds!)));
  });

  it('leaves the profiles unchecked unless asked, and reads them from the steel sheet when asked', async () => {
    const plain = await seniorReview();
    expect(plain.items.filter((i) => i.key.startsWith('steel-'))).toEqual([]);
    expect(plain.steelChecked).toBeFalsy();
    expect(plain.items.find((i) => i.key === 'lateral')).toBeTruthy();
    const sheet = drain(buildSheetSteps('cirsoc301-2018'));
    const r = withSteelSheet(plain, sheet);
    expect(r.steelChecked).toBe(true);
    const failing = sheet.groups.filter((g) => g.verdict === 'fail' || (g.ratio ?? 0) > 1);
    expect(failing.length).toBeGreaterThan(0);
    const fails = r.items.filter((i) => i.key.startsWith('steel-') && i.status === 'fail');
    expect(new Set(fails.flatMap((i) => i.elementIds!))).toEqual(new Set(failing.flatMap((g) => g.elementIds)));
    expect(r.utilization!.ratio).toBe(Math.max(...sheet.groups.map((g) => g.ratio ?? 0)));
    expect(r.items.filter((i) => !i.key.startsWith('steel-'))).toEqual(plain.items.filter((i) => !i.key.startsWith('steel-')));
    const order = { fail: 0, warn: 1, pending: 2, info: 3, ok: 4 } as const;
    expect(r.items.map((i) => order[i.status])).toEqual([...r.items.map((i) => order[i.status])].sort((a, b) => a - b));
    expect(reviewFindings(r)).toEqual(reviewFindings(plain));
    const starting = withSteelSheet(plain, sheet, true);
    expect(starting.items.filter((i) => i.key.startsWith('steel-') && i.status === 'fail')).toEqual([]);
    expect(starting.items.find((i) => i.key === 'steel-unsized')?.detail!.split(' · ')).toHaveLength(failing.length);
  });

  it('searches a large group on its most demanded members and finds what the exhaustive search finds', () => {
    const chords = [...modelStore.elements.values()].filter((e) => modelStore.sections.get(e.sectionId)!.name === 'IPE 100');
    const ids = chords.map((e) => e.id);
    expect(ids.length).toBeGreaterThan(16);
    const sec = modelStore.sections.get(chords[0]!.sectionId)!;
    const profile = catalogueProfileOf(sec)!;
    const { members } = membersFor(ids);
    const material = modelStore.materials.get(chords[0]!.materialId)!;
    const criteria = { sectionOf: (p: Parameters<typeof candidateSection>[0]) => candidateSection(p) as never };
    const fast = lightestPassing(profile.family as ProfileFamily, members, material, criteria);
    const exhaustive = candidates(criteria, profile.family as ProfileFamily).find((p) => verdictFor(p, members, material, criteria)?.passes);
    expect(fast.chosen?.profile.name).toBe(exhaustive?.name);
  });
});

describe('sizing the steel by the code checks', () => {
  it('converges pass by pass to sections that all pass, saying each pass', { timeout: 300_000 }, async () => {
    await placed();
    const before = steelWeightKg();
    const passes: SizingPass[] = [];
    const run = await autoSizeSteel((p) => passes.push(p));
    expect(run.converged).toBe(true);
    expect(passes.length).toBe(run.passes.length);
    expect(passes[0]!.changed.length).toBeGreaterThan(0);
    expect(passes.at(-1)!.changed).toEqual([]);
    expect(passes.at(-1)!.unresolved).toEqual([]);
    expect(before).toBeGreaterThan(0);
    const r = await seniorReview({ steel: true });
    expect(r.items.filter((i) => i.key.startsWith('steel-') && i.status === 'fail')).toEqual([]);
    expect(r.items.find((i) => i.key === 'steel-ok')).toBeTruthy();
    expect(r.items.find((i) => i.key === 'deflection')?.status).toBe('ok');
  });
});

describe('a section swinging between two profiles', () => {
  it('keeps the heavier once it swings back, never goes lighter again, and still goes up when its forces ask', () => {
    const h = { had: new Map<number, Set<string>>(), settled: new Set<number>() };
    const p = (name: string, weight: number) => ({ name, weight });
    expect(takesProfile(h, 1, p('UPN 140', 16), p('UPN 160', 18.8))).toBe(true);
    expect(takesProfile(h, 1, p('UPN 160', 18.8), p('UPN 140', 16))).toBe(false);
    expect(h.settled.has(1)).toBe(true);
    expect(takesProfile(h, 1, p('UPN 160', 18.8), p('UPN 120', 13.4))).toBe(false);
    expect(takesProfile(h, 1, p('UPN 160', 18.8), p('UPN 180', 22))).toBe(true);
    expect(takesProfile(h, 2, p('IPE 140', 12.9), p('IPE 120', 10.4))).toBe(true);
  });
});
