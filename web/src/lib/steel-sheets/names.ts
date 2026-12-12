/** How the sheets label pieces and cut marks: the role's letter and a number (C3; the mark C-03). */
import type { SteelRole } from './groups';

type T = (key: string) => string;

export const pieceName = (p: { role: SteelRole; index: number }, t: T): string => `${t(`steelSheet.piece.prefix.${p.role}`)}${p.index}`;
export const markName = (m: { role: SteelRole; index: number }, t: T): string => `${t(`steelSheet.piece.prefix.${m.role}`)}-${String(m.index).padStart(2, '0')}`;
