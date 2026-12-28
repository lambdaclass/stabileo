import { beforeAll, describe, expect, it } from 'vitest';
import * as engine from '../../../../lib/engine/wasm-solver';
import { AISC360, EC3 } from '../../../../lib/engine/design/other-codes/steel-codes';
import { checkSteelCompression, checkSteelTension } from '../../../../lib/engine/codes/argentina/cirsoc301';
import { jointForces } from '../../batch';
import { checkAxial, wallHolds } from '../kit/axial-check';
import { CODES, FACTORS, STEEL, loadSections, type CodeId, type Section } from '../kit/catalog';
import { DEFLECTION, assess, basisOf, determinate, hangNode, loadingOn, refuse, selfWeight, size, sizesAt, stock, tributary, trussModel, type Loads } from '../truss/assess';
import { SHAPES, mirrorNode, shapeGeometry, type Geometry, type ShapeId } from '../truss/shapes';
import { mechanismOf } from '../truss/mechanism';
import { rivals, search, trials } from '../truss/search';
import { levelOf, scoreOf } from '../truss/verdict';

const LOADS: Loads = { deck: 'top', dead: 1, live: 1.5, hang: 0, hangAt: 0.5 };
const sections = {} as Record<CodeId, Record<'round' | 'square', Section[]>>;
beforeAll(async () => {
  await engine.initSolver();
  for (const code of CODES) sections[code] = { round: stock(code, await loadSections(code, 'round')), square: stock(code, await loadSections(code, 'square')) };
});
const heightOf = (shape: ShapeId, span: number) => span / (shape === 'gable' || shape === 'fink' || shape === 'cantilever' ? 5 : 8);
const near = (a: number, b: number, relative = 1e-9, absolute = 1e-9) => expect(Math.abs(a - b), `${a} against ${b}`).toBeLessThanOrEqual(relative * Math.abs(b) + absolute);

describe('shapes', () => {
  it.each(SHAPES)('%s is stable and statically determinate at every panel count, with each bar drawn once', (shape) => {
    for (const panels of [2, 4, 8, 14, 20]) {
      if (shape === 'fink' && panels > 2) continue;
      const g = shapeGeometry(shape, 10, 2, panels);
      expect(determinate(g), `${panels}`).toBe(true);
      expect(new Set(g.bars.map(b => [b.a, b.b].sort((p, q) => p - q).join())).size).toBe(g.bars.length);
      expect(refuse(engine, g, sizesAt(sections.ec3.round, { top: 5, bottom: 5, web: 3 }), STEEL.ec3.round), `${panels}`).toBeNull();
      const xs = g.nodes.map(n => n.x), zs = g.nodes.map(n => n.z);
      near(Math.max(...xs) - Math.min(...xs), 10);
      near(Math.max(...zs) - Math.min(...zs), 2);
    }
  });

  it('finds the mirror joint of every joint of a symmetric truss and none in a cantilever', () => {
    for (const shape of SHAPES.filter(s => s !== 'cantilever')) {
      const g = shapeGeometry(shape, 12, 2, 6);
      g.nodes.forEach((n, k) => {
        if (Math.abs(n.x - 6) < 1e-9) return;
        const m = mirrorNode(g, k, 12);
        expect(m, `${shape} ${k}`).not.toBeNull();
        near(g.nodes[m!].x, 12 - n.x);
      });
    }
    expect(mirrorNode(shapeGeometry('cantilever', 12, 2, 6), 1, 12)).toBeNull();
  });
});

describe('loads', () => {
  it.each(SHAPES)('%s carries the whole span whichever chord is loaded', (shape) => {
    const g = shapeGeometry(shape, 14, 2.5, 8);
    for (const deck of ['top', 'bottom'] as const) near(tributary(g, deck).reduce((a, b) => a + b, 0), 14);
  });

  it.each(SHAPES)('%s: reactions hold the loads and the steel, and their moment balances', (shape) => {
    const g = shapeGeometry(shape, 14, heightOf(shape, 14), 8);
    const loads = { ...LOADS, hang: 12, hangAt: 0.7 };
    const a = size(engine, g, 'aisc360', sections.aisc360.round, loadingOn(g, loads));
    const steel = selfWeight(g, a.sizes), share = tributary(g, 'top'), node = hangNode(g, 0.7);
    const down = steel.map((w, k) => w + share[k] * 2.5 + (k === node ? 12 : 0));
    const total = down.reduce((s, v) => s + v, 0);
    near(a.reactions.reduce((s, r) => s + r.fz, 0), total, 1e-9);
    near(a.reactions.reduce((s, r) => s + r.fx, 0), 0, 0, 1e-8 * total);
    near(a.reactions.reduce((s, r) => s + r.fz * g.nodes[r.node].x - r.fx * g.nodes[r.node].z, 0), down.reduce((s, p, k) => s + p * g.nodes[k].x, 0), 1e-8);
    near(a.mass * 9.80665 / 1000, steel.reduce((s, v) => s + v, 0), 1e-12);
    near(a.load, 2.5 * 14 + 12);
  });
});

describe('forces', () => {
  it.each(SHAPES)('%s: the engine agrees with the method of joints in every bar', (shape) => {
    const g = shapeGeometry(shape, 12, heightOf(shape, 12), 6);
    const a = size(engine, g, 'ec3', sections.ec3.round, loadingOn(g, { ...LOADS, hang: 8, hangAt: 0.3 }));
    const share = tributary(g, 'top'), own = selfWeight(g, a.sizes), node = hangNode(g, 0.3);
    const factored = ([fd, fl]: readonly [number, number]) => jointForces(trussModel(g, a.sizes, a.steel, g.nodes.map((_, k) => ({
      type: 'nodal' as const, data: { nodeId: k + 1, fx: 0, fz: -(fd * (own[k] + share[k]) + fl * (1.5 * share[k] + (k === node ? 8 : 0))), my: 0 },
    }))))!;
    const largest = Math.max(...a.bars.map(b => Math.abs(b.n)));
    const cases = FACTORS.ec3.map(factored);
    a.bars.forEach((b, k) => near(b.n, cases.map(c => c[k]).reduce((p, q) => (Math.abs(q) > Math.abs(p) ? q : p)), 1e-7, 1e-7 * largest));
  });

  it('a parallel-chord truss has the chord force of the beam it replaces, M/h, and a bar without load reads zero', () => {
    const g = shapeGeometry('pratt', 12, 1.5, 8);
    const basis = basisOf(engine, g, sizesAt(sections.ec3.round, { top: 5, bottom: 5, web: 5 }), STEEL.ec3.round, { deck: 'top', hang: 0, hangAt: 0 });
    near(Math.max(...basis.deck.map(Math.abs)), 12 * 12 / 8 / 1.5, 1e-9);
    const a = size(engine, g, 'ec3', sections.ec3.round, loadingOn(g, LOADS));
    const first = a.bars.filter((b, k) => g.bars[k].group === 'bottom' && b.n === 0);
    expect(first.length).toBeGreaterThan(0);
    for (const b of first) expect(b).toMatchObject({ mode: 'none', ratio: 0 });
  });

  it('the forces of a unit truss scale with the span, which is what the search reads', () => {
    const small = shapeGeometry('gable', 1, 0.2, 6), large = shapeGeometry('gable', 17, 3.4, 6);
    const pick = sizesAt(sections.ec3.round, { top: 5, bottom: 5, web: 5 }), at = { deck: 'top', hang: 0, hangAt: 0 } as const;
    const a = basisOf(engine, small, pick, STEEL.ec3.round, at).deck, b = basisOf(engine, large, pick, STEEL.ec3.round, at).deck;
    a.forEach((n, k) => near(17 * n, b[k], 1e-9, 1e-7));
  });
});

describe('deflection', () => {
  it('is the unit-load sum Σ N·n·L/(E·A) of every bar, in every shape', () => {
    for (const shape of SHAPES) {
      const g = shapeGeometry(shape, 12, heightOf(shape, 12), 6);
      const a = size(engine, g, 'aisc360', sections.aisc360.round, loadingOn(g, LOADS));
      const unit = jointForces(trussModel(g, a.sizes, a.steel, [{ type: 'nodal', data: { nodeId: a.sagNode + 1, fx: 0, fz: -1, my: 0 } }]))!;
      const sum = a.bars.reduce((s, b, k) => s + b.service * unit[k] * b.length / (a.steel.e * 1000 * a.sizes[g.bars[k].group].a), 0);
      near(a.sag, sum, 1e-6);
      near(a.sagLimit, DEFLECTION * 12 * (shape === 'cantilever' ? 2 : 1));
    }
  });
});

describe('strength', () => {
  const context = (s: Section, code: CodeId, length: number, n: number) => ({
    elementId: 1, L: length, Lb: length, Lx: length, Ly: length, demands: [{ forces: { n, my: 0, mz: 0, vy: 0, vz: 0 } }],
    section: { shape: s.form === 'round' ? 'CHS' : 'RHS', a: s.a, iy: s.i, iz: s.i, h: s.h, b: s.b, t: s.t, profileFamily: 'x' },
    material: { e: STEEL[code][s.form].e, nu: 0.3, fy: STEEL[code][s.form].fy, fu: STEEL[code][s.form].fu, name: 'steel' },
  });

  it.each([['aisc360', AISC360], ['ec3', EC3]] as const)('%s compression is the one PRO reads from its own adapter, over slendernesses and both tubes', (code, app) => {
    for (const form of ['round', 'square'] as const) for (const s of sections[code][form].filter((_, k) => k % 4 === 0)) for (const slenderness of [20, 80, 130, 190]) {
      const length = slenderness * s.r, n = -0.4 * s.a * STEEL[code][form].fy * 1000;
      const ctx = context(s, code, length, n) as never;
      const member = app.member(ctx) as { data: Record<string, unknown> };
      const demand = { stationT: 0, forces: { n, my: 0, mz: 0, vy: 0, vz: 0 } } as never;
      const { data } = app.at!(ctx, demand, member.data as never) as { data: Record<string, unknown> };
      const [answer] = app.run({ members: [{ ...data, elementId: 1 }], forces: [{ ...app.forces(ctx, demand, data as never), elementId: 1 }] } as never) as { compressionRatio: number }[];
      const [mine] = checkAxial(engine, code, [{ section: s, steel: STEEL[code][form], length, n }]);
      expect(mine.mode).toBe('compression');
      near(mine.ratio, answer.compressionRatio, 1e-9);
    }
  });

  it('CIRSOC 301 reads the same as its own check in tension and compression', () => {
    const steel = STEEL.cirsoc301.round;
    for (const s of sections.cirsoc301.round) for (const slenderness of [30, 90, 160]) {
      const L = slenderness * s.r, force = 0.4 * s.a * steel.fy * 1000;
      const params = { Fy: steel.fy, Fu: steel.fu, E: steel.e, A: s.a, Iz: s.i, Iy: s.i, h: s.h, b: s.b, tw: s.t, tf: s.t, t: s.t, L, Lb: L, Kx: 1, Ky: 1, shape: 'CHS', J: 2 * s.i } as unknown as Parameters<typeof checkSteelCompression>[0];
      const [pull, push] = checkAxial(engine, 'cirsoc301', [{ section: s, steel, length: L, n: force }, { section: s, steel, length: L, n: -force }]);
      near(push.ratio, checkSteelCompression(params, force).ratio, 1e-9);
      near(pull.ratio, checkSteelTension({ ...params, An: s.a, U: 1 } as typeof params, force).ratio, 1e-9);
    }
  });

  it('tension is N/(φ·fy·A), and compression is never stronger than it nor than Euler', () => {
    for (const code of CODES) for (const s of sections[code].round) {
      const steel = STEEL[code].round, n = 0.3 * s.a * steel.fy * 1000, L = 110 * s.r;
      const [pull, push] = checkAxial(engine, code, [{ section: s, steel, length: L, n }, { section: s, steel, length: L, n: -n }]);
      const phi = code === 'ec3' ? 1 : 0.9, phiC = code === 'cirsoc301' ? 0.85 : phi, rupture = code === 'ec3' ? 0.9 / 1.25 : 0.75;
      near(pull.ratio, n / (s.a * 1000 * Math.min(phi * steel.fy, rupture * steel.fu)), 1e-9);
      expect(push.ratio).toBeGreaterThan(pull.ratio);
      expect(push.ratio).toBeGreaterThan(n / (phiC * Math.PI ** 2 * steel.e * 1000 * s.i / L ** 2));
    }
  });

  it('CIRSOC takes the welded square tubes at the factors of CIRSOC 302, 0.85 in tension and 0.80 in compression', () => {
    const steel = STEEL.cirsoc301.square;
    for (const s of sections.cirsoc301.square) for (const slenderness of [30, 90, 160]) {
      const L = slenderness * s.r, n = 0.4 * s.a * steel.fy * 1000, lambda = slenderness / Math.PI * Math.sqrt(steel.fy / steel.e);
      const chi = lambda <= 1.5 ? 0.658 ** (lambda * lambda) : 0.877 / (lambda * lambda);
      const [pull, push] = checkAxial(engine, 'cirsoc301', [{ section: s, steel, length: L, n }, { section: s, steel, length: L, n: -n }]);
      near(pull.ratio, 0.4 / 0.85, 1e-9);
      near(push.ratio, 0.4 / (0.8 * chi), 2e-3);
    }
  });

  it('leaves out of the stock the walls the check would have to reduce', () => {
    const thin: Section = { ...sections.ec3.round[5], h: 0.3, t: 0.002 };
    for (const code of CODES) expect(wallHolds(code, thin, { ...STEEL[code].round, fy: 700 })).toBe(false);
    for (const code of CODES) for (const s of [...sections[code].round, ...sections[code].square]) expect(wallHolds(code, s, STEEL[code][s.form])).toBe(true);
  });
});

describe('sizing', () => {
  it.each(CODES)('%s: what it picks passes, and one tube lighter in any group does not', (code) => {
    for (const shape of SHAPES) for (const [span, live] of [[8, 1.5], [18, 4]] as const) {
      const g = shapeGeometry(shape, span, heightOf(shape, span), 8), stockOf = sections[code].round;
      const loading = loadingOn(g, { ...LOADS, live });
      const a = size(engine, g, code, stockOf, loading);
      expect(a.utilisation, `${shape} ${span}`).toBeLessThanOrEqual(1);
      expect(a.sag).toBeLessThanOrEqual(a.sagLimit);
      for (const b of a.bars) expect(b.slenderness).toBeLessThanOrEqual(b.n < 0 ? 200 : 300);
      for (const group of ['top', 'bottom', 'web'] as const) {
        const k = stockOf.indexOf(a.sizes[group]);
        if (k === 0) continue;
        const less = assess(engine, g, code, { ...a.sizes, [group]: stockOf[k - 1] }, loading);
        const slender = less.bars.some((b, j) => g.bars[j].group === group && b.slenderness > (b.n < 0 ? 200 : 300));
        expect(less.utilisation > 1 || slender || less.sag > less.sagLimit, `${shape} ${span} ${group}`).toBe(true);
      }
    }
  });

  it('more load never asks for less steel, and a load past the stock is reported as failing', () => {
    const g = shapeGeometry('warren', 12, 1.5, 8);
    const masses = [0, 2, 6, 15, 40].map(live => size(engine, g, 'ec3', sections.ec3.round, loadingOn(g, { ...LOADS, live })).mass);
    for (let k = 1; k < masses.length; k++) expect(masses[k]).toBeGreaterThanOrEqual(masses[k - 1]);
    const over = size(engine, g, 'ec3', sections.ec3.round.slice(0, 4), loadingOn(g, { ...LOADS, live: 40 }));
    expect(over.utilisation).toBeGreaterThan(1);
    expect(levelOf(over, null)).toBe('fails');
  });

  it('a truss drawn by hand with a spare diagonal is sized with forces that follow its tubes', () => {
    const base = shapeGeometry('pratt', 12, 1.5, 4);
    const g: Geometry = { ...base, bars: [...base.bars, { a: 1, b: base.nodes.findIndex(n => n.chord === 'top' && Math.abs(n.x - 6) < 1e-9), group: 'web' }] };
    expect(determinate(g)).toBe(false);
    const a = size(engine, g, 'aisc360', sections.aisc360.round, loadingOn(g, LOADS));
    expect(a.utilisation).toBeLessThanOrEqual(1);
    g.nodes.forEach((_, node) => {
      const sum = { x: 0, z: 0 };
      g.bars.forEach((b, k) => {
        if (b.a !== node && b.b !== node) return;
        const from = g.nodes[node], to = g.nodes[b.a === node ? b.b : b.a];
        sum.x += a.bars[k].service * (to.x - from.x) / a.bars[k].length; sum.z += a.bars[k].service * (to.z - from.z) / a.bars[k].length;
      });
      const held = a.reactions.find(r => r.node === node), own = selfWeight(g, a.sizes)[node] + tributary(g, 'top')[node] * 2.5;
      near(sum.x + (held?.fx ?? 0), 0, 0, 1e-6); near(sum.z + (held?.fz ?? 0) - own, 0, 0, 1e-6);
    });
  });
});

describe('efficiency', () => {
  it('does not change when a bar is split in two, unlike the plain sum of forces', () => {
    const g = shapeGeometry('fink', 12, 2.4, 2), loading = loadingOn(g, LOADS);
    const a = size(engine, g, 'ec3', sections.ec3.round, loading);
    const path = a.bars.reduce((s, b) => s + Math.abs(b.n) * b.length, 0);
    near(a.steelUse, path / (a.bars.reduce((s, b, k) => s + a.sizes[g.bars[k].group].a * b.length, 0) * 235000));
    expect(a.steelUse).toBeGreaterThan(0);
    expect(a.steelUse).toBeLessThan(a.utilisation);
    const halves = a.bars.flatMap(b => [{ n: b.n, length: b.length / 2 }, { n: b.n, length: b.length / 2 }]);
    near(halves.reduce((s, b) => s + Math.abs(b.n) * b.length, 0), a.forcePath);
    near(halves.reduce((s, b) => s + Math.abs(b.n), 0), 2 * a.forceSum);
  });
});

describe('search', () => {
  const finish = <T,>(steps: Generator<void, T>) => { let step = steps.next(); while (!step.done) step = steps.next(); return step.value; };

  it('finds the truss that sizing every trial in full finds', () => {
    for (const [span, live, hang] of [[8, 1.5, 0], [14, 5, 10]] as const) {
      const task = { span, code: 'ec3' as const, loads: { ...LOADS, live, hang }, shapes: rivals('pratt') };
      const found = finish(search(engine, sections.ec3.round, task)), best = found.best!;
      for (const shape of task.shapes) expect(found.byShape[shape]!.mass).toBeGreaterThanOrEqual(best.mass);
      const all = trials(task).map(t => {
        const g = shapeGeometry(t.shape, span, t.depth * span, t.panels);
        return size(engine, g, 'ec3', sections.ec3.round, loadingOn(g, task.loads));
      }).filter(a => a.utilisation <= 1 && a.sag <= a.sagLimit);
      const least = Math.min(...all.map(a => a.mass));
      near(best.mass, least, 0.01);
      expect(best.mass).toBeGreaterThanOrEqual(least * (1 - 1e-9));
    }
  }, 60000);

  it('scores 100 at the best truss found, less for a heavier one, and puts strength before economy', () => {
    const g = shapeGeometry('pratt', 12, 0.6, 12);
    const task = { span: 12, code: 'ec3' as const, loads: LOADS, shapes: rivals('pratt') };
    const best = finish(search(engine, sections.ec3.round, task)).best!;
    const poor = size(engine, g, 'ec3', sections.ec3.round, loadingOn(g, LOADS));
    const top = shapeGeometry(best.shape, 12, best.height, best.panels);
    expect(scoreOf(size(engine, top, 'ec3', sections.ec3.round, loadingOn(top, LOADS)), best.mass)).toBe(100);
    expect(scoreOf(poor, best.mass)).toBeLessThan(80);
    expect(levelOf({ ...poor, utilisation: 1.2 }, 100)).toBe('fails');
    expect(levelOf({ ...poor, utilisation: 0.5, sag: 2 * poor.sagLimit }, 100)).toBe('sags');
    expect(levelOf({ ...poor, utilisation: 0.5, sag: 0 }, 90)).toBe('good');
    expect(levelOf({ ...poor, utilisation: 0.5, sag: 0 }, 30)).toBe('heavy');
  });
});

describe('mechanisms', () => {
  it('agrees with the engine on which trusses move, taking out each web bar in turn', () => {
    for (const shape of SHAPES) {
      const g = shapeGeometry(shape, 12, 2, 6), sizes = sizesAt(sections.ec3.round, { top: 4, bottom: 4, web: 4 });
      expect(mechanismOf(g)).toBeNull();
      g.bars.forEach((_, k) => {
        const cut = { ...g, bars: g.bars.filter((_, j) => j !== k) };
        const refusal = refuse(engine, cut, sizes, STEEL.ec3.round), found = mechanismOf(cut);
        expect(found !== null, `${shape} without ${k}`).toBe(refusal !== null);
        for (const b of found ? cut.bars : []) {
          const p = cut.nodes[b.a], q = cut.nodes[b.b], u = found!.move[b.a], v = found!.move[b.b];
          near((q.x - p.x) * (v.ux - u.ux) + (q.z - p.z) * (v.uz - u.uz), 0, 0, 1e-8);
        }
      });
    }
  });

  it('marks the four corners of a panel left without its diagonal', () => {
    const g = shapeGeometry('pratt', 8, 2, 4), diagonal = g.bars.findIndex(b => b.group === 'web' && g.nodes[b.a].x !== g.nodes[b.b].x && Math.max(g.nodes[b.a].x, g.nodes[b.b].x) === 4);
    const corners = mechanismOf({ ...g, bars: g.bars.filter((_, k) => k !== diagonal) })!.corners.map(k => [g.nodes[k].x, g.nodes[k].z]).sort();
    expect(corners).toEqual([[2, 0], [2, 2], [4, 0], [4, 2]]);
  });
});

describe('refusals', () => {
  it('names the joints of a mechanism, a loose joint and two joints on the same spot', () => {
    const g = shapeGeometry('pratt', 12, 1.5, 4), sizes = sizesAt(sections.ec3.round, { top: 4, bottom: 4, web: 4 });
    const cut = { ...g, bars: g.bars.filter((b, k) => !(b.group === 'web' && k === g.bars.length - 2)) };
    const refusal = refuse(engine, cut, sizes, STEEL.ec3.round);
    expect(refusal).toMatchObject({ mechanism: true });
    expect((refusal as { nodes: number[] }).nodes.length).toBeGreaterThan(0);
    expect(refuse(engine, { ...g, nodes: [...g.nodes, { x: 1, z: 5, chord: 'top' }] }, sizes, STEEL.ec3.round)).toEqual({ mechanism: false, invalid: 'loose' });
    expect(refuse(engine, { ...g, nodes: g.nodes.map((n, k) => (k === 1 ? { ...g.nodes[0], x: 0.01 } : n)) }, sizes, STEEL.ec3.round)).toEqual({ mechanism: false, invalid: 'overlap' });
  });
});
