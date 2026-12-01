import { describe, it, expect } from 'vitest';
import { evaluateCutoff } from '../cutoff';
import { CIRSOC_LINE } from '../beam-line';

function envelope(L = 6, mMid = 200, mEnd = 150, v = 180): Array<{ x: number; mPos: number; mNeg: number; v: number }> {
  const out: Array<{ x: number; mPos: number; mNeg: number; v: number }> = [];
  for (let i = 0; i <= 10; i++) {
    const x = (i / 10) * L;
    const s = x / L;
    out.push({
      x,
      mPos: Math.max(0, mMid * 4 * s * (1 - s)),
      mNeg: Math.max(0, mEnd * (1 - 4 * s * (1 - s))),
      v: v * Math.abs(1 - 2 * s),
    });
  }
  return out;
}

describe('§9.7.3 where a bar may stop', () => {
  const st = envelope();

  it('extends by max(d, 12 d_b) per §9.7.3.3', () => {
    // d = 0.55 governs over 12 × 0.020 = 0.24.
    const c = evaluateCutoff({
      theoretical: 2.0, d: 0.55, diameterMm: 20, stations: st, vn: 400,
      b: 0.30, fy: 420, continuingDoubleArea: false, inTensionZone: false,
      edition: '2025', towardEnd: true,
    });
    expect(c.actual).toBeCloseTo(2.55, 9);
    expect(c.refs[0].clause).toBe('9.7.3.3');
  });

  it('lets 12 d_b govern for a large bar in a shallow beam', () => {
    // 12 × 0.032 = 0.384 > d = 0.30.
    const c = evaluateCutoff({
      theoretical: 2.0, d: 0.30, diameterMm: 32, stations: st, vn: 400,
      b: 0.30, fy: 420, continuingDoubleArea: false, inTensionZone: false,
      edition: '2025', towardEnd: true,
    });
    expect(c.actual).toBeCloseTo(2.384, 6);
  });

  it('does not apply §9.7.3.5 outside a tension zone', () => {
    const c = evaluateCutoff({
      theoretical: 2.0, d: 0.55, diameterMm: 20, stations: st, vn: 400,
      b: 0.30, fy: 420, continuingDoubleArea: false, inTensionZone: false,
      edition: '2025', towardEnd: true,
    });
    expect(c.legality).toBe('notInTension');
  });

  it('legalises via §9.7.3.5(a) when shear is low', () => {
    // Cut near midspan, where the envelope shear is small.
    const c = evaluateCutoff({
      theoretical: 2.9, d: 0.55, diameterMm: 20, stations: st, vn: 400,
      b: 0.30, fy: 420, continuingDoubleArea: false, inTensionZone: true,
      edition: '2025', towardEnd: true,
    });
    expect(c.legality).toBe('lowShear');
    expect(c.note.key).toBe('rcSheets.cut.lowShear');
  });

  it('legalises via §9.7.3.5(b) with double area and moderate shear', () => {
    const c = evaluateCutoff({
      theoretical: 0.8, d: 0.55, diameterMm: 25, stations: envelope(6, 200, 150, 300),
      vn: 400, b: 0.30, fy: 420, continuingDoubleArea: true, inTensionZone: true,
      edition: '2025', towardEnd: false,
    });
    expect(['doubleArea', 'lowShear']).toContain(c.legality);
  });

  it('falls back to §9.7.3.5(c) extra stirrups when (a) and (b) both fail', () => {
    const c = evaluateCutoff({
      theoretical: 0.55, d: 0.55, diameterMm: 20, stations: envelope(6, 200, 150, 390),
      vn: 400, b: 0.30, fy: 420, continuingDoubleArea: false, inTensionZone: true,
      edition: '2025', towardEnd: false,
    });
    expect(c.legality).toBe('extraStirrups');
    expect(c.extraStirrups!.length).toBeCloseTo(0.75 * 0.55, 9);
    expect(c.extraStirrups!.maxSpacing).toBeCloseTo(0.55 / 8, 9);
    expect(c.extraStirrups!.minAvOverS).toBeCloseTo(0.41 * 0.30 / 420, 9);
    expect(c.note).toMatchObject({ key: 'rcSheets.cut.extra', params: { beta: 1 } });
  });

  it('never invents a convenient cut-off position', () => {
    // The actual position is always the theoretical one plus the mandated extension,
    // in the stated direction — never nudged to make a rule pass.
    for (const toward of [true, false]) {
      const c = evaluateCutoff({
        theoretical: 1.5, d: 0.55, diameterMm: 20, stations: st, vn: 400,
        b: 0.30, fy: 420, continuingDoubleArea: false, inTensionZone: true,
        edition: '2025', towardEnd: toward,
      });
      expect(c.actual).toBeCloseTo(toward ? 1.5 + 0.55 : 1.5 - 0.55, 9);
    }
  });

  it('the sheets ask the extra stirrups for fyt capped at 420 MPa (§20.2.1.3), whatever the steel', () => {
    const input = { theoretical: 0.55, d: 0.55, diameterMm: 20, stations: envelope(6, 200, 150, 390), vn: 400, b: 0.30, continuingDoubleArea: false, inTensionZone: true, towardEnd: false, pastNeed: { length: 1, development: 1 } };
    const at500 = CIRSOC_LINE.cutoff({ ...input, fy: 500 });
    expect(at500.extraStirrups!.minAvOverS).toBeCloseTo(0.41 * 0.30 / 420, 12);
    expect(at500).toEqual(CIRSOC_LINE.cutoff({ ...input, fy: 420 }));
  });
});

describe('the shear a cut-off is judged by', () => {
  const base = { d: 0.5, diameterMm: 16, vn: 300, b: 0.3, fy: 420, continuingDoubleArea: false, inTensionZone: true, edition: '2025' as never, towardEnd: false };

  it('is the larger of the samples either side, not the nearest', () => {
    const stations = [{ x: 0, v: 0 }, { x: 2, v: 250 }];
    expect(evaluateCutoff({ ...base, theoretical: 1.1, stations }).legality).not.toBe('lowShear');
  });

  it('is never taken as zero where no shear was read', () => {
    expect(evaluateCutoff({ ...base, theoretical: 1, stations: [] }).legality).not.toBe('lowShear');
  });
});

it('checks both design-strength limits including equality and refuses unavailable strength', () => {
  const check = (v: number, vn = 120) => evaluateCutoff({
    theoretical: 1, d: 0.5, diameterMm: 16, stations: [{ x: 0, v }, { x: 1, v }],
    vn, b: 0.3, fy: 420, continuingDoubleArea: true, inTensionZone: true, edition: '2025', towardEnd: false,
  }).legality;
  expect([79, 80, 81, 89, 90, 91].map(v => check(v))).toEqual([
    'lowShear', 'lowShear', 'doubleArea', 'doubleArea', 'doubleArea', 'extraStirrups',
  ]);
  for (const vn of [0, -1, Infinity, NaN]) expect(check(0, vn)).toBe('illegal');
});

it.each([true,false])('known wrong result: #2670 — a placed cutoff must extend past the theoretical point in direction %s', towardEnd => {
  const sign = towardEnd ? 1 : -1;
  for (const inTensionZone of [true,false]) {
    for (const [distance, ok] of [[-0.5,false],[0,false],[0.4999,false],[0.5,true],[0.5001,true]] as const) {
      const cut = evaluateCutoff({ theoretical: 2, placedAt: 2 + sign * distance, d: 0.5, diameterMm: 20, stations: [{ x: 0,v: 0 },{ x: 4,v: 0 }],
        vn: 100, b: 0.3, fy: 420, continuingDoubleArea: false, inTensionZone, edition: '2025', towardEnd });
      expect(cut.legality).toBe(ok ? (inTensionZone ? 'lowShear' : 'notInTension') : 'illegal');
    }
  }
});

it.each([0.999,1,1.5,2,2.001])('known wrong result: #2670 — cutoff at %s uses both jump values within its sampled domain', x => {
  const input = { theoretical: x - 0.5, placedAt: x, d: 0.5, diameterMm: 20, vn: 90, b: 0.3, fy: 420, continuingDoubleArea: false, inTensionZone: true, edition: '2025' as const, towardEnd: true };
  const stations = [{ x: 1,v: 0 },{ x: 1,v: -90 },{ x: 2,v: 90 },{ x: 2,v: 0 }];
  for (const samples of [stations, [...stations].reverse()]) {
    expect(evaluateCutoff({ ...input, stations: samples }).legality).toBe(x < 1 || x > 2 ? 'illegal' : 'extraStirrups');
  }
});

it('known wrong result: #2670 returns the cutoff clause and its unrounded engineering parameters for translation', () => {
  const cut = evaluateCutoff({ theoretical: 0, d: 0.5132, diameterMm: 20, stations: [{ x: 0, v: 10 }, { x: 1, v: 11.125 }],
    vn: 300, b: 0.3, fy: 420, continuingDoubleArea: false, inTensionZone: true, edition: '2025', towardEnd: true });
  expect(cut.note).toEqual({ key: 'rcSheets.cut.lowShear', params: { vu: 11.125, limit: 200 } });
  expect(cut.refs.map(r => r.label)).toEqual([undefined, undefined]);
});
