import { describe, it, expect } from 'vitest';
import {
  bentUpPermitted, generateBeamBars, mergeStirrupZones, theoreticalCutoff,
  type BeamGenerationInput, type BentUpPolicy, type MomentStation, type StirrupZone,
} from '../generate-beam';

/** Parabolic sagging envelope with hogging at both ends — a typical interior span. */
function envelope(L = 6, mMid = 200, mEnd = 150, v = 180): MomentStation[] {
  const out: MomentStation[] = [];
  for (let i = 0; i <= 10; i++) {
    const x = (i / 10) * L;
    const s = x / L;
    out.push({
      x, axialCompression: 0,
      mPos: Math.max(0, mMid * 4 * s * (1 - s)),
      mNeg: Math.max(0, mEnd * (1 - 4 * s * (1 - s))),
      v: v * Math.abs(1 - 2 * s),
    });
  }
  return out;
}

function input(over: Partial<BeamGenerationInput> = {}): BeamGenerationInput {
  return {
    elementId: 7, L: 6, b: 0.30, h: 0.60, d: 0.55, cover: 0.025, stirrupDia: 8,
    fc: 25, fy: 420, maxAggregateSizeMm: 20, edition: '2025',
    stations: envelope(), supportI: 'continuous', supportJ: 'continuous',
    bottom: { count: 6, diameterMm: 20 },
    topStart: { count: 4, diameterMm: 16 },
    topEnd: { count: 4, diameterMm: 16 },
    lateralSystem: false,
    ld: (d) => 0.04 * d,
    origin: { x: 0, y: 0, z: 0 }, axis: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 0, z: 1 },
    bentUp: { seismicDesign: 'notRequired', optOut: false, assumption: 'Zona sísmica 0' },
    ...over,
  };
}

// ─── D13c ────────────────────────────────────────────────────────

describe('D13c — when bent-up bars may be generated', () => {
  const p = (o: Partial<BentUpPolicy>): BentUpPolicy =>
    ({ seismicDesign: 'unstated', optOut: false, ...o });

  it('refuses when the project has not stated whether seismic design applies', () => {
    // The rule that matters: absence of seismic load cases is NOT sufficient. A model
    // whose author has not added the seismic case yet is indistinguishable from one in a
    // non-seismic jurisdiction.
    const d = bentUpPermitted(p({ seismicDesign: 'unstated' }), '2025');
    expect(d.permitted).toBe(false);
    expect(d.reason).toMatch(/indistinguible de uno en jurisdicción no sísmica/);
  });

  it('permits when the project explicitly states seismic design does not apply', () => {
    const d = bentUpPermitted(
      p({ seismicDesign: 'notRequired', assumption: 'Zona sísmica 0' }), '2025');
    expect(d.permitted).toBe(true);
    expect(d.reason).toMatch(/Zona sísmica 0/);
  });

  it('defers to the 103 Part II adapter in a seismic project', () => {
    expect(bentUpPermitted(p({ seismicDesign: 'required' }), '2025').permitted).toBe(false);
    expect(bentUpPermitted(
      p({ seismicDesign: 'required', seismicAdapterPermits: true }), '2025').permitted).toBe(true);
    expect(bentUpPermitted(
      p({ seismicDesign: 'required', seismicAdapterPermits: false }), '2025').permitted).toBe(false);
  });

  it('honours the project opt-out over everything', () => {
    const d = bentUpPermitted(
      p({ seismicDesign: 'notRequired', optOut: true }), '2025');
    expect(d.permitted).toBe(false);
    expect(d.reason).toMatch(/desactivadas/);
  });

  it('always gives a reason and cites the right edition', () => {
    for (const s of ['required', 'notRequired', 'unstated'] as const) {
      for (const ed of ['2025', '2005'] as const) {
        const d = bentUpPermitted(p({ seismicDesign: s }), ed);
        expect(d.reason.length).toBeGreaterThan(20);
        expect(d.refs.find((r) => r.regulation === 'cirsoc-201')?.edition).toBe(ed);
      }
    }
  });
});

// ─── Cut-offs ────────────────────────────────────────────────────

describe('§9.7.3 cut-off computation', () => {
  const st = envelope();

  it('finds the point where the envelope drops to the retained capacity', () => {
    const x = theoreticalCutoff(st, 'mPos', 200, 0.5, 3, 0);
    expect(x).not.toBeNull();
    expect(x!).toBeGreaterThan(0);
    expect(x!).toBeLessThan(3);
  });

  it('returns null when the envelope never drops that far', () => {
    expect(theoreticalCutoff(st, 'mPos', 200, 0.0, 3, 2.9)).toBeNull();
  });
});

// ─── Stirrup zones ───────────────────────────────────────────────

describe('stirrup zone merging', () => {
  const z = (from: number, to: number, spacing: number,
    reason: StirrupZone['reason'] = 'shear'): StirrupZone =>
    ({
      from, to, spacing, diameterMm: 8, legs: 2, reason, refs: [],
      // Table 9.7.6.2.2 fields the zone now carries. Row 1's across-width limit for a
      // 300 mm web is 400 mm against 242 mm between two leg centres, so 2 legs are legal.
      acrossMax: 0.400, row: 'row1',
    });

  it('lets the tighter spacing win over an overlap', () => {
    // Two overlapping zones with different spacings would be an undrawable instruction.
    const merged = mergeStirrupZones([z(0, 6, 0.30, 'minimum'), z(0, 1.2, 0.15)], 6);
    expect(merged[0].spacing).toBeCloseTo(0.15, 9);
    expect(merged[0].to).toBeCloseTo(1.2, 9);
    expect(merged[1].spacing).toBeCloseTo(0.30, 9);
  });

  it('produces contiguous, non-overlapping zones covering the span', () => {
    const merged = mergeStirrupZones(
      [z(0, 6, 0.30, 'minimum'), z(0, 1.2, 0.15), z(4.8, 6, 0.15)], 6);
    expect(merged[0].from).toBeCloseTo(0, 9);
    expect(merged[merged.length - 1].to).toBeCloseTo(6, 9);
    for (let i = 1; i < merged.length; i++) {
      expect(merged[i].from).toBeCloseTo(merged[i - 1].to, 9);
    }
  });

  it('coalesces adjacent identical zones', () => {
    const merged = mergeStirrupZones([z(0, 3, 0.20), z(3, 6, 0.20)], 6);
    expect(merged).toHaveLength(1);
    expect(merged[0].to).toBeCloseTo(6, 9);
  });

  it('clamps zones to the span', () => {
    const merged = mergeStirrupZones([z(-1, 7, 0.20)], 6);
    expect(merged[0].from).toBeCloseTo(0, 9);
    expect(merged[0].to).toBeCloseTo(6, 9);
  });

  it('returns nothing for no input', () => {
    expect(mergeStirrupZones([], 6)).toEqual([]);
  });
});

// ─── End-to-end generation ───────────────────────────────────────

describe('beam bar generation', () => {
  it('known wrong result: #2670 checks the actual end and diameter of a fused cutoff bar', () => {
    const beam = generateBeamBars(input());
    const cut = beam.cutoffs.find(c => c.legality !== 'illegal')!;
    expect(cut).toBeDefined();
    const original = beam.bars.find(bar => bar.segments.some(segment =>
      segment.start.x === cut.actual || segment.end.x === cut.actual))!;
    expect(original).toBeDefined();
    const placed = { ...original, id: 'through' };
    const others = [...beam.bars.filter(bar => bar !== original), ...beam.transverse.map(piece => piece.path)];
    const sources = new Map([[placed.id, new Set([original.id])]]);
    const check = (replacement: typeof placed, identities = sources) =>
      beam.checkPlacedCuts([...others, replacement], identities).cuts.find(c => c.actual === cut.actual)!.legality;
    expect(check(placed)).toBe(cut.legality);
    expect(check(placed, new Map())).toBe('illegal');
    expect(check({ ...placed, diameterMm: original.diameterMm / 2 })).toBe('illegal');
    const moved = placed.segments.map(segment => ({ ...segment,
      start: { ...segment.start, x: segment.start.x + cut.actual },
      end: { ...segment.end, x: segment.end.x + cut.actual },
    }));
    expect(check({ ...placed, segments: moved })).toBe('illegal');
  });

  it.each([true, false])('known wrong result: #2670 checks both new ends of a locked through-bar with an empty plan %s', empty => {
    const data = input(empty ? {
      bottom: { count: 2, diameterMm: 20 },
      topStart: { count: 2, diameterMm: 16 }, topEnd: { count: 2, diameterMm: 16 },
      topPurpose: { start: 'stirrupHanger', end: 'stirrupHanger' },
    } : {});
    const beam = generateBeamBars(data);
    expect(beam.cutoffs.length === 0).toBe(empty);
    const bar = beam.bars.find(b => b.id.includes('bot-cont'))!;
    expect(bar.segments).toHaveLength(1);
    const paths = [...beam.bars, ...beam.transverse.map(s => s.path)];
    const cuts = (start: number, end: number) => {
      const segment = bar.segments[0]!;
      const shortened = { ...bar, segments: [{ ...segment, start: { ...segment.start, x: start }, end: { ...segment.end, x: end }, length: end - start }] };
      return beam.checkPlacedCuts(paths.map(b => b === bar ? shortened : b)).cuts;
    };
    for (const x of [2.1, 4.1]) expect(cuts(2.1, 4.1).find(c => c.actual === x)?.legality).toBe('illegal');
    expect(cuts(0, data.L).filter(c => c.legality === 'illegal')).toHaveLength(beam.cutoffs.filter(c => c.legality === 'illegal').length);
    expect(cuts(0.001, data.L).find(c => c.actual === 0.001)?.legality).toBe('illegal');
  });

  it('recognizes a declared lap only while both final pieces cover it at the declared separation', () => {
    const beam = generateBeamBars(input({
      bottom: { count: 2, diameterMm: 20 }, topPurpose: { start: 'stirrupHanger', end: 'stirrupHanger' },
    }));
    const [left, right] = beam.bars.filter(b => b.id.includes('bot-cont'));
    const segment = (bar: typeof left, x0: number, x1: number) => {
      const base = bar!.segments[0]!;
      const start = { ...base.start, x: x0 }, end = { ...base.end, x: x1 };
      return { ...bar!, segments: [{ ...base, start, end, length: x1 - x0 }] };
    };
    const a = segment(left, -0.1, 4), b = segment(right, 2, 6.1);
    const p = a.segments[0]!.end, q = b.segments[0]!.start;
    const lap = { fromBarId: a.id, toBarId: b.id, from: q, to: p, offset: Math.hypot(q.y - p.y, q.z - p.z) };
    const ends = (bars: typeof a[], offset: number) => beam.checkPlacedCuts(bars, undefined, [{ ...lap, offset }]).cuts.map(c => c.actual);
    expect(ends([a, b], lap.offset)).toEqual([]);
    expect(ends([a], lap.offset)).toEqual([4]);
    expect(ends([segment(left, -0.1, 3.9), b], lap.offset).sort()).toEqual([2, 3.9]);
    expect(ends([a, b], lap.offset / 2).sort()).toEqual([2, 4]);
  });

  it('generates physical bars, cut-offs and stirrup zones', () => {
    const g = generateBeamBars(input());
    expect(g.bars.length).toBeGreaterThan(0);
    expect(g.cutoffs.length).toBeGreaterThan(0);
    expect(g.stirrupZones.length).toBeGreaterThan(0);
    expect(g.trace.length).toBeGreaterThan(3);
  });

  it('continues one quarter of the positive steel into a continuous support', () => {
    const g = generateBeamBars(input({ supportI: 'continuous', supportJ: 'continuous' }));
    // 6 bars, 1/4 -> ceil(1.5) = 2, floored at 2.
    const cont = g.bars.filter((b) => b.id.includes('bot-cont'));
    expect(cont).toHaveLength(2);
    expect(g.trace.join(' ')).toMatch(/1\/4 mínimo/);
  });

  it('continues one third into a simple support', () => {
    const g = generateBeamBars(input({ supportI: 'simple' }));
    // 6 bars, 1/3 -> 2.
    expect(g.bars.filter((b) => b.id.includes('bot-cont'))).toHaveLength(2);
    expect(g.trace.join(' ')).toMatch(/1\/3 mínimo/);
  });

  it('never continues fewer than two bars', () => {
    const g = generateBeamBars(input({ bottom: { count: 3, diameterMm: 16 } }));
    expect(g.bars.filter((b) => b.id.includes('bot-cont')).length).toBeGreaterThanOrEqual(2);
  });

  it('extends continuing bottom bars past the support face', () => {
    const g = generateBeamBars(input());
    const cont = g.bars.find((b) => b.id.includes('bot-cont'))!;
    // 6 m span plus 150 mm each side.
    expect(cont.cuttingLength).toBeCloseTo(6.3, 6);
  });

  it('anchors with hooks when the beam is part of the lateral system', () => {
    const plain = generateBeamBars(input({ lateralSystem: false }));
    const lateral = generateBeamBars(input({ lateralSystem: true }));
    const pc = plain.bars.find((b) => b.id.includes('bot-cont'))!;
    const lc = lateral.bars.find((b) => b.id.includes('bot-cont'))!;
    expect(pc.startTreatment.kind).toBe('straight');
    expect(lc.startTreatment.kind).toBe('hook');
    expect(lc.cuttingLength).toBeGreaterThan(pc.cuttingLength);
    expect(lateral.trace.join(' ')).toMatch(/9\.7\.3\.8\.2/);
  });

  it('curtails the remaining bottom bars between the two cut-offs', () => {
    const g = generateBeamBars(input());
    const cut = g.bars.filter((b) => b.id.includes('bot-cut'));
    expect(cut.length).toBe(4);
    // A curtailed bar is shorter than a continuing one.
    const cont = g.bars.find((b) => b.id.includes('bot-cont'))!;
    expect(cut[0].cuttingLength).toBeLessThan(cont.cuttingLength);
  });

  it.each(['I', 'J'] as const)('known wrong result: #2670 automatic bottom bars run into the support when a cut reaches face %s', side => {
    const beam = input();
    const bare = generateBeamBars(beam);
    const limits = bare.cutoffs.slice(0, 2).map(cut => cut.actual);
    const face = side === 'I' ? limits[0]! : beam.L - limits[1]!;
    expect(face).toBeGreaterThan(0);
    for (const shift of [-0.001, 0, 0.001]) {
      const generated = generateBeamBars({ ...beam, [side === 'I' ? 'supportFaceI' : 'supportFaceJ']: face + shift });
      expect(generated.bars.filter(bar => bar.id.includes('bot-cut'))).toHaveLength(shift < 0 ? 4 : 0);
      expect(generated.bars.filter(bar => bar.id.includes('bot-run'))).toHaveLength(shift < 0 ? 0 : 4);
    }
  });

  it('runs bars through rather than inventing a cut-off when none exists', () => {
    // A flat envelope never drops to the retained level.
    const flat: MomentStation[] = Array.from({ length: 11 }, (_, i) =>
      ({ x: i * 0.6, mPos: 200, mNeg: 0, v: 100 }));
    const g = generateBeamBars(input({ stations: flat }));
    expect(g.bars.some((b) => b.id.includes('bot-run'))).toBe(true);
    // Reported in the trace, NOT as an unsupported condition: running the bars through is
    // the correct outcome, and calling it unsupported blocked CONSTRUCTIBLE for every
    // ordinary beam, which made the review workflow unreachable.
    expect(g.trace.join(' ')).toMatch(/se corre completa/);
    expect(g.unsupported.join(' ')).not.toMatch(/corte teórico/);
  });

  it('generates top bars at both supports, two of them running through', () => {
    const g = generateBeamBars(input());
    // §25.7.1.2: each of a closed stirrup's two top bends "debe contener una barra
    // longitudinal", so two top bars run the whole member instead of every one of them
    // curtailing into a support. They occupy two of each support's positions and count
    // toward its hogging steel, so the per-support totals are unchanged — what changed is
    // that two of the bars no longer stop.
    const run = g.bars.filter((b) => b.id.includes('topRun'));
    expect(run).toHaveLength(2);
    expect(g.bars.filter((b) => b.id.includes('topI')).length + run.length).toBe(4);
    expect(g.bars.filter((b) => b.id.includes('topJ')).length + run.length).toBe(4);
    // They are continuous: present at mid-span, where the curtailed bars are not.
    for (const bar of run) {
      const xs = bar.segments.flatMap((sg) => [sg.start.x, sg.end.x]);
      expect(Math.min(...xs)).toBeLessThanOrEqual(0);
      expect(Math.max(...xs)).toBeGreaterThanOrEqual(6);
    }
  });

  it('places bottom bars below the axis and top bars above it', () => {
    const g = generateBeamBars(input());
    const bot = g.bars.find((b) => b.id.includes('bot-cont'))!;
    const top = g.bars.find((b) => b.id.includes('topI'))!;
    expect(bot.segments[0].start.z).toBeLessThan(0);
    expect(top.segments[0].start.z).toBeGreaterThan(0);
  });

  it('adds a §9.7.3.5(c) stirrup zone when a cut-off needs one', () => {
    const g = generateBeamBars(input({ stations: envelope(6, 200, 150, 390) }));
    const hasCutoffZone = g.stirrupZones.some((z) => z.reason === 'cutoff');
    const needed = g.cutoffs.some((c) => c.legality === 'extraStirrups');
    expect(hasCutoffZone).toBe(needed);
  });

  it('tightens stirrups near the supports', () => {
    const g = generateBeamBars(input());
    const atSupport = g.stirrupZones.find((z) => z.from < 0.1)!;
    const atMid = g.stirrupZones.find((z) => z.from < 3 && z.to > 3)!;
    expect(atSupport.spacing).toBeLessThanOrEqual(atMid.spacing);
  });

  it('records the bent-up decision in the trace regardless of outcome', () => {
    for (const s of ['required', 'notRequired', 'unstated'] as const) {
      const g = generateBeamBars(input({ bentUp: { seismicDesign: s, optOut: false } }));
      expect(g.trace[0]).toMatch(/Barras dobladas:/);
    }
  });

  it('cites only the declared edition', () => {
    for (const ed of ['2025', '2005'] as const) {
      const g = generateBeamBars(input({ edition: ed }));
      const c201 = g.refs.filter((r) => r.regulation === 'cirsoc-201');
      expect(c201.length).toBeGreaterThan(0);
      expect(c201.every((r) => r.edition === ed), ed).toBe(true);
    }
  });

  it('is byte-deterministic', () => {
    expect(JSON.stringify(generateBeamBars(input())))
      .toBe(JSON.stringify(generateBeamBars(input())));
  });

  it('gives every bar a unique id', () => {
    const ids = generateBeamBars(input()).bars.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('attributes every bar to its element', () => {
    for (const b of generateBeamBars(input()).bars) {
      expect(b.ownerElementIds).toContain(7);
    }
  });
});

function cutoffBeam(v: number, options: { moment?: number; spike?: number; reverse?: boolean; unloaded?: boolean; shortExtension?: boolean } = {}) {
  const xCut = options.reverse ? 4.5 : 1.5, stations: MomentStation[] = [];
  for (let i = 0; i <= 120; i++) {
    const x = i / 20;
    const fraction = options.shortExtension ? 1 - ((x - 3) / 3) ** 2 : 0.3 + 0.7 * Math.max(0, 1 - Math.abs(x - 3) / 1.5);
    const m = options.unloaded && Math.abs(x - xCut) < 0.45 ? 0 : (options.moment ?? 20) * fraction;
    stations.push({ x, v: (x === 3 && options.spike !== undefined) || x === options.spike ? 900 : v, axialCompression: 0, mPos: m, mNeg: 0 });
  }
  const ties = { diameter: 8, spacing: 0.15, legs: 2 };
  const beam = generateBeamBars(input({ stations, topPurpose: { start: 'stirrupHanger', end: 'stirrupHanger' },
    cuts: { bottomFrom: 1.5, bottomTo: 4.5, bottomShort: 2 }, designedStirrups: { support: ties, span: ties, regionI: 0, regionJ: 0 } }));
  return beam.cutoffs.find(c => c.actual === xCut)!;
}

describe('local cutoff alternatives', () => {
  it.each([false,true])('withholds shear credit when an edited end lacks its extension, reversed %s', reverse => {
    expect(cutoffBeam(100, { shortExtension: true, reverse }).legality).toBe('illegal');
  });
  it('known wrong result: #2670 distinguishes a compression face, ordinary shear and continuing double area', () => {
    expect(cutoffBeam(155, { unloaded: true }).legality).toBe('notInTension');
    expect(cutoffBeam(100).legality).toBe('lowShear');
    expect(cutoffBeam(155).legality).toBe('doubleArea');
    expect(cutoffBeam(155, { moment: 600 }).legality).not.toBe('doubleArea');
  });

  it.each([false, true])('known wrong result: #2670 needs surplus shear throughout the terminated bar side, reversed %s', reverse => {
    const tip = reverse ? 4.5 : 1.5;
    const intoBar = reverse ? -1 : 1;
    expect(cutoffBeam(400, { reverse, spike: 3 }).legality).toBe('extraStirrups');
    expect(cutoffBeam(400, { reverse, spike: tip + intoBar * 0.25 }).legality).toBe('illegal');
    expect(cutoffBeam(400, { reverse, spike: tip - intoBar * 0.25 }).legality).toBe('extraStirrups');
  });
});

it.skip('known wrong result: #2670 prints the placed cutoff clause instead of coercing a message object', () => {
  const beam = generateBeamBars(input());
  expect(beam.cutoffTrace.length).toBeGreaterThan(0);
  for (const trace of beam.cutoffTrace) {
    expect(trace).toMatch(/§9\.7\.3/);
    expect(trace).not.toContain('[object Object]');
  }
});
