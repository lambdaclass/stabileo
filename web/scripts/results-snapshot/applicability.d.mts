export function conditionGroups(w: { any?: string[]; all?: string[]; allOf?: string[][] }): string[][];
export function conditionHolds(w: { any?: string[]; all?: string[]; allOf?: string[][] }, features: ReadonlySet<string>): boolean;
export function conditionAllowsResult(w: { any?: string[]; all?: string[]; allOf?: string[][] }, path: string): boolean;
export function matchesDeclaredQuantity(quantities: readonly string[], relativePath: string): boolean;
export function fieldCovered(entry: { when?: object; quantities?: string[]; area?: string; quantityScope?: string }, path: string, features?: string[], transition?: { before?: unknown; after?: unknown }): boolean;
export function scopeAllowsQuantity(entry: { quantityScope?: string; when?: object }, path: string, features?: string[]): boolean;
export function thermalTransitionCovered(path: string, transition: { before?: unknown; after?: unknown }): boolean;
