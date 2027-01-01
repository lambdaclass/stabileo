/**
 * σ of a 3D member against M·c/I worked by hand: which fibre is in tension, and about which axis a
 * rotated section bends. A 2 m cantilever along X, loaded at its tip.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { initSolver } from '../wasm-solver';
import { modelStore, uiStore } from '../../store';
import { sectionStressModel, memberStationStresses } from '../member-stresses';
import { canonicalPanelResult, sectionForces3D } from '../../section/panel';
import { canonicalStressState } from '../../section/stress-state';
import type { AnalysisResults3D } from '../types-3d';

beforeAll(async () => { await initSolver(); await new Promise((r) => setTimeout(r, 0)); });

const IPE200 = { name: 'IPE 200', shape: 'I', profileFamily: 'IPE', a: 28.5e-4, iy: 1943e-8, iz: 142e-8, h: 0.2, b: 0.1, tw: 0.0056, tf: 0.0085, j: 7e-8 };
const L102 = { name: 'L 102x102x12.7', shape: 'L', profileFamily: 'L', a: 24.2e-4, iy: 229e-8, iz: 229e-8, h: 0.1016, b: 0.1016, t: 0.0127, j: 1.3e-7 };
const TEE = { name: 'T', shape: 'T', a: 0.0114, iy: 1e-4, iz: 2e-5, b: 0.2, h: 0.3, tw: 0.02, tf: 0.03, j: 2e-6 };

/** The root of the cantilever as the table and the section panel read it, MPa. */
function root(section: object, tip: { fx?: number; fy?: number; fz?: number }, turn: { rotation?: number; roll?: number } = {}) {
  modelStore.clear();
  uiStore.analysisMode = 'pro';
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(2, 0, 0);
  const sid = modelStore.addSection({ ...section, rotation: turn.rotation ?? 0 } as never);
  const el = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementSection(el, sid);
  if (turn.roll) modelStore.updateElement(el, { rollAngle: turn.roll } as never);
  modelStore.addSupport(a, 'fixed3d' as never);
  modelStore.addNodalLoad3D(b, tip.fx ?? 0, tip.fy ?? 0, tip.fz ?? 0, 0, 0, 0);
  const r = modelStore.solve3D(false, false, false);
  if (!r || typeof r === 'string') throw new Error(`3D solve refused: ${r}`);
  const ef = (r as AnalysisResults3D).elementForces.find((f) => f.elementId === el)!;
  const sec = modelStore.sections.get(sid)!;
  const row = memberStationStresses(ef, sectionStressModel(sec as never)!, 3)[0]!;
  const forces = sectionForces3D(ef, 0);
  const panel = canonicalPanelResult(sec, forces);
  if (!panel.ok) throw new Error(JSON.stringify(panel.refusal));
  return {
    table: { max: row.sigmaMax, min: row.sigmaMin },
    panel: { max: panel.bending.max.sigma / 1000, min: panel.bending.min.sigma / 1000 },
    topInTension: panel.bending.max.z > panel.bending.min.z,
    maxAt: [panel.bending.max.y, panel.bending.max.z] as [number, number],
    at: (point: [number, number]) => {
      const s = canonicalStressState(sec, forces, point);
      if (!s.ok) throw new Error(s.reason);
      return s.state.sigma;
    },
  };
}

const near = (got: { max: number; min: number }, max: number, min: number, within = 0.02) => {
  expect(Math.abs(got.max - max)).toBeLessThan(within * Math.max(Math.abs(max), Math.abs(min)));
  expect(Math.abs(got.min - min)).toBeLessThan(within * Math.max(Math.abs(max), Math.abs(min)));
};

describe('a rotated section bends about the axis the load finds', () => {
  const strong = 10 / 194e-6 / 1000; // Wy 194 cm³
  const weak = 10 / 28.5e-6 / 1000; // Wz 28.5 cm³

  it.each([[0, strong], [90, weak], [180, strong], [270, weak]])('IPE 200 turned %i° under a vertical load', (rotation, sigma) => {
    const r = root(IPE200, { fz: -5 }, { rotation });
    near(r.table, sigma, -sigma);
    near(r.panel, sigma, -sigma);
    expect(r.at([r.maxAt[0] * 0.999999, r.maxAt[1] * 0.999999])).toBeCloseTo(r.panel.max, 2);
  });

  it('a drawn section of two materials, turned a quarter: M·(b/2)/Iz of the transformed section', () => {
    const half = (id: number, z: number, extra = {}) => ({ id, shape: { kind: 'rect', b: 0.1, h: 0.2 }, at: [0, z], rotationDeg: 0, ...extra });
    const drawn = { version: 1, parts: [half(1, 0.1), half(2, -0.1, { materialId: 2, ratio: { e: 3, g: 3 } })] };
    const iz = (4 * 0.2 * 0.1 ** 3) / 12; // 1 + 3 halves of 100 × 200
    const r = root({ name: 'two', a: 0.08, iy: 1e-3, iz, j: 1e-4, drawn }, { fz: -5 }, { rotation: 90 });
    near(r.table, (3 * 10 * 0.05) / iz / 1000, (-3 * 10 * 0.05) / iz / 1000, 1e-6);
  });

  it('the section turned and the member rolled by the same angle read the same', () => {
    for (const angle of [30, 90, 135]) for (const section of [IPE200, L102, TEE]) {
      const turned = root(section, { fx: 40, fy: 1, fz: -5 }, { rotation: angle });
      const rolled = root(section, { fx: 40, fy: 1, fz: -5 }, { roll: angle });
      for (const k of ['table', 'panel'] as const) {
        expect(turned[k].max).toBeCloseTo(rolled[k].max, 6);
        expect(turned[k].min).toBeCloseTo(rolled[k].min, 6);
      }
    }
  });
});

describe('the fibre in tension', () => {
  // T 200×300, flange 30, web 20: A = 60 + 54 = 114 cm², flange face 8.61 cm above the centroid.
  const A = 114e-4, c = (60 * 1.5 + 54 * 16.5) / 114 / 100;
  const I = (0.2 * 0.03 ** 3) / 12 + 60e-4 * (c - 0.015) ** 2 + (0.02 * 0.27 ** 3) / 12 + 54e-4 * (0.165 - c) ** 2;
  const top = (10 * c) / I / 1000, bottom = (10 * (0.3 - c)) / I / 1000, axial = 100 / A / 1000;

  it('a tee pulled and bent down: the flange on top is stretched, the web tip compressed', () => {
    const r = root(TEE, { fx: 100, fz: -5 });
    near(r.table, axial + top, axial - bottom, 1e-6);
    near(r.panel, axial + top, axial - bottom, 1e-6);
    expect(r.topInTension).toBe(true);
    expect(r.at([0, c - 1e-9])).toBeCloseTo(axial + top, 4);
    expect(r.at([0, c - 0.3 + 1e-9])).toBeCloseTo(axial - bottom, 4);
  });

  it('bent up, the web tip', () => {
    const r = root(TEE, { fx: 100, fz: 5 });
    near(r.table, axial + bottom, axial - top, 1e-6);
    expect(r.topInTension).toBe(false);
  });

  it('an angle, about principal axes from the AISC L4×4×1/2: A 3.75 in², I 5.52 in⁴, rz 0.776 in, e 1.18 in', () => {
    const a = 24.19e-4, i = 229.8e-8, e = 0.02997, iv = a * 0.01971 ** 2, iyz = iv - i;
    const heel = ((10 * i * -e - 10 * iyz * -e) / (i * i - iyz * iyz)) / 1000; // both coordinates −e
    const down = root(L102, { fz: -5 }), pulled = root(L102, { fx: 100, fz: -5 });
    expect(heel).toBeLessThan(0);
    expect(Math.abs(down.table.min / heel - 1)).toBeLessThan(0.03);
    expect(down.table.max).toBeGreaterThan(1.2 * Math.abs(heel));
    expect(pulled.table.max).toBeCloseTo(down.table.max + pulled.at([0, 0]), 1);
    expect(root(L102, { fy: 5 }).table.min).toBeCloseTo(-down.table.max, 1);
  });
});
