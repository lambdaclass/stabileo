import { beforeAll, describe, expect, it } from 'vitest';
import { modelStore, uiStore } from '../../store';
import { loadCodeFor } from '../../codes/families';
import type { WindCode } from '../../codes/families/load-codes';
import { regulationsForCountry } from '../../codes/country-defaults';
import { JURISDICTIONS } from '../../codes/jurisdictions';
import type { RoofPlace } from '../../codes/families/low-rise-wind';
import { parseShed } from '../capabilities/parametric';
import { placeGenerated } from '../generated-place';
import { topologyOf } from '../capabilities/parametric';
import { parseSite, siteCodesOf } from '../site';
import { loadCodesAt } from '../site/project-codes';
import { shedGeometry, type Geometry, type ShedLoadModel } from '../shed/geometry';
import { buildingOf, windLoads } from '../shed/wind';
import { COUNTRY_SITES } from './country-cases';

const N = 240;

describe('the wind a shed is loaded with', () => {
  let model: ShedLoadModel, g: Geometry;
  beforeAll(() => {
    uiStore.analysisMode = 'pro';
    modelStore.clear();
    const { spec } = parseShed({ span_m: 18, bay_m: 6, frames: 4, clear_height_m: 6, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.6 }, interpretation: 'x' });
    placeGenerated(spec, '2026-12-25T00:00:00Z');
    const roles = new Map([...modelStore.elements.keys()].sort((a, b) => a - b).map((id, k) => [id, topologyOf(spec).members[k]?.role ?? 'bracing']));
    model = { nodes: modelStore.nodes, elements: modelStore.elements, sections: modelStore.sections, materials: modelStore.materials } as never;
    g = shedGeometry(model, ((id: number) => roles.get(id)) as never, 6);
  });

  const total = (c: ReturnType<typeof windLoads>) => {
    const sum = { x: 0, y: 0, z: 0 };
    for (const d of c.distributed) {
      const e = model.elements.get(d.elementId)!, a = model.nodes.get(e.nodeI)!, b = model.nodes.get(e.nodeJ)!;
      const len = (d.b ?? Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0))) - (d.a ?? 0);
      sum.x += (((d.qX ?? 0) + (d.qXJ ?? d.qX ?? 0)) / 2) * len;
      sum.z += ((d.q + (d.qJ ?? d.q)) / 2) * len;
    }
    for (const n of c.nodal) { sum.x += n.fx; sum.y += n.fy; sum.z += n.fz; }
    return sum;
  };

  it.each(JURISDICTIONS.map((j) => j.id))('of %s adds up to its pressures over the surfaces they push', (country) => {
    const regulations = regulationsForCountry(country);
    const site = parseSite(COUNTRY_SITES[country], siteCodesOf(regulations))!;
    const code = loadCodeFor(regulations.wind.adapterId) as WindCode;
    const { minX, maxX, minY, maxY } = g.box, wide = maxX - minX, long = maxY - minY, half = wide / 2;
    const slope = (g.ridgeZ - g.edgeZ) / half;
    for (const axis of ['x', 'y'] as const) for (const s of [1, -1] as const) {
      const w = code.lowRise(buildingOf(g, axis, s, 'enclosed'), loadCodesAt(regulations, site).codeInputs);
      if ('blocked' in w) throw new Error(w.blocked[0]!.key);
      for (const c of w.cases) {
        let z = 0, x = 0;
        for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
          const px = ((i + 0.5) * wide) / N, py = ((j + 0.5) * long) / N, area = (wide * long) / (N * N);
          const from = axis === 'x' ? (s > 0 ? px : wide - px) : s > 0 ? py : long - py;
          const place: RoofPlace = axis === 'y'
            ? { slope: 'along', fromEdge: from, fromSpanEdge: from, behindRidge: 0, fromSide: Math.min(px, wide - px) }
            : { slope: from < half ? 'windward' : 'leeward', fromEdge: from, fromSpanEdge: from, behindRidge: Math.max(from - half, 0), fromSide: Math.min(py, long - py) };
          const p = c.roof(place);
          z -= p * area;
          x += (px < half ? 1 : -1) * p * slope * area;
        }
        const got = total(windLoads(model, g, c, w.cuts, axis, s)), what = `${country} ${axis}${s} ${c.nameKey}`;
        expect(Math.abs(got.z - z), `${what}: ${got.z} against ${z}`).toBeLessThan(0.02 * w.q * wide * long);
        const steps = 60, over = (h: number, f: (at: number) => number) => Array.from({ length: steps }, (_, k) => (f(((k + 0.5) * h) / steps) * h) / steps).reduce((a, b) => a + b, 0);
        if (axis === 'x') {
          const walls = s * long * (over(g.edgeZ, c.windward) - over(g.edgeZ, c.leeward));
          expect(Math.abs(got.x - x - walls), `${what}: ${got.x} against ${x + walls}`).toBeLessThan(0.03 * w.q * long * g.ridgeZ);
        }
      }
    }
  });
});
