import type { SteelRole } from '../../../lib/steel-sheets/groups';

export type SheetTab = SteelRole | 'joints' | 'composite' | 'order' | 'cut' | 'vibration';
const TABS: readonly SheetTab[] = ['column', 'beam', 'brace', 'joints', 'composite', 'order', 'cut'];
/** The tabs of the sheets; floor vibration only where the code in force has the method. */
export const sheetTabs = (vibration: boolean): readonly SheetTab[] => (vibration ? [...TABS, 'vibration'] : TABS);
export const isRoleTab = (k: SheetTab): k is SteelRole => k === 'column' || k === 'beam' || k === 'brace';
const OWN: Partial<Record<SheetTab, string>> = { vibration: 'vib.title', joints: 'desk.tab.joint', composite: 'mat.scope.composite' };
export const tabLabel = (k: SheetTab): string => (OWN[k] ? OWN[k]! : isRoleTab(k) ? `steelSheet.role.${k}` : `steelSheet.tab.${k}`);
