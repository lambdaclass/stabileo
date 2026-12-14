import { describe, it, expect } from 'vitest';
import { basicPanelFor, proTabFor } from '../panel-carry';

describe('the side panel function, carried between Basic and PRO', () => {
  it('Model data tabs map to PRO tabs of the same name', () => {
    for (const tab of ['nodes', 'elements', 'materials', 'sections', 'supports', 'loads']) {
      expect(proTabFor('data', tab)).toBe(tab);
      expect(basicPanelFor(tab)).toEqual({ panel: 'data', dataTab: tab });
    }
  });

  it('the panels both modes have keep their place', () => {
    for (const p of ['settings', 'selection', 'results', 'advanced', 'project', 'ai']) {
      expect(proTabFor(p, 'nodes')).toBe(p);
      expect(basicPanelFor(p).panel).toBe(p);
    }
  });

  it('what Basic lacks opens its Model data on the nodes; what PRO lacks leaves PRO where it was', () => {
    for (const t of ['grid', 'groups', 'shells', 'building', 'foundations', 'code', 'view', 'diagnostics']) {
      expect(basicPanelFor(t)).toEqual({ panel: 'data', dataTab: 'nodes' });
    }
    expect(proTabFor('move', 'nodes')).toBeNull();
    expect(proTabFor(null, 'nodes')).toBeNull();
  });
});
