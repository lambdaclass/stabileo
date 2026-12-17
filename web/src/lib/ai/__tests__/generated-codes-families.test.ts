import { describe, it, expect, beforeEach } from 'vitest';
import { parseShed } from '../capabilities/parametric';
import { generatedLoadCodes, placeGenerated } from '../generated-place';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { regulationsStore } from '../../store/regulations.svelte';
import { FAMILY_STACKS } from '../../codes/families/stacks';

const SHED = { span_m: 12, bay_m: 5, frames: 3, clear_height_m: 8, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 }, interpretation: 'x' };
const SITE = { place: 'Neuquén, Neuquén', wind_speed_m_s: 48, exposure: 'C', seismic_zone: 2, soil: 'SD' };
const CRANE = { rail_height_m: 6.5, capacity_t: 10, wheel_load_kn: 80, trolley_t: 2 };

beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); });

function family(f: keyof typeof FAMILY_STACKS) {
  regulationsStore.requestStack(FAMILY_STACKS[f]);
  regulationsStore.applyPending('loadRegulation');
}

describe('a drafted shed under another family of codes', () => {
  it('under ASCE 7 asks for the service class, reads the impact from it, and refuses wind and earthquake it would compute by CIRSOC', () => {
    family('us');
    // No class, no impact: refused before the model is replaced, the class never read from how the crane is run.
    modelStore.addNode(0, 0, 0);
    expect(() => placeGenerated(parseShed({ ...SHED, crane: CRANE }).spec, '2026-12-17T10:00:00Z')).toThrow(/service class/);
    expect(modelStore.elements.size).toBe(0);
    expect(generatedLoadCodes(parseShed({ ...SHED, crane: { ...CRANE, service_class: 'C' } }).spec)?.adapterId).toBe('asce7-22-basis');
    expect(() => placeGenerated(parseShed({ ...SHED, site: SITE }).spec, '2026-12-17T10:00:00Z')).toThrow(/CIRSOC 102-2025/);
    expect(modelStore.elements.size).toBe(0);
    // Wheel loads with impact: 10 % for class C (§4.9.3.1), 25 % for class D, none for a hand-geared crane.
    const heaviest = () => Math.max(...modelStore.loads.filter((l) => l.type === 'nodal3d' && ids().has((l.data as unknown as { caseId: number }).caseId)).map((l) => -(l.data as unknown as { fz: number }).fz));
    const ids = () => new Set(modelStore.model.loadCases.filter((c) => (c as { alternatives?: string }).alternatives === 'crane').map((c) => c.id));
    for (const [service_class, operation, impact] of [['C', 'cab', 0.1], ['D', 'pendant', 0.25], [undefined, 'hand', 0]] as const) {
      modelStore.clear();
      placeGenerated(parseShed({ ...SHED, crane: { ...CRANE, operation, ...(service_class ? { service_class } : {}) } }).spec, '2026-12-17T10:00:00Z');
      expect(heaviest()).toBeCloseTo(80 * (1 + impact), 6);
      const said = ((modelStore.model.designData?.loadBasis as { assumptions?: Array<{ key: string }> } | undefined)?.assumptions ?? []).map((a) => a.key);
      expect(said).toContain('ai.crane.loadsAsce');
      expect(said).toContain('ai.crane.companionFullAsce');
      expect(said).not.toContain('ai.crane.companionFull');
    }
    modelStore.clear();
    placeGenerated(parseShed({ ...SHED, crane: { ...CRANE, service_class: 'C' } }).spec, '2026-12-17T10:00:00Z');
    expect(modelStore.model.loadCases.filter((c) => (c as { alternatives?: string }).alternatives === 'crane').length).toBeGreaterThan(0);
    expect(regulationsStore.binding('basis').adapterId).toBe('asce7-22-basis');
    expect(regulationsStore.binding('seismic').adapterId).toBe('asce7-22-seismic');
  });

  it('under the Eurocodes refuses the crane, which EN 1991-3 loads otherwise, and leaves the roles as they were', () => {
    family('eurocode');
    const before = JSON.stringify(regulationsStore.roles);
    expect(() => generatedLoadCodes(parseShed({ ...SHED, crane: CRANE }).spec)).toThrow(/en1990/);
    expect(JSON.stringify(regulationsStore.roles)).toBe(before);
  });
});
