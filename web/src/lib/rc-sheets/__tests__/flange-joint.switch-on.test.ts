import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import * as project from '../../store/design-data';
import { jointFormKey } from '../../store/rc-sheets-view.svelte';
import RcFlangeJoint from '../../../components/pro/rc-sheets/RcFlangeJoint.svelte';
import { meshArea } from '../bars';
import { beamRow } from '../beam-row';
import { readSheetRecord } from '../../model/active-sheet-option-reader';
import { checkFlangeJoint } from '../flange-joint-check';
import { withFlangeJointSteps, type FlangeJointContext } from '../flange-joint';
import { makeFmt } from '../format';
import { slabPlan } from '../slab-plan';
import { slabRow } from '../slab-row';

const fmt = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, diameters: [8, 10, 12, 16, 20] };
const section = (x: number) => ({ x, pos: { value: 60 }, neg: { value: 40 }, nPos: 0, nNeg: 0 });

function joint(review?: FlangeJointContext) {
  const beam = beamRow({
    key: 'beam:1:0', name: 'V1', level: 'N1', length: 5, b: 0.3, h: 0.6,
    line: { startNode: 1, endNode: 2, group: 1, index: 0, spans: 1, lineName: 'V1' },
    start: section(0), span: section(2.5), end: section(5), negAny: { value: 40 }, nNegAny: 0,
    vu: { value: 100 }, nAtV: 0, tu: { value: 0 }, flange: { kind: 'T', bf: 1.5, hf: 0.15 },
    combos: review ? [{
      combo: 'U', mStart: -40, mSpan: 60, mEnd: -40, mPos: 60, mNeg: 40, nStart: 0, nSpan: 0, nEnd: 0, v: 100, nV: 0, t: 0,
      stations: [
        { x: 0, m: -40, n: 0, v: 100, t: 0, shear: true },
        { x: 1.5, m: 35, n: 0, v: 45, t: 0, shear: true },
        { x: 2.5, m: 60, n: 0, v: 0, t: 0, shear: true },
        { x: 5, m: -40, n: 0, v: 100, t: 0, shear: true },
      ],
    }] : [],
  }, { ...ctx, stirrupDia: 8, torsion: 'equilibrium' }, undefined, fmt);
  const nodes = new Map([[1, { x: 4, y: 5, z: 3 }], [2, { x: 4, y: 0, z: 3 }]]);
  const panels = [0, 4].map((x0) => slabRow({
    key: 's' + x0, name: 'L' + x0, level: 'N1', h: 0.15, lx: 4, ly: 5,
    bounds: { x0, x1: x0 + 4, y0: 0, y1: 5, z: 3 },
    m: { bottomX: { value: 8 }, bottomY: { value: 5 }, topX: { value: 12 }, topY: { value: 6 } },
  }, ctx, undefined, fmt));
  if (review) {
    beam.isAdopted = true;
    beam.demand.flange!.sides = [{ hf: 0.15, clear: 3.7 }, { hf: 0.15, clear: 3.7 }];
    beam.demand.slabs = [{ side: 1, hf: 0.15, top: 0 }, { side: -1, hf: 0.15, top: 0 }];
    for (const panel of panels) {
      panel.isAdopted = true;
      panel.demand.combos = [{ combo: 'U', bottomX: 8, bottomY: 5, topX: 12, topY: 6, qx: 0, qy: 0 }];
      panel.adopted = { ...panel.adopted, topX: { dia: 12, spacing: 0.15 } };
    }
  }
  const beams = [0, 4, 8].map((x) => ({ x1: x, y1: 0, x2: x, y2: 5, b: 0.3, kind: 'beam' as const }));
  const plan = slabPlan('N1', panels, { level: 'N1', beams, columns: [] }, { ...ctx, bent: false });
  const pk = plan.packages.find((p) => p.kind === 'support' && p.dir === 'x')!;
  const read = () => withFlangeJointSteps([beam], panels, [plan], nodes, fmt, review)[0]!;
  return { beam, nodes, panels, plan, pk, read };
}

describe('nominal reinforcement across an interior web–flange joint', () => {
  it('follows both panels on a reversed span without approving the joint or altering the cached row', () => {
    const { beam, panels, pk, read } = joint();
    const original = structuredClone(beam);
    const row = read(), group = row.steps.at(-1)!;
    expect(group.title).toBe('rcSheets.v.flangeJoint');
    expect(group.steps[1]).toMatchObject({ label: 'rcSheets.g.proposal', value: `A⊥ = ${fmt(meshArea(pk.bars))} cm²/m` });
    expect(group.steps.some((s) => s.ok === true)).toBe(false);
    expect(row.verifications.find((v) => v.label === group.title)?.ok).toBe(false);
    expect(row.verifications).toBe(beam.verifications);
    expect(row.status).toBe(beam.status);
    panels[0]!.isAdopted = true;
    const label = () => read().steps.at(-1)!.steps[1]!.label;
    expect(label()).toBe('rcSheets.g.proposal');
    panels[1]!.isAdopted = true;
    expect(label()).toBe('rcSheets.s.adopted');
    panels[0]!.adopted = { ...panels[0]!.adopted, topX: { ...pk.bars, spacing: pk.bars.spacing / 2 } };
    expect(label()).toBe('rcSheets.g.proposal');
    expect(beam).toEqual(original);
  });

  it('flags a nominal shortfall before rounding and checks both projected reaches', () => {
    const { beam, pk, read } = joint();
    beam.req.avf = meshArea(pk.bars) + 1e-8;
    pk.reach[1]!.length = 0.05;
    pk.to = pk.runs[0]!.to = pk.reach[1]!.at + 0.05;
    const steps = read().steps.at(-1)!.steps;
    expect(steps[1]!.ok).toBe(false);
    expect(steps[2]!.ok).toBe(false);
  });

  it.each([
    ['edge', ({ beam }) => { beam.demand.flange!.kind = 'L'; }],
    ['own flange', ({ beam }) => { beam.demand.flange!.own = true; }],
    ['skew', ({ nodes }) => { nodes.get(1)!.x += 0.1; }],
    ['wrong level', ({ nodes }) => { nodes.get(1)!.z = 2; }],
    ['offset panels', ({ panels }) => { panels[0]!.demand.mid = 0.2; }],
    ['partial panel', ({ panels }) => { panels[1]!.demand.bounds!.y0 = 1; }],
    ['opening', ({ panels }) => { panels[0]!.demand.openings = [[]]; }],
    ['missing forces', ({ panels }) => { panels[1]!.demand.missing = ['U']; }],
    ['partial strip', ({ pk }) => { pk.band.to -= 1; }],
    ['interrupted run', ({ pk }) => { pk.runs[0]!.from = 4; }],
    ['ambiguous package', ({ pk, plan }) => { plan.packages.push(pk); }],
    ['missing development', ({ plan }) => { plan.anchorage = []; }],
    ['nonfinite reach', ({ pk }) => { pk.reach[0]!.length = Infinity; }],
    ['overflowing diameter', ({ pk, plan }) => { plan.anchorage[0]!.dia = pk.bars.dia = Number.MAX_VALUE; }],
    ['overflowing bar count', ({ pk }) => { pk.bars.spacing = Number.MIN_VALUE; }],
    ['nonfinite area requirement', ({ beam }) => { beam.req.avf = NaN; }],
    ['invalid count', ({ pk }) => { pk.count = Number.MAX_SAFE_INTEGER + 1; }],
  ] as [string, (fixture: ReturnType<typeof joint>) => void][])('leaves the row alone for %s', (_, change) => {
    const fixture = joint();
    change(fixture);
    expect(fixture.read()).toBe(fixture.beam);
  });
});

const stated = { casting: 'monolithic-normal', developed: true, vu: 88.2, nu: 31.5, basis: '1' } as const;
const sectionData = { vu: 70, fc: 20, hf: 0.15, area: 6, reserved: 2.5, straight: 0.4, ld: 0.35 };

function confirmed() {
  const context: FlangeJointContext = { cover: 0.025, fy: 420, fc: () => 25, combinations: [{ name: 'U', factors: [{ caseId: 1, factor: 1.4 }] }] };
  const fixture = joint(context);
  const first = fixture.read();
  expect(first.jointReview?.basis).toBeTruthy();
  const input = { ...stated, basis: first.jointReview!.basis };
  context.inputs = { [first.key]: input };
  return { ...fixture, context, input, first };
}

describe('CIRSOC 201-2025 §22.9 on an adopted interior joint', () => {
  it('reserves slab steel, adds net tension and keeps the larger shear and the concrete limit', () => {
    const r = checkFlangeJoint(stated, sectionData)!;
    expect(r.avf).toBeCloseTo(2);
    expect(r.an).toBe(1);
    expect(r.required).toBeCloseTo(5.5);
    expect(r.cap).toBe(450);
    expect(r.ok).toBe(true);
    expect(checkFlangeJoint({ ...stated, vu: 1, nu: 0 }, sectionData)?.vu).toBe(70);
    expect(checkFlangeJoint(stated, { ...sectionData, fc: 60 })?.cap).toBeCloseTo(618.75);
    for (const change of [{ vu: 451, area: 40 }, { area: 5.499999 }, { straight: 0.34999 }]) {
      expect(checkFlangeJoint(stated, { ...sectionData, ...change })?.ok).toBe(false);
    }
    expect(checkFlangeJoint({ ...stated, nu: Number.MAX_VALUE }, sectionData)?.ok).toBe(false);
    expect(checkFlangeJoint(stated, { ...sectionData, hf: Number.MAX_VALUE })).toBeUndefined();
  });

  it('changes just the reviewed check, never the cached row, and keeps unrelated failures', () => {
    const { beam, context, input, first, read } = confirmed();
    const label = 'rcSheets.v.flangeJoint';
    const checked = read();
    expect(checked.verifications.find((v) => v.label === label)?.ok).toBe(true);
    expect(first.verifications).toBe(beam.verifications);
    expect(beam.verifications.find((v) => v.label === label)?.ok).toBe(false);
    expect(checked.verifications.filter((v) => v.label !== label)).toEqual(beam.verifications.filter((v) => v.label !== label));
    beam.verifications.push({ label: 'rcSheets.v.forcesMissing', ok: false });
    expect(read().status).toBe('fail');
    context.inputs![beam.key] = { ...input, nu: 900 };
    expect(read().verifications.find((v) => v.label === label)?.ok).toBe(false);
    delete context.inputs![beam.key];
    expect(read()).toEqual(first);
  });

  it('requires fresh confirmation for an interior force change even when all peaks stay the same', () => {
    const { beam, context, input, read } = confirmed();
    const combo = beam.demand.combos[0]!;
    const before = read();
    expect(before.status).toBe('ok');
    combo.stations![1]!.v = 55;
    expect(combo.v).toBe(100);
    const stale = read();
    expect(stale.jointReview?.basis).toBeTruthy();
    expect(stale.jointReview!.basis).not.toBe(input.basis);
    expect(stale.jointReview!.input).toBeUndefined();
    expect(stale.verifications).toBe(beam.verifications);
    expect(stale.status).toBe('fail');
    context.inputs![beam.key] = { ...input, basis: stale.jointReview!.basis };
    expect(read().verifications).toEqual(before.verifications);
  });

  it('checks a saved review against the forces after reloading the sheet', () => {
    const { beam, context, input, read } = confirmed();
    const saved = JSON.stringify({ adopted: {}, flangeJoints: { [beam.key]: input } });
    context.inputs = readSheetRecord(JSON.parse(saved)).rcSheets!.flangeJoints!;
    expect(read().status).toBe('ok');
    beam.demand.combos[0]!.stations![1]!.m = 36;
    expect(read().jointReview?.input).toBeUndefined();
    expect(read().status).toBe('fail');
  });

  it.each(['missing', 'empty'])('withholds review for %s station data', (kind) => {
    const { beam, read } = confirmed();
    beam.demand.combos[0]!.stations = kind === 'empty' ? [] : undefined;
    expect(read().jointReview).toBeUndefined();
    expect(read().status).toBe('fail');
  });

  it('rejects a station count that would overflow the hash buffer before allocating it', () => {
    const { beam, read } = confirmed();
    beam.demand.combos[0]!.stations!.length = 2 ** 26;
    expect(read().jointReview).toBeUndefined();
    expect(read().status).toBe('fail');
  });

  it.each(['x', 'm', 'n', 'v', 't'] as const)('withholds review for a nonfinite station %s', (key) => {
    const { beam, read } = confirmed();
    beam.demand.combos[0]!.stations![1]![key] = NaN;
    expect(read().jointReview).toBeUndefined();
    expect(read().status).toBe('fail');
  });

  it('never credits bars terminating in the web and retains the original concrete guard', () => {
    const { plan, pk, beam, read } = confirmed();
    const s = plan.supports.find((s) => s.below === pk.panels[0] && s.above === pk.panels[1])!;
    const strip = plan.checks.find((c) => c.where === s.id)!;
    const before = read();
    strip.provided *= 3;
    expect(read()).toEqual(before);
    beam.verifications.find((v) => v.label === 'rcSheets.v.flangeJoint')!.ratio = 1.01;
    expect(read().verifications.find((v) => v.label === 'rcSheets.v.flangeJoint')?.ok).toBe(false);
    strip.ok = false;
    expect(read().jointReview).toBeUndefined();
  });

  it('leaves both force inputs and confirmations empty on first review', () => {
    const { first } = confirmed();
    const { body } = render(RcFlangeJoint, { props: { row: first, review: first.jointReview! } });
    expect(body.match(/type="number"/g)).toHaveLength(2);
    expect(body.match(/type="checkbox"/g)).toHaveLength(2);
    expect(body).not.toMatch(/<input[^>]+(?:checked|value=)/);
    expect(body).toContain('disabled');
  });

  it('retains drafts only while the review basis and the saved confirmation match', () => {
    const { first, beam, read, context } = confirmed();
    const reviewed = read();
    expect(jointFormKey(read())).toEqual(jointFormKey(reviewed));
    expect(jointFormKey(first)).not.toEqual(jointFormKey(reviewed));
    delete context.inputs![beam.key];
    expect(jointFormKey(read())).toEqual(jointFormKey(first));
    beam.demand.combos[0]!.stations![1]!.v++;
    expect(jointFormKey(read())).not.toEqual(jointFormKey(first));
  });

  it('allows removal of a stale confirmation without using it to fill the form', () => {
    const { beam, read, input } = confirmed();
    const stored = vi.spyOn(project, 'storedDesignData').mockReturnValue({
      version: 1, rcSheets: { version: 1, adopted: {}, flangeJoints: { [beam.key]: input } },
    });
    try {
      beam.demand.combos[0]!.stations![1]!.v++;
      const row = read();
      const { body } = render(RcFlangeJoint, { props: { row, review: row.jointReview } });
      expect(body).toContain('rc-joint-remove');
      expect(body).not.toMatch(/<input[^>]+(?:checked|value=)/);
      beam.demand.combos[0]!.stations = [];
      const ineligible = render(RcFlangeJoint, { props: { row: read(), review: undefined } }).body;
      expect(ineligible).toContain('rc-joint-remove');
      expect(ineligible).not.toContain('<input');
    } finally {
      stored.mockRestore();
    }
  });

  it('round trips only complete, finite, explicit confirmations, including zero tension', () => {
    const input = { ...stated, nu: 0 };
    const read = (x: unknown) => readSheetRecord(JSON.parse(JSON.stringify({ adopted: {}, flangeJoints: { 'beam:1:0': x } }))).rcSheets?.flangeJoints;
    expect(read(input)).toEqual({ 'beam:1:0': input });
    for (const change of [{ nu: undefined }, { nu: -1 }, { nu: Infinity }, { vu: 0 }, { vu: '1' }, { developed: false }, { basis: '' }, { casting: 'unknown' }]) {
      expect(read({ ...input, ...change })).toBeUndefined();
    }
  });

  it.each([
    ['other steel', ({ context }) => { context.fy = 500; }],
    ['unknown concrete', ({ context }) => { context.fc = () => undefined; }],
    ['weaker slab', ({ context }) => { context.fc = (key) => key === 's0' ? 20 : 25; }],
    ['unadopted beam', ({ beam }) => { beam.isAdopted = false; }],
    ['unadopted panel', ({ panels }) => { panels[1]!.isAdopted = false; }],
    ['moved station', ({ beam }) => { beam.demand.combos[0]!.stations![1]!.x += 0.01; }],
    ['changed moment below display precision', ({ beam }) => { beam.demand.combos[0]!.stations![1]!.m += 1e-10; }],
    ['changed axial force', ({ beam }) => { beam.demand.combos[0]!.stations![1]!.n = -2; }],
    ['changed torsion', ({ beam }) => { beam.demand.combos[0]!.stations![1]!.t = 1; }],
    ['changed shear applicability', ({ beam }) => { beam.demand.combos[0]!.stations![1]!.shear = false; }],
    ['reordered stations', ({ beam }) => { beam.demand.combos[0]!.stations!.reverse(); }],
    ['removed station', ({ beam }) => { beam.demand.combos[0]!.stations!.splice(1, 1); }],
    ['changed forces', ({ beam }) => { beam.demand.combos[0]!.v++; }],
    ['missing combination', ({ panels }) => { panels[0]!.demand.combos = []; }],
    ['seismic combination', ({ beam }) => { beam.demand.combos[0]!.seismic = true; }],
    ['asymmetric flange', ({ beam }) => { beam.demand.flange!.sides![0]!.clear = 0.5; }],
    ['unknown lap location', ({ pk }) => { pk.shape.laps = { count: 1, length: 0.45 }; }],
    ['truncated straight leg', ({ pk }) => { pk.shape.pts[2]![0] -= 0.1; }],
    ['insufficient reach', ({ pk }) => { pk.reach[1]!.needed = 10; }],
    ['different beam bars', ({ beam }) => { beam.adopted.stirrups.spacing /= 2; }],
  ] as [string, (f: ReturnType<typeof confirmed>) => void][])('does not reuse confirmation after %s', (_, change) => {
    const f = confirmed();
    change(f);
    expect(f.read().verifications.find((v) => v.label === 'rcSheets.v.flangeJoint')?.ok).toBe(false);
  });
});
