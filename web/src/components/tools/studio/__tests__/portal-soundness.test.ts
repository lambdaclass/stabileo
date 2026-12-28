import { beforeAll, describe, expect, it } from 'vitest';
import * as engine from '../../../../lib/engine/wasm-solver';
import { portalSway, type BatchParameters } from '../../batch';
import { CODES, STEEL, loadSections, type Section } from '../kit/catalog';
import { corners, pickPortal, portalBuckling, portalModel, solvePortal, useOf, MARGIN, FACTORED } from '../portal/solve';
import { defaultState, settle, widen, type PortalState } from '../portal/state';

let sections: Section[], section: Section, rigid: Section;
beforeAll(async () => {
  await engine.initSolver();
  sections = [...await loadSections('ec3', 'beam')].sort((a, b) => a.mass - b.mass); section = sections[14];
  rigid = { ...section, a: section.a * 1e4 };
});
const near = (a: number, b: number, relative: number, absolute = 1e-9) => expect(Math.abs(a - b), `${a} against ${b}`).toBeLessThanOrEqual(relative * Math.abs(b) + absolute);
const frame = (over: Partial<PortalState> = {}): PortalState => settle({ ...defaultState('ec3'), ...over });
const solve = (s: PortalState, by = section) => solvePortal(engine, s, by);

let seed = 20261228;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const any = () => { const span = 4 + 20 * random(); return frame({ span, height: 2.5 + 7 * random(), rise: random() < 0.4 ? 0 : 0.4 * span * random(), bases: random() < 0.5 ? 'pinned' : 'fixed', dead: 20 * random(), live: 20 * random(), wind: 60 * random() }); };

describe('closed forms of a frame whose members keep their length', () => {
  it('pinned bases, even load: qL²/4(2k + 3) at the eaves, with k = h/L', () => {
    for (const [span, height] of [[10, 4], [6, 9], [18, 3]]) {
      const r = solve(frame({ span, height, dead: 7, live: 0, wind: 0 }), rigid), corner = 7 * span ** 2 / (4 * (2 * height / span + 3));
      near(r.members[0].stations.at(-1)!.m, -corner, 1e-4); near(r.members[1].stations[0].m, -corner, 1e-4); near(r.members[2].stations[0].m, -corner, 1e-4);
      near(Math.max(...r.members[1].stations.map(p => p.m)), 7 * span ** 2 / 8 - corner, 1e-4);
      near(r.bases[0].push, corner / height, 1e-4); near(r.bases[1].push, corner / height, 1e-4);
    }
  });

  it('fixed bases, even load: qL²/6(k + 2) at the eaves and half of it at the ground', () => {
    const r = solve(frame({ span: 8, height: 5, dead: 10, live: 0, wind: 0, bases: 'fixed' }), rigid), corner = 10 * 64 / (6 * (5 / 8 + 2));
    near(r.members[0].stations.at(-1)!.m, -corner, 1e-4); near(r.members[0].stations[0].m, corner / 2, 1e-4);
    near(Math.abs(r.bases[0].m), corner / 2, 1e-4);
  });

  it('a push at the eaves moves it what the handbooks say', () => {
    for (const bases of ['pinned', 'fixed'] as const) {
      const s = frame({ span: 7, height: 3.5, dead: 0, live: 0, wind: 20, bases }), r = solve(s, rigid);
      near(r.sway, portalSway({ ends: bases, length: 7, height: 3.5, horizontal: 20, e: STEEL.ec3.beam.e, i: section.i } as BatchParameters), 1e-3);
    }
  });

  it('a ridge frame with pinned bases follows the force method', () => {
    const s = frame({ span: 16, height: 5, rise: 3, dead: 9, live: 0, wind: 0 }), r = solve(s, rigid), slope = Math.hypot(8, 3), parts = 4000;
    let load = 0, unit = 2 * 5 ** 3 / 3;
    for (let k = 0; k < parts; k++) { const x = 8 * (k + 0.5) / parts, y = 5 + 3 * x / 8, m = 9 * x * (16 - x) / 2; load += 2 * m * y * slope / parts; unit += 2 * y * y * slope / parts; }
    near(r.bases[0].push, load / unit, 1e-4);
    near(r.members[1].stations.at(-1)!.m, 9 * 16 ** 2 / 8 - load / unit * 8, 1e-3);
  });
});

describe('any frame', () => {
  it('balances its loads, and its moments match where members meet', () => {
    for (let k = 0; k < 60; k++) {
      const s = any(), r = solve(s), scale = (r.total + s.wind) * (s.span + s.height);
      near(r.bases[0].up + r.bases[1].up, r.total, 1e-8, 1e-7);
      near(r.bases[1].push - r.bases[0].push, s.wind, 1e-8, 1e-7);
      near(r.bases[1].up * s.span + r.bases[0].m + r.bases[1].m, r.total * s.span / 2 + s.wind * s.height, 1e-7, 1e-7 * scale);
      for (let j = 1; j < r.members.length; j++) near(r.members[j].stations[0].m, r.members[j - 1].stations.at(-1)!.m, 0, 1e-7 * scale);
      if (s.bases === 'pinned') { near(r.members[0].stations[0].m, 0, 0, 1e-7 * scale); near(r.members.at(-1)!.stations.at(-1)!.m, 0, 0, 1e-7 * scale); }
      expect(r.members).toHaveLength(corners(s).length - 1);
      expect(r.members[0].out[0]).toBeCloseTo(-1, 9); expect(r.members.at(-1)!.out[0]).toBeCloseTo(1, 9);
      for (const m of r.members.slice(1, -1)) expect(m.out[1]).toBeGreaterThan(0);
    }
  });

  it('draws the frame where the engine moves it', () => {
    for (let k = 0; k < 20; k++) {
      const s = any(), r = solve(s), moved = new Map(engine.solve(r.model).displacements.map(d => [d.nodeId, d]));
      r.members.forEach((m, j) => { const a = moved.get(j + 1)!, b = moved.get(j + 2)!; near(m.stations[0].dx, a.ux, 1e-6, 1e-9); near(m.stations.at(-1)!.dz, b.uz, 1e-6, 1e-9); near(m.stations.at(-1)!.dx, b.ux, 1e-6, 1e-9); });
    }
  });
});

describe('buckling', () => {
  it('pinned bases, rigid beam: each column as a flagpole upside down', () => {
    const s = frame({ span: 6, height: 5, dead: 10, live: 0, wind: 0 }), model = portalModel(s, rigid, 4);
    model.sections.set(2, { id: 2, a: rigid.a, iz: section.i * 1e4 });
    for (const [id, e] of model.elements) if (id > 4 && id <= 8) model.elements.set(id, { ...e, sectionId: 2 });
    const { modes } = engine.solveBuckling(model, 1);
    near(modes[0].loadFactor * 30, Math.PI ** 2 * STEEL.ec3.beam.e * 1000 * section.i / (4 * 25), 5e-3);
  });

  it('two parts a member are enough, and it grows with the inertia', () => {
    for (const over of [{}, { rise: 2 }, { bases: 'fixed' as const }, { bases: 'fixed' as const, rise: 3, span: 16 }]) {
      const s = frame(over), coarse = portalBuckling(engine, s, section), fine = portalBuckling(engine, s, section, 6);
      near(coarse, fine, 0.02);
      near(portalBuckling(engine, s, { a: section.a, i: 3 * section.i }), 3 * coarse, 1e-2);
    }
  });

  it('is out of the question without load on the beam', () => { expect(portalBuckling(engine, frame({ dead: 0, live: 0 }), section)).toBe(Infinity); });
});

describe('the profile it picks', () => {
  it.each(CODES)('%s: holds when solved with its own inertia, and no lighter one does', async (code) => {
    const all = [...await loadSections(code, 'beam')].sort((a, b) => a.mass - b.mass);
    for (const over of [{}, { bases: 'fixed' as const }, { span: 18, height: 6, rise: 3 }, { rise: 1.5, wind: 0 }, { rise: 1.5, wind: 0, bases: 'fixed' as const }, { wind: 60, height: 7 }, { dead: 0, live: 0, wind: 30 }]) {
      const s = frame({ code, ...over }), by = all[0], factor = portalBuckling(engine, s, by), pick = pickPortal(engine, s, solvePortal(engine, s, by), factor, by, all)!;
      const own = (c: Section) => useOf(s, solvePortal(engine, s, c), factor * c.i / by.i, c, c).worst;
      expect(own(pick), pick.name).toBeLessThanOrEqual(1);
      const k = all.indexOf(pick);
      expect(k).toBeGreaterThan(0);
      for (const lighter of all.slice(0, k)) expect(own(lighter), lighter.name).toBeGreaterThan(1);
      if (Number.isFinite(factor)) near(portalBuckling(engine, s, pick), factor * pick.i / by.i, 0.03);
    }
  });

  it('adds to the moments what the sway does to them, and refuses a frame near buckling', () => {
    const s = frame(), r = solve(s), calm = useOf(s, r, 1e6, section, section), swaying = useOf(s, r, 5 * FACTORED, section, section), near1 = useOf(s, r, 2.9 * FACTORED, section, section);
    expect(swaying.stress).toBeGreaterThan(calm.stress * 1.1); expect(swaying.stress).toBeLessThan(calm.stress * 1.26);
    expect(near1.worst).toBeGreaterThanOrEqual(MARGIN / 2.9 - 1e-9);
    expect(useOf(s, r, 0.9 * FACTORED, section, section).strength).toBe(Infinity);
  });
});

describe('state', () => {
  it('keeps the slope of the roof when it widens, inside what is allowed', () => {
    expect(widen(frame({ span: 10, rise: 2 }), 15)).toEqual({ span: 15, rise: 3 });
    expect(settle({ ...frame(), span: 5, rise: 9 }).rise).toBe(2);
  });
});
