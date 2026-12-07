import type { SteelRole } from '../../../lib/steel-sheets/groups';

export type SheetTab = SteelRole | 'cut';
export const SHEET_TABS: readonly SheetTab[] = ['column', 'beam', 'brace', 'cut'];
