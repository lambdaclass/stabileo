export function conditionGroups(w: { any?: string[]; all?: string[]; allOf?: string[][] }): string[][];
export function conditionHolds(w: { any?: string[]; all?: string[]; allOf?: string[][] }, features: ReadonlySet<string>): boolean;
export function conditionAllowsResult(w: { any?: string[]; all?: string[]; allOf?: string[][] }, path: string): boolean;
export function matchesDeclaredQuantity(quantities: readonly string[], relativePath: string): boolean;
export function fieldCovered(entry: { when?: object; quantities?: string[]; removedPaths?: string[]; area?: string; quantityScope?: string }, path: string, features?: string[], transition?: { before?: unknown; after?: unknown }, removed?: boolean): boolean;
export function scopeAllowsQuantity(entry: { quantityScope?: string; when?: object }, path: string, features?: string[]): boolean;
export function thermalTransitionCovered(path: string, transition: { before?: unknown; after?: unknown }): boolean;
export interface Diff { changed: Array<{ path: string; before: unknown; after: unknown }>; removed: string[]; added: string[]; differs: boolean }
export interface Excuse { entries: Array<{ id: string; scope?: string; when?: object; quantities?: string[]; removedPaths?: string[]; area?: string }>; features: string[] }
export function unexplainedDiff(diff: Diff, excuse?: Excuse): Diff & { explainedBy: string[] };
