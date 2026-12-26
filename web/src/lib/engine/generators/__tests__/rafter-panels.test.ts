import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import '../../../store/index';
import { initSolver } from '../../wasm-solver';
import { translation } from '../../../model/edit/affine';
import { insertGenerated } from '../../../store/generated-structures';
import { DEFAULT_TRUSS_PARAMS, generateTruss, validateTrussParams, type TrussParams } from '../truss-topology';
import { DEFAULT_SHED_PARAMS, generateShed } from '../shed';
import { defaultProfileSpec, emitModel, validateProfiles, type EmitOptions } from '../emit';
import { weldedIPair } from '../variable-pair';

beforeAll(async () => { await initSolver(); });
beforeEach(() => modelStore.clear());

const portal = (over: Partial<TrussParams> = {}): TrussParams => ({ ...DEFAULT_TRUSS_PARAMS, kind: 'rolledPortal', spanM: 24, riseM: 2.4, ...over });
const PROFILES: EmitOptions['profiles'] = Object.fromEntries(['rafter', 'column', 'beam', 'purlin', 'chord', 'post', 'diagonal', 'bracing'].map((r) => [r, defaultProfileSpec('IPE 300')]));
const pair = weldedIPair(defaultProfileSpec('IPE 300'));

describe('a solid-web beam in panels', () => {
  it('keeps its outline, and gives a node to every panel point', () => {
    for (const halfTruss of [false, true]) {
      const t = generateTruss(portal({ rafterPanels: 6, halfTruss }));
      expect(t.members).toHaveLength(halfTruss ? 6 : 12);
      for (const n of t.nodes) expect(n.z).toBeCloseTo(halfTruss ? n.x / 10 : 2.4 * (1 - Math.abs(1 - n.x / 12)), 9);
      expect(new Set(t.members.map((m) => m.role))).toEqual(new Set(['rafter']));
    }
  });

  it('absent or one panel, the beam is the one it always was', () => {
    for (const over of [{}, { variableSection: true }, { halfTruss: true }, { halfTruss: true, variableSection: true }]) {
      expect(generateTruss(portal({ ...over, rafterPanels: 1 }))).toEqual(generateTruss(portal(over)));
    }
  });

  it('refuses a number of panels no beam has', () => {
    const problem = (rafterPanels: number) => validateTrussParams(portal({ rafterPanels })).map((p) => `${p.field}:${p.key}`);
    expect(problem(8)).toEqual([]);
    for (const bad of [0, 2.5, -1]) expect(problem(bad), String(bad)).toEqual(['rafterPanels:generator.problem.panelsAtLeastOne']);
    expect(problem(1000)).toEqual(['rafterPanels:generator.problem.tooManyPanels']);
  });

  it('gives a shed a purlin line at every panel point, none further apart than a panel', () => {
    const shed = { ...DEFAULT_SHED_PARAMS, spanM: 24, bayM: 6, frames: 4, clearHeightM: 7, columnKind: 'solid' as const, truss: { ...DEFAULT_TRUSS_PARAMS, kind: 'rolledPortal' as const, riseM: 2.4, rafterPanels: 8 } };
    const t = generateShed(shed);
    const xs = [...new Set(t.members.filter((m) => m.role === 'purlin').map((m) => +t.nodes[m.a]!.x.toFixed(6)))].sort((a, b) => a - b);
    expect(xs).toHaveLength(17);
    expect(Math.max(...xs.slice(1).map((x, k) => x - xs[k]!))).toBeCloseTo(1.5, 9);
  });

  it('of variable section, neighbours share the section at the node between them and the ends are the two given', () => {
    for (const halfTruss of [false, true]) for (const rafterPanels of [2, 3, 5]) {
      const t = generateTruss(portal({ rafterPanels, halfTruss, variableSection: true }));
      expect(validateProfiles(t, { ...PROFILES, rafter: pair.start }, { rafter: pair.end })).toEqual([]);
      const g = emitModel(t, { name: 'V', profiles: { ...PROFILES, rafter: pair.start }, variable: { rafter: pair.end } });
      const els = g.json.elements, h = (id: number) => g.json.sections.find((s) => s.id === id)!.h!;
      els.slice(1).forEach((e, k) => expect(e.sectionId).toBe(els[k]!.variableSection!.sectionJ));
      expect([h(els[0]!.sectionId), h(els.at(-1)!.variableSection!.sectionJ)]).toEqual([0.3, 0.3]);
      expect(Math.max(...els.map((e) => h(e.variableSection!.sectionJ) as number))).toBeCloseTo(0.6, 9);
      expect(g.json.sections.length).toBe(els.length / 2 + 1);
    }
  });

  it('of variable section between two rolled profiles, says plates are needed instead of guessing between them', () => {
    const t = generateTruss(portal({ rafterPanels: 4, variableSection: true }));
    expect(validateProfiles(t, PROFILES, { rafter: defaultProfileSpec('IPE 600') }).map((p) => p.key)).toEqual(['generator.problem.variableNeedsPlates']);
  });

  it('cut in panels, the beam solves as the whole one: the same deflection and reactions', () => {
    const solve = (rafterPanels: number) => {
      modelStore.clear();
      const t = generateTruss(portal({ rafterPanels, variableSection: true }));
      insertGenerated(emitModel(t, { name: 'V', profiles: { ...PROFILES, rafter: pair.start }, variable: { rafter: pair.end } }), translation([0, 0, 0]), { generator: 'truss', params: {}, profiles: {}, gradeId: null, name: 'V' });
      const top = [...modelStore.nodes.values()].find((n) => Math.abs(n.x - 12) < 1e-9)!;
      modelStore.addNodalLoad3D(top.id, 0, 0, -80, 0, 0, 0);
      const r = modelStore.solve3D(false, false, true);
      if (!r || typeof r === 'string') throw new Error(String(r));
      return { uz: r.displacements.find((d) => d.nodeId === top.id)!.uz, rz: r.reactions.reduce((s, x) => s + x.fz, 0) };
    };
    const one = solve(1), many = solve(6);
    expect(many.rz).toBeCloseTo(80, 6);
    expect(many.uz / one.uz).toBeCloseTo(1, 2);
  });
});
