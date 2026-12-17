import { it } from 'vitest';
import { parseShed } from '../capabilities/parametric';
import { placeGenerated } from '../generated-place';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store';
import '../../store/index';

it('counts the reference shed cases and combinations by family', () => {
  uiStore.analysisMode = 'pro';
  const { spec } = parseShed({ span_m: 30, spans: 2, bay_m: 5, frames: 11, clear_height_m: 10, columns: { kind: 'lattice' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 2 }, dead_load: 0.25, live_load: 0.96, interpretation: 'reference shed', crane: { rail_height_m: 8, capacity_t: 15 }, site: { place: 'Buenos Aires', wind_speed_m_s: 45, exposure: 'C', enclosure: 'enclosed', seismic_zone: 0 } }, { overBudget: true });
  modelStore.clear();
  placeGenerated(spec, '2026-12-17T00:00:00Z');
  const cases = modelStore.model.loadCases;
  const byType = new Map<string, number>();
  for (const c of cases) byType.set(c.type, (byType.get(c.type) ?? 0) + 1);
  const shape = new Map<string, number>();
  for (const c of modelStore.combinations) {
    const k = c.factors.map((f) => `${f.factor}·${cases.find((x) => x.id === f.caseId)?.type}`).sort().join(' + ');
    shape.set(k, (shape.get(k) ?? 0) + 1);
  }
  const nonlinear = [...modelStore.elements.values()].filter((e) => (e as { behaviour?: string }).behaviour && (e as { behaviour?: string }).behaviour !== 'linear').length;
  console.log(JSON.stringify({ cases: Object.fromEntries(byType), combinations: modelStore.combinations.length, nonlinearMembers: nonlinear, method: modelStore.model.analysis?.combinationMethod, shapes: Object.fromEntries([...shape].sort((a, b) => b[1] - a[1])) }, null, 1));
});
