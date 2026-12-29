import type { SteelRole } from '../../../lib/steel-sheets/groups';

export type SheetTab = SteelRole | 'order' | 'cut' | 'vibration';
const TABS: readonly SheetTab[] = ['column', 'beam', 'brace', 'order', 'cut'];
/** The tabs of the sheets; floor vibration only where the code in force has the method. */
export const sheetTabs = (vibration: boolean): readonly SheetTab[] => (vibration ? [...TABS, 'vibration'] : TABS);
export const isRoleTab = (k: SheetTab): k is SteelRole => k === 'column' || k === 'beam' || k === 'brace';
export const tabLabel = (k: SheetTab): string => (k === 'vibration' ? 'vib.title' : isRoleTab(k) ? `steelSheet.role.${k}` : `steelSheet.tab.${k}`);
