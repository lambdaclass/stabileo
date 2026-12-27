/** What the engineer sees: the app's own figures, deflections between nodes, mode shapes that bend, and figures as files and in the PDF. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { session, STEEL, ROLLER_X } from './helpers';
import { modelStore } from '../../store/model.svelte';

const Q = 12, L = 6;

const svgOf = (packed: string) => (packed.startsWith('z:') ? inflateRawSync(Buffer.from(packed.slice(2), 'base64')).toString('utf8') : packed);

function beam(pieces: number) {
  const nodes = Array.from({ length: pieces + 1 }, (_, i) => ({ id: i + 1, x: (L * i) / pieces, y: 0, z: 0 }));
  return {
    name: `Beam in ${pieces}`,
    nodes,
    elements: Array.from({ length: pieces }, (_, i) => ({ id: i + 1, type: 'frame', nodeI: i + 1, nodeJ: i + 2, sectionId: 1, materialId: 1 })),
    materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }],
    supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: pieces + 1, type: 'custom3d', dofRestraints: ROLLER_X }],
    load_cases: [{ id: 1, name: 'Load', type: 'D' }],
    loads: Array.from({ length: pieces }, (_, i) => ({ type: 'distributed3d', data: { elementId: i + 1, qZI: -Q, qZJ: -Q, frame: 'global', caseId: 1 } })),
  };
}

const flexural = () => {
  const s = [...modelStore.sections.values()][0]!;
  const input = modelStore.buildSolverInput3D(false, false, { expandMemberOffsets: false });
  const solved = input!.sections.get(s.id) as { iy: number };
  return 200e6 * solved.iy;
};

let dir = '';
beforeAll(() => { dir = mkdtempSync(join(tmpdir(), 'stabileo-figures-')); process.env.STABILEO_MCP_DIR = dir; });
afterAll(() => { rmSync(dir, { recursive: true, force: true }); delete process.env.STABILEO_MCP_DIR; });

describe('deflection between nodes', () => {
  it('a simply supported beam of one member deflects 5qL⁴/384EI at mid-span, which solve and member_results report without a node there', async () => {
    const { call } = session();
    await call('create_model', beam(1));
    const s = await call('solve', { self_weight: false });
    const exact = (5 * Q * L ** 4) / (384 * flexural()) * 1000;
    const c = s.cases[0];
    expect(c.largest_displacement.total_mm).toBeLessThan(1e-6);
    const between = c.largest_displacement_between_nodes;
    expect(between.member).toBe(1);
    expect(between.at_m).toBeCloseTo(L / 2, 6);
    expect(Math.abs(between.uz_mm) / exact).toBeCloseTo(1, 4);
    expect(between.uz_mm).toBeLessThan(0);
    const m = await call('member_results', { members: [1], case: 'Load' });
    expect(m.result.members[0].extremes.My_kNm.max).toBeCloseTo((Q * L * L) / 8, 6);
    expect(m.result.sign_convention).toMatch(/opposite sign/);
    const d = m.result.members[0].deflection;
    expect(d.largest_mm / exact).toBeCloseTo(1, 4);
    expect(d.from_chord_mm / exact).toBeCloseTo(1, 4);
    expect(d.at_m).toBeCloseTo(L / 2, 6);
  });

  it('the same beam in two members reports the same deflection, at the node it now has', async () => {
    const one = session(), two = session();
    await one.call('create_model', beam(1));
    await two.call('create_model', beam(2));
    const a = (await one.call('solve', { self_weight: false })).cases[0];
    const b = (await two.call('solve', { self_weight: false })).cases[0];
    expect(b.largest_displacement.total_mm / a.largest_displacement_between_nodes.total_mm).toBeCloseTo(1, 6);
    expect(b.largest_displacement.node).toBe(2);
    expect(b.largest_displacement_between_nodes).toBeUndefined();
  });
});

describe('the viewer gets the app\'s figures', () => {
  it('every result figure, the in-span deflection written on the deformed shape, and each peak written once', async () => {
    const { call } = session();
    await call('create_model', beam(2));
    const s = await call('solve', { self_weight: false });
    const scope = s.view.scopes[0];
    expect(Object.keys(scope.figures).sort()).toEqual(['axial', 'deformed', 'model', 'moment', 'reactions', 'shear']);
    for (const packed of Object.values(scope.figures) as string[]) expect(svgOf(packed)).toMatch(/^<\?xml[\s\S]*<svg[\s\S]*<\/svg>\s*$/);
    expect((svgOf(scope.figures.moment).match(/54\.0 kN·m/g) ?? []).length).toBe(1);
    expect(svgOf(scope.figures.reactions)).toMatch(/36\.0 kN/);
    expect(svgOf(scope.figures.deformed)).toMatch(/12\.\d\d mm/);
    expect(svgOf(scope.figures.deformed)).not.toMatch(/>0\.00 mm</);
    expect(s.view.view).toBe('front');
    const mid = scope.curves[0].slice(-6);
    expect(mid[5] * 1000).toBeCloseTo(s.cases[0].largest_displacement.uz_mm, 3);
  });

  it('a lone column buckles as Euler says without being divided, and its mode is drawn bent and seen from where it moves', async () => {
    const { call } = session();
    const H = 5;
    await call('create_model', {
      nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: H }],
      elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }],
      materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }],
      supports: [{ nodeId: 1, type: 'fixed3d' }],
      load_cases: [{ id: 1, name: 'P', type: 'D' }],
      loads: [{ type: 'nodal3d', data: { nodeId: 2, fz: -100, caseId: 1 } }],
    });
    const b = await call('buckling', { case: 'P', self_weight: false });
    const input = modelStore.buildSolverInput3D(false, false, { expandMemberOffsets: false });
    const sec = input!.sections.get(1) as { iy: number; iz: number };
    const euler = (Math.PI ** 2 * 200e6 * Math.min(sec.iy, sec.iz)) / (4 * H ** 2) / 100;
    expect(b.load_factors[0] / euler).toBeGreaterThan(0.995);
    expect(b.load_factors[0] / euler).toBeLessThan(1.01);
    const mode = b.view.modes.items[0];
    expect(svgOf(mode.figure)).toMatch(/<svg/);
    expect(mode.view).toBe('iso');
    const c = mode.curves[0];
    const at = (k: number) => [c[k * 6 + 3], c[k * 6 + 4], c[k * 6 + 5]];
    const n = c.length / 6 - 1, half = Math.floor(n / 2);
    const top = at(n), middle = at(half);
    const straight = Math.hypot(top[0] * half / n, top[1] * half / n);
    expect(Math.hypot(middle[0], middle[1])).toBeLessThan(straight * 0.8);
  });
});

describe('figures as files', () => {
  it('figure writes the app\'s drawing as SVG in the folder, refuses a figure that does not exist, and the html page only where a viewer was built', async () => {
    const { call, refusal } = session();
    await call('create_model', beam(1));
    await call('solve', { self_weight: false });
    const out = await call('figure', { content: 'moment', case: 'Load', file: 'm.svg' });
    expect(out.saved).toBe('m.svg');
    const svg = readFileSync(join(dir, 'm.svg'), 'utf8');
    expect(svg).toMatch(/54\.0 kN·m/);
    expect(await refusal('figure', { content: 'torsion', case: 'Load' })).toMatch(/"torsion" is not one of/);
    expect(await refusal('figure', { format: 'html' })).toMatch(/no built viewer/);
    expect(await refusal('figure', { content: 'moment', case: 'Load', file: 'm.svg' })).toMatch(/already exists/);
  });

  it('the report draws the same figures, the in-span deflection in its results table', async () => {
    const { call } = session();
    await call('create_model', beam(1));
    await call('solve', { self_weight: false });
    await call('report', { file: 'r.pdf', language: 'es' });
    const pdf = readFileSync(join(dir, 'r.pdf'), 'latin1');
    expect(pdf).toMatch(/\(Figura 1\. El modelo y sus apoyos\.\)/);
    expect(pdf).toMatch(/\(Figura \d+\. Momentos flectores con Load\.\)/);
    expect(pdf).toMatch(/\(My -54\.0 kN\\267m\)/);
    expect(pdf).toMatch(/\(12\.12 mm\)/);
    expect(pdf).toMatch(/\(12,1 mm \\\(barra 1, 3 m\\\)\)/);
  });
});
