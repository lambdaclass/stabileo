/**
 * The static and kinematic methods as explained documents, on the portal-frame
 * example: their structure, and their numbers against each other, against the
 * hand values of the beam mechanism and against the step-by-step analysis.
 */
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { planeModel } from '../plane-model';
import { solveReference } from '../reference';
import { solveCase } from '../plastic-common';
import { methodById } from '../methods';
import type { MethodContext } from '../registry';
import type { Block, StepDoc } from '../doc';

let ctx: MethodContext;
beforeAll(async () => {
  await modelStore.loadExample('portal-frame');
  const input = modelStore.buildSolverInput(false)!;
  ctx = { input, pm: planeModel(input), ref: solveReference(input), selection: { members: [], nodes: [] }, options: {} };
});

const blocks = (doc: StepDoc): Block[] => {
  const out: Block[] = [];
  const walk = (bs: Block[]) => bs.forEach((b) => { out.push(b); if (b.kind === 'sub') walk(b.blocks); });
  walk(doc.intro);
  doc.steps.forEach((s) => walk(s.blocks));
  return out;
};
const compare = (doc: StepDoc) => blocks(doc).flatMap((b) => (b.kind === 'compare' ? b.rows : []));

describe('plastic methods in the catalog', () => {
  it('both are in the plastic group and apply to the portal frame example, whose collapse factor the exact certificate confirms', () => {
    for (const id of ['plasticKinematic', 'plasticStatic']) {
      const m = methodById(id)!;
      expect(m.group).toBe('plastic');
      expect(m.applies(ctx)).toEqual({ ok: true });
    }
  });

  it('kinematic: GH, 5 sections, 2 independent mechanisms, beam governs at λ = 9625/135, equal to the step by step', () => {
    const doc = methodById('plasticKinematic')!.build!(ctx);
    expect(doc.steps.map((s) => s.title.key)).toEqual(['course.plastic.kin.s1', 'course.plastic.kin.s2', 'course.plastic.kin.s3', 'course.plastic.kin.s4']);
    const all = blocks(doc);
    const gh = all.find((b) => b.kind === 'calc' && b.label?.key === 'course.plastic.doc.gh');
    expect(gh && gh.kind === 'calc' && gh.result).toContain('GH = 3');
    const m = all.find((b) => b.kind === 'calc' && b.label?.key === 'course.plastic.doc.independent');
    expect(m && m.kind === 'calc' && m.subst).toBe('m = 5 - 3');
    expect(doc.steps[1].blocks.filter((b) => b.kind === 'sub')).toHaveLength(2);
    const rows = compare(doc);
    expect(rows).toHaveLength(1);
    expect(rows[0].method).toBeCloseTo(9625 / 135, 6);
    expect(Math.abs(rows[0].matrix / rows[0].method - 1)).toBeLessThan(1e-3);
    expect(all.some((b) => b.kind === 'note' && b.text.key === 'course.plastic.doc.admissible')).toBe(true);
  });

  it('a frame braced by a truss bar writes GH with the bar term, as the substitution counts it', () => {
    const input = structuredClone(ctx.input);
    const first = [...input.elements.values()][0];
    const id = Math.max(...input.elements.keys()) + 1;
    const ends = [...input.nodes.keys()].sort((a, b) => a - b);
    input.elements.set(id, { ...first, id, type: 'truss', nodeI: ends[0], nodeJ: ends[2], hingeStart: false, hingeEnd: false });
    const braced: MethodContext = { input, pm: planeModel(input), ref: solveReference(input), selection: { members: [], nodes: [] }, options: {} };
    const m = methodById('plasticKinematic')!;
    expect(m.applies(braced)).toEqual({ ok: true });
    const gh = blocks(m.build!(braced)).find((b) => b.kind === 'calc' && b.label?.key === 'course.plastic.doc.gh');
    if (!gh || gh.kind !== 'calc') throw new Error('no GH');
    expect(gh.formula).toBe('GH = 3m + m_b + r - 3n - c');
    if (!gh.subst) throw new Error('no GH substitution');
    expect(gh.subst.match(/ \+ | - /g)!.length).toBe(gh.formula.match(/ \+ | - /g)!.length);
  });

  it('static: the equations, a first lower bound below λc, trials that close on the same λc', () => {
    const doc = methodById('plasticStatic')!.build!(ctx);
    expect(doc.steps).toHaveLength(5);
    const eqs = doc.steps[1].blocks.filter((b) => b.kind === 'eq');
    expect(eqs).toHaveLength(2);
    const first = blocks(doc).find((b) => b.kind === 'calc' && b.label?.key === 'course.plastic.st.firstYield');
    const l1 = Number((first as { result: string }).result.match(/= ([\d.]+)/)![1]);
    expect(l1).toBeLessThan(9625 / 135);
    const bounds = doc.steps[4].blocks.find((b) => b.kind === 'table');
    const last = (bounds as { rows: number[][] }).rows.at(-1)!;
    expect(last[1]).toBeCloseTo(9625 / 135, 6);
    expect(last[2]).toBeCloseTo(9625 / 135, 6);
    expect(compare(doc)[0].method).toBeCloseTo(9625 / 135, 6);
  });
});

it('known wrong result: #1927 — teaching methods withhold a factor that disagrees with the certified portal', async () => {
  const teaching = await import('../../plastic/solve-limit');
  const { mpOfContext } = await import('../plastic-common');
  const sol = teaching.solveLimit(ctx.input, mpOfContext(ctx))!;
  const wrong = vi.spyOn(teaching, 'solveLimit').mockReturnValue({ ...sol, best: { ...sol.best, lambda: sol.best.lambda * 2 } });
  try {
    for (const id of ['plasticStatic', 'plasticKinematic'] as const) {
      const method = methodById(id)!;
      expect.soft(method.applies(ctx).ok).toBe(false);
      expect.soft(compare(method.build!(ctx))).toHaveLength(0);
    }
  } finally { wrong.mockRestore(); }
});

it('known wrong result: #2613 — a sampled triangular-load first yield is reported as an estimate', () => {
  modelStore.clear();
  const left = modelStore.addNode(0, 0), right = modelStore.addNode(6, 0);
  const member = modelStore.addElement(left, right, 'frame');
  modelStore.addSupport(left, 'pinned');
  modelStore.addSupport(right, 'rollerX');
  modelStore.addDistributedLoad(member, 0, -12);
  const input = modelStore.buildSolverInput(false)!;
  const beam = { input, pm: planeModel(input), ref: solveReference(input), selection: { members: [], nodes: [] }, options: {} };
  const method = methodById('plasticStatic')!;
  expect(method.applies(beam)).toMatchObject({ ok: false, issue: 758 });
  const analysis = solveCase(beam);
  const exact = 9 * Math.sqrt(3) * analysis.mp(member) / (12 * 6 ** 2);
  const sampledPeak = Math.max(...Array.from({ length: 201 }, (_, station) => {
    const t = station / 200;
    return 12 * 6 ** 2 * (t - t ** 3) / 6;
  }));
  const sampledFactor = analysis.mp(member) / sampledPeak;
  expect(analysis.incrementalResult!.steps[0].loadFactor).toBeCloseTo(sampledFactor, 12);
  expect(sampledFactor).toBeGreaterThan(exact);
  const doc = method.build!(beam);
  const first = blocks(doc).find(b => b.kind === 'calc' && b.label?.key === 'course.plastic.st.firstYield');
  if (first?.kind !== 'calc') throw new Error('Missing first yield on the triangular beam');
  expect(first.result).toBe(`\\boxed{\\widehat{\\lambda}_1 = ${Number(sampledFactor.toPrecision(4))}}`);
});
