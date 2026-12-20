import type { LoadGroupKey, LoadListKind, LoadSortKey } from '../model/loads/load-list';

/** Kept while the panel is closed and opened again. */
export const loadsPanelView = $state<{ view: 'define' | 'list' }>({ view: 'define' });

export const loadListView = $state<{ group: LoadGroupKey; sort: LoadSortKey; descending: boolean; caseFilter: number | null; kindFilter: LoadListKind | null }>({
  group: 'case', sort: 'id', descending: false, caseFilter: null, kindFilter: null,
});

/** Set by "Open Code" from the load list: the code panel opens on its load lines, then clears it. */
export const codeFocus = $state({ loads: false });
