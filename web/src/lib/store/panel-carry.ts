const DATA_TABS: Record<string, string> = {
  nodes: 'nodes', elements: 'elements', materials: 'materials', sections: 'sections', supports: 'supports', loads: 'loads',
};
const SHARED = new Set(['settings', 'selection', 'results', 'advanced', 'project', 'ai']);

/** The PRO panel tab that shows what Basic's panel was showing, or null when PRO has none. */
export function proTabFor(panel: string | null, dataTab: string): string | null {
  if (panel === 'data') return DATA_TABS[dataTab] ?? (dataTab === 'plates' ? 'shells' : 'nodes');
  return panel !== null && SHARED.has(panel) ? panel : null;
}

/** Basic's panel for what PRO's tab was showing; Model data › Nodes when Basic has no such thing. */
export function basicPanelFor(tab: string): { panel: string; dataTab: string } {
  if (DATA_TABS[tab]) return { panel: 'data', dataTab: DATA_TABS[tab] };
  if (SHARED.has(tab)) return { panel: tab, dataTab: 'nodes' };
  return { panel: 'data', dataTab: 'nodes' };
}
