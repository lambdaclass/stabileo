/** Strength classes of NBR 7190-1:2022: Tabela 2 (native species, clear specimens) and Tabela 3 (structural pieces). */
import type { TimberReference } from '../../../design/materials/timber';

export interface Nbr7190Class {
  /** Grade id in the material catalogue; Tabela 2 and Tabela 3 both have D30, D40, D50 and D60. */
  id: string;
  name: string;
  table: 2 | 3;
  /** Characteristic values, MPa. */
  fm: number; ft: number; fc: number; fv: number; fc90: number;
  e0: number; e05: number;
  /** kg/m³. */
  rhoK: number; rhoMean: number;
}

/** Tabela 2 gives compression alone: ft0,d = fm,d = fc0,d (6.2), fc90 = 0.25·fc0, E0,05 = 0.7·Ec0,med (5.8.7), ρk = ρmed/1.2. */
const native = (name: string, fc: number, fv: number, e0: number, rho: number): Nbr7190Class =>
  ({ id: `nbr7190-t2-${name.toLowerCase()}`, name, table: 2, fm: fc, ft: fc, fc, fv, fc90: 0.25 * fc, e0, e05: 0.7 * e0, rhoK: Math.round(rho / 1.2), rhoMean: rho });
const piece = (name: string, fm: number, ft: number, fc: number, fc90: number, fv: number, e0: number, e05: number, rhoK: number, rhoMean: number): Nbr7190Class =>
  ({ id: `nbr7190-t3-${name.toLowerCase()}`, name, table: 3, fm, ft, fc, fv, fc90, e0: e0 * 1000, e05: e05 * 1000, rhoK, rhoMean });

export const NBR7190_CLASSES: readonly Nbr7190Class[] = [
  native('D20', 20, 4, 10000, 500), native('D30', 30, 5, 12000, 625), native('D40', 40, 6, 14500, 750), native('D50', 50, 7, 16500, 850), native('D60', 60, 8, 19500, 1000),
  piece('C14', 14, 8, 16, 2.0, 3.0, 7, 4.7, 290, 350), piece('C16', 16, 10, 17, 2.2, 3.2, 8, 5.4, 310, 370), piece('C18', 18, 11, 18, 2.2, 3.4, 9, 6.0, 320, 380),
  piece('C20', 20, 12, 19, 2.3, 3.6, 9.5, 6.4, 330, 390), piece('C22', 22, 13, 20, 2.4, 3.8, 10, 6.7, 340, 410), piece('C24', 24, 14, 21, 2.5, 4.0, 11, 7.4, 350, 420),
  piece('C27', 27, 16, 22, 2.6, 4.0, 12, 7.7, 370, 450), piece('C30', 30, 18, 23, 2.7, 4.0, 12, 8.0, 380, 460), piece('C35', 35, 21, 25, 2.8, 4.0, 13, 8.7, 400, 480),
  piece('C40', 40, 24, 26, 2.9, 4.0, 14, 9.4, 420, 500), piece('C45', 45, 27, 27, 3.1, 4.0, 15, 10, 440, 520), piece('C50', 50, 30, 29, 3.2, 4.0, 16, 11, 460, 550),
  piece('D18', 18, 11, 18, 7.5, 3.4, 9.5, 8, 475, 570), piece('D24', 24, 14, 21, 7.8, 4.0, 10, 8.5, 485, 580), piece('D30', 30, 18, 23, 8.0, 4.0, 11, 9.2, 530, 640),
  piece('D35', 35, 21, 25, 8.1, 4.0, 12, 10, 540, 650), piece('D40', 40, 24, 26, 8.3, 4.0, 13, 11, 560, 660), piece('D50', 50, 30, 29, 9.3, 4.0, 14, 12, 620, 750),
  piece('D60', 60, 36, 32, 11, 4.5, 17, 14, 700, 840), piece('D70', 70, 42, 34, 13.5, 5.0, 20, 16.8, 900, 1080),
];

export const nbr7190Class = (id: string | undefined): Nbr7190Class | undefined => NBR7190_CLASSES.find((c) => c.id === id);
export const nbr7190Label = (c: Nbr7190Class): string => `${c.name} (Tabela ${c.table})`;

export const nbr7190Reference = (c: Nbr7190Class, kind: TimberReference['kind'] = 'sawn'): TimberReference =>
  ({ fb: c.fm, ft: c.ft, fc: c.fc, fcPerp: c.fc90, fv: c.fv, e: c.e0, emin: Math.round(c.e05), kind, basis: 'characteristic', class: c.id });
