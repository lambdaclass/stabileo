import type { ShopModel, Single, Unit, UnitUse } from './units';
import { heaviestFirst, UNIT_USES } from './units';

/** The marks that already left for the shop, by what each piece is: a piece that changes stops being that one and takes a new mark, and the old one is never given again. */
export interface SteelMarks { units: Record<string, string>; singles: Record<string, string> }
export type Letters = Record<UnitUse | 'single', string>;

const numberOf = (mark: string, letter: string): number => (mark.startsWith(letter) && /^\d+$/.test(mark.slice(letter.length)) ? Number(mark.slice(letter.length)) : 0);
function given<T extends { key: string; mark: string }>(list: readonly T[], letter: (x: T) => string, kept: Record<string, string>): void {
  const last = new Map<string, number>();
  for (const x of list) {
    const had = kept[x.key];
    if (had) { x.mark = had; continue; }
    const l = letter(x), n = (last.get(l) ?? Math.max(0, ...Object.values(kept).map((m) => numberOf(m, l)))) + 1;
    last.set(l, n); x.mark = `${l}${n}`;
  }
}
const by = (a: number, b: number): number => Math.round((a - b) * 2000);
const singleOrder = (a: Single, b: Single): number => (a.what === b.what ? 0 : a.what === 'bar' ? -1 : 1) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) || by(b.t, a.t) || by(b.length, a.length) || by(b.width, a.width) || (a.key < b.key ? -1 : 1);
const unitOrder = (a: Unit, b: Unit): number => UNIT_USES.indexOf(a.use) - UNIT_USES.indexOf(b.use) || heaviestFirst(a, b);

/** Puts its mark on every piece and every unit: the one it left with, or the next number. A plate that goes loose goes by the mark of its piece. */
export function marked(s: ShopModel, letters: Letters, kept: SteelMarks = { units: {}, singles: {} }): ShopModel {
  s.singles.sort(singleOrder); s.units.sort(unitOrder);
  given(s.singles, () => letters.single, kept.singles);
  given(s.units.filter((u) => u.use !== 'loose'), (u) => letters[u.use], kept.units);
  for (const u of s.units) if (u.use === 'loose') u.mark = u.parts[0]!.single.mark;
  return s;
}
/** What is to be kept once the marks leave. */
export const marksOf = (s: ShopModel, kept?: SteelMarks): SteelMarks => ({
  units: { ...kept?.units, ...Object.fromEntries(s.units.filter((u) => u.use !== 'loose').map((u) => [u.key, u.mark])) },
  singles: { ...kept?.singles, ...Object.fromEntries(s.singles.map((x) => [x.key, x.mark])) },
});
/** The pieces and units that had not left yet. */
export const newSince = (s: ShopModel, kept: SteelMarks): { units: Unit[]; singles: Single[] } => ({ units: s.units.filter((u) => u.use !== 'loose' && !kept.units[u.key]), singles: s.singles.filter((x) => !kept.singles[x.key]) });
