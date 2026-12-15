import { describe, it, expect, beforeAll } from 'vitest';
import * as engine from '../../../lib/engine/wasm-solver';
import { defaults, type Outcome, type Values } from '../define';
import { rcColumn, build as buildColumn, squashLoad, balancedPoint, beta1, tieSpacing, barsFit, barsTied, clearSpacing, HEIGHT } from '../rc-column';
import { outrigger, build as buildOutrigger, closedForm as outriggerClosedForm, sweep as outriggerSweep, coreInertia, CONCRETE_E } from '../outrigger';
import { tower, cantileverRoots, closedForm as towerClosedForm, tube, STEEL } from '../tower';

beforeAll(async () => { await engine.initSolver(); });

type Ok = Extract<Outcome, { status: 'ok' }>;
function run(example: { params: any; build: (v: Values) => any; analyses: (m: any, v: Values, e: typeof engine) => Outcome }, extra: Values = {}): Ok {
  const v = { ...defaults(example.params), ...extra };
  const out = example.analyses(example.build(v), v, engine);
  if (out.status !== 'ok') throw new Error(`refused: ${out.code} ${out.reason ?? ''}`);
  return out;
}
const readout = (out: Ok, key: string) => {
  const r = out.readouts.find(x => x.key === key);
  if (!r) throw new Error(`no readout ${key}`);
  return r;
};
const gap = (out: Ok, key: string) => {
  const r = readout(out, key);
  return Math.abs(r.value / r.reference!.value - 1);
};

describe('rc-column', () => {
  it('squash load equals 0.85 f′c (Ag − Ast) + fy Ast', () => {
    for (const extra of [{}, { b: 0.3, h: 0.6, perFace: 3, barDia: 25, fc: 40, steel: 1 }, { b: 0.25, h: 0.25, perFace: 2, barDia: 12, fc: 20 }] as Values[]) {
      const out = run(rcColumn, extra);
      expect(gap(out, 'squashLoad')).toBeLessThan(1e-9);
    }
  });
  it('the balanced point matches the hand calculation', () => {
    for (const extra of [{}, { b: 0.3, h: 0.8, perFace: 3, barDia: 25, fc: 35, steel: 1 }, { fc: 50 }] as Values[]) {
      const out = run(rcColumn, extra);
      expect(gap(out, 'balancedP')).toBeLessThan(1e-6);
      expect(gap(out, 'balancedM')).toBeLessThan(1e-6);
    }
  });
  it('hand calculation spot check: 400×500, 2×3 Ø20, H-25, ADN 420', () => {
    const m = buildColumn(defaults(rcColumn.params));
    const ast = 6 * Math.PI * 0.02 ** 2 / 4;
    expect(squashLoad(m)).toBeCloseTo((0.85 * 25 * (0.2 - ast) + 420 * ast) * 1000, 6);
    expect(beta1(25)).toBe(0.85);
    expect(beta1(35)).toBeCloseTo(0.80, 12);
    expect(beta1(70)).toBe(0.65);
    const d = 0.25 + (0.25 - 0.04 - 0.01 - 0.01);
    expect(balancedPoint(m).c).toBeCloseTo(d * 0.003 / (0.003 + 420 / 200000), 12);
    expect(tieSpacing(m)).toBeCloseTo(0.32, 12);
  });
  it('utilisation is below one inside the diagram and above it outside', () => {
    expect(readout(run(rcColumn, { pu: 1000, mu: 50 }), 'utilisation').value).toBeLessThan(1);
    expect(readout(run(rcColumn, { pu: 1000, mu: 1200 }), 'utilisation').value).toBeGreaterThan(1);
  });
  it('the diagram reaches the axial cap and the demand point is drawn', () => {
    const out = run(rcColumn);
    const chart = out.charts[0];
    expect(Math.max(...chart.points.map(p => p[1]))).toBeCloseTo(readout(out, 'axialCap').value, 6);
    expect(chart.overlays![0].points).toEqual([[200, 1500]]);
  });
});

describe('rc-column bar layout', () => {
  it('refuses bars that do not fit instead of counting them', () => {
    for (const extra of [{ b: 0.25, h: 0.25, cover: 0.06, barDia: 32, perFace: 6 }, { b: 0.25, perFace: 5, barDia: 25 }, { b: 0.25, h: 0.25, cover: 0.06, barDia: 32, perFace: 2 }] as Values[]) {
      const v = { ...defaults(rcColumn.params), ...extra };
      expect(barsFit(v)).toBe(false);
      const out = rcColumn.analyses(buildColumn(v), v, engine);
      expect(out.status).toBe('refused');
      if (out.status === 'refused') expect(out.code).toBe('barsDoNotFit');
    }
  });
  it('refuses a middle bar more than 150 mm clear from a corner bar, since no crosstie is drawn', () => {
    const wide = { ...defaults(rcColumn.params), b: 0.8 };
    expect(barsTied(wide)).toBe(false);
    const out = rcColumn.analyses(buildColumn(wide), wide, engine);
    expect(out.status === 'refused' && out.code).toBe('needsCrossties');
    expect(barsTied(defaults(rcColumn.params))).toBe(true);
    expect(barsTied({ ...wide, perFace: 2 })).toBe(true);
    expect(barsTied({ ...defaults(rcColumn.params), perFace: 4 })).toBe(false);
  });
  it('accepts the defaults and measures the clear spacing between bar faces', () => {
    const v = defaults(rcColumn.params);
    expect(barsFit(v)).toBe(true);
    const xEdge = v.b / 2 - v.cover - 0.01 - v.barDia / 2000;
    expect(clearSpacing(v)).toBeCloseTo(Math.min(2 * xEdge / (v.perFace - 1), v.h - 2 * (v.cover + 0.01 + v.barDia / 2000)) - v.barDia / 1000, 12);
  });
});

describe('outrigger', () => {
  it('known wrong result: #1927 — the drift sweep solves only the core spans between attachments', () => {
    const values: Values = { ...defaults(outrigger.params), storeys: 15 };
    let level = 0;
    const points = outriggerSweep(values, { ...engine, solve(input) {
      level++;
      const full = buildOutrigger(values, level);
      const spans = [...input.elements.values()].filter(member => member.sectionId === 1);
      expect(spans).toHaveLength(level === values.storeys ? 1 : 2);
      expect(input.loads).toHaveLength(spans.length);
      const result = engine.solve(input);
      const horizontalReaction = result.reactions.reduce((total, reaction) => total + reaction.rx, 0);
      expect(horizontalReaction).toBeCloseTo(-values.wind * full.height, 6);
      const atRoof = (r: typeof result) => r.displacements.find(d => d.nodeId === values.storeys + 1)!.ux;
      const expected = atRoof(engine.solve(full));
      expect(atRoof(result) / expected).toBeCloseTo(1, 9);
      expect(atRoof(result) / outriggerClosedForm(values, level).drift).toBeCloseTo(1, 9);
      return result;
    } });
    expect(level).toBe(values.storeys);
    for (const [z, drift] of points) expect(drift / (1000 * outriggerClosedForm(values, Math.round(z / values.storeyHeight)).drift)).toBeCloseTo(1, 9);
    expect(points.map(([z]) => z)).toEqual(Array.from({ length: values.storeys }, (_, k) => (k + 1) * values.storeyHeight));
  });

  it('top drift without an outrigger is wH⁴/8EI', () => {
    const out = run(outrigger);
    expect(gap(out, 'bareDrift')).toBeLessThan(1e-6);
  });
  it('top drift and column force match the Smith & Coull closed form at every level', () => {
    for (const position of [0.1, 0.3, 0.5, 0.75, 1]) {
      const out = run(outrigger, { position });
      expect(gap(out, 'topDrift')).toBeLessThan(1e-6);
      expect(gap(out, 'columnForce')).toBeLessThan(1e-6);
    }
  });
  it('the sweep reproduces the closed form and its optimum', () => {
    const v = defaults(outrigger.params);
    const out = run(outrigger);
    const sweep = out.charts[0].points;
    expect(sweep).toHaveLength(v.storeys);
    for (const [z, drift] of sweep) expect(drift / (outriggerClosedForm(v, Math.round(z / v.storeyHeight)).drift * 1000)).toBeCloseTo(1, 6);
    const exact = Array.from({ length: v.storeys }, (_, k) => [k + 1, outriggerClosedForm(v, k + 1).drift] as const).reduce((a, b) => b[1] < a[1] ? b : a);
    expect(readout(out, 'bestLevel').value).toBeCloseTo(exact[0] / v.storeys, 12);
  });
  it('shows the storey the outrigger snaps to', () => {
    const out = run(outrigger, { storeys: 15, position: 0.1 });
    expect(readout(out, 'outriggerLevel').value).toBeCloseTo(2 / 15, 12);
    expect(readout(out, 'outriggerLevel').unit).toContain('2/15');
  });
  it('a rigid, inextensible outrigger system tends to the classical optimum near 0.455 H from the top', () => {
    const v = { ...defaults(outrigger.params), storeys: 200, columnArea: 1e6 };
    const best = Array.from({ length: v.storeys }, (_, k) => [k + 1, outriggerClosedForm(v, k + 1, 1e12).drift] as const).reduce((a, b) => b[1] < a[1] ? b : a);
    expect(1 - best[0] / v.storeys).toBeCloseTo(0.455, 2);
  });
  it('the load on the core sums to wH', () => {
    const v = defaults(outrigger.params);
    const m = buildOutrigger(v);
    const r = engine.solve(m);
    const total = r.reactions.reduce((s, x) => s + x.rx, 0);
    expect(Math.abs(total)).toBeCloseTo(v.wind * v.storeys * v.storeyHeight, 6);
    expect(coreInertia(9)).toBeCloseTo((9 ** 4 - 8.4 ** 4) / 12, 12);
    expect(CONCRETE_E).toBe(30000);
  });
});

describe('tower', () => {
  it('cantilever roots are the classical ones without a tip mass', () => {
    const [a, b, c] = cantileverRoots(0);
    expect(a).toBeCloseTo(1.875104, 5);
    expect(b).toBeCloseTo(4.694091, 5);
    expect(c).toBeCloseTo(7.854757, 5);
  });
  it('a heavy tip mass tends to the massless-beam spring–mass frequency √(3EI/MH³)', () => {
    const v: Values = { ...defaults(tower.params), topMass: 300 };
    const t = tube(v.diameter, v.thickness), EI = STEEL.e * 1000 * t.i, m = STEEL.density / 1000 * t.a;
    const rayleigh = Math.sqrt(3 * EI / ((v.topMass + 0.2235 * m * v.height) * v.height ** 3)) / (2 * Math.PI);
    expect(towerClosedForm(v).frequencies[0] / rayleigh).toBeCloseTo(1, 2);
  });
  it('frequencies match the frequency equation, with and without a tip mass', () => {
    for (const extra of [{}, { topMass: 50 }, { topMass: 300, height: 100 }, { height: 30, diameter: 2 }] as Values[]) {
      const out = run(tower, extra);
      expect(gap(out, 'f1')).toBeLessThan(1e-4);
      expect(gap(out, 'f2')).toBeLessThan(1e-3);
      expect(gap(out, 'f3')).toBeLessThan(5e-3);
    }
  });
  it('the buckling factor matches π²EI/4H²P', () => {
    for (const extra of [{}, { height: 150, topLoad: 500 }, { diameter: 1, thickness: 8 }] as Values[]) {
      const out = run(tower, extra);
      expect(gap(out, 'bucklingFactor')).toBeLessThan(1e-4);
      expect(gap(out, 'criticalLoad')).toBeLessThan(1e-4);
    }
  });
  it('the buckling certificate brackets the factor', () => {
    const out = run(tower);
    expect(out.certificate.status).toBe('certified');
    if (out.certificate.status === 'certified') expect(out.certificate.bound).toBeLessThan(1e-3);
  });
  it('draws three mode shapes and the buckling mode', () => {
    expect(Object.keys(run(tower).views)).toEqual(['mode1', 'mode2', 'mode3', 'buckling']);
  });
});

it.each([
  [0.40, 20, 0.32],
  [0.34, 32, 0.34],
  [0.31, 20, 0.31],
  [0.32, 20, 0.32],
  [0.33, 20, 0.32],
])('known wrong result: #2595 — 2025 column of width %s with bar diameter %s', (b, barDia, spacing) => {
  const out = run(rcColumn, { b, barDia });
  expectElevationSpacing(out, spacing);
});

function tieLevelsOf(out: Ok) {
  const { xy, cells, values } = out.views.elevation;
  return values.flatMap((category, i) => {
    const a = xy[2 * cells[2 * i] + 1], z = xy[2 * cells[2 * i + 1] + 1];
    return category === 1 && a === z ? [z] : [];
  });
}

function expectElevationSpacing(out: Ok, spacing: number) {
  const levels = tieLevelsOf(out);
  expect(levels.length).toBeGreaterThan(1);
  const interval = levels[1] - levels[0];
  expect(interval).toBeLessThanOrEqual(spacing + 1e-12);
  for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1]).toBeCloseTo(interval, 12);
  expect(levels[0]).toBeGreaterThanOrEqual(0);
  expect(levels[0]).toBeLessThanOrEqual(spacing / 2 + 1e-12);
  expect(3 - levels.at(-1)!).toBeLessThanOrEqual(spacing / 2 + 1e-12);
  expect(3 - levels.at(-1)!).toBeCloseTo(levels[0], 12);
  expect(readout(out, 'tieSpacing').value).toBeCloseTo(spacing * 100, 12);
  return levels;
}

it('known wrong result: #2595 — tie diameter governs the square column drawing and readout', () => {
  expectElevationSpacing(run(rcColumn, { b: 0.5, h: 0.5, barDia: 32, perFace: 2 }), 0.48);
});

it('uses the smaller depth for column ties at every elevation', () => {
  expectElevationSpacing(run(rcColumn, { b: 0.5, h: 0.31, barDia: 20, perFace: 2 }), 0.31);
});

it('known wrong result: #2595 — depth alone governs the rectangular column elevation and readout', () => {
  expectElevationSpacing(run(rcColumn, { b: 0.50, h: 0.30, barDia: 20, perFace: 2 }), 0.30);
});

it('known wrong result: #2613 — both column ends have a tie within half a nominal spacing', () => {
  const ties = expectElevationSpacing(run(rcColumn, { b: 0.40, barDia: 20 }), 0.32);
  expect(ties[0]).toBeLessThanOrEqual(0.32 / 2);
  expect(HEIGHT - ties.at(-1)!).toBeLessThanOrEqual(0.32 / 2);
});

it('known wrong result: #2613 — a whole number of tie spacings gives a single top tie', () => {
  const out = run(rcColumn, { b: 0.3, barDia: 20, perFace: 2 });
  expect(expectElevationSpacing(out, 0.3)).toHaveLength(11);
});

it.each([0.332, 0.333, 1 / 3, 0.334])('known wrong result: #2613 — ties never crowd at either end at %s m maximum spacing', b => {
  const ties = expectElevationSpacing(run(rcColumn, { b, barDia: 24, perFace: 2 }), b);
  for (let i = 1; i < ties.length; i++) expect(ties[i] - ties[i - 1]).toBeGreaterThan(0.010);
});

it.each([0.30, 0.31, 0.32, 0.333, 0.34])('known wrong result: #2595 — ties cover both ends of the displayed column within half a spacing, width %s', b => {
  const cover = 0.04;
  const out = run(rcColumn, { b, cover, perFace: 2 });
  const spacing = Math.min(b, 16 * 0.020, 48 * 0.010);
  expectElevationSpacing(out, spacing);
  expect(tieLevelsOf(out)[0]).toBeGreaterThanOrEqual(cover + 0.005 - 1e-12);
});

it('known wrong result: #2595 — a least dimension of 333 mm governs equal tie intervals within half a spacing of both ends', () => {
  const out = run(rcColumn, { b: 0.333, barDia: 32, perFace: 2 });
  expectElevationSpacing(out, 0.333);
});

it.each([0.25, 0.3, 0.35, 0.4, 0.45])('every example column of width %s keeps both tie layout conditions for each bar diameter and cover', b => {
  for (const barDia of [12, 16, 20, 25, 32]) for (const cover of [0.025, 0.04, 0.06]) {
    const v = { ...defaults(rcColumn.params), b, barDia, cover, perFace: 2 };
    if (!barsFit(v)) continue;
    const out = run(rcColumn, v);
    expectElevationSpacing(out, Math.min(b, 0.5, 16 * barDia / 1000, 48 * 0.010));
  }
});
