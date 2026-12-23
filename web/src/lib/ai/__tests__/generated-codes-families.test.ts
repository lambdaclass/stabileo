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
    // Every load of the crane's cases, summed: forces and the couples of the rail's height.
    const sums = () => {
      const cases = ids(), out = { fx: 0, fy: 0, fz: 0, mx: 0, my: 0, n: cases.size, horizontal: 0 };
      for (const l of modelStore.loads) {
        const d = l.data as unknown as { caseId: number; fx?: number; fy?: number; fz?: number; mx?: number; my?: number; qXI?: number; qYI?: number };
        if (!cases.has(d.caseId)) continue;
        if (l.type === 'nodal3d') { out.horizontal += Math.abs(d.fx ?? 0) + Math.abs(d.fy ?? 0) + Math.abs(d.mx ?? 0) + Math.abs(d.my ?? 0); continue; }
        out.horizontal += Math.abs(d.qXI ?? 0) + Math.abs(d.qYI ?? 0);
      }
      return out;
    };
    const runs: Array<[string | undefined, string, number, boolean]> = [
      ['A', 'cab', 0.1, true], ['B', 'pendant', 0.1, true], ['C', 'cab', 0.1, true],
      ['D', 'pendant', 0.25, true], ['E', 'cab', 0.25, true], ['F', 'cab', 0.25, true],
      [undefined, 'hand', 0, false],
    ];
    const counts: number[] = [];
    for (const [service_class, operation, impact, powered] of runs) {
      modelStore.clear();
      family('us');
      placeGenerated(parseShed({ ...SHED, crane: { ...CRANE, operation, ...(service_class ? { service_class } : {}) } }).spec, '2026-12-17T10:00:00Z');
      expect(heaviest()).toBeCloseTo(80 * (1 + impact), 6);
      const t = sums();
      counts.push(t.n);
      // A hand-geared crane (§4.9.3–4.9.5) has no lateral or braking force and so no couples; a powered one has both.
      if (powered) expect(t.horizontal).toBeGreaterThan(0);
      else expect(t.horizontal).toBe(0);
      const said = ((modelStore.model.designData?.loadBasis as { assumptions?: Array<{ key: string }> } | undefined)?.assumptions ?? []).map((a) => a.key);
      expect(said).toContain(powered ? 'ai.crane.loadsAsce' : 'ai.crane.loadsAsceHand');
      expect(said).toContain('ai.crane.companionFullAsce');
      expect(said).not.toContain('ai.crane.companionFull');
      expect(said).not.toContain('ai.crane.loads');
    }
    // No force, no sense to enumerate: the hand crane has a quarter of the powered crane's states, no case alike twice.
    expect(counts.at(-1)! * 4).toBe(counts[0]);
    const names = modelStore.model.loadCases.filter((c) => (c as { alternatives?: string }).alternatives === 'crane').map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
    modelStore.clear();
    family('us');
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
