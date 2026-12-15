import * as THREE from 'three';
import { expect } from 'vitest';
import type { Section } from '../../store/model.svelte';
import { createSectionShapes, OUTLINE_CURVE_SEGMENTS, shapesAreaCentroid } from '../section-profiles';
import { resolveSectionState } from '../../section/state';

export interface SectionDrawing {
  shapes: THREE.Shape[];
  area: number;
  triangulatedArea: number;
  centroid: [number, number];
  width: number;
  depth: number;
}

/** What the sections view extrudes for a section, measured the way the extrusion samples it. */
export function drawingOf(sec: Section): SectionDrawing {
  const shapes = createSectionShapes(sec);
  const c = shapesAreaCentroid(shapes);
  let triangulatedArea = 0;
  let [yMin, yMax, zMin, zMax] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const s of shapes) {
    const { shape, holes } = s.extractPoints(OUTLINE_CURVE_SEGMENTS);
    // `triangulateShape` drops each ring's closing duplicate in place, so the indices it returns count the rings after it.
    const triangles = THREE.ShapeUtils.triangulateShape(shape, holes);
    const all = [...shape, ...holes.flat()];
    for (const [a, b, d] of triangles) {
      const p = all[a]!, q = all[b]!, r = all[d]!;
      triangulatedArea += Math.abs((q.x - p.x) * (r.y - p.y) - (r.x - p.x) * (q.y - p.y)) / 2;
    }
    for (const p of shape) {
      yMin = Math.min(yMin, p.x); yMax = Math.max(yMax, p.x);
      zMin = Math.min(zMin, p.y); zMax = Math.max(zMax, p.y);
    }
  }
  return { shapes, area: c.area, triangulatedArea, centroid: [c.y, c.z], width: yMax - yMin, depth: zMax - zMin };
}

/** The section with its canonical state, as a section in the model carries it. */
export function resolved(fields: object, id = 1): Section {
  const sec = { id, ...fields } as Section;
  return { ...sec, canonical: resolveSectionState(sec) };
}

/** The section as it reaches the viewer before the engine has resolved it, or with the canonical layer off. */
export function unresolved(fields: object, id = 1): Section {
  const { canonical: _c, ...rest } = { id, ...fields } as Section;
  return rest as Section;
}

/** How far a polygon of the extrusion's sampling falls short of the circle it stands for. */
export const CIRCLE_SHORTFALL = 1 - Math.sin(Math.PI / OUTLINE_CURVE_SEGMENTS) * OUTLINE_CURVE_SEGMENTS / Math.PI;

export interface DrawsItself {
  /** Largest relative difference between the drawn area and the section's own `a`. */
  area: number;
  /** Largest difference between the drawn box and the section's `b`, `h`, as a fraction of the larger. */
  box?: number;
}

/**
 * The section is drawn as a solid that matches its own record: an outline that triangulates to
 * its own area, of the section's area and size, about the centroid the member's axis runs through.
 */
export function expectDrawsItself(sec: Section, label: string, tol: DrawsItself): void {
  const d = drawingOf(sec);
  expect(d.shapes.length, `${label}: no outline`).toBeGreaterThan(0);
  expect(Math.abs(d.triangulatedArea - d.area) / d.area, `${label}: triangulation does not cover the outline`).toBeLessThan(1e-6);
  expect(Math.abs(d.area - sec.a) / sec.a, `${label}: drawn area ${d.area} against a = ${sec.a}`).toBeLessThan(tol.area);
  const size = Math.max(d.width, d.depth);
  expect(Math.hypot(...d.centroid) / size, `${label}: centroid off the member axis`).toBeLessThan(1e-3);
  if (tol.box !== undefined && sec.b && sec.h) {
    const ref = Math.max(sec.b, sec.h);
    // A zed's flanges point opposite ways: `b` is one flange, the outline spans both.
    const width = sec.shape === 'Z' ? 2 * sec.b - (sec.tw ?? 0) : sec.b;
    expect(Math.abs(d.width - width) / ref, `${label}: drawn width ${d.width} against ${width}`).toBeLessThan(tol.box);
    expect(Math.abs(d.depth - sec.h) / ref, `${label}: drawn depth ${d.depth} against h = ${sec.h}`).toBeLessThan(tol.box);
  }
}
