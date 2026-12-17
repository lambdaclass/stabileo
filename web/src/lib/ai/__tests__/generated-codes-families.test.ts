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
  it('under ASCE 7 combines by ASCE 7 and takes its crane (§4.9 is the same), but refuses wind and earthquake it would compute by CIRSOC', () => {
    family('us');
    expect(generatedLoadCodes(parseShed({ ...SHED, crane: CRANE }).spec)?.adapterId).toBe('asce7-22-basis');
    modelStore.addNode(0, 0, 0);
    expect(() => placeGenerated(parseShed({ ...SHED, site: SITE }).spec, '2026-12-17T10:00:00Z')).toThrow(/CIRSOC 102-2025/);
    expect(modelStore.elements.size).toBe(0);
    placeGenerated(parseShed({ ...SHED, crane: CRANE }).spec, '2026-12-17T10:00:00Z');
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
