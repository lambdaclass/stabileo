export type ResultsTableTab = 'displacements' | 'reactions' | 'forces' | 'diagnostics';

/** Which of Basic's results tables is open, so that a notice can lead to the one it is about. */
export const resultsTableView = $state<{ tab: ResultsTableTab }>({ tab: 'displacements' });
