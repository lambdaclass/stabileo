/** What PRO's side panel calls each destination, on the desktop heading and on the phone's head. */
export const PRO_TAB_TITLE: Record<string, string> = {
  selection: 'ribbon.selection',
  ai: 'ai.title',
  project: 'ribbon.project', nodes: 'pro.tabNodes', elements: 'pro.tabElements',
  shells: 'pro.tabShells', materials: 'pro.tabMaterials', sections: 'pro.tabSections',
  specifications: 'spec.title', supports: 'pro.tabSupports', loads: 'pro.tabLoads',
  advanced: 'ribbon.advanced', results: 'ribbon.results', design: 'pro.tabDesign',
  // The panel's heading follows the command that opens it. Leaving it at
  // `pro.tabConnections` would have put "Uniones metálicas" on the ribbon and "Conexiones"
  // on the panel it opens, which is two names for one place.
  connections: 'proRibbon.cmdSteelJoints', diagnostics: 'pro.tabDiagnostics',
  otherCodes: 'proRibbon.groupOtherCodes',
  steelSheets: 'steelSheet.cmd', otherSheets: 'otherSheet.cmd',
  masonrySheets: 'masonrySheet.title',
  ...(__PUBLIC_FEATURES__.proRcSheets ? { rcSheets: 'proRibbon.cmdRcSheets' } : {}),
  // Same rule for the two metallic destinations: the heading repeats the ribbon command
  // (`proRibbon.cmdGenerators` / `proRibbon.cmdSteelProfiles`), not the fallback
  // "Nodes" the map used to produce for both.
  steel: 'proRibbon.cmdSteelProfiles', generators: 'proRibbon.cmdGenerators',
  settings: 'config.title',
  grid: 'grid.title',
  transform: 'transform.title',
  edit: 'edit.title',
  groups: 'groups.title',
  code: 'code.title',
  view: 'view.title',
  building: 'building.title',
  bridge: 'bridge.title',
  foundations: 'fdn.title',
  physical: 'physical.title',
};
