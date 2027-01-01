export const OTHER_TABS = ['timber', 'aluminium', 'floors', 'pt', 'elements', 'fire', 'seismic'] as const;
export type OtherTab = (typeof OTHER_TABS)[number];
export const isOtherTab = (x: unknown): x is OtherTab => typeof x === 'string' && (OTHER_TABS as readonly string[]).includes(x);

const LABEL: Record<OtherTab, string> = {
  timber: 'mat.timber.title', aluminium: 'mat.scope.aluminium', floors: 'desk.tab.special', pt: 'desk.tab.pt',
  elements: 'desk.tab.elements', fire: 'desk.tab.fire', seismic: 'desk.tab.seismic',
};
export const otherTabLabel = (k: OtherTab): string => LABEL[k];
